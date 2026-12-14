import Foundation
import WebKit
import Speech
import AVFoundation

/// Voz para la app de Mac, iPhone y iPad · 7 dic 2026.
/// El WKWebView de la Mac no trae el reconocimiento de voz del navegador (Web Speech API): por eso no aparecía el micrófono
/// ni en el buscador ni en TatoCine IA. Aquí se reconoce con el motor de Apple (SFSpeechRecognizer + micrófono) y la página
/// recibe un `SpeechRecognition` compatible (script `polyfill`), así el buscador y TatoCine IA funcionan sin cambios.
/// Mensajes de la página: {cmd: "start"|"stop"|"abort", id, lang}. Respuestas: window.__tcSR({id, type, text, final, error}).
final class SpeechBridge: NSObject, WKScriptMessageHandler {
    weak var web: WKWebView?
    private let engine = AVAudioEngine()
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var task: SFSpeechRecognitionTask?
    private var recognizer: SFSpeechRecognizer?
    private var running = false
    private var tapped = false
    private var id = 0
    private var finishTimer: Timer?

    func userContentController(_ uc: WKUserContentController, didReceive m: WKScriptMessage) {
        // Solo la página principal de TatoCine puede encender el micrófono (nunca los iframes de los reproductores)
        guard m.frameInfo.isMainFrame else { return }
        guard m.frameInfo.securityOrigin.host == "127.0.0.1", m.frameInfo.securityOrigin.port == Int(LocalServer.port) else { return }   // QA-7: y solo desde el servidor local
        guard let b = m.body as? [String: Any], let cmd = b["cmd"] as? String else { return }
        let rid = (b["id"] as? NSNumber)?.intValue ?? 0
        switch cmd {
        case "start": start(id: rid, lang: (b["lang"] as? String) ?? "es-ES")
        case "stop": if rid == id { stop() }
        case "abort": if rid == id { cancel() }
        default: break
        }
    }

    private func emit(_ type: String, _ extra: [String: Any] = [:], id rid: Int? = nil) {
        var p = extra; p["id"] = rid ?? id; p["type"] = type
        guard let d = try? JSONSerialization.data(withJSONObject: p), let s = String(data: d, encoding: .utf8) else { return }
        DispatchQueue.main.async { self.web?.evaluateJavaScript("window.__tcSR&&window.__tcSR(\(s))", completionHandler: nil) }
    }
    private func fail(_ error: String, id rid: Int) { emit("error", ["error": error], id: rid); emit("end", id: rid) }

    private func start(id rid: Int, lang: String) {
        cancel()
        id = rid
        SFSpeechRecognizer.requestAuthorization { st in
            DispatchQueue.main.async {
                guard rid == self.id else { return }
                guard st == .authorized else { self.fail("not-allowed", id: rid); return }
                AVAudioSession.sharedInstance().requestRecordPermission { ok in
                    DispatchQueue.main.async {
                        guard rid == self.id else { return }
                        if ok { self.begin(id: rid, lang: lang) } else { self.fail("not-allowed", id: rid) }
                    }
                }
            }
        }
    }

    private func begin(id rid: Int, lang: String) {
        guard let rec = SFSpeechRecognizer(locale: Locale(identifier: lang)) ?? SFSpeechRecognizer(), rec.isAvailable else { fail("service-not-allowed", id: rid); return }
        recognizer = rec
        let session = AVAudioSession.sharedInstance()
        try? session.setCategory(.playAndRecord, mode: .default, options: [.defaultToSpeaker, .allowBluetooth, .mixWithOthers])
        try? session.setActive(true, options: .notifyOthersOnDeactivation)
        let req = SFSpeechAudioBufferRecognitionRequest()
        req.shouldReportPartialResults = true
        request = req
        let input = engine.inputNode
        let fmt = input.outputFormat(forBus: 0)
        guard fmt.sampleRate > 0, fmt.channelCount > 0 else { restoreSession(); fail("audio-capture", id: rid); return }
        input.installTap(onBus: 0, bufferSize: 1024, format: fmt) { buf, _ in req.append(buf) }
        tapped = true
        engine.prepare()
        do { try engine.start() } catch { teardown(); fail("audio-capture", id: rid); return }
        running = true
        emit("start", id: rid); emit("audiostart", id: rid)
        task = rec.recognitionTask(with: req) { [weak self] res, err in
            guard let self = self else { return }
            DispatchQueue.main.async {
                guard rid == self.id, self.running else { return }
                if let res = res {
                    self.emit("result", ["text": res.bestTranscription.formattedString, "final": res.isFinal], id: rid)
                    if res.isFinal { self.finish(id: rid); return }
                }
                if err != nil { self.finish(id: rid) }
            }
        }
    }

