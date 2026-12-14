import Foundation
import Network

/// Servidor HTTP mínimo DENTRO de la app (iPhone, iPad y Mac) · 7 dic 2026.
/// Sirve la app web empaquetada en el bundle (carpeta «site», copia de dist/site con la clave real) en http://127.0.0.1:47321.
/// Así TatoCine abre sin depender de Vercel: solo TMDB y los reproductores de terceros usan Internet.
/// · Puerto fijo: el origen (y con él localStorage: perfiles, favoritos, historial) es siempre el mismo entre aperturas.
/// · Solo escucha en 127.0.0.1 (no es accesible desde la red).
/// · GET/HEAD de archivos estáticos con su tipo; POST /api/errlog → 204 (el registro de errores de la web no tiene servidor aquí).
final class LocalServer {
    static let port: UInt16 = 47321
    static var origin: String { "http://127.0.0.1:\(port)" }

    private var listener: NWListener?
    private let root: URL
    private let queue = DispatchQueue(label: "tatocine.localserver")
    /// 14 dic 2026 (QA-8): true mientras el listener actual está en .ready (se actualiza en el hilo principal).
    /// iOS cierra los sockets que escuchan cuando suspende la app; al volver se comprueba con `ensureAlive` y se rearranca.
    private(set) var isListening = false

    init?(root: URL) {
        guard FileManager.default.fileExists(atPath: root.appendingPathComponent("index.html").path) else { return nil }
        self.root = root.standardizedFileURL
    }

    /// Arranca (o rearranca) el listener en el puerto fijo. `ready` se llama una sola vez, en el hilo principal.
    func start(ready: @escaping (Bool) -> Void) {
        listener?.stateUpdateHandler = nil
        listener?.cancel()
        listener = nil
        isListening = false
        do {
            let params = NWParameters.tcp
            params.allowLocalEndpointReuse = true
            params.requiredLocalEndpoint = NWEndpoint.hostPort(host: "127.0.0.1", port: NWEndpoint.Port(rawValue: Self.port)!)
            let l = try NWListener(using: params)
            var reported = false                                            // solo se toca en el hilo principal
            l.stateUpdateHandler = { [weak self, weak l] state in
                switch state {
                case .ready:
                    DispatchQueue.main.async {
                        if let self = self, let l = l, self.listener === l { self.isListening = true }
                        if !reported { reported = true; ready(true) }
                    }
                case .failed, .cancelled:
                    if case .failed = state { l?.cancel() }                 // un listener en .failed no se recupera: se descarta
                    DispatchQueue.main.async {
                        if let self = self, let l = l, self.listener === l { self.isListening = false }
                        if !reported { reported = true; ready(false) }
                    }
                default: break
                }
            }
            l.newConnectionHandler = { [weak self] c in self?.handle(c) }
            listener = l
            l.start(queue: queue)
        } catch {
            DispatchQueue.main.async { ready(false) }
        }
    }

    /// 14 dic 2026 (QA-14): reintenta varias veces antes de rendirse (el puerto puede tardar en liberarse).
    func start(attempts: Int, delay: TimeInterval = 0.7, ready: @escaping (Bool) -> Void) {
        start { [weak self] ok in
            if ok || attempts <= 1 { ready(ok); return }
            DispatchQueue.main.asyncAfter(deadline: .now() + delay) {
                guard let self = self else { ready(false); return }
                self.start(attempts: attempts - 1, delay: delay, ready: ready)
            }
        }
    }

