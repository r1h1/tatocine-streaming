import UIKit
import WebKit

/// TatoCine nativo (iPhone, iPad y Mac) · 7 dic 2026.
/// La app web va DENTRO de la app (carpeta «site» del bundle) y se sirve con un servidor local (LocalServer.swift, http://127.0.0.1:47321):
/// no depende de Vercel. La primera vez copia los datos guardados con la versión anterior (perfiles, favoritos, historial: localStorage de
/// tatocine.vercel.app) al origen local. Si el servidor no pudiera arrancar, abre el sitio de producción como antes.
/// Se muestra en un WKWebView con bloqueador de anuncios (WKContentRuleList: aplica en TODOS los marcos, también dentro
/// de los reproductores de terceros como VideoAPI), sin ventanas emergentes y sin que la página principal salte a otros sitios.
/// La lista de dominios es la misma que la de la app de Google TV (android-tv/…/MainActivity.java → BLOCK y BLOCK_WORDS).
final class WebViewController: UIViewController, WKNavigationDelegate, WKUIDelegate {
    static let remote = URL(string: "https://tatocine.vercel.app/")!
    static let local = URL(string: LocalServer.origin + "/")!
    static let appHosts: Set<String> = ["tatocine.vercel.app", "tatocine.pages.dev", "127.0.0.1"]
    static let migratedKey = "tc.migrated.local.v1"

    private enum Phase { case idle, readOld, writeNew, app }
    private var phase: Phase = .idle
    private var oldData: String = "{}"
    private var server: LocalServer?
    private var home: URL = WebViewController.remote
    static let adHosts: [String] = ["premilkyway.com", "histats.com", "dtscout.com", "dtscdn.com", "crwdcntrl.net", "mrktmtrcs.net", "onaudience.com", "cloudflareinsights.com", "doubleclick.net", "googlesyndication.com", "googleadservices.com", "google-analytics.com", "googletagmanager.com", "adservice.google.com", "popads.net", "popcash.net", "propellerads.com", "adsterra.com", "a-ads.com", "exoclick.com", "juicyads.com", "onclickads.net", "adcash.com", "hilltopads.net", "mgid.com", "taboola.com", "outbrain.com", "clickadu.com", "yandex.ru", "mc.yandex.com", "scorecardresearch.com", "quantserve.com", "bulldozerefficientvista.com", "darnobedienceupscale.com", "bashirian.biz", "servetraff.com", "adtrafficquality.google", "mc.yandex.ru", "agl003.com", "adnxs.com", "pubmatic.com", "rubiconproject.com", "openx.net", "criteo.com", "criteo.net", "amazon-adsystem.com", "adform.net", "smartadserver.com", "spotxchange.com", "springserve.com", "vidoomy.com", "33across.com", "galaksion.com", "onclickperformance.com", "adskeeper.com", "realsrv.com", "trafficjunky.net", "pushwhy.com", "richpush.co", "notix.io", "adangle.online", "b5c1d2e8c9982e3b965a27ac72ru7284cc.com", "onelink.me", "reichelcormier.bid", "quickcore.fun", "1xbet.com", "1xbet.mobi", "1x-bet.com", "melbet.com", "mostbet.com", "betwinner.com", "1win.pro", "pin-up.casino", "pinup.casino", "stake.com", "linebet.com", "22bet.com", "bc.game"]
    static let adWords: [String] = ["1xbet", "1x-bet", "xbet-", "melbet", "mostbet", "betwinner", "pin-up", "pinup", "casino", "linebet", "22bet", "1win."]