    /// Deja de escuchar y espera el resultado final (máximo 1,5 s).
    private func stop() {
        guard running else { return }
        if tapped { engine.inputNode.removeTap(onBus: 0); tapped = false }
        engine.stop()
        request?.endAudio()
        let rid = id
        finishTimer?.invalidate()
        finishTimer = Timer.scheduledTimer(withTimeInterval: 1.5, repeats: false) { [weak self] _ in self?.finish(id: rid) }
    }

    private func cancel() {
        guard running else { return }
        let rid = id
        task?.cancel()
        finish(id: rid)
    }

    private func finish(id rid: Int) {
        guard running, rid == id else { return }
        running = false
        finishTimer?.invalidate(); finishTimer = nil
        teardown()
        emit("end", id: rid)
    }

    private func teardown() {
        if tapped { engine.inputNode.removeTap(onBus: 0); tapped = false }
        if engine.isRunning { engine.stop() }
        request?.endAudio(); request = nil
        task = nil
        restoreSession()
    }

    private func restoreSession() {
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .moviePlayback)   // el video vuelve a sonar como siempre
    }

    /// `SpeechRecognition` para la página, respaldado por la app. Sin `continuous`, termina solo tras 1,4 s de silencio (como el navegador).
    static let polyfill = """
    (function(){
      if (!window.webkit || !webkit.messageHandlers || !webkit.messageHandlers.tcSpeech) return;
      var cur = null, seq = 0, post = function (m) { try { webkit.messageHandlers.tcSpeech.postMessage(m); } catch (e) {} };
      function fire(r, t, ev) { ev = ev || {}; ev.type = t; var f = r["on" + t]; if (typeof f === "function") { try { f.call(r, ev); } catch (e) { setTimeout(function () { throw e; }); } } (r._l[t] || []).forEach(function (g) { try { g.call(r, ev); } catch (e) {} }); }
      function SR() { this.lang = "es-ES"; this.continuous = false; this.interimResults = false; this.maxAlternatives = 1; this._l = {}; this._id = 0; }
      SR.prototype.addEventListener = function (t, f) { (this._l[t] = this._l[t] || []).push(f); };
      SR.prototype.removeEventListener = function (t, f) { this._l[t] = (this._l[t] || []).filter(function (g) { return g !== f; }); };
      SR.prototype.start = function () {
        if (cur && cur !== this) cur.abort();
        cur = this; this._id = ++seq; this._done = false; this._heard = false; var self = this;
        clearTimeout(this._sil); clearTimeout(this._quiet);
        this._quiet = setTimeout(function () { if (cur === self && !self._heard) { fire(self, "error", { error: "no-speech" }); self.abort(); } }, 7000);
        post({ cmd: "start", id: this._id, lang: this.lang || "es-ES" });
      };
      SR.prototype.stop = function () { if (cur === this) post({ cmd: "stop", id: this._id }); };
      SR.prototype.abort = function () { if (cur === this) post({ cmd: "abort", id: this._id }); };
      window.__tcSR = function (ev) {
        var r = cur; if (!r || ev.id !== r._id) return;
        if (ev.type === "result") {
          r._heard = true;
          var alt = { transcript: ev.text || "", confidence: 0.9 }, res = [alt]; res.isFinal = !!ev.final; res.item = function (i) { return this[i]; };
          var list = [res]; list.item = function (i) { return this[i]; };
          if (r.interimResults || res.isFinal) fire(r, "result", { results: list, resultIndex: 0 });
          else r._last = list;
          if (!r.continuous && !res.isFinal) { clearTimeout(r._sil); r._sil = setTimeout(function () { if (cur === r) { fire(r, "speechend"); r.stop(); } }, 1400); }
        } else if (ev.type === "end") {
          if (r._done) return; r._done = true; clearTimeout(r._sil); clearTimeout(r._quiet); cur = null;
          if (!r.interimResults && r._last) { var l = r._last; l[0].isFinal = true; fire(r, "result", { results: l, resultIndex: 0 }); }
          fire(r, "end");
        } else fire(r, ev.type, { error: ev.error });
      };
      window.SpeechRecognition = window.webkitSpeechRecognition = SR;
    })();
    """
}