    /// 14 dic 2026 (QA-8): comprueba que el servidor responde de verdad (petición HEAD a 127.0.0.1) y, si no, lo rearranca.
    /// `done(ok, restarted)` en el hilo principal.
    func ensureAlive(_ done: @escaping (_ ok: Bool, _ restarted: Bool) -> Void) {
        let restart = { [weak self] in
            guard let self = self else { done(false, false); return }
            self.start(attempts: 4) { ok in done(ok, true) }
        }
        guard isListening, let url = URL(string: Self.origin + "/build.json") else { restart(); return }
        var req = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 2)
        req.httpMethod = "HEAD"
        let cfg = URLSessionConfiguration.ephemeral
        cfg.timeoutIntervalForRequest = 2; cfg.timeoutIntervalForResource = 3
        let session = URLSession(configuration: cfg)
        session.dataTask(with: req) { _, resp, err in
            let alive = err == nil && (resp as? HTTPURLResponse) != nil
            session.finishTasksAndInvalidate()
            DispatchQueue.main.async { if alive { done(true, false) } else { restart() } }
        }.resume()
    }

    private func handle(_ c: NWConnection) {
        c.start(queue: queue)
        receive(c, buffer: Data())
    }

    private func receive(_ c: NWConnection, buffer: Data) {
        c.receive(minimumIncompleteLength: 1, maximumLength: 65536) { [weak self] data, _, done, err in
            guard let self = self else { c.cancel(); return }
            var buf = buffer
            if let d = data { buf.append(d) }
            if let end = buf.range(of: Data("\r\n\r\n".utf8)) {
                let head = String(decoding: buf[buf.startIndex..<end.lowerBound], as: UTF8.self)
                self.respond(c, head: head)
            } else if done || err != nil || buf.count > 1_000_000 {
                c.cancel()
            } else {
                self.receive(c, buffer: buf)
            }
        }
    }

    private func respond(_ c: NWConnection, head: String) {
        let first = head.components(separatedBy: "\r\n").first ?? ""
        let parts = first.split(separator: " ")
        guard parts.count >= 2 else { send(c, status: "400 Bad Request", type: "text/plain", body: Data()); return }
        let method = String(parts[0]).uppercased()
        var path = String(parts[1])
        if let q = path.firstIndex(where: { $0 == "?" || $0 == "#" }) { path = String(path[..<q]) }
        path = path.removingPercentEncoding ?? path
        if method == "POST" || method == "OPTIONS" { send(c, status: "204 No Content", type: "text/plain", body: Data()); return }
        if path == "/" || path.isEmpty { path = "/index.html" }
        if path.contains("..") { send(c, status: "404 Not Found", type: "text/plain", body: Data()); return }
        var file = root.appendingPathComponent(String(path.dropFirst())).standardizedFileURL
        var isDir: ObjCBool = false
        if FileManager.default.fileExists(atPath: file.path, isDirectory: &isDir), isDir.boolValue { file = file.appendingPathComponent("index.html") }
        guard file.path.hasPrefix(root.path), let body = try? Data(contentsOf: file) else {
            let nf = (try? Data(contentsOf: root.appendingPathComponent("404.html"))) ?? Data()
            send(c, status: "404 Not Found", type: "text/html; charset=utf-8", body: method == "HEAD" ? Data() : nf); return
        }
        let name = file.lastPathComponent
        let noCache = name == "index.html" || name == "sw.js" || name == "build.json" || name == "version.json"
        send(c, status: "200 OK", type: Self.mime(file.pathExtension), body: method == "HEAD" ? Data() : body, length: body.count,
             extra: "Cache-Control: " + (noCache ? "no-cache" : "max-age=31536000") + "\r\n")
    }

    private func send(_ c: NWConnection, status: String, type: String, body: Data, length: Int? = nil, extra: String = "") {
        var h = "HTTP/1.1 \(status)\r\nContent-Type: \(type)\r\nContent-Length: \(length ?? body.count)\r\n"
        h += "Access-Control-Allow-Origin: \(Self.origin)\r\nX-Content-Type-Options: nosniff\r\n" + extra + "Connection: close\r\n\r\n"
        var out = Data(h.utf8); out.append(body)
        c.send(content: out, completion: .contentProcessed { _ in c.cancel() })
    }

    static func mime(_ ext: String) -> String {
        switch ext.lowercased() {
        case "html": return "text/html; charset=utf-8"
        case "js", "mjs": return "application/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "json": return "application/json; charset=utf-8"
        case "webmanifest": return "application/manifest+json"
        case "svg": return "image/svg+xml"
        case "png": return "image/png"
        case "jpg", "jpeg": return "image/jpeg"
        case "webp": return "image/webp"
        case "gif": return "image/gif"
        case "ico": return "image/x-icon"
        case "woff2": return "font/woff2"
        case "woff": return "font/woff"
        case "txt": return "text/plain; charset=utf-8"
        case "xml": return "application/xml"
        case "mp3": return "audio/mpeg"
        case "mp4": return "video/mp4"
        default: return "application/octet-stream"
        }
    }
}
