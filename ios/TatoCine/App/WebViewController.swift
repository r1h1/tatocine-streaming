import UIKit
import WebKit

/// TatoCine nativo (iPhone, iPad y Mac) · 7 dic 2026.
/// Abre el sitio de producción en un WKWebView con bloqueador de anuncios (WKContentRuleList: aplica en TODOS los marcos, también dentro
/// de los reproductores de terceros como VideoAPI), sin ventanas emergentes y sin que la página principal salte a otros sitios.
/// La lista de dominios es la misma que la de la app de Google TV (android-tv/…/MainActivity.java → BLOCK y BLOCK_WORDS).
final class WebViewController: UIViewController, WKNavigationDelegate, WKUIDelegate {
    static let home = URL(string: "https://tatocine.vercel.app/")!
    static let appHosts: Set<String> = ["tatocine.vercel.app", "tatocine.pages.dev"]
    static let adHosts: [String] = ["premilkyway.com", "histats.com", "dtscout.com", "dtscdn.com", "crwdcntrl.net", "mrktmtrcs.net", "onaudience.com", "cloudflareinsights.com", "doubleclick.net", "googlesyndication.com", "googleadservices.com", "google-analytics.com", "googletagmanager.com", "adservice.google.com", "popads.net", "popcash.net", "propellerads.com", "adsterra.com", "a-ads.com", "exoclick.com", "juicyads.com", "onclickads.net", "adcash.com", "hilltopads.net", "mgid.com", "taboola.com", "outbrain.com", "clickadu.com", "yandex.ru", "mc.yandex.com", "scorecardresearch.com", "quantserve.com", "bulldozerefficientvista.com", "darnobedienceupscale.com", "bashirian.biz", "servetraff.com", "adtrafficquality.google", "mc.yandex.ru", "agl003.com", "adnxs.com", "pubmatic.com", "rubiconproject.com", "openx.net", "criteo.com", "criteo.net", "amazon-adsystem.com", "adform.net", "smartadserver.com", "spotxchange.com", "springserve.com", "vidoomy.com", "33across.com", "galaksion.com", "onclickperformance.com", "adskeeper.com", "realsrv.com", "trafficjunky.net", "pushwhy.com", "richpush.co", "notix.io", "adangle.online", "b5c1d2e8c9982e3b965a27ac72ru7284cc.com", "onelink.me", "reichelcormier.bid", "quickcore.fun", "1xbet.com", "1xbet.mobi", "1x-bet.com", "melbet.com", "mostbet.com", "betwinner.com", "1win.pro", "pin-up.casino", "pinup.casino", "stake.com", "linebet.com", "22bet.com", "bc.game"]
    static let adWords: [String] = ["1xbet", "1x-bet", "xbet-", "melbet", "mostbet", "betwinner", "pin-up", "pinup", "casino", "linebet", "22bet", "1win."]

    private var web: WKWebView!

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
        web = WKWebView(frame: view.bounds, configuration: cfg)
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
            self.web.load(URLRequest(url: Self.home))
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
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { webView.load(URLRequest(url: Self.home)) }
}
