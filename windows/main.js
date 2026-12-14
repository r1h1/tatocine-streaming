/**
 * TatoCine para Windows (Electron) · 7 dic 2026.
 * La app web va DENTRO de la app (resources/site, copia de dist/site con la clave real) y se sirve con un servidor local en
 * http://127.0.0.1:47321 (solo en este equipo): no depende de Vercel. Solo TMDB y los reproductores de terceros usan Internet.
 * Igual que las apps de Google TV y Mac/iPhone: bloqueador de anuncios en todos los marcos, sin ventanas emergentes y la página
 * principal nunca sale de TatoCine. Una sola ventana (si se abre otra vez, se enfoca la existente).
 */
const { app, BrowserWindow, session, shell, dialog } = require("electron");
const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = 47321, ORIGIN = "http://127.0.0.1:" + PORT;
const SITE = app.isPackaged ? path.join(process.resourcesPath, "site") : path.join(__dirname, "site");
const AD_HOSTS = ["premilkyway.com", "histats.com", "dtscout.com", "dtscdn.com", "crwdcntrl.net", "mrktmtrcs.net", "onaudience.com", "cloudflareinsights.com", "doubleclick.net", "googlesyndication.com", "googleadservices.com", "google-analytics.com", "googletagmanager.com", "adservice.google.com", "popads.net", "popcash.net", "propellerads.com", "adsterra.com", "a-ads.com", "exoclick.com", "juicyads.com", "onclickads.net", "adcash.com", "hilltopads.net", "mgid.com", "taboola.com", "outbrain.com", "clickadu.com", "yandex.ru", "mc.yandex.com", "scorecardresearch.com", "quantserve.com", "bulldozerefficientvista.com", "darnobedienceupscale.com", "bashirian.biz", "servetraff.com", "adtrafficquality.google", "mc.yandex.ru", "agl003.com", "adnxs.com", "pubmatic.com", "rubiconproject.com", "openx.net", "criteo.com", "criteo.net", "amazon-adsystem.com", "adform.net", "smartadserver.com", "spotxchange.com", "springserve.com", "vidoomy.com", "33across.com", "galaksion.com", "onclickperformance.com", "adskeeper.com", "realsrv.com", "trafficjunky.net", "pushwhy.com", "richpush.co", "notix.io", "adangle.online", "b5c1d2e8c9982e3b965a27ac72ru7284cc.com", "onelink.me", "reichelcormier.bid", "quickcore.fun", "1xbet.com", "1xbet.mobi", "1x-bet.com", "melbet.com", "mostbet.com", "betwinner.com", "1win.pro", "pin-up.casino", "pinup.casino", "stake.com", "linebet.com", "22bet.com", "bc.game"];
const AD_WORDS = ["1xbet", "1x-bet", "xbet-", "melbet", "mostbet", "betwinner", "pin-up", "pinup", "casino", "linebet", "22bet", "1win."];
const TRUSTED = ["github.com", "www.themoviedb.org", "themoviedb.org", "brave.com"];
const MIME = { html: "text/html; charset=utf-8", js: "application/javascript; charset=utf-8", css: "text/css; charset=utf-8", json: "application/json; charset=utf-8",
  webmanifest: "application/manifest+json", svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif",
  ico: "image/x-icon", woff2: "font/woff2", woff: "font/woff", txt: "text/plain; charset=utf-8", xml: "application/xml", mp3: "audio/mpeg", mp4: "video/mp4" };

function isAd(u) {
  try { const h = new URL(u).hostname.toLowerCase(); return AD_HOSTS.some((d) => h === d || h.endsWith("." + d)) || AD_WORDS.some((w) => h.includes(w)); } catch (e) { return false; }
}
function isTrusted(u) { try { return TRUSTED.includes(new URL(u).hostname.toLowerCase()); } catch (e) { return false; } }

function startServer() {
  return new Promise((resolve, reject) => {
    const root = path.resolve(SITE);
    const srv = http.createServer((req, res) => {
      if (req.method === "POST" || req.method === "OPTIONS") { res.writeHead(204); return res.end(); }   // /api/errlog: sin servidor aquí
      let p;
      try { p = decodeURIComponent((req.url || "/").split("?")[0].split("#")[0]); } catch (e) { res.writeHead(400); return res.end(); }   // URL malformada: no tumba la app
      if (p === "/" || p === "") p = "/index.html";
      let file = path.resolve(root, "." + p);
      if (file !== root && !file.startsWith(root + path.sep)) { res.writeHead(404); return res.end(); }   // con separador: «site2» no pasa por «site»
      try { if (fs.statSync(file).isDirectory()) file = path.join(file, "index.html"); } catch (e) { /* 404 abajo */ }
      fs.readFile(file, (err, data) => {
        if (err) { res.writeHead(404, { "Content-Type": "text/html; charset=utf-8" }); return res.end(fs.existsSync(path.join(root, "404.html")) ? fs.readFileSync(path.join(root, "404.html")) : ""); }
        const name = path.basename(file), ext = path.extname(file).slice(1).toLowerCase();
        const noCache = ["index.html", "sw.js", "build.json", "version.json"].includes(name);
        const h = { "Content-Type": MIME[ext] || "application/octet-stream", "Cache-Control": noCache ? "no-cache" : "max-age=31536000", "X-Content-Type-Options": "nosniff" };
        if (name === "sw.js") h["Service-Worker-Allowed"] = "/";
        res.writeHead(200, h); res.end(req.method === "HEAD" ? undefined : data);
      });
    });
    srv.on("error", reject);
    srv.listen(PORT, "127.0.0.1", () => resolve(srv));
  });
}