    private var web: WKWebView!
    private let speech = SpeechBridge()                                  // micrófono del buscador y de TatoCine IA (SpeechBridge.swift)
    private let haptics = HapticBridge()                                 // 8 dic 2026: vibración suave al tocar botones (js/ui/haptics.js)

    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }
    override var prefersHomeIndicatorAutoHidden: Bool { true }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black
        let cfg = WKWebViewConfiguration()
        cfg.allowsInlineMediaPlayback = true
        cfg.mediaTypesRequiringUserActionForPlayback = []
        cfg.allowsAirPlayForMediaPlayback = true
        cfg.websiteDataStore = .default()
        if #available(iOS 16.4, macCatalyst 16.4, *) { cfg.preferences.isElementFullscreenEnabled = true }   // botón «pantalla completa» de los reproductores
        cfg.preferences.javaScriptCanOpenWindowsAutomatically = false
        cfg.applicationNameForUserAgent = "Version/26.0 Safari/605.1.15 TatoCineMac/1.0"   // la web la trata como Safari (mismas animaciones que el navegador)
        cfg.userContentController.add(speech, name: "tcSpeech")
        cfg.userContentController.add(haptics, name: "tcHaptic")
        cfg.userContentController.addUserScript(WKUserScript(source: SpeechBridge.polyfill, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        web = WKWebView(frame: view.bounds, configuration: cfg)
        speech.web = web
        web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        web.isOpaque = false; web.backgroundColor = .black; web.scrollView.backgroundColor = .black
        web.scrollView.contentInsetAdjustmentBehavior = .never        // la web ya respeta notch e Isla con env(safe-area-inset-*)
        web.allowsBackForwardNavigationGestures = false
        web.navigationDelegate = self; web.uiDelegate = self
        if #available(iOS 16.4, *) { web.isInspectable = false }
        view.addSubview(web)
        // Primero el bloqueador, después la página (así ningún anuncio alcanza a cargar)
        WKContentRuleListStore.default().compileContentRuleList(forIdentifier: "tatocine-ads-v1", encodedContentRuleList: Self.rulesJSON()) { [weak self] list, _ in
            guard let self = self else { return }
            if let list = list { self.web.configuration.userContentController.add(list) }
            self.boot()
        }
        // 14 dic 2026 (QA-8): al volver del segundo plano, comprobar que el servidor local sigue escuchando
        NotificationCenter.default.addObserver(self, selector: #selector(appWillEnterForeground), name: UIApplication.willEnterForegroundNotification, object: nil)
    }

    deinit { NotificationCenter.default.removeObserver(self) }

    /// Arranca el servidor local; la primera vez migra los datos de la versión anterior (Vercel) y luego abre la app local.
    private func boot() {
        guard let res = Bundle.main.resourceURL, let srv = LocalServer(root: res.appendingPathComponent("site")) else { openApp(Self.remote); return }
        server = srv
        // 14 dic 2026 (QA-14): si el puerto está ocupado NO se cae al sitio remoto (otro origen: sin perfiles ni favoritos, dominio viejo
        // y con reto anti-bots). Se reintenta y, si sigue sin poder, se muestra un aviso nativo con «Reintentar».
        srv.start(attempts: 5) { [weak self] ok in
            guard let self = self else { return }
            if !ok { self.showServerError(); return }
            self.home = Self.local
            if UserDefaults.standard.bool(forKey: Self.migratedKey) { self.openApp(Self.local); return }
            self.phase = .readOld
            self.web.loadHTMLString("<!doctype html><title>.</title>", baseURL: Self.remote)   // mismo origen que la versión anterior, sin red
        }
    }

    private func openApp(_ u: URL) { phase = .app; home = u; web.load(URLRequest(url: u)) }

    /// Aviso nativo cuando el servidor local no puede escuchar en 127.0.0.1:47321 (puerto ocupado por otro programa).
    private func showServerError() {
        guard presentedViewController == nil else { return }
        let a = UIAlertController(title: "TatoCine no puede abrirse",
                                  message: "Otro programa está usando el puerto \(LocalServer.port) de este equipo. Ciérralo y vuelve a intentarlo.",
                                  preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "Reintentar", style: .default) { [weak self] _ in
            guard let self = self else { return }
            if self.home == Self.local, self.phase == .app {
                self.server?.start(attempts: 3) { [weak self] ok in
                    guard let self = self else { return }
                    if ok { self.web.load(URLRequest(url: Self.local)) } else { self.showServerError() }
                }
            } else {
                self.boot()
            }
        })
        present(a, animated: true)
    }

    /// 14 dic 2026 (QA-8): al volver al primer plano se comprueba el servidor (y se rearranca si iOS lo cerró) y, si la página quedó
    /// rota (sin contenido, en otro origen o con el motor caído), se vuelve a cargar. Si está bien, no se toca (no se pierde lo que se veía).
    @objc private func appWillEnterForeground() {
        guard phase == .app, home == Self.local, let srv = server else { return }
        srv.ensureAlive { [weak self] ok, _ in
            guard let self = self else { return }
            if !ok { self.showServerError(); return }
            self.reloadIfBroken()
        }
    }

    private func reloadIfBroken() {
        guard web.url != nil else { web.load(URLRequest(url: Self.local)); return }
        let js = "(function(){try{return (location.origin===\"\(LocalServer.origin)\"&&document.body&&document.body.childElementCount>0)?1:0}catch(e){return 0}})()"
        web.evaluateJavaScript(js) { [weak self] v, err in
            guard let self = self else { return }
            if err != nil || (v as? NSNumber)?.intValue != 1 { self.web.load(URLRequest(url: Self.local)) }
        }
    }

    /// Si la página principal no pudo cargar desde el servidor local (se cayó), se rearranca y se reintenta una vez.
    private var retriedLoad = false
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        guard phase == .app, home == Self.local, !retriedLoad, let srv = server else { return }
        let e = error as NSError
        guard e.domain == NSURLErrorDomain, e.code != NSURLErrorCancelled else { return }
        retriedLoad = true
        srv.ensureAlive { [weak self] ok, _ in
            guard let self = self else { return }
            if ok { self.web.load(URLRequest(url: Self.local)) } else { self.showServerError() }
        }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        if phase == .app { retriedLoad = false }
        switch phase {
        case .readOld:
            webView.evaluateJavaScript("(function(){try{return JSON.stringify(localStorage)}catch(e){return '{}'}})()") { [weak self] v, _ in
                guard let self = self else { return }
                self.oldData = (v as? String) ?? "{}"
                if self.oldData == "{}" || self.oldData.isEmpty { UserDefaults.standard.set(true, forKey: Self.migratedKey); self.openApp(Self.local); return }
                self.phase = .writeNew
                self.web.loadHTMLString("<!doctype html><title>.</title>", baseURL: Self.local)
            }
        case .writeNew:
            let lit = (try? String(data: JSONSerialization.data(withJSONObject: [oldData]), encoding: .utf8)) ?? "[\"{}\"]"
            let js = "(function(){try{var d=JSON.parse(\(lit)[0]);if(localStorage.length===0){for(var k in d){localStorage.setItem(k,d[k]);}}return 1}catch(e){return 0}})()"
            webView.evaluateJavaScript(js) { [weak self] _, _ in
                UserDefaults.standard.set(true, forKey: Self.migratedKey)
                self?.openApp(Self.local)
            }
        default: break
        }
    }

    /// Reglas de WebKit: una por dominio (WebKit no admite «|» en las expresiones) y una por palabra de casas de apuestas.
    static func rulesJSON() -> String {
        func esc(_ s: String) -> String { s.replacingOccurrences(of: ".", with: "\\\\.") }
        var rules: [String] = adHosts.map { "{\"trigger\":{\"url-filter\":\"^[^:]+://+([^:/]+\\\\.)?\(esc($0))[:/]\"},\"action\":{\"type\":\"block\"}}" }
        rules += adWords.map { "{\"trigger\":{\"url-filter\":\"^[^:]+://+[^/]*\(esc($0))\"},\"action\":{\"type\":\"block\"}}" }
        return "[" + rules.joined(separator: ",") + "]"
    }

    // Sin ventanas emergentes: window.open y target=_blank no abren nada (es lo que usan los anuncios)
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let u = navigationAction.request.url, navigationAction.targetFrame == nil, navigationAction.navigationType == .linkActivated, !Self.isAd(u), Self.isTrustedExternal(u) {
            UIApplication.shared.open(u)                               // enlaces propios de la app (GitHub, TMDB…) en Safari
        }
        return nil
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let u = action.request.url else { decisionHandler(.cancel); return }
        if Self.isAd(u) { decisionHandler(.cancel); return }
        // La página principal nunca sale de TatoCine (las redirecciones de los anuncios eran justo eso); los reproductores (marcos) sí cargan lo suyo
        if action.targetFrame?.isMainFrame ?? false, let h = u.host, !Self.appHosts.contains(h), u.scheme == "https" || u.scheme == "http" {
            if action.navigationType == .linkActivated && Self.isTrustedExternal(u) { UIApplication.shared.open(u) }
            decisionHandler(.cancel); return
        }
        decisionHandler(.allow)
    }

    static func isAd(_ u: URL) -> Bool {
        guard let h = u.host?.lowercased() else { return false }
        return adHosts.contains { h == $0 || h.hasSuffix("." + $0) } || adWords.contains { h.contains($0) }
    }
    static func isTrustedExternal(_ u: URL) -> Bool {
        guard let h = u.host?.lowercased() else { return false }
        return ["github.com", "www.themoviedb.org", "themoviedb.org", "brave.com"].contains(h)
    }

    // Si iOS cierra el motor de la página (poca memoria), se vuelve a cargar sola
    // 14 dic 2026 (QA-8): antes de recargar se comprueba que el servidor local siga vivo.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        guard home == Self.local, let srv = server else { webView.load(URLRequest(url: home)); return }
        srv.ensureAlive { [weak self] ok, _ in
            guard let self = self else { return }
            if ok { self.web.load(URLRequest(url: self.home)) } else { self.showServerError() }
        }
    }
}

/// 8 dic 2026 · Vibración del iPhone (Taptic Engine), como en las apps nativas. Solo la página principal puede pedirla (nunca los reproductores).
///   "select" → toque de botón · "success" → guardado · "warning" → confirmar un borrado
final class HapticBridge: NSObject, WKScriptMessageHandler {
    private let selection = UISelectionFeedbackGenerator()
    private let notice = UINotificationFeedbackGenerator()
    private let light = UIImpactFeedbackGenerator(style: .light)
    private var last = Date.distantPast
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame else { return }
        let now = Date(); if now.timeIntervalSince(last) < 0.05 { return }; last = now      // nunca un zumbido continuo
        switch (message.body as? String) ?? "select" {
        case "success": notice.notificationOccurred(.success)
        case "warning": notice.notificationOccurred(.warning)
        case "light": light.impactOccurred()
        default: selection.selectionChanged()
        }
    }
}