let win = null;
function createWindow() {
  win = new BrowserWindow({
    width: 1360, height: 820, minWidth: 360, minHeight: 560, backgroundColor: "#000000", title: "TatoCine", autoHideMenuBar: true,
    icon: path.join(__dirname, "build", "icon.ico"),
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, backgroundThrottling: true },
  });
  win.removeMenu();
  win.webContents.setUserAgent(win.webContents.getUserAgent().replace(/ Electron\/[\d.]+/, "").replace(/ TatoCine\/[\d.]+/, "") + " TatoCineDesktop/1.0");
  // Sin ventanas emergentes (anuncios); los enlaces propios (GitHub, TMDB) se abren en el navegador
  win.webContents.setWindowOpenHandler(({ url }) => { if (!isAd(url) && isTrusted(url)) shell.openExternal(url); return { action: "deny" }; });
  // La página principal nunca sale de TatoCine
  win.webContents.on("will-navigate", (e, url) => { if (!url.startsWith(ORIGIN)) { e.preventDefault(); if (isTrusted(url)) shell.openExternal(url); } });
  win.webContents.on("before-input-event", (e, input) => { if (input.type === "keyDown" && input.key === "F11") { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); } });
  win.webContents.on("render-process-gone", () => { if (win && !win.isDestroyed()) win.loadURL(ORIGIN + "/"); });
  win.loadURL(ORIGIN + "/");
}

if (!app.requestSingleInstanceLock()) { app.quit(); }
else {
  app.on("second-instance", () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(async () => {
    session.defaultSession.webRequest.onBeforeRequest({ urls: ["http://*/*", "https://*/*", "ws://*/*", "wss://*/*"] }, (d, cb) => cb({ cancel: isAd(d.url) }));
    // 14 dic 2026 (QA-6): micrófono (búsqueda por voz) y cámara (lector del QR) SOLO para la página principal de TatoCine
    // (marco principal servido desde 127.0.0.1:PORT). Los iframes de reproductores y anuncios de terceros nunca reciben "media".
    const isOwnMain = (url, isMainFrame) => { try { return isMainFrame === true && new URL(url).origin === ORIGIN; } catch (e) { return false; } };
    session.defaultSession.setPermissionRequestHandler((wc, perm, cb, details) => {
      const d = details || {};
      if (perm === "media") {
        const types = Array.isArray(d.mediaTypes) ? d.mediaTypes : [];
        return cb(isOwnMain(d.requestingUrl, d.isMainFrame) && types.every((t) => t === "audio" || t === "video"));
      }
      cb(["fullscreen", "clipboard-sanitized-write"].includes(perm));
    });
    session.defaultSession.setPermissionCheckHandler((wc, perm, requestingOrigin, details) => {
      if (perm !== "media") return true;   // el resto sigue como antes (lo filtra el handler de arriba)
      const d = details || {};
      const origin = requestingOrigin || d.securityOrigin || d.requestingUrl || "";
      try { return d.isMainFrame === true && new URL(origin).origin === ORIGIN; } catch (e) { return false; }
    });
    // 14 dic 2026 (SEC-4): si el puerto está ocupado NO se carga lo que sirva ese otro programa (tendría el mismo origen que TatoCine
    // y vería sus datos). La app es de instancia única, así que no es «otra copia»: se reintenta y, si sigue ocupado, se avisa y se sale.
    for (let tries = 0; ; tries++) {
      try { await startServer(); break; } catch (e) {
        if (tries < 3) { await new Promise((r) => setTimeout(r, 700)); continue; }
        const r = await dialog.showMessageBox({ type: "error", title: "TatoCine", buttons: ["Reintentar", "Salir"], defaultId: 0, cancelId: 1, noLink: true,
          message: "TatoCine no puede abrirse", detail: "Otro programa está usando el puerto " + PORT + " de este equipo (" + ((e && e.code) || "error") + "). Ciérralo o reinicia el equipo y vuelve a intentarlo." });
        if (r.response === 0) { tries = -1; continue; }
        app.quit(); return;
      }
    }
    createWindow();
  });
  app.on("window-all-closed", () => app.quit());
}
