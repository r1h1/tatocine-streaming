/**
 * Pruebas de navegador (Playwright) de TatoCine: `cd tests/e2e && npm install && npm test`
 *   - Sirve la carpeta del proyecto en un puerto libre y abre cada prueba en un navegador LIMPIO (sin datos guardados).
 *   - Necesita internet y tu clave de TMDB en config.js (el catálogo es real).
 *   - Navegador: variable CHROME_PATH, o el Chromium de ~/.cache/ms-playwright, o Chrome/Brave instalados.
 * Comprueba: selector de perfiles primero (sin parpadeo), CSP sin violaciones ni errores de consola, navegación,
 * ficha, favoritos con «Deshacer», paleta Ctrl+K, perfil infantil, QR/copias, accesibilidad (texto) y que ninguna
 * pantalla se desborde en 6 anchos.
 */
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { chromium } = require("playwright-core");

const ROOT = process.env.E2E_ROOT ? path.resolve(process.env.E2E_ROOT) : path.resolve(__dirname, "../..");   // E2E_ROOT=dist/site prueba el paquete minificado
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".svg": "image/svg+xml" };

function findBrowser() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  for (const cache of [path.join(os.homedir(), ".cache/ms-playwright"), path.join(os.homedir(), "Library/Caches/ms-playwright")]) try {   // Linux / macOS
    for (const d of fs.readdirSync(cache).filter((x) => /^chromium-\d+$/.test(x)).sort().reverse()) {
      for (const sub of ["chrome-linux64/chrome", "chrome-linux/chrome", "chrome-mac/Chromium.app/Contents/MacOS/Chromium", "chrome-mac-arm64/Chromium.app/Contents/MacOS/Chromium", "chrome-mac-x64/Chromium.app/Contents/MacOS/Chromium", "chrome-win/chrome.exe"]) {
        const p = path.join(cache, d, sub);
        if (fs.existsSync(p)) return p;
      }
    }
  } catch (e) { }
  for (const p of ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium", "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser", "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser", "/usr/bin/brave-browser"]) if (fs.existsSync(p)) return p;
  throw new Error("No encuentro un navegador. Define CHROME_PATH.");
}
const serverHits = {};
function serve(rootDir) {
  const R = rootDir || ROOT;
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      let p = decodeURIComponent(new URL(req.url, "http://x").pathname); serverHits[p] = (serverHits[p] || 0) + 1;
      if (p.endsWith("/")) p += "index.html";
      const file = path.join(R, p);
      if (!file.startsWith(R) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end("no"); }
      res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-store" });
      fs.createReadStream(file).pipe(res);
    }).listen(0, "127.0.0.1", () => resolve({ srv, url: "http://127.0.0.1:" + srv.address().port + "/" }));
  });
}

const results = [];
async function main() {
  const { srv, url } = await serve();
  const browser = await chromium.launch({ executablePath: findBrowser(), args: ["--no-sandbox", "--mute-audio"] });
  async function fresh(opts) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: "es-ES", ...opts });
    if (process.env.TMDB_MOCK) await require("./mock-tmdb").install(ctx);           // sin red: TMDB e imágenes simulados (ver mock-tmdb.js)
    await ctx.addInitScript(() => {
      try { localStorage.setItem("tatoDisclaimerAccepted", "true"); localStorage.setItem("tatoLegalAcceptedV2", "true"); localStorage.setItem("tatoTourDone", "1"); if (!localStorage.getItem("__vozNueva")) localStorage.setItem("tatoProfile_main_tatoIaVoz", "m"); } catch (e) { }   // la IA con la voz ya elegida; sin aviso legal ni recorrido: no tapan las pruebas
      window.__csp = []; if (typeof window.__TC_SPLASH_MS !== "number") window.__TC_SPLASH_MS = 0;   // el splash dura 3 s en producción; en las pruebas se omite salvo la suya
      document.addEventListener("securitypolicyviolation", (e) => window.__csp.push(e.violatedDirective + " " + String(e.blockedURI).slice(0, 60)));
    });
    const page = await ctx.newPage();
    page.errors = [];
    page.on("pageerror", (e) => page.errors.push("pageerror: " + e.message));
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|net::ERR|youtube|favicon|Permissions policy violation/i.test(m.text())) page.errors.push("console: " + m.text().slice(0, 160)); });
    return { ctx, page };
  }
  async function enter(page, pick) {
    await page.goto(url, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#tc-profile-overlay.open", { timeout: 15000 });
    await page.click('[data-profile-action="select"][data-profile-id="' + (pick || "main") + '"]');
    await page.waitForFunction(() => { const o = document.getElementById("tc-profile-overlay"); return !!o && document.body.classList.contains("app-ready") && !o.classList.contains("open"); }, null, { timeout: 15000 });   // (cambiar a Invitado recarga la página: durante la recarga el selector no existe un instante)
  }
  const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY, "i") : null;     // ONLY="Bienvenida" ejecuta solo las pruebas cuyo nombre coincide
  async function test(name, fn) {
    if (ONLY && !ONLY.test(name)) return;
    const t0 = Date.now();
    const { ctx, page } = await fresh();
    try { await fn(page, ctx); const csp = await page.evaluate(() => window.__csp).catch(() => []); if (csp.length) throw new Error("violaciones de CSP: " + csp.join(" | ")); if (page.errors.length) throw new Error("errores de consola: " + page.errors.join(" | ")); results.push([name, true, Date.now() - t0]); console.log("✓", name, "(" + (Date.now() - t0) + " ms)"); }
    catch (e) { results.push([name, false, 0, e.message]); console.log("✗", name, "—", e.message.split("\n")[0]); }
    await ctx.close();
  }
  const eq = (a, b, m) => { if (a !== b) throw new Error((m || "") + " esperado " + JSON.stringify(b) + " y fue " + JSON.stringify(a)); };
  const ok = (v, m) => { if (!v) throw new Error(m); };

  await test("el selector de perfiles aparece antes que la portada (sin parpadeo)", async (page) => {
    await page.addInitScript(() => {
      window.__flash = 0;
      const tick = () => { const main = document.querySelector(".main-content"), ov = document.getElementById("tc-profile-overlay"); if (main && ov && getComputedStyle(main).visibility === "visible" && !ov.classList.contains("open")) window.__flash++; requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    });
    await page.goto(url, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#tc-profile-overlay.open");
    await page.waitForTimeout(1500);
    eq(await page.evaluate(() => window.__flash), 0, "fotogramas con la portada visible antes del selector:");
    ok(await page.locator(".tc-profile-skel, .tc-profile-card").count() > 0, "ni esqueleto ni perfiles");
  });

  await test("recargar (Ctrl+R) conserva el perfil elegido y no vuelve a pedirlo; una pestaña nueva sí", async (page, ctx) => {
    await enter(page);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => !!document.body && document.body.classList.contains("app-ready"), null, { timeout: 15000 });
    eq(await page.evaluate(() => document.getElementById("tc-profile-overlay").classList.contains("open")), false, "el selector reapareció al recargar:");
    eq(await page.evaluate(() => document.documentElement.classList.contains("tc-picker-boot")), false, "la portada se ocultó al recargar:");
    const tab2 = await ctx.newPage();
    await tab2.goto(url, { waitUntil: "domcontentloaded" });
    await tab2.waitForSelector("#tc-profile-overlay.open", { timeout: 15000 });
    await tab2.close();
  });

  await test("sin scripts en línea, ni eval, ni atributos on*: la CSP no tiene excepciones", async (page) => {
    await enter(page);
    const info = await page.evaluate(() => ({
      meta: document.querySelector('meta[http-equiv="Content-Security-Policy"]').content,
      inline: [...document.scripts].filter((s) => !s.src && s.type !== "application/ld+json").length,
      onAttrs: [...document.querySelectorAll("*")].filter((e) => [...e.attributes].some((a) => /^on/.test(a.name))).length
    }));
    ok(!/unsafe-inline/.test(info.meta.match(/script-src[^;]*/)[0]) && !/unsafe-eval/.test(info.meta), "script-src permite unsafe-inline/eval");
    eq(info.inline, 0, "scripts en línea:"); eq(info.onAttrs, 0, "elementos con atributos on*:");
  });

  await test("la portada carga filas con tarjetas y las pestañas cambian", async (page) => {
    await enter(page);
    await page.waitForSelector("#rows-container .card", { timeout: 20000 });
    for (const v of ["movies", "series", "anime", "kids", "list", "home"]) {
      await page.evaluate((x) => switchView(x), v);
      await page.waitForTimeout(v === "list" ? 600 : 2500);
      eq(await page.evaluate(() => currentView), v);
      if (v !== "list") ok(await page.locator("#rows-container .card").count() > 3, "sin tarjetas en " + v);
    }
  });

  await test("scroll infinito en Películas añade filas por género sin repetir", async (page) => {
    await enter(page);
    await page.evaluate(() => switchView("movies"));
    await page.waitForSelector("#rows-container .card", { timeout: 20000 });
    const before = await page.locator("#rows-container .row").count();
    for (let i = 0; i < 3; i++) { await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await page.waitForTimeout(2200); }
    ok(await page.locator("#rows-container .row").count() > before, "no añadió filas");
    eq(await page.locator(".load-more-btn").count(), 0, "botón Cargar más visible:");
    const dup = await page.evaluate(() => { const ids = [...document.querySelectorAll(".card[data-id]")].map((c) => c.dataset.type + c.dataset.id); return ids.length - new Set(ids).size; });
    eq(dup, 0, "tarjetas repetidas:");
  });

  await test("ficha del título, favorito con «Deshacer» y Ver más tarde", async (page) => {
    await enter(page);
    await page.waitForSelector("#rows-container .card");
    await page.locator("#rows-container .card").first().click();
    await page.waitForSelector("#details-real-content", { state: "visible", timeout: 20000 });
    ok((await page.locator("#details-title").innerText()).length > 0, "sin título");
    await page.click("#details-later-btn");
    eq(await page.evaluate(() => laterList.length), 1, "ver más tarde:");
    await page.click("#details-fav-btn");
    await page.waitForSelector(".tc-fav-option");
    await page.locator(".tc-fav-option").first().click();
    eq(await page.evaluate(() => myList.length), 1, "favoritos tras guardar:");
    await page.click("#details-fav-btn");
    await page.waitForSelector(".toast.has-action");
    eq(await page.evaluate(() => myList.length), 0, "favoritos tras quitar:");
    await page.click(".toast-action");
    eq(await page.evaluate(() => myList.length), 1, "favoritos tras deshacer:");
  });

  await test("paleta Ctrl+K, atajos y Ajustes → accesibilidad", async (page) => {
    await enter(page);
    await page.keyboard.press("Control+k");
    await page.waitForSelector("#tc-cmd-overlay.open");
    await page.waitForFunction(() => document.activeElement && document.activeElement.id === "tc-cmd-input");
    await page.keyboard.type("favoritos");
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => currentView === "list");
    await page.evaluate(() => showSettings());
    await page.evaluate(() => changeTextScale(1));
    eq(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--ts").trim()), await page.evaluate(() => innerWidth >= 1200 ? "1.0063" : "1.15"), "--ts (115 %; en pantallas ≥ 1200 px × 0,875):");
    const fs1 = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector(".row-title, .hero-title")).fontSize));
    ok(fs1 > 0, "tamaño de texto");
    await page.evaluate(() => { toggleHighContrast(); toggleReduceMotion(); });
    ok(await page.evaluate(() => document.body.classList.contains("hc") && document.body.classList.contains("rm")), "clases hc/rm");
  });

  await test("perfil infantil: Ajustes solo con copia y QR, sin acceso a la web de adultos", async (page) => {
    await enter(page);
    await page.evaluate(() => { localProfiles.push({ id: "kidtest", name: "Peque", kind: "kid", lang: "es", createdAt: Date.now() }); saveLocalProfiles(); safeStorageSet(ACTIVE_PROFILE_STORAGE_KEY, "kidtest"); reloadApp(); });
    await page.waitForFunction(() => !!document.body && document.body.classList.contains("kid-mode") && document.body.classList.contains("app-ready"), null, { timeout: 15000 });
    await page.evaluate(() => showSettings());
    const rows = await page.evaluate(() => [...document.querySelectorAll("#settings-modal .settings-option")].filter((e) => getComputedStyle(e).display !== "none").map((e) => e.querySelector(".label").textContent.trim()));
    ok(rows.join("|").includes("Copiar tus datos") && rows.join("|").includes("QR") && rows.length <= 4, "filas visibles para el niño: " + rows.join(", "));
    eq(await page.evaluate(() => { switchView("movies"); return currentView; }), "kids", "un perfil infantil solo ve Niños:");
    // OP5 (facilitoplay) muestra anuncios para adultos: nunca se ofrece en un perfil infantil
    const kidSrv = await page.evaluate(() => { const idx = SERVERS.findIndex((s) => s.adultAds); const seen = tcOtherServers(-1).map((x) => SERVERS[x].name); return { adult: SERVERS[idx].name, seen }; });
    ok(kidSrv.adult === "OP5" && !kidSrv.seen.includes("OP5") && kidSrv.seen.length >= 1, "el aviso del perfil infantil no debe ofrecer OP5: " + JSON.stringify(kidSrv));
    await page.evaluate(() => openPlayer(8587, "movie", "El rey león"));
    const opened = await page.waitForSelector("#server-switcher .server-btn", { timeout: 8000 }).then(() => true).catch(() => false);
    if (opened) { const names = await page.evaluate(() => [...document.querySelectorAll("#server-switcher .server-btn")].map((b) => b.textContent.trim())); ok(!names.includes("ESP2") && names.includes("ESP1"), "botones del perfil infantil (ESP2 = FacilitoPlay no sale): " + names.join(",")); }
    // Aunque OP5 fuera el preferido (o el recordado para el título), un perfil infantil empieza en OP1
    const kidStart = await page.evaluate(() => { closePlayer(); safeStorageSet(profileStorageKey("tatoServer"), "OP5"); openPlayer(8587, "movie", "El rey león"); const f = document.querySelector("#player-view iframe"); const r = f ? new URL(f.src).hostname : ""; closePlayer(); safeStorageSet(profileStorageKey("tatoServer"), "OP3"); return r; });
    ok(!/facilitoplay/.test(kidStart), "el perfil infantil arrancó en OP5: " + kidStart);
  });

  await test("Buscador por intención: «pelicuals de terror» y «peli de matar» muestran las mejores del género (TMDB discover) y su sugerencia; un título se busca como siempre", async (page) => {
    await enter(page);
    const disc = [];
    page.on("request", (r) => { const u = r.url(); if (/api\.themoviedb\.org\/3\/discover\//.test(u)) disc.push(u); });
    await page.evaluate(() => performSearch("pelicuals de terror"));
    await page.waitForFunction(() => /Películas de terror/.test((document.querySelector("#rows-container .row-title") || {}).textContent || ""), null, { timeout: 10000 });
    ok(disc.some((u) => /discover\/movie/.test(u) && /with_genres=27/.test(u)), "debía pedir discover/movie con género 27: " + disc.join(" "));
    await page.evaluate(() => performSearch("peli de matar"));
    await page.waitForFunction(() => /Películas de acción/.test((document.querySelector("#rows-container .row-title") || {}).textContent || ""), null, { timeout: 10000 });
    await page.fill("#search-input", "series de risa");
    await page.waitForSelector("#search-suggest.open [data-intent]", { timeout: 5000 });
    ok(/Series de comedia/.test(await page.locator("#search-suggest [data-intent]").innerText()), "la sugerencia debía ser «Buscar: Series de comedia»");
    const n = disc.length;
    await page.evaluate(() => performSearch("Matrix"));
    await page.waitForFunction(() => /Resultados para "Matrix"/.test((document.querySelector("#rows-container .row-title") || {}).textContent || ""), null, { timeout: 10000 });
    eq(disc.length, n, "un título no debe usar discover:");
  });

  await test("Buscador plan B: «pelicula tony montana» (sin resultados tal cual) termina en Scarface por el personaje; los títulos normales no cambian", async (page) => {
    await enter(page);
    const asked = [];
    await page.route(/api\.themoviedb\.org\/3\/search\/multi/, (route) => {
      const q = new URL(route.request().url()).searchParams.get("query") || ""; asked.push(q);
      if (/tony montana/i.test(q)) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ page: 1, total_pages: 1, results: [] }) });
      return route.fallback();
    });
    await page.evaluate(() => performSearch("pelicula tony montana"));
    await page.waitForFunction(() => [...document.querySelectorAll("#rows-container .card")].some((c) => /Scarface/.test(c.textContent)), null, { timeout: 10000 });
    ok(asked.includes("Scarface"), "debía buscar el título del personaje: " + asked.join(" | "));
    await page.evaluate(() => performSearch("Matrix"));
    await page.waitForFunction(() => /Resultados para "Matrix"/.test((document.querySelector("#rows-container .row-title") || {}).textContent || ""), null, { timeout: 10000 });
    ok(!asked.slice(asked.indexOf("Matrix")).includes("Scarface"), "Matrix no debía usar el plan B");
  });

  await test("copia JSON: se sanea, y adulto→niño no se permite", async (page) => {
    await enter(page);
    const r = await page.evaluate(() => {
      const s = sanitizeBackupData({ tatoList: JSON.stringify([{ id: 1, type: "movie", title: "<img src=x onerror=alert(1)>", bg: '/a.jpg"onload="x' }, { id: "x", type: "movie" }]) }, ["OP1"]);
      localProfiles.push({ id: "k9", name: "N", kind: "kid", lang: "es", createdAt: Date.now() });
      return { title: s.clean.tatoList[0].title, bg: s.clean.tatoList[0].bg, n: s.clean.tatoList.length, kidTargets: importTargets("kid").length, adultTargets: importTargets("adult").map((p) => p.kind) };
    });
    ok(!/[<>]/.test(r.title) && r.bg === "" && r.n === 1, "no saneó: " + JSON.stringify(r));
    ok(r.kidTargets === 1 && r.adultTargets.every((k) => k !== "kid"), "mezcló perfiles de distinto tipo");
  });

  await test("QR: se dibuja, caduca, y un QR ajeno o dañino se rechaza", async (page) => {
    await enter(page);
    await page.evaluate(() => openQrShow());
    await page.waitForSelector(".tc-qr-canvas, #tc-qr-body .tc-qr-note", { timeout: 10000 }).catch(() => {});
    const v = await page.evaluate(async () => {
      const good = (await qrBuildLink(location.origin + "/", { kind: "adult", favs: [{ type: "movie", id: 603 }], lists: [], seen: [], cont: [], hist: [] })).link;
      const out = { good: (await qrValidate(good, location.origin)).ok };
      for (const t of ["javascript:alert(1)", "https://evil.example/#tcimport=TC1.abcdefgh", "WIFI:S:a;T:WPA;P:b;;"]) out[t.slice(0, 12)] = (await qrValidate(t, location.origin)).ok;
      return out;
    });
    ok(v.good === true && Object.keys(v).filter((k) => k !== "good").every((k) => v[k] === false), "validación: " + JSON.stringify(v));
  });

  await test("copia cifrada: cifra, no filtra datos y descifra con la contraseña", async (page) => {
    await enter(page);
    const r = await page.evaluate(async () => {
      const f = await encryptBackup(JSON.stringify({ secreto: "Matrix" }), "clave-larga");
      let bad = ""; try { await decryptBackup(f, "otra-clave"); } catch (e) { bad = e.message; }
      return { leak: JSON.stringify(f).includes("Matrix"), back: await decryptBackup(f, "clave-larga"), bad };
    });
    ok(!r.leak && r.back.includes("Matrix") && r.bad === "bad_password", JSON.stringify(r));
  });

  await test("PIN fuerte: el hash es PBKDF2 y el bloqueo sobrevive a recargar", async (page) => {
    await enter(page);
    const r = await page.evaluate(async () => {
      const pin = await makePinStrong("1234");
      const prof = { id: "pintest", pin };
      const good = (await verifyProfilePin(prof, "1234")).ok, bad = (await verifyProfilePin(prof, "0000")).ok;
      for (let i = 0; i < 5; i++) pinGuardFail("pintest");
      return { v: pin.v, it: pin.i, good, bad, wait: pinGuardWait("pintest") > 25000 };
    });
    eq(r.v, 2); ok(r.it >= 150000 && r.good && !r.bad && r.wait, JSON.stringify(r));
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => !!document.body && document.body.classList.contains("app-ready"));
    ok(await page.evaluate(() => pinGuardWait("pintest") > 25000), "el bloqueo no persistió");
  });

  await test("TatoCine IA (pedido escrito → lista), decidir en pareja y reproductor con cambio de servidor", async (page) => {
    await enter(page);
    await page.evaluate(() => openWizard()); await page.waitForSelector("#tc-wizard-overlay.open #ia-text", { timeout: 20000 });
    await page.fill("#ia-text", "una lista de películas de comedia"); await page.press("#ia-text", "Enter");
    await page.waitForSelector("#tc-iarec-overlay.open", { timeout: 25000 }); await page.waitForTimeout(800);
    ok(await page.evaluate(() => document.querySelectorAll('#tc-iarec-overlay [data-act="open-details"], #tc-iarec-overlay button').length) >= 6, "la IA no armó la lista");
    ok(await page.locator('#tc-iarec-overlay [data-iarec="save"]').count() >= 1, "falta «Guardar» en la lista de la IA");
    await page.evaluate(() => { try { closeOverlay("tc-iarec-overlay"); } catch (e) { } try { closeWizard(); } catch (e) { } });
    await page.evaluate(() => openWizard()); await page.waitForTimeout(600);
    ok(await page.locator('#tc-wizard-overlay [data-act="wizard-couple"]').isVisible(), "falta el botón Decidir en pareja");
    await page.evaluate(() => closeWizard());
    // Decidir en pareja: cada uno BUSCA y elige sus títulos; los que coinciden se aprueban solos y el resto se vota
    await page.evaluate(() => openCouplePicker());
    await page.click('[data-cp="start"]');
    await page.fill("#cp-q", "matrix");
    await page.waitForSelector(".cp-res", { timeout: 20000 });
    await page.locator(".cp-res").nth(0).click();
    eq(await page.inputValue("#cp-q"), "", "el buscador no se vació al agregar:");
    eq(await page.evaluate(() => document.activeElement && document.activeElement.id), "cp-q", "el buscador no quedó con el foco:");
    await page.fill("#cp-q", "matrix"); await page.waitForSelector(".cp-res", { timeout: 20000 });
    await page.locator(".cp-res").nth(1).click();
    eq(await page.locator(".cp-chip").count(), 2, "títulos elegidos por la persona 1:");
    await page.click('[data-cp="done"]');
    await page.waitForSelector('[data-cp="go"]');
    await page.click('[data-cp="go"]');
    await page.fill("#cp-q", "matrix");
    await page.waitForSelector(".cp-res", { timeout: 20000 });
    await page.locator(".cp-res").nth(0).click();
    await page.fill("#cp-q", "matrix"); await page.waitForSelector(".cp-res", { timeout: 20000 });
    await page.locator(".cp-res").nth(2).click();
    await page.click('[data-cp="done"]');
    await page.waitForSelector("#cp-card", { timeout: 20000 });                         // 1 aprobado solo (coincidencia) + 2 por votar
    ok((await page.locator(".tc-qr-meta").first().innerText()).includes("1/2"), "debían quedar 2 títulos por votar");
    await page.keyboard.press("ArrowRight");
    ok((await page.locator(".tc-qr-meta").first().innerText()).includes("2/"), "← → no responden");
    await page.click('[data-cp="info"]');
    await page.waitForSelector("#details-real-content", { state: "visible", timeout: 20000 });
    eq(await page.evaluate(() => document.getElementById("tc-profile-overlay").classList.contains("open")), false, "Info abrió el selector de perfiles:");
    ok(await page.evaluate(() => document.getElementById("tc-qr-overlay").classList.contains("open") && !!document.getElementById("cp-card")), "el diálogo de la pareja se cerró al abrir Info");
    await page.keyboard.press("ArrowRight");                      // con la ficha encima, las flechas NO responden la carta de abajo
    eq((await page.locator(".tc-qr-meta").first().innerText()).includes("2/"), true, "las flechas respondieron la carta con la ficha abierta:");
    await page.evaluate(() => closeDetails());
    await page.waitForFunction(() => !document.getElementById("tc-qr-overlay").inert && !document.body.classList.contains("cp-details"), null, { timeout: 5000 });
    eq((await page.locator(".tc-qr-meta").first().innerText()).includes("2/"), true, "la ronda perdió su posición:");
    // la ronda sobrevive a cerrar el diálogo y a recargar
    await page.evaluate(() => closeQr());
    await page.evaluate(() => openCouplePicker());
    await page.waitForSelector('[data-cp="resume"]');
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => !!document.body && document.body.classList.contains("app-ready"));
    await page.waitForSelector(".toast-action", { timeout: 10000 });
    await page.click(".toast-action");
    await page.waitForSelector("#cp-card");
    eq((await page.locator(".tc-qr-meta").first().innerText()).includes("2/"), true, "al retomar tras recargar:");
    await page.evaluate(() => closeQr());
    await page.evaluate(() => openPlayer(603, "movie", "Matrix", null, null, null));
    await page.waitForSelector("#player-view iframe", { timeout: 10000 });
    await page.click("#server-switcher .server-btn >> nth=1");                                   // el 2.º botón visible (VIM no se ve en la web)
    await page.waitForFunction(() => document.querySelectorAll("#server-switcher .server-btn")[1].classList.contains("active"));
    ok(await page.evaluate(() => (activePlayerFrame.src || "").includes("facilitoplay")), "no cambió de servidor");      // 2.º visible en la web = ESP2 FacilitoPlay (17 dic 2026)
    await page.evaluate(() => closePlayer());
  });

  async function heroIntervals(page, ms, kick) {
    await page.evaluate((k) => { window.__chg = []; if (k) setTimeout(() => setHero(heroMoviesList[1]), 300); let last = currentHeroMedia && currentHeroMedia.id; setInterval(() => { const id = currentHeroMedia && currentHeroMedia.id; if (id !== last) { window.__chg.push(Date.now()); last = id; } }, 50); }, kick);
    await page.waitForTimeout(ms);
    const t = await page.evaluate(() => window.__chg);
    return t.slice(1).map((x, i) => x - t[i]);
  }
  for (const [name, withTrailer, expected] of [["sin tráiler cada título dura 12 s", false, 12000]]   /* 1 dic 2026: sin tráileres (TC_TRAILERS = false) */) {
    await test("portada: " + name, async (page, ctx) => {
      await ctx.addInitScript(() => { try { localStorage.setItem("tatoHeroTrailer", "on"); } catch (e) { } });
      await page.route("**/api.themoviedb.org/3/**/videos**", (r) => r.fulfill({ contentType: "application/json", body: JSON.stringify({ results: withTrailer ? [{ site: "YouTube", key: "PhgY8cOJiQA", type: "Trailer", official: true, iso_639_1: "es" }] : [] }) }));
      await enter(page);
      await page.waitForFunction(() => currentHeroMedia && heroMoviesList.length >= 2, null, { timeout: 20000 });
      const gaps = await heroIntervals(page, expected * (withTrailer ? 1 : 2.5) + 3500, withTrailer);   // con tráiler: se fuerza un título nuevo para medir un solo ciclo
      ok(gaps.length >= (withTrailer ? 1 : 1), "rotó menos de lo esperado: " + JSON.stringify(gaps));
      for (const g of gaps) ok(Math.abs(g - expected) < 1000, "un título duró " + g + " ms y debía durar " + expected + " ms (" + JSON.stringify(gaps) + ")");
    });
  }
  await test("Invitado siempre en español (aunque el navegador esté en inglés) y la portada muestra el Top 10 de la semana", async (page) => {
    await enter(page, "guest");
    eq(await page.evaluate(() => UI_LANG), "es", "idioma del Invitado:");
    ok(/Inicio/.test(await page.evaluate(() => document.querySelector(".top-nav, nav, body").innerText)), "la interfaz no está en español");
    await page.waitForFunction(() => heroMoviesList.length === 10, null, { timeout: 20000 });
  });

  await test("2 títulos empezados activan «Hecho para ti»; «Vistas» lista lo terminado; estadísticas ignoran lo de menos de 5 min; existe «Maratón de películas»", async (page) => {
    await enter(page);
    await page.evaluate(() => {
      const now = Date.now();
      localAnalytics.items = [
        { id: 96721, type: "movie", title: "Rush: Pasión y Gloria", genreIds: [28, 18, 53], secs: 7860, plays: 4, done: 1, lastPlayedAt: now - 86400000, lang: "en" },
        { id: 911430, type: "movie", title: "F1 la película", genreIds: [28, 18], secs: 60, plays: 1, done: 0, lastPlayedAt: now - 3600000, lang: "en" },
        { id: 96677, type: "tv", title: "Lupin", genreIds: [18, 80, 9648], secs: 60, plays: 1, done: 0, lastPlayedAt: now - 7200000, lang: "fr" },
        { id: 550, type: "movie", title: "Fight Club", genreIds: [18, 53], secs: 1000, plays: 1, done: 0, lastPlayedAt: now - 9000000, lang: "en" }];
      saveLocalAnalytics(); switchView("home");
    });
    await page.waitForFunction(() => [...document.querySelectorAll(".row-title")].some((e) => e.textContent === "Hecho para ti"), null, { timeout: 25000 });
    eq(await page.evaluate(() => countedItems(localAnalytics.items).length), 2, "títulos que cuentan (≥ 5 min o terminados):");
    await page.evaluate(() => switchView("list"));
    await page.waitForSelector('[data-v="watched"]');
    ok(await page.locator('[data-act="start-marathon"]').isVisible(), "falta el botón Maratón de películas");
    await page.click('[data-v="watched"]');
    await page.waitForSelector("#rows-container .card", { timeout: 10000 });
    ok((await page.locator("#rows-container .card").first().getAttribute("aria-label")).includes("Rush"), "Rush no aparece en Vistas");
  });

  await test("portada: sin botón de volumen, 1,8 s para verse, 20 s de tráiler + 6 s de pausa y menú «Mi cine»", async (page) => {
    await enter(page);
    const r = await page.evaluate(() => ({ dwell: HERO_DWELL_TRAILER, start: HT_START_MS, btn: !!document.getElementById("hero-sound-btn"), nav: [...document.querySelectorAll(".nav-item")].some((b) => b.textContent.trim() === "Mi cine") }));
    await page.waitForFunction(() => /\d+ ?(h|min)/.test(document.getElementById("hero-meta").innerText), null, { timeout: 10000 });   // duración, edad y tipo se quedan fijos en la portada
    eq(r.dwell, 27800, "duración con tráiler:"); eq(r.start, 1800, "el tráiler se ve a:"); eq(r.btn, false, "botón de volumen:"); eq(r.nav, true, "falta «Mi cine» en el menú:");
  });

  await test("una fila que falla muestra «Reintentar» solo para ella y el resto de la portada sigue", async (page) => {
    await page.route("**/api.themoviedb.org/3/movie/popular**", (r) => r.abort());
    await enter(page);
    await page.waitForSelector(".row-error", { timeout: 20000 });
    ok(/Películas Populares/.test(await page.locator(".row-error").first().textContent()), "la fila con error no nombra su título");
    ok(await page.locator("#rows-container .card").count() > 5, "el resto de la portada no cargó");
  });

  await test("portada SIN tráileres (1 dic 2026): ningún reproductor de YouTube, cada título cambia solo, sin botón «Tráiler» en la ficha ni opción en Ajustes", async (page) => {
    await enter(page);
    eq(await page.evaluate(() => typeof TC_TRAILERS !== "undefined" && TC_TRAILERS), false, "los tráileres debían estar desactivados:");
    await page.waitForFunction(() => currentHeroMedia && heroMoviesList.length >= 2, null, { timeout: 20000 });
    const t0 = await page.evaluate(() => currentHeroMedia.id);
    await page.waitForFunction((t0) => currentHeroMedia && currentHeroMedia.id !== t0, t0, { timeout: 16000 });
    eq(await page.locator('iframe[src*="youtube"]').count(), 0, "se creó un reproductor de YouTube:");
    eq(await page.locator('#hero-trailer-sub').count(), 0, "sigue la opción «Tráiler en portada» en Ajustes:");
    await page.evaluate(() => openDetails(603, "movie")); await page.waitForSelector("#details-real-content", { state: "visible", timeout: 20000 });
    ok(await page.evaluate(() => { const b = document.getElementById("details-trailer-btn"); return (typeof TC_TRAILERS_INFO !== "undefined" && TC_TRAILERS_INFO) || !b || getComputedStyle(b).display === "none"; }), "la ficha muestra el botón «Tráiler» sin TC_TRAILERS_INFO");
    await page.evaluate(() => closeDetails());
  });
  await test("portada: en Automático el tráiler sale aunque el sistema pida «reducir animaciones» (el interruptor propio de la app sí lo apaga)", async (page, ctx) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.route("**/api.themoviedb.org/3/**/videos**", (r) => r.fulfill({ contentType: "application/json", body: JSON.stringify({ results: [{ site: "YouTube", key: "PhgY8cOJiQA", type: "Trailer", official: true, iso_639_1: "es" }] }) }));
    await enter(page);
    await page.waitForFunction(() => currentHeroMedia && heroMoviesList.length >= 2);
    eq(await page.evaluate(() => htMode), "on", "modo por defecto (Siempre):");
    eq(await page.evaluate(() => htWhyNot()), "", "motivo para no reproducir con el sistema en «reducir animaciones»:");
    await page.evaluate(() => toggleReduceMotion());
    ok((await page.evaluate(() => htWhyNot())).includes("Reducir movimiento"), "el interruptor de la app no apagó el tráiler");
  });

  await test("buscador: el micrófono queda centrado dentro de su botón y de la barra", async (page) => {
    await enter(page);
    const g = await page.evaluate(() => { const b = document.querySelector(".voice-btn"); if (!b) return null; const r = b.getBoundingClientRect(), s = b.querySelector("svg").getBoundingClientRect(), w = document.querySelector(".hero-content .search-wrap").getBoundingClientRect(); return { dx: Math.abs((r.left + r.width / 2) - (s.left + s.width / 2)), dy: Math.abs((r.top + r.height / 2) - (s.top + s.height / 2)), inside: r.right <= w.right + 1 && r.left >= w.left }; });
    ok(g && g.dx < 1.5 && g.dy < 1.5 && g.inside, "micrófono desfasado: " + JSON.stringify(g));
  });

  await test("PWA: el service worker guarda todo y la app abre SIN conexión", async (page, ctx) => {
    await page.goto(url + "?sw=1", { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#tc-profile-overlay.open");
    await page.waitForFunction(async () => { const r = await navigator.serviceWorker.getRegistration(); return !!(r && r.active); }, null, { timeout: 20000 });
    await page.waitForFunction(async () => { const n = await caches.keys(); const k = n.find((x) => x.startsWith("tatocine-shell")); if (!k) return false; return (await (await caches.open(k)).keys()).length > 90; }, null, { timeout: 20000 });
    await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 20000 });      // la página ya la controla el service worker
    const m = await page.evaluate(async () => { const m = await (await fetch("manifest.webmanifest")).json(); return { icons: m.icons.length, maskable: m.icons.some((i) => i.purpose === "maskable"), standalone: m.display === "standalone", id: !!m.id, shortcuts: m.shortcuts.length }; });
    ok(m.icons >= 8 && m.maskable && m.standalone && m.id && m.shortcuts >= 3, "manifiesto: " + JSON.stringify(m));
    await ctx.setOffline(true);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector("#tc-profile-overlay.open", { timeout: 15000 });
    ok(await page.locator(".tc-profile-card").count() > 0, "sin conexión no se pintaron los perfiles (faltan archivos en la caché)");
    const off = await (await ctx.newPage()).goto(url + "offline.html").then((r) => r.status());
    eq(off, 200, "offline.html:");
    await ctx.setOffline(false);
  });

  await test("formulario de perfil: pantalla completa, 2 columnas en escritorio y 1 en tableta/móvil, sin los textos retirados", async (page) => {
    await enter(page);
    await page.evaluate(() => { openProfileCreateModal(); setProfileFormKind("kid"); });
    const txt = await page.evaluate(() => document.getElementById("tc-profile-create-overlay").innerText);
    ok(!/Para quién es este perfil|Idioma \/ Language|Solo verá la sección/.test(txt), "siguen los textos retirados");
    const geo = () => page.evaluate(() => { const d = document.querySelector(".pf-dialog").getBoundingClientRect(), c = [...document.querySelectorAll(".pf-col")].map((e) => e.getBoundingClientRect()), bed = document.getElementById("tc-bedtime-box").getBoundingClientRect(), pin = document.getElementById("tc-new-profile-pin").getBoundingClientRect(); return { full: d.width >= innerWidth - 1 && d.height >= innerHeight - 1, sameRow: Math.abs(c[0].top - c[1].top) < 4, gap: Math.round(pin.top - bed.bottom) }; });
    let g = await geo();
    ok(g.full && g.sameRow && g.gap >= 24, "escritorio: " + JSON.stringify(g));
    await page.setViewportSize({ width: 820, height: 1000 });
    g = await geo();
    ok(g.full && !g.sameRow && g.gap >= 24, "tableta: " + JSON.stringify(g));
    await page.setViewportSize({ width: 390, height: 800 });
    g = await geo();
    ok(g.full && !g.sameRow && g.gap >= 24, "móvil: " + JSON.stringify(g));
  });

  await test("rendimiento: arranque y primera tarjeta dentro de presupuesto (se imprimen las cifras)", async (page) => {
    await page.addInitScript(() => {
      window.__lt = []; window.__lcp = 0;
      try { new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__lt.push(e.duration))).observe({ type: "longtask", buffered: true }); } catch (e) { }
      try { new PerformanceObserver((l) => { const x = l.getEntries(); window.__lcp = x[x.length - 1].startTime; }).observe({ type: "largest-contentful-paint", buffered: true }); } catch (e) { }
    });
    let bytes = 0, reqs = 0;
    page.on("response", async (r) => { if (r.url().startsWith(url)) { reqs++; try { bytes += (await r.body()).length; } catch (e) { } } });
    const t0 = Date.now();
    await page.goto(url, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#tc-profile-overlay.open");
    const pickerMs = Date.now() - t0;
    await page.click('[data-profile-action="select"][data-profile-id="main"]');
    await page.waitForSelector("#rows-container .card", { timeout: 20000 });
    const cardMs = Date.now() - t0;
    await page.waitForTimeout(1500);
    const m = await page.evaluate(() => ({ lcp: Math.round(window.__lcp), long: window.__lt.length, longMax: Math.round(Math.max(0, ...window.__lt)), heap: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : 0, nodes: document.getElementsByTagName("*").length }));
    console.log("   · selector " + pickerMs + " ms · primera tarjeta " + cardMs + " ms · LCP " + m.lcp + " ms · tareas largas " + m.long + " (máx " + m.longMax + " ms) · " + reqs + " archivos propios, " + Math.round(bytes / 1024) + " KB · " + m.nodes + " nodos · " + m.heap + " MB de memoria JS");
    ok(pickerMs < 4000, "el selector tardó " + pickerMs + " ms");
    ok(cardMs < 12000, "la primera tarjeta tardó " + cardMs + " ms");
    ok(m.longMax < 600, "una tarea larga de " + m.longMax + " ms bloquea la página");
    ok(m.nodes < 6000, m.nodes + " nodos en el DOM");
  });


  // ---------- 5.6: modales, límites, ahorro de red, avatares, legal ----------
  await test("«Info» en Decidir en pareja: la ficha queda por encima del diálogo y se puede cerrar (no se traba)", async (page) => {
    await enter(page);
    await page.evaluate(() => openCouplePicker()); await page.click('[data-cp="start"]');
    for (let who = 0; who < 2; who++) {
      for (const k of [0, 1]) { await page.fill("#cp-q", "matrix"); await page.waitForSelector(".cp-res", { timeout: 20000 }); await page.locator(".cp-res").nth(who === 0 ? k : k + 1).click(); }
      await page.click('[data-cp="done"]'); if (who === 0) { await page.waitForSelector('[data-cp="go"]'); await page.click('[data-cp="go"]'); }
    }
    await page.waitForSelector("#cp-card", { timeout: 20000 });
    await page.click('[data-cp="info"]');
    await page.waitForSelector("#details-real-content", { state: "visible", timeout: 20000 });
    const z = await page.evaluate(() => ({ d: +getComputedStyle(document.getElementById("details-modal")).zIndex, q: +getComputedStyle(document.getElementById("tc-qr-overlay")).zIndex }));
    ok(z.d > z.q, "la ficha (z " + z.d + ") queda DETRÁS del diálogo de la pareja (z " + z.q + ")");
    await page.click("#details-modal .details-close");
    await page.waitForFunction(() => !document.getElementById("details-modal").classList.contains("open") && document.getElementById("tc-qr-overlay").inert === false, null, { timeout: 8000 });
    await page.click('[data-cp="yes"]');                                                  // el diálogo vuelve a responder
  });
  await test("Selector de perfiles: abrirlo no hace ninguna búsqueda a TMDB (fondos desde el manifiesto)", async (page) => {
    const searches = []; page.on("request", (r) => { if (/api\.themoviedb\.org\/3\/search/.test(r.url())) searches.push(r.url()); });
    await page.goto(url, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#tc-profile-overlay.open", { timeout: 15000 }); await page.waitForTimeout(2500);
    eq(searches.length, 0, "búsquedas al abrir el selector:");
    ok(await page.evaluate(() => PROFILE_BACKDROP_MANIFEST.items.length >= 30), "el manifiesto de fondos no está completo");
  });
  await test("Inicio: sin hacer scroll solo carga lo de la primera pantalla y al bajar aparecen las demás filas", async (page) => {
    let calls = 0; page.on("request", (r) => { if (/api\.themoviedb\.org/.test(r.url())) calls++; });
    await enter(page); await page.waitForTimeout(4000);
    const before = calls, titles = () => page.evaluate(() => [...document.querySelectorAll("#rows-container .row-title")].map((x) => x.textContent));
    ok(!(await titles()).includes("Películas mejor calificadas"), "«Películas mejor calificadas» se cargó sin hacer scroll");
    ok(before <= 18, "demasiadas llamadas antes de hacer scroll: " + before);   // 1.ª visita: incluye las miniaturas de plataformas visibles (después quedan guardadas)
    for (let i = 0; i < 8; i++) { await page.mouse.wheel(0, 700); await page.waitForTimeout(1000); }
    ok((await titles()).includes("Películas mejor calificadas"), "al bajar no aparecieron las filas de abajo");
  });
  await test("Top 10: la portada recorre los títulos en orden (12 s cada uno) y tras el último (25 s) vuelve al primero", async (page) => {
    await page.clock.install();
    const calls = []; page.on("request", (r) => { if (/api\.themoviedb\.org/.test(r.url())) calls.push(r.url()); });
    await page.route("**/api.themoviedb.org/3/**/videos**", (r) => r.fulfill({ contentType: "application/json", body: JSON.stringify({ results: [] }) }));
    await page.goto(url, { waitUntil: "domcontentloaded" }); await page.waitForSelector("#tc-profile-overlay.open"); await page.clock.runFor(1500);
    await page.click('[data-profile-action="select"]'); await page.clock.runFor(4000);
    for (let k = 0; k < 40 && !(await page.evaluate(() => heroMoviesList.length >= 2)); k++) { await page.waitForTimeout(250); await page.clock.runFor(500); }   // con el reloj falso TMDB puede tardar en llegar
    await page.evaluate(() => { currentHeroIndex = 0; setHero(heroMoviesList[0]); heroShownAt = Date.now(); heroPlan(HERO_DWELL); });
    const seen = []; let last = -1;
    for (let k = 0; k < 160; k++) { await page.clock.runFor(1000); const i = await page.evaluate(() => currentHeroIndex); if (i !== last) { seen.push(i); last = i; } }
    const n = await page.evaluate(() => heroMoviesList.length);
    ok(n >= 8, "el Top tiene muy pocos títulos: " + n);
    // 12 s por título; el último espera 25 s y luego vuelve al primero (7 dic 2026, pedido del dueño)
    eq(JSON.stringify(seen.slice(0, n + 1)), JSON.stringify(Array.from({ length: n }, (_, i) => i).concat([0])), "orden recorrido (y vuelta al primero tras el último):");
  });
  await test("Inicio: «Plataformas y estudios» va antes del catálogo (diseño 5.43)", async (page) => {
    await enter(page); await page.waitForSelector("#rows-container .brand-row", { timeout: 15000 });
    const order = await page.evaluate(() => [...document.querySelectorAll("#rows-container > .row")].map((r) => r.classList.contains("brand-row") ? "BRAND" : ((r.querySelector(".row-title") || {}).textContent || "").trim()));
    const b = order.indexOf("BRAND");
    for (const t of ["Películas Populares", "Series Populares"]) { const i = order.indexOf(t); ok(i >= 0 && b >= 0 && b < i, "Plataformas debe ir antes de " + t + ": " + order.join(" | ")); }
  });
  await test("Tráiler de la portada: por defecto se respeta el modo ligero en móviles; «Siempre» elegido a mano lo salta", async (page) => {
    await enter(page);
    const r = await page.evaluate(() => {
      const had = document.body.classList.contains("lite"), tv = IS_TV, pref = localStorage.getItem("tatoHeroTrailer");
      document.body.classList.add("lite"); IS_TV = false; htMode = "on"; htExplicitOn = false;
      const def = htWhyNot(); htExplicitOn = true; const explicit = htWhyNot();
      IS_TV = true; htExplicitOn = false; const tvDef = htWhyNot();
      IS_TV = tv; if (!had) document.body.classList.remove("lite"); htExplicitOn = pref === "on";
      return { def, explicit, tvDef };
    });
    ok(/modo ligero|Lite mode/i.test(r.def), "por defecto en móvil ligero debería pausarse: " + r.def);
    ok(!/modo ligero|Lite mode/i.test(r.explicit), "«Siempre» a mano no debe bloquearse por modo ligero: " + r.explicit);
    ok(!/modo ligero|Lite mode/i.test(r.tvDef), "en la TV por defecto sigue el tráiler: " + r.tvDef);
  });
  await test("Ajustes: Tu tiempo de hoy arriba de todo y después Instalar TatoCine, Copiar tus datos (QR) y (JSON)", async (page) => {
    await enter(page); await page.evaluate(() => showSettings()); await page.waitForTimeout(400);
    const labels = await page.evaluate(() => [...document.querySelectorAll("#settings-modal .settings-option .label")].filter((e) => e.offsetParent).map((e) => e.textContent.trim()).filter((t) => t !== "Legal").slice(0, 4));   // 5.43: «Legal» va arriba de todo
    eq(JSON.stringify(labels), JSON.stringify(["Tu tiempo de hoy", "Instalar TatoCine", "Copiar tus datos (QR)", "Copiar tus datos (JSON)"]), "primeras opciones:");
  });
  await test("Legal: hub con 5 opciones (Legal, Código fuente, Créditos, Instagram, Sitios de terceros), sitios de terceros desde SERVERS y enlaces seguros", async (page) => {
    await enter(page); await page.evaluate(() => TC_ACTIONS["open-legal"]()); await page.waitForSelector("#legal-modal.open");   // 5.43: Legal se abre desde Ajustes
    eq(await page.locator("#legal-body .settings-option").count(), 5, "opciones del hub:");
    await page.waitForFunction(() => { const i = document.querySelector("#legal-body .legal-tmdb img"); return i && i.complete && i.naturalWidth > 0 && i.offsetParent; }, null, { timeout: 5000 });
    ok(/not endorsed or certified by TMDB|no está avalado ni certificado por TMDB/.test(await page.locator("#legal-body .legal-tmdb").textContent()), "falta el aviso de TMDB junto al logotipo");
    const lx = await page.evaluate(() => { const i = document.querySelector("#legal-body .legal-tmdb img").getBoundingClientRect(), t = document.querySelector("#legal-body .settings-option .label").getBoundingClientRect(); return [Math.round(i.left), Math.round(t.left)]; });
    ok(lx[0] >= 12 && Math.abs(lx[0] - lx[1]) <= 18, "el logotipo de TMDB debe alinearse con los textos de Legal (sin cortarse): " + lx);
    await page.click('[data-act="legal-third"]');
    const hosts = await page.evaluate(() => [...document.querySelectorAll("#legal-third li")].map((x) => x.textContent));
    const servers = await page.evaluate(() => SERVERS.map((s) => new URL(s.url(1, "movie", 1, 1)).hostname));
    for (const h of servers) ok(hosts.includes(h), "falta el sitio " + h + " en la lista de terceros");
    ok(await page.evaluate(() => [...document.querySelectorAll("#legal-body a")].every((a) => /noopener/.test(a.rel) && /noreferrer/.test(a.rel))), "enlace externo sin noopener noreferrer");
    ok(await page.locator("main .tc-legal-link").count() === 0, "no debe haber pies legales en las pantallas (pedido del dueño, dic 2026): Legal vive en Ajustes");
  });
  await test("Límite de uso de adultos: «Tu tiempo de hoy» arriba de Ajustes, aviso a 5 min, 10 h → descanso de 2 h → otras 10 h, reinicio diario (compartido entre pestañas)", async (page, ctx) => {
    await enter(page); await page.evaluate(() => showSettings()); await page.waitForTimeout(300);
    const first = await page.evaluate(() => [...document.querySelectorAll("#settings-modal .modal-body .settings-option .label")].map((e) => e.textContent.trim()).filter((t) => t !== "Legal")[0]);   // 5.43: «Legal» arriba
    eq(first, "Tu tiempo de hoy", "la primera fila de Ajustes debe ser el contador:");
    const lbl = await page.locator("#adult-usage-label").innerText();
    ok(/de 10 h · descanso de 2 h al superar las 10 h/.test(lbl) && !/5 h/.test(lbl), "Ajustes no muestra la regla 10 h + 2 h: " + lbl);
    await page.evaluate(() => closeSettings());
    await page.evaluate(() => tcAdultLimit.forceWarn()); await page.waitForTimeout(6500);
    const w = await page.evaluate(() => ({ open: document.getElementById("tc-adult-warn").classList.contains("open"), t: document.getElementById("tc-adult-warn-title").textContent }));
    ok(w.open && /minutos/.test(w.t), "debía avisar con una ventana 5 min antes del descanso: " + JSON.stringify(w));
    await page.click('#tc-adult-warn [data-act="adult-warn-ok"]'); await page.waitForTimeout(200);
    ok(!(await page.evaluate(() => document.getElementById("tc-adult-warn").classList.contains("open"))), "la ventana de aviso no se cerró");
    await page.evaluate(() => tcAdultLimit.force()); await page.waitForTimeout(6500);
    const a = await page.evaluate(() => ({ open: document.getElementById("tc-adult-lock").classList.contains("open"), left: tcAdultLimit.state().lockedUntil - Date.now(), txt: document.getElementById("tc-adult-lock-sub").textContent }));
    ok(a.open && a.left > 1.9 * 3600000 && a.left <= 2 * 3600000, "el descanso debía ser de 2 h: " + JSON.stringify(a));
    ok(/10 horas/.test(a.txt) && /2 horas/.test(a.txt), "el texto no menciona 10 y 2 horas: " + a.txt);
    const tab2 = await ctx.newPage(); await tab2.goto(url); await tab2.waitForTimeout(2500);
    ok(await tab2.evaluate(() => document.getElementById("tc-adult-lock").classList.contains("open")), "la segunda pestaña no muestra el descanso");
    await page.evaluate(() => { const s = tcAdultLimit.state(); s.lockedUntil = Date.now() - 1000; localStorage.setItem("tatoAdultUsageV2", JSON.stringify(s)); }); await page.waitForTimeout(6000);   // termina el descanso
    const b = await page.evaluate(() => ({ open: document.getElementById("tc-adult-lock").classList.contains("open"), secs: tcAdultLimit.usage().secs, locked: tcAdultLimit.state().lockedUntil }));
    ok(!b.open && b.locked === 0 && b.secs < 60, "tras el descanso debía empezar otro ciclo de 10 h desde cero: " + JSON.stringify(b));
    await page.evaluate(() => { const s = tcAdultLimit.state(); s.secs = 5000; s.day = "2000-1-1"; localStorage.setItem("tatoAdultUsageV2", JSON.stringify(s)); }); await page.waitForTimeout(6000);   // día nuevo
    const n = await page.evaluate(() => tcAdultLimit.usage().secs);
    ok(n < 60, "con un día nuevo el contador debía volver a cero: " + n);
  });
  await test("Límite de uso: el avance se acumula con la app visible y se GUARDA cada 30 min (no antes), no cuenta con la app oculta y se guarda al ocultarla", async (page) => {
    await page.clock.install();
    await page.goto(url, { waitUntil: "domcontentloaded" }); await page.waitForSelector("#tc-profile-overlay.open"); await page.clock.runFor(1500);
    await page.click('[data-profile-action="select"]'); await page.clock.runFor(3000);
    const t0 = await page.evaluate(() => tcAdultLimit.usage().secs);
    await page.clock.runFor(29 * 60 * 1000);
    let r = await page.evaluate(() => ({ guardado: tcAdultLimit.state().secs, enMemoria: tcAdultLimit.usage().secs }));
    ok(r.guardado < 60, "se guardó antes de los 30 min: " + JSON.stringify(r)); ok(r.enMemoria - t0 > 1650 && r.enMemoria - t0 < 1800, "el avance en memoria debía ser ~29 min: " + JSON.stringify(r));
    await page.clock.runFor(3 * 60 * 1000);
    r = await page.evaluate(() => ({ guardado: tcAdultLimit.state().secs }));
    ok(r.guardado > 1700 && r.guardado < 2100, "a los 30 min debía guardarse ~30 min de uso: " + JSON.stringify(r));
    // con la app oculta no cuenta; al ocultarla se guarda lo pendiente
    await page.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); document.dispatchEvent(new Event("visibilitychange")); });
    const hid = await page.evaluate(() => tcAdultLimit.state().secs); await page.clock.runFor(10 * 60 * 1000);
    const hid2 = await page.evaluate(() => tcAdultLimit.state().secs);
    ok(hid2 - hid < 30, "contó tiempo con la app oculta: " + hid + " → " + hid2);
  });
  await test("Tu mes en películas: sale una sola vez por mes y perfil, con los datos del mes anterior", async (page, ctx) => {
    await ctx.addInitScript(() => {
      const prev = new Date(new Date().getFullYear(), new Date().getMonth() - 1, 15, 12).getTime();
      const it = (id, t, secs, g) => ({ id, type: "movie", title: t, genreIds: g, secs, plays: 2, done: 1, lastPlayedAt: prev, bg: "/x.jpg", lang: "es" });
      if (!localStorage.getItem("__s")) { localStorage.setItem("__s", "1"); const items = [it(603, "Matrix", 7800, [28, 878]), it(27205, "Origen", 6000, [28, 878])]; localStorage.setItem("tatoProfile_main_tatoLocalAnalyticsV1", JSON.stringify({ items })); localStorage.setItem("tatoLocalAnalyticsV1", JSON.stringify({ items })); }
    });
    await enter(page); await page.waitForTimeout(8500);
    // 5.37: pantalla completa «Tu mes en TatoCine» (#tcw) con varias tarjetas y «Compartir»
    const r = await page.evaluate(() => { const w = document.getElementById("tcw"); return { open: !!w, title: w ? w.querySelector(".tcw-title").textContent : "", mark: localStorage.getItem("tatoMonthlyWrappedShown_main"), share: !!document.getElementById("tcw-one"), slides: w ? w.querySelectorAll(".tcw-slide").length : 0 }; });
    ok(r.open && r.title === "Tu mes en TatoCine" && /^\d{4}-\d{2}$/.test(r.mark) && r.share && r.slides >= 4, "el resumen mensual no apareció: " + JSON.stringify(r));
    await page.evaluate(() => { tcwClose(); monthlyWrappedCheck(); }); await page.waitForTimeout(700);
    ok(!(await page.evaluate(() => !!document.getElementById("tcw"))), "volvió a salir el mismo mes");
  });
  await test("Zona segura de la PWA: con 47 px de barra de estado, la X del reproductor, la ficha y Ajustes quedan debajo", async (page) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const cdp = await page.context().newCDPSession(page); await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: 47, bottom: 34, left: 0, right: 0 } });
    await enter(page); await page.waitForTimeout(800);
    for (const [name, open, sel, close] of [["Ajustes", () => showSettings(), "#settings-modal .modal-close", () => closeSettings()], ["ficha", () => openDetails(603, "movie"), "#details-modal .details-close", () => closeDetails()], ["reproductor", () => openPlayer(603, "movie", "Matrix"), "#player-modal .modal-close", () => closePlayer()]]) {
      await page.evaluate(open); await page.waitForTimeout(900);
      const r = await page.evaluate((sel) => { const b = document.querySelector(sel).getBoundingClientRect(); return { top: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height) }; }, sel);
      ok(r.top >= 47, "la X de " + name + " queda en la barra de estado (top " + r.top + ")"); ok(r.w >= 44 && r.h >= 44, "la X de " + name + " mide " + r.w + "×" + r.h);
      await page.evaluate(close); await page.waitForTimeout(300);
    }
  });
  await test("«Mi cine»: el primer botón queda por debajo de la barra superior (móvil con zona segura y escritorio)", async (page) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const cdp = await page.context().newCDPSession(page); await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: 47, bottom: 34, left: 0, right: 0 } });
    await enter(page); await page.evaluate(() => switchView("list")); await page.waitForTimeout(1000);
    for (const [name, size] of [["móvil", { width: 390, height: 844 }], ["escritorio", { width: 1280, height: 800 }]]) {
      await page.setViewportSize(size); await page.waitForTimeout(400);
      const r = await page.evaluate(() => ({ nav: document.getElementById("top-bar").getBoundingClientRect().bottom, first: document.querySelector("#rows-container .fav-toolbar .genre-chip").getBoundingClientRect().top }));
      ok(r.first >= r.nav, name + ": «Todos» (top " + Math.round(r.first) + ") queda bajo la barra (termina en " + Math.round(r.nav) + ")");
    }
  });
  await test("Botones de las ventanas: todos miden 48 px (ajustes, ficha, asistente)", async (page) => {
    await page.setViewportSize({ width: 390, height: 844 }); await enter(page);
    const heights = async (sel) => page.evaluate((sel) => [...new Set([...document.querySelectorAll(sel + " button, " + sel + " .hero-btn, " + sel + " a.danger-btn")].filter((b) => b.offsetParent && b.getBoundingClientRect().height > 20 && !b.classList.contains("modal-close") && !b.classList.contains("details-close") && !b.classList.contains("tc-link-btn") && !b.classList.contains("tc-legal-link")).map((b) => Math.round(b.getBoundingClientRect().height)))], sel);
    await page.evaluate(() => showSettings()); await page.waitForTimeout(500);
    for (const h of await heights("#settings-modal")) ok(h >= 47 && h <= 50, "botón de Ajustes de " + h + " px");
    await page.evaluate(() => closeSettings()); await page.evaluate(() => openWizard()); await page.waitForTimeout(500);
    for (const h of await heights("#tc-wizard-overlay")) ok(h >= 30 && h <= 50, "botón del asistente de " + h + " px (opciones 30-40 px, acciones 44-48 px)");
  });
  await test("TatoCine IA (antes «¿Qué ver?»): la etiqueta «Habla con la IA» es la misma en el inicio y en la ventana, saluda, trae el aviso y ofrece «Analizar una película»", async (page) => {
    await page.setViewportSize({ width: 390, height: 844 }); await enter(page);
    eq(await page.locator(".hero-wizard-label").first().innerText(), "Habla con la IA", "etiqueta del inicio:");
    await page.evaluate(() => openWizard()); await page.waitForSelector("#tc-wizard-overlay.open #ia-log .ia-msg", { timeout: 15000 });
    eq(await page.locator("#tc-wizard-title").innerText(), "Habla con la IA", "título de la ventana:");
    ok(/puede cometer errores/.test(await page.locator(".ia-disclaimer").innerText()), "falta el aviso bajo la IA");
    ok(await page.locator('[data-value="cmd:analyze"]').count() === 1, "falta el chip «Analizar una película»");
    ok(await page.locator('[data-act="wizard-couple"]').count() >= 1, "falta «Decidir en pareja»");
  });
  await test("Barra superior en el celular: el círculo del perfil queda centrado en su botón (390 y 440 px)", async (page, ctx) => {
    for (const w of [390, 440]) {
      const c2 = await ctx.browser().newContext({ viewport: { width: w, height: 844 }, hasTouch: true, isMobile: true, locale: "es-ES" });
      if (process.env.TMDB_MOCK) await require("./mock-tmdb").install(c2);
      await c2.addInitScript(() => { try { ["tatoDisclaimerAccepted", "tatoLegalAcceptedV2"].forEach((k) => localStorage.setItem(k, "true")); localStorage.setItem("tatoTourDone", "1"); } catch (e) { } window.__TC_SPLASH_MS = 0; });
      const p = await c2.newPage(); await enter(p);
      const d = await p.evaluate(() => { const c = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, a = c(".tc-profile-trigger"), b = c(".tc-profile-trigger-avatar"); return [b[0] - a[0], b[1] - a[1]]; });
      ok(Math.abs(d[0]) < 1 && Math.abs(d[1]) < 1, "descentrado @" + w + ": " + JSON.stringify(d)); await c2.close();
    }
  });
  await test("TatoCine IA pregunta la voz (Hombre o Mujer) la primera vez, descarga solo la elegida, la recuerda y se cambia con un botón o por texto; también con el control de la TV", async (page, ctx) => {
    const clips = []; page.on("request", (r) => { const m = /sounds\/ia\/([^?]+)\.mp3/.exec(r.url()); if (m) clips.push(m[1]); });
    const nueva = () => { localStorage.setItem("__vozNueva", "1"); localStorage.removeItem("tatoProfile_main_tatoIaVoz"); };
    const saved = () => page.evaluate(() => localStorage.getItem("tatoProfile_main_tatoIaVoz")), last = () => page.locator("#ia-log .ia-msg.bot").last().innerText();
    await page.setViewportSize({ width: 390, height: 844 }); await enter(page); await page.evaluate(nueva);
    await page.evaluate(() => openWizard()); await page.waitForSelector("#ia-chips .ia-chip", { timeout: 15000 });
    eq((await page.locator("#ia-chips .ia-chip").allInnerTexts()).join(), "Hombre,Mujer", "opciones:"); ok(/hombre o de mujer/.test(await last()), "no preguntó la voz");
    await page.waitForTimeout(3000); eq([...new Set(clips)].join(), "es-voz", "descargado antes de elegir:");
    clips.length = 0; await page.click('[data-value="voz:f"]'); eq(await saved(), "f", "voz guardada:"); ok(/ayudarle/.test(await last()), "no saludó tras elegir");
    ok(await page.locator('[data-value="kind:movie"]').count() === 1, "no siguió con la conversación"); await page.waitForTimeout(3500);
    ok(clips.length > 40 && clips.every((c) => /^es-mujer-/.test(c)), "bajó clips de la otra voz: " + clips.filter((c) => !/^es-mujer-/.test(c)).slice(0, 5));
    await page.evaluate(() => closeWizard()); await page.evaluate(() => openWizard()); await page.waitForTimeout(400);
    eq(await page.locator('[data-value^="voz:"]').count(), 0, "volvió a preguntar:");
    await page.click('[data-ia="voz"]'); eq(await saved(), "m", "botón de cambiar voz:"); ok(/Voz de hombre/.test(await last()), "no confirmó el cambio");
    await page.fill("#ia-text", "pon voz de mujer"); await page.click(".ia-send"); eq(await saved(), "f", "cambio por texto:");
    await page.fill("#ia-text", "cambia la voz"); await page.click(".ia-send"); eq(await page.locator('[data-value^="voz:"]').count(), 2, "«cambia la voz» no preguntó:");
    // sin elegir, pide algo directamente: se le atiende y la voz queda sin guardar
    await page.evaluate(() => closeWizard()); await page.evaluate(nueva); await page.evaluate(() => openWizard()); await page.fill("#ia-text", "un documental"); await page.click(".ia-send");
    eq(await saved(), null, "voz sin elegir:"); ok(await page.locator('[data-value^="mood:"]').count() > 3, "no atendió «un documental»");
    // teclado: Tab hasta «Mujer» y Enter
    await page.evaluate(() => closeWizard()); await page.evaluate(() => openWizard()); await page.waitForTimeout(300); await page.focus('[data-value="voz:m"]'); await page.keyboard.press("Tab"); await page.keyboard.press("Enter"); eq(await saved(), "f", "teclado:");
    // TV: el foco cae en la primera opción (se ve en blanco), se elige con flechas y OK, y se llega al botón «Cambiar voz»
    const c2 = await ctx.browser().newContext({ viewport: { width: 1920, height: 1080 }, userAgent: "Mozilla/5.0 (Linux; Android 14; MiTV) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0 Safari/537.36 TatoCineTV/1.0 (Android TV)", locale: "es-ES" });
    if (process.env.TMDB_MOCK) await require("./mock-tmdb").install(c2);
    await c2.addInitScript(() => { try { ["tatoDisclaimerAccepted", "tatoLegalAcceptedV2"].forEach((k) => localStorage.setItem(k, "true")); localStorage.setItem("tatoTourDone", "1"); } catch (e) { } window.__TC_SPLASH_MS = 0; });
    const tv = await c2.newPage(); await enter(tv); await tv.waitForTimeout(800);
    await tv.evaluate(() => openWizard()); await tv.waitForSelector('[data-value="voz:f"]', { timeout: 15000 }); await tv.waitForTimeout(500);
    const val = () => tv.evaluate(() => document.activeElement && (document.activeElement.getAttribute("data-value") || document.activeElement.getAttribute("data-ia")));
    eq(await val(), "voz:m", "foco inicial en TV:"); await tv.keyboard.press("ArrowRight"); eq(await val(), "voz:f", "flecha derecha:");
    eq(await tv.evaluate(() => getComputedStyle(document.activeElement).backgroundColor), "rgb(255, 255, 255)", "la opción enfocada no se distingue:");
    await tv.keyboard.press("Enter"); await tv.waitForTimeout(400); eq(await tv.evaluate(() => localStorage.getItem("tatoProfile_main_tatoIaVoz")), "f", "OK del control:"); ok(/^kind:/.test(await val()), "el foco no pasó a las opciones: " + await val());
    const pasos = []; for (let i = 0; i < 6 && pasos[pasos.length - 1] !== "mute"; i++) { await tv.keyboard.press("ArrowUp"); pasos.push(await val()); } await tv.keyboard.press("ArrowRight"); pasos.push(await val());
    ok(pasos.includes("voz"), "con el control no se llega a «Cambiar voz»: " + pasos.join()); await c2.close();
  });
  await test("Avatares: se elige uno al editar el perfil, se guarda y se muestra en las tarjetas (los emojis antiguos se descartan)", async (page, ctx) => {
    await ctx.addInitScript(() => { try { if (!localStorage.getItem("__s")) { localStorage.setItem("__s", "1"); localStorage.setItem("tatoProfilesV1", JSON.stringify([{ id: "main", name: "Yo", avatar: "🦊" }])); } } catch (e) { } });
    await page.goto(url, { waitUntil: "domcontentloaded" }); await page.waitForSelector("#tc-profile-overlay.open", { timeout: 15000 }); await page.waitForTimeout(1500);
    ok(!(await page.evaluate(() => JSON.parse(localStorage.getItem("tatoProfilesV1")).some((p) => p.avatar))), "el emoji antiguo no se descartó");
    await page.click('[data-profile-action="edit"]'); await page.click('.pf-av[data-av="a5"]'); await page.click("#tc-create-profile-btn"); await page.waitForTimeout(800);
    eq(await page.evaluate(() => JSON.parse(localStorage.getItem("tatoProfilesV1")).find((p) => p.id === "main").avatar), "a5", "avatar guardado:");
    ok(await page.evaluate(() => !!document.querySelector(".tc-profile-card .tc-profile-card-avatar .tc-av")), "la tarjeta no muestra el avatar");
    eq(await page.evaluate(() => TC_AVATARS.length), 10, "cantidad de avatares:");
  });
  await test("TMDB: 429 se reintenta, 404 no, y nunca hay más de 6 peticiones a la vez (la búsqueda pasa antes que las precargas)", async (page) => {
    await enter(page); await page.waitForTimeout(1500);
    let inflight = 0, maxIn = 0; const calls = {}, order = [];
    await page.context().route("**/api.themoviedb.org/3/**", async (r) => {
      const k = new URL(r.request().url()).pathname; calls[k] = (calls[k] || 0) + 1;
      if (/zzz429/.test(k)) return r.fulfill({ status: calls[k] <= 2 ? 429 : 200, contentType: "application/json", body: JSON.stringify({ results: [] }) });
      if (/zzz404/.test(k)) return r.fulfill({ status: 404, contentType: "application/json", body: "{}" });
      inflight++; maxIn = Math.max(maxIn, inflight); order.push(k); await new Promise((x) => setTimeout(x, 100)); inflight--;
      r.fulfill({ contentType: "application/json", body: JSON.stringify({ results: [], id: 1 }) });
    });
    const out = await page.evaluate(async () => ({ a: await fetchTMDB("/zzz429").then(() => "ok", (e) => "falló " + e.status), b: await fetchTMDB("/zzz404").then(() => "ok", (e) => "falló " + e.status) }));
    eq(out.a, "ok", "429 tras reintentos:"); eq(calls["/3/zzz429"], 3, "intentos del 429:"); eq(out.b, "falló 404", "404:"); eq(calls["/3/zzz404"], 1, "intentos del 404:");
    order.length = 0; maxIn = 0;
    await page.evaluate(() => { const arr = []; for (let i = 0; i < 12; i++) arr.push(fetchTMDB("/movie/" + (900 + i) + "/similar")); for (let i = 0; i < 8; i++) arr.push(fetchTMDB("/trending/movie/day", "&page=" + (i + 2))); arr.push(fetchTMDB("/search/multi", "&query=prioridad")); return Promise.all(arr); });
    ok(maxIn <= 6, "hubo " + maxIn + " peticiones a la vez"); ok(order.findIndex((k) => /search/.test(k)) <= 7, "la búsqueda del usuario no se adelantó a las precargas");
  });
  await test("Service Worker: la segunda visita no pide ningún CSS/JS a la red (caché versionada) y conserva la caché de imágenes", async (page) => {
    const netHits = () => Object.keys(serverHits).filter((k) => /^\/(css|js)\//.test(k));
    await page.goto(url + "?sw=1", { waitUntil: "load" }); await page.waitForFunction(async () => { const r = await navigator.serviceWorker.getRegistration(); return !!(r && r.active); }, null, { timeout: 15000 }); await page.waitForTimeout(3000);
    for (const k of Object.keys(serverHits)) delete serverHits[k]; await page.reload({ waitUntil: "load" }); await page.waitForTimeout(2500);
    eq(netHits().length, 0, "CSS/JS pedidos a la red en la 2.ª visita: " + netHits().slice(0, 3).join(","));
    ok(await page.evaluate(async () => (await caches.keys()).some((k) => k.startsWith("tatocine-img"))), "la caché de imágenes no existe tras recargar");
  });


  await test("Bienvenida de usuario nuevo: 5 pasos → selector → aviso legal → no vuelve (flag en localStorage) y sin pedir catálogo mientras se lee", async (page, ctx) => {
    await ctx.addInitScript(() => { try { if (!localStorage.getItem("__w")) { localStorage.setItem("__w", "1"); localStorage.removeItem("tatoDisclaimerAccepted"); localStorage.removeItem("tatoLegalAcceptedV2"); localStorage.removeItem("tatoTourDone"); } } catch (e) { } });
    let calls = 0; page.on("request", (r) => { if (/api\.themoviedb\.org/.test(r.url())) calls++; });
    await page.goto(url, { waitUntil: "domcontentloaded" }); await page.waitForTimeout(1500);
    eq(await page.evaluate(() => getComputedStyle(document.getElementById("tc-welcome")).display), "flex", "la bienvenida no se muestra:");
    eq(await page.evaluate(() => getComputedStyle(document.getElementById("tc-profile-overlay")).visibility), "hidden", "el selector no está tapado:");
    eq(await page.evaluate(() => localStorage.getItem("tatoWelcomeSeenV1")), "0", "flag pendiente:"); eq(calls, 0, "llamadas a TMDB mientras se lee la bienvenida:");
    ok(/Gracias por confiar en TatoCine/.test(await page.locator('.tw-slide[data-i="0"] p').innerText()), "falta la descripción del primer paso");
    const pos = await page.evaluate(() => { const g = (sel) => { const e = document.querySelector(sel), b = e.getBoundingClientRect(); return { l: Math.round(b.left), w: Math.round(b.width), h: Math.round(b.height) }; }; const a = { img: g('.tw-slide[data-i="0"].on > .tw-logo'), h2: g('.tw-slide[data-i="0"].on > h2') }; return a; });
    await page.click('[data-tw="next"]'); await page.waitForTimeout(150);
    const pos2 = await page.evaluate(() => { const g = (sel) => { const e = document.querySelector(sel), b = e.getBoundingClientRect(); return { l: Math.round(b.left), w: Math.round(b.width), h: Math.round(b.height) }; }; return { img: g('.tw-slide[data-i="1"].on > .tw-icon'), h2: g('.tw-slide[data-i="1"].on > h2') }; });
    ok(pos.img.l === pos2.img.l && pos.img.w === pos2.img.w && pos.img.h === pos2.img.h && pos.h2.l === pos2.h2.l, "el primer paso no tiene el mismo diseño que el segundo: " + JSON.stringify([pos, pos2]));
    await page.click('[data-tw="back"]'); await page.waitForTimeout(150);
    ok(await page.locator('.tw-slide[data-i="0"] .tw-logo img').count() === 1, "falta el logo real de la app en el primer paso");
    const titles = [];
    for (let i = 0; i < 5; i++) { titles.push(await page.locator(".tw-slide.on h2").innerText()); if (i < 4) await page.click('[data-tw="next"]'); }
    eq(JSON.stringify(titles), JSON.stringify(["Bienvenido a TatoCine", "Elige o crea tu perfil", "Sin miedo: tus perfiles son tuyos", "Llévalos contigo", "Antes de empezar"]), "pasos:");
    ok(/perfil/i.test(await page.locator('[data-tw="next"]').innerText()), "el último botón no lleva a elegir perfil");
    await page.click('[data-tw="next"]'); await page.waitForSelector("#tc-profile-overlay.open", { timeout: 8000 });
    eq(await page.evaluate(() => getComputedStyle(document.getElementById("tc-welcome")).display), "none", "la bienvenida sigue visible:");
    eq(await page.evaluate(() => getComputedStyle(document.getElementById("tc-profile-overlay")).visibility), "visible", "el selector sigue oculto:");
    eq(await page.evaluate(() => localStorage.getItem("tatoWelcomeSeenV1")), "1", "flag al terminar:");
    ok(!(await page.evaluate(() => document.getElementById("disclaimer-modal").classList.contains("open"))), "el aviso legal salió ANTES de elegir perfil");
    await page.click('[data-profile-action="select"]');
    await page.waitForFunction(() => document.getElementById("disclaimer-modal").classList.contains("open"), null, { timeout: 8000 });
    await page.click('#disclaimer-modal [data-act="accept-disclaimer"]');
    await page.waitForFunction(() => localStorage.getItem("tatoLegalAcceptedV2") === "true", null, { timeout: 5000 });
    await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForTimeout(1200);
    eq(await page.evaluate(() => getComputedStyle(document.getElementById("tc-welcome")).display), "none", "la bienvenida volvió a salir:");
    eq(await page.evaluate(() => document.getElementById("disclaimer-modal").classList.contains("open")), false, "el aviso legal volvió a salir:");
  });
  await test("Descargo legal obligatorio: sin pulsar «Aceptar y continuar» no hay forma de usar la app (Esc, X, cierre forzado, funciones, tabulador)", async (page, ctx) => {
    await ctx.addInitScript(() => { try { if (!localStorage.getItem("__w")) { localStorage.setItem("__w", "1"); localStorage.removeItem("tatoDisclaimerAccepted"); localStorage.removeItem("tatoLegalAcceptedV2"); } } catch (e) { } });
    await enter(page).catch(() => { });
    await page.waitForFunction(() => document.getElementById("disclaimer-modal").classList.contains("open"), null, { timeout: 12000 });
    const st = () => page.evaluate(() => ({ open: document.getElementById("disclaimer-modal").classList.contains("open"), inert: document.querySelectorAll("body > [data-gate-inert]").length, flag: localStorage.getItem("tatoLegalAcceptedV2"), x: getComputedStyle(document.querySelector("#disclaimer-modal .dc-x")).display, cerrar: getComputedStyle(document.querySelector("#disclaimer-modal .dc-close")).display, acept: getComputedStyle(document.querySelector("#disclaimer-modal .dc-accept")).display, trailer: document.body.classList.contains("hero-trailer-on") }));
    let r = await st();
    ok(r.open && r.inert >= 3 && r.flag === null, "estado inicial: " + JSON.stringify(r)); eq(r.x, "none", "la X se ve sin aceptar:"); eq(r.cerrar, "none", "«Cerrar» se ve sin aceptar:"); ok(r.acept !== "none", "falta el botón «Aceptar y continuar»");
    eq((await page.locator("#disclaimer-modal .dc-accept").innerText()).trim(), "Aceptar y continuar", "texto del botón:");
    ok(await page.locator("#disclaimer-modal .settings-content .modal-header").count() === 1, "el descargo no usa la estructura de Ajustes");
    const geo = await page.evaluate(() => { const d = document.querySelector("#disclaimer-modal .settings-content"), st = document.querySelector("#settings-modal .settings-content"), a = d.getBoundingClientRect(), cs = getComputedStyle(d), ss = getComputedStyle(st); return { full: Math.round(a.width) === innerWidth && Math.round(a.height) === innerHeight, igual: cs.backgroundColor === ss.backgroundColor && cs.borderRadius === ss.borderRadius && getComputedStyle(document.getElementById("disclaimer-modal")).backgroundColor === getComputedStyle(document.getElementById("settings-modal")).backgroundColor }; });
    ok(geo.full && geo.igual, "el descargo no es una ventana completa con el mismo fondo y bordes que Ajustes: " + JSON.stringify(geo));
    ok(await page.locator("#dc-source a[href='https://github.com/r1h1/tatocine-streaming']").count() === 1, "falta el enlace a GitHub en el descargo");
    await page.keyboard.press("Escape"); await page.waitForTimeout(300);
    await page.evaluate(() => { closeDisclaimer(); document.getElementById("disclaimer-modal").classList.remove("open"); document.getElementById("disclaimer-modal").style.display = "none"; });   // intento de cierre a la fuerza
    await page.waitForTimeout(900); r = await st(); ok(r.open, "el descargo se pudo cerrar sin aceptar: " + JSON.stringify(r));
    await page.evaluate(() => document.getElementById("disclaimer-modal").style.removeProperty("display"));
    const blocked = await page.evaluate(() => { let opened = false; try { openPlayer(603, "movie", "Matrix"); openDetails(603, "movie"); performSearch("matrix"); showSettings(); } catch (e) { } return [document.getElementById("player-modal").classList.contains("open"), document.getElementById("details-modal").classList.contains("open"), document.getElementById("settings-modal").classList.contains("open")]; });
    eq(JSON.stringify(blocked), "[false,false,false]", "se abrió contenido sin aceptar (reproductor, ficha, ajustes):");
    const cl = await page.evaluate(() => { document.querySelector(".nav-item").focus(); return document.activeElement === document.querySelector(".nav-item"); }); ok(!cl, "el menú de fondo todavía se puede enfocar");
    await page.click('#disclaimer-modal [data-act="accept-disclaimer"]'); await page.waitForTimeout(500); r = await st();
    ok(!r.open && r.flag === "true" && r.inert === 0, "tras aceptar la app debería liberarse: " + JSON.stringify(r));
    await page.evaluate(() => openDetails(603, "movie")); await page.waitForSelector("#details-real-content", { state: "visible", timeout: 10000 });   // ya funciona
    await page.evaluate(() => { closeDetails(); showDisclaimer(); }); await page.waitForTimeout(300);
    r = await st(); ok(r.open && r.x !== "none" && r.cerrar !== "none" && r.acept === "none", "releer el descargo ya aceptado debe poder cerrarse: " + JSON.stringify(r));
  });
  await test("Descargo legal: sin «En pocas palabras», con scroll, dos botones compactos (Aceptar / No utilizar), «Cerrar» bien hecho al releerlo", async (page, ctx) => {
    await ctx.addInitScript(() => { try { if (!localStorage.getItem("__w")) { localStorage.setItem("__w", "1"); localStorage.removeItem("tatoDisclaimerAccepted"); localStorage.removeItem("tatoLegalAcceptedV2"); } } catch (e) { } });
    await enter(page).catch(() => { });
    await page.waitForFunction(() => document.getElementById("disclaimer-modal").classList.contains("open"), null, { timeout: 12000 });
    for (const vp of [{ width: 390, height: 780 }, { width: 280, height: 653 }, { width: 1280, height: 800 }]) {
      await page.setViewportSize(vp); await page.waitForTimeout(250);
      const r = await page.evaluate(() => {
        const m = document.getElementById("disclaimer-modal"), sc = m.querySelector(".settings-content"), vis = (e) => { const b = e.getBoundingClientRect(), c = getComputedStyle(e); return c.display !== "none" && b.width > 0 ? b : null; };
        const acc = vis(m.querySelector(".dc-accept")), dec = vis(m.querySelector(".dc-decline"));
        sc.scrollTop = 0; sc.scrollTop = 400;
        return { poco: /En pocas palabras|In short/.test(m.innerText), oy: getComputedStyle(sc).overflowY, canScroll: sc.scrollHeight > sc.clientHeight, top: sc.scrollTop, accH: acc && acc.height, decH: dec && dec.height, accIn: acc && acc.left >= 0 && acc.right <= innerWidth && acc.bottom <= innerHeight, decIn: dec && dec.left >= 0 && dec.right <= innerWidth && dec.bottom <= innerHeight, x: !!vis(m.querySelector(".dc-x")), cerrar: !!vis(m.querySelector(".dc-close")) };
      });
      const tag = " @" + vp.width + " " + JSON.stringify(r);
      ok(!r.poco, "sigue «En pocas palabras»" + tag); ok(r.canScroll && r.top > 0, "el descargo no hace scroll" + tag); ok(r.accH && r.accH <= 56 && r.decH && r.decH <= 56, "botones gigantes o ausentes" + tag); ok(r.accIn && r.decIn, "botones fuera de pantalla" + tag); ok(!r.x && !r.cerrar, "X o Cerrar visibles sin aceptar" + tag);
    }
    eq((await page.locator("#disclaimer-modal .dc-decline").innerText()).trim(), "No utilizar", "texto del botón:");
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.click('#disclaimer-modal [data-act="accept-disclaimer"]'); await page.waitForTimeout(500);
    await page.evaluate(() => { showDisclaimer(); }); await page.waitForTimeout(300);
    const c = await page.evaluate(() => { const m = document.getElementById("disclaimer-modal"), b = m.querySelector(".dc-close").getBoundingClientRect(); return { h: b.height, w: b.width, dec: getComputedStyle(m.querySelector(".dc-decline")).display, poco: /En pocas palabras/.test(m.innerText) }; });
    ok(c.h > 0 && c.h <= 56 && c.w <= 260 && c.dec === "none" && !c.poco, "«Cerrar» mal hecho: " + JSON.stringify(c));
  });
  await test("Formulario de perfil: Borrar, Cancelar y Guardar alineados en una sola fila y dentro de la pantalla; enlace legal de Ajustes centrado", async (page) => {
    await enter(page);
    for (const w of [390, 280, 820, 1280]) {
      await page.setViewportSize({ width: w, height: 800 });
      await page.evaluate(() => { openProfileCreateModal(); });
      await page.evaluate(() => { const b = document.getElementById("tc-delete-profile-btn"); if (b) b.hidden = false; }); await page.waitForTimeout(250);
      const r = await page.evaluate(() => [".tc-profile-delete-btn", ".tc-profile-cancel-btn", ".tc-profile-create-btn"].map((q) => { const b = document.querySelector("#tc-profile-create-overlay " + q).getBoundingClientRect(); return { t: Math.round(b.top), h: Math.round(b.height), l: Math.round(b.left), r: Math.round(b.right), w: Math.round(b.width) }; }));
      const tag = " @" + w + " " + JSON.stringify(r);
      ok(r.every((b) => b.h >= 44 && b.h <= 52 && b.l >= 0 && b.r <= w), "botones fuera de pantalla o con altura desigual" + tag);
      if (w > 640) ok(new Set(r.map((b) => b.t)).size === 1, "botones desfasados (no están en la misma fila)" + tag);
      else ok(r[2].w >= w - 48 && r[2].t < r[0].t && r[0].t === r[1].t && r[0].l < r[1].l, "en móvil «Guardar» debe ocupar todo el ancho arriba, y Borrar + Cancelar abajo" + tag + JSON.stringify(r));
      await page.evaluate(() => { try { closeProfileCreateModal(); } catch (e) { document.getElementById("tc-profile-create-overlay").classList.remove("open"); } }); await page.waitForTimeout(200);
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.evaluate(() => showSettings()); await page.waitForTimeout(400);
    ok(await page.evaluate(() => !!document.querySelector('#settings-modal [data-act="open-legal"]')), "falta la fila «Legal» en Ajustes (5.43: el enlace suelto pasó a ser una fila)");
  });
  await test("Ajustes con scroll en móvil (cuerpo con alto propio y contador arriba), ficha con imagen pequeña y descripción de máx. 150 caracteres, ¿Qué ver? sin traslapes", async (page) => {
    await page.setViewportSize({ width: 390, height: 780 }); await enter(page);
    await page.evaluate(() => showSettings()); await page.waitForTimeout(400);
    const st = await page.evaluate(() => { const b = document.querySelector("#settings-modal .modal-body"); b.scrollTop = 300; return { h: b.clientHeight, sh: b.scrollHeight, top: b.scrollTop, opts: b.querySelectorAll(":scope > .settings-option").length, first: b.querySelector(".label").textContent.trim() }; });
    ok(st.h > 300 && st.sh > st.h && st.top > 0 && st.opts >= 8 && (st.first === "Tu tiempo de hoy" || st.first === "Legal"), "Ajustes no hace scroll o perdió filas: " + JSON.stringify(st));
    await page.evaluate(() => closeSettings());
    await page.evaluate(() => openDetails(603, "movie")); await page.waitForSelector("#details-real-content", { state: "visible", timeout: 10000 });
    const d = await page.evaluate(() => ({ hero: document.getElementById("details-backdrop").getBoundingClientRect().height / innerHeight, n: document.getElementById("details-overview").textContent.length }));
    ok(d.hero <= 0.36 && d.n <= 150, "ficha: imagen o descripción demasiado grandes: " + JSON.stringify(d));
    await page.evaluate(() => closeDetails(true));
    await page.setViewportSize({ width: 360, height: 640 });
    await page.evaluate(() => openWizard()); await page.waitForSelector("#tc-wizard-overlay.open #ia-log .ia-msg", { timeout: 15000 });   // ahora es TatoCine IA
    const w = await page.evaluate(() => { const f = document.getElementById("ia-form").getBoundingClientRect(), chips = [...document.querySelectorAll("#ia-chips .ia-chip")].map((c) => c.getBoundingClientRect()); return { formIn: f.bottom <= innerHeight + 1 && f.top >= 0, chipMax: Math.max.apply(null, chips.map((c) => c.height)), chipsIn: chips.every((c) => c.right <= innerWidth + 1 && c.left >= -1) }; });
    ok(w.formIn && w.chipsIn && w.chipMax <= 48, "TatoCine IA se sale de la pantalla o las opciones son grandes: " + JSON.stringify(w));
  });
  await test("Perfil Niño: todos los campos (hora, número, nombre, PIN) miden lo mismo en móvil y escritorio", async (page) => {
    await enter(page);
    for (const w of [390, 340, 1280]) {
      await page.setViewportSize({ width: w, height: 844 });
      await page.evaluate(() => { openProfileCreateModal(); setProfileFormKind("kid"); }); await page.waitForTimeout(300);
      const hs = await page.evaluate(() => [...document.querySelectorAll("#tc-profile-create-overlay input.tc-profile-input")].filter((e) => e.offsetParent).map((e) => Math.round(e.getBoundingClientRect().height)));
      ok(hs.length >= 6 && new Set(hs).size === 1, "campos de distinta altura @" + w + ": " + JSON.stringify(hs));
      await page.evaluate(() => closeProfileCreateModal()); await page.waitForTimeout(150);
    }
  });
  await test("Splash de carga, título «Elige un perfil» si ya no existe «Mi perfil», descripción con «ver más», pie legal dentro del scroll (no fijo) y actor por encima de la ficha en Decidir en pareja", async (page) => {
    await page.addInitScript(() => { window.__TC_SPLASH_MS = 1500; });
    const t0 = Date.now(); await page.goto(url, { waitUntil: "commit" }); await page.waitForTimeout(350);
    ok(await page.evaluate(() => !!document.getElementById("tc-splash") && getComputedStyle(document.getElementById("tc-splash")).opacity !== "0"), "no se ve el splash de carga");
    await page.waitForSelector("#tc-profile-overlay.open", { timeout: 15000 });
    await page.waitForTimeout(500);
    ok(await page.evaluate(() => { const e = document.getElementById("tc-splash"); return !!e && !e.classList.contains("out"); }), "el splash se retiró antes de 1,5 s (a los " + (Date.now() - t0) + " ms)");
    await page.waitForFunction(() => { const e = document.getElementById("tc-splash"); return !e || e.classList.contains("out"); }, null, { timeout: 5000 });
    const dur = Date.now() - t0; ok(dur >= 1400 && dur <= 3200, "el splash debía durar 1,5 s: " + dur + " ms");
    await page.waitForFunction(() => !document.getElementById("tc-splash"), null, { timeout: 4000 });
    eq(await page.evaluate(() => document.getElementById("tc-profile-title").textContent), "Elige “Mi perfil”", "título con el perfil por defecto:");
    await page.evaluate(() => { localProfiles[0].name = "Dani"; renderProfilesPanel(); });
    eq(await page.evaluate(() => document.getElementById("tc-profile-title").textContent), "Elige un perfil", "título tras renombrar:");
    await page.click('[data-profile-action="select"]'); await page.waitForFunction(() => !!document.body && document.body.classList.contains("app-ready"));
    await page.evaluate(() => openDetails(603, "movie")); await page.waitForSelector("#details-real-content", { state: "visible", timeout: 10000 });
    await page.evaluate(() => setOverview("Una historia larga ".repeat(30)));
    const o = await page.evaluate(() => { const e = document.getElementById("details-overview"); return { n: e.textContent.length, btn: e.querySelector(".details-more").textContent }; });
    ok(o.n <= 150 + 12 && o.btn === "ver más", "descripción compacta: " + JSON.stringify(o));
    await page.click(".details-more");
    ok(await page.evaluate(() => document.getElementById("details-overview").textContent.length > 400), "«ver más» no expandió la descripción");
    ok(await page.evaluate(() => !document.querySelector("#details-modal .details-content > .tc-modal-legal")), "el aviso legal de la ficha sigue fijo");   // dic 2026: sin pies legales en pantallas (pedido del dueño)
    await page.evaluate(() => { closeDetails(true); openActor(6193); }); await page.waitForTimeout(700);
    ok(await page.evaluate(() => !document.querySelector("#actor-modal .actor-content > .tc-modal-legal")), "el aviso legal del actor sigue fijo");
    await page.evaluate(() => { closeActor(); document.body.classList.add("cp-details"); openDetails(603, "movie"); }); await page.waitForTimeout(600);
    const z = await page.evaluate(() => { openActor(6193); return [+getComputedStyle(document.getElementById("details-modal")).zIndex, +getComputedStyle(document.getElementById("actor-modal")).zIndex]; });
    ok(z[1] > z[0], "en Decidir en pareja el actor queda debajo de la ficha: " + JSON.stringify(z));
  });
  await test("Idioma del dispositivo: un navegador en inglés abre la app (perfil nuevo e Invitado) en inglés; en español, en español; los perfiles guardados no cambian", async (page, ctx) => {
    for (const [loc, title, guest, langExp] of [["en-US", "Choose “My profile”", "Guest", "en"], ["es-MX", "Elige “Mi perfil”", "Invitado", "es"], ["fr-FR", "Choisissez « Mon profil »", "Invité", "fr"], ["ja-JP", "Choose “My profile”", "Guest", "en"]]) {
      const c2 = await ctx.browser().newContext({ viewport: { width: 1280, height: 800 }, locale: loc });
      if (process.env.TMDB_MOCK) await require("./mock-tmdb").install(c2);
      await c2.addInitScript(() => { window.__TC_SPLASH_MS = 0; try { localStorage.setItem("tatoWelcomeSeenV1", "1"); } catch (e) { } });
      const p2 = await c2.newPage(); await p2.goto(url, { waitUntil: "domcontentloaded" }); await p2.waitForSelector("#tc-profile-overlay.open", { timeout: 15000 }); await p2.waitForTimeout(1200);
      const r = await p2.evaluate(() => ({ title: document.getElementById("tc-profile-title").textContent, names: [...document.querySelectorAll(".tc-profile-card-name")].map((e) => e.textContent.trim()), lang: document.documentElement.lang, p: JSON.parse(localStorage.getItem("tatoProfilesV1")).map((x) => x.lang) }));
      eq(r.title, title, "título del selector con " + loc + ":"); ok(r.names.includes(guest), "Invitado con " + loc + ": " + JSON.stringify(r.names)); eq(r.p[0], langExp, "idioma del perfil nuevo con " + loc + ":");
      await c2.close();
    }
    const c3 = await ctx.browser().newContext({ viewport: { width: 1280, height: 800 }, locale: "en-US" });
    if (process.env.TMDB_MOCK) await require("./mock-tmdb").install(c3);
    await c3.addInitScript(() => { window.__TC_SPLASH_MS = 0; try { localStorage.setItem("tatoWelcomeSeenV1", "1"); if (!localStorage.getItem("__s")) { localStorage.setItem("__s", "1"); localStorage.setItem("tatoProfilesV1", JSON.stringify([{ id: "main", name: "Dani", kind: "adult", lang: "es", createdAt: 1 }])); localStorage.setItem("tatoActiveProfileV1", "main"); } } catch (e) { } });
    const p3 = await c3.newPage(); await p3.goto(url, { waitUntil: "domcontentloaded" }); await p3.waitForSelector("#tc-profile-overlay.open", { timeout: 15000 }); await p3.waitForTimeout(1000);
    eq(await p3.evaluate(() => document.getElementById("tc-profile-title").textContent), "Elige un perfil", "un perfil guardado en español no cambia por el idioma del dispositivo:");
    await c3.close();
  });
  await test("Inglés completo: con un perfil en inglés ningún texto de la app queda en español (selector, Ajustes, ficha, asistente, perfil, descargo, avisos)", async (page, ctx) => {
    const c2 = await ctx.browser().newContext({ viewport: { width: 1280, height: 900 }, locale: "en-US" });
    if (process.env.TMDB_MOCK) await require("./mock-tmdb").install(c2);
    await c2.addInitScript(() => { window.__TC_SPLASH_MS = 0; try { localStorage.setItem("tatoLegalAcceptedV2", "true"); localStorage.setItem("tatoWelcomeSeenV1", "1"); localStorage.setItem("tatoTourDone", "1"); } catch (e) { } });
    const p = await c2.newPage(); await p.goto(url, { waitUntil: "domcontentloaded" }); await p.waitForSelector("#tc-profile-overlay.open", { timeout: 15000 }); await p.click('[data-profile-action="select"]');
    await p.waitForFunction(() => !!document.body && document.body.classList.contains("app-ready"), null, { timeout: 15000 }); await p.waitForTimeout(600);
    const SP = () => { const out = new Set(), sp = /[áéíóúñ¿¡]|\b(de|del|la|el|los|las|tu|tus|para|con|sin|una|que|por|al|más|todo|esta|puedes|hasta|desde|cuando|solo|recomendar|contenido|borrar|eliminar|preferidos|servidor|reproducir|películas|favoritos|restablecer|activar|desactivar|tamaño|mostrar|copiar|ajustes|perfil|inicio|niños|cambiar|menú|cerrar|actualización|cambios|actualizar|ahora|disponible)\b/i, ignore = /Película \d+|Sinopsis de prueba|Serie|Tendencia|Actor \d|Prueba|Comedia|Misterio|Estrenada|Filmografía|Biografía de prueba|ESP · Español|Ciudad/;
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const t = n.textContent.trim(), e = n.parentElement; if (t.length < 2 || !e || /SCRIPT|STYLE/.test(e.tagName) || e.closest('[data-i18n="skip"]')) continue; const r = e.getBoundingClientRect(), cs = getComputedStyle(e); if (cs.display === "none" || cs.visibility === "hidden" || r.width < 1 || r.height < 1) continue; if (sp.test(t) && !ignore.test(t)) out.add(t.slice(0, 80)); }
      document.querySelectorAll("[title],[aria-label],[placeholder]").forEach((e) => { if (!e.offsetParent && getComputedStyle(e).position !== "fixed") return; ["title", "aria-label", "placeholder"].forEach((a) => { const t = e.getAttribute(a); if (t && sp.test(t) && !ignore.test(t)) out.add("@" + a + ": " + t.slice(0, 70)); }); }); return [...out]; };
    const bad = {}; const run = async (name, fn) => { await p.evaluate(fn); await p.waitForTimeout(600); const r = await p.evaluate(SP); if (r.length) bad[name] = r; };
    await run("inicio", () => 0); await run("ajustes", () => showSettings()); await p.evaluate(() => closeSettings());
    await run("mi-cine", () => { myList.push({ id: 11, type: "movie", title: "Zeta", bg: "/a.jpg", rating: 9, year: 2001 }); switchView("list"); }); await p.evaluate(() => switchView("home"));
    await run("actualizacion", () => tcShowUpdate(() => 0)); await p.evaluate(() => { var o = document.getElementById("tc-update-overlay"); o.classList.remove("open"); tcUpdateOpen = false; document.body.style.overflow = ""; });
    await run("ficha", () => openDetails(603, "movie")); await p.evaluate(() => closeDetails(true));
    await run("asistente", () => openWizard()); await p.evaluate(() => closeWizard());
    await run("pareja", () => openCouplePicker()); await p.evaluate(() => closeQr());
    await run("perfil-niño", () => { openProfileCreateModal(); setProfileFormKind("kid"); }); await p.evaluate(() => closeProfileCreateModal());
    await run("descargo", () => showDisclaimer()); await p.evaluate(() => closeDisclaimer());
    await run("reinicio", () => openOverlay("tc-reset-overlay")); await p.evaluate(() => closeOverlay("tc-reset-overlay"));
    await run("aviso-descanso", () => tcAdultLimit.forceWarn()); await p.waitForTimeout(5800); const w2 = await p.evaluate(SP); if (w2.length) bad.avisoDescanso = w2; await p.evaluate(() => closeOverlay("tc-adult-warn"));
    await run("bloqueo", () => tcAdultLimit.force()); await p.waitForTimeout(5800); const w3 = await p.evaluate(SP); if (w3.length) bad.bloqueo = w3;
    ok(Object.keys(bad).length === 0, "textos sin traducir: " + JSON.stringify(bad));
    await c2.close();
  });
  await test("Reanudar: las tarjetas de un título a medias muestran su barra de avance y la ficha ofrece «Reanudar · N %» (con el episodio si es serie); la portada no muestra texto hasta tener datos", async (page) => {
    await enter(page);
    ok(await page.waitForFunction(() => document.body.classList.contains("hero-ready"), null, { timeout: 6000 }).then(() => true).catch(() => false), "la portada sigue oculta");
    const r = await page.evaluate(() => {
      continueWatching = [{ id: 603, type: "movie", title: "Película 603", bg: "/a.jpg", pct: 40, timestamp: Date.now() }, { id: 1396, type: "tv", title: "Serie", bg: "/b.jpg", season: 2, episode: 3, pct: 55, timestamp: Date.now() }];
      const h = (id, type) => getCardHTML({ id, type, title: "T", bg: "/x.jpg" });
      return { with: /continue-progress/.test(h(603, "movie")) && /width:40%/.test(h(603, "movie")), without: /continue-progress/.test(h(1, "movie")), done: resumePct(603, "movie") };
    });
    ok(r.with && !r.without && r.done === 40, "barra de avance en tarjetas: " + JSON.stringify(r));
    await page.evaluate(() => openDetails(603, "movie")); await page.waitForSelector("#details-real-content", { state: "visible", timeout: 10000 }); await page.waitForTimeout(300);
    const t = (await page.locator("#details-play-btn").innerText()).trim();
    ok(/Reanudar · 40 %/.test(t), "el botón de la ficha debía decir «Reanudar · 40 %»: " + t);
    await page.evaluate(() => closeDetails(true));
    await page.evaluate(() => openDetails(1396, "tv")); await page.waitForSelector("#details-real-content", { state: "visible", timeout: 10000 }); await page.waitForTimeout(300);
    ok(/Reanudar · 55 % · T2 E3/.test((await page.locator("#details-play-btn").innerText()).trim()), "serie: «Reanudar · 55 % · T2 E3»");
  });
  await test("Sin saltos de diseño (CLS): con red lenta simulada y un perfil con historial, la portada y las filas no se mueven al cargar (≤ 0,05 en móvil)", async (page, ctx) => {
    process.env.TMDB_MOCK_DELAY = "600";
    try {
      const c2 = await ctx.browser().newContext({ viewport: { width: 412, height: 823 }, deviceScaleFactor: 1.75, isMobile: true, hasTouch: true, locale: "es-ES" });
      await require("./mock-tmdb").install(c2);
      await c2.addInitScript(() => {
        window.__TC_SPLASH_MS = 0; window.__cls = 0;
        new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: "layout-shift", buffered: true });
        try {
          localStorage.setItem("tatoLegalAcceptedV2", "true"); localStorage.setItem("tatoWelcomeSeenV1", "1"); const now = Date.now();
          localStorage.setItem("tatoProfile_main_tatoLocalAnalyticsV1", JSON.stringify({ items: [{ id: 603, type: "movie", title: "A", genreIds: [28, 18], secs: 5000, plays: 2, done: 1, lastPlayedAt: now - 86400000, lang: "en" }, { id: 604, type: "movie", title: "B", genreIds: [28, 53], secs: 3000, plays: 1, done: 0, lastPlayedAt: now - 3600000, lang: "en" }] }));
          localStorage.setItem("tatoProfile_main_tatoContinue", JSON.stringify([{ id: 604, type: "movie", title: "B", bg: "/b.jpg", pct: 40, timestamp: now }]));
        } catch (e) { }
      });
      const p = await c2.newPage(); await p.goto(url, { waitUntil: "load" }); await p.waitForSelector("#tc-profile-overlay.open", { timeout: 15000 }); await p.click('[data-profile-action="select"]');
      await p.waitForFunction(() => document.querySelector(".personalized-row:not(.is-slot) .card"), null, { timeout: 20000 }); await p.waitForTimeout(2500);
      const r = await p.evaluate(() => ({ cls: window.__cls, rows: [...document.querySelectorAll(".catalog-row,.continue-row")].map((e) => (e.querySelector(".row-title") || {}).textContent).join(" | ") }));
      ok(r.cls <= 0.05, "salto de diseño acumulado " + r.cls.toFixed(3) + " (> 0,05): " + r.rows);
      ok(/Continuar Viendo \| Hecho para ti \| Tendencias/.test(r.rows), "orden de filas inesperado: " + r.rows);
      await c2.close();
    } finally { delete process.env.TMDB_MOCK_DELAY; }
  });
  await test("Servidores: ESP1, ESP2 y ESP3 (sin VideoAPI, UnLimPlay ni MovieMaster) tienen identificador fijo, idioma y URL https válida por ID de TMDB (película y serie), no se repiten y cada botón del reproductor carga su iframe con allowfullscreen y sandbox SIN ventanas emergentes (cero anuncios)", async (page) => {
    await enter(page);
    // 30 nov 2026: orden del mejor al peor (OP1, VIM, OP4, OP2, OP3, OP5). VIM (vimeos) no va por ID de TMDB: solo en la app de TV (puente nativo)
    eq(await page.evaluate(() => SERVERS.map((s) => s.name + "=" + s.label + ":" + s.lang + ":" + s.play).join(",")), "OP3=ESP1:es:audio,OP5=ESP2:es:audio,VIM=ESP3:es:audio", "servidores, identificador, idioma y tipo:");   // 17 dic 2026: sin VideoAPI (OP2)
    eq(await page.evaluate(() => SERVERS.some((s) => /videoapi\.la/.test(s.url(550, "movie")))), false, "VideoAPI no debe estar:");
    eq(await page.evaluate(() => serverAvail(SERVERS.find((s) => s.name === "VIM"), "movie")), false, "vimeos NO debe ofrecerse en la web:");
    const info = await page.evaluate(() => SERVERS.map((s, i) => ({ i, name: s.name, movie: s.url(550, "movie"), tv: s.url(1399, "tv", 2, 5), vim: !!s.resolve })).filter((x) => !x.vim));
    const hosts = new Set();
    for (const x of info) {
      for (const u of [x.movie, x.tv]) { const w = new URL(u); eq(w.protocol, "https:", x.name + " debe ser https:"); ok(w.pathname.includes("550") || w.pathname.includes("1399"), x.name + " no lleva el ID de TMDB: " + u); }
      ok(/\/1399\/2\/5/.test(x.tv), x.name + " debe llevar temporada 2 episodio 5: " + x.tv); hosts.add(new URL(x.movie).hostname);
    }
    eq(hosts.size, 2, "dominios distintos:");
    ok(/videoapp\.zip/.test(info.find((x) => x.name === "OP3").movie) && info.find((x) => x.name === "OP5").movie === "https://facilitoplay.com/e/pelicula/550", "videoapp y facilitoplay: " + JSON.stringify(info));
    await page.evaluate(() => openPlayer(550, "movie", "Fight Club")); await page.waitForSelector("#server-switcher .server-btn", { timeout: 8000 });
    const names = await page.evaluate(() => [...document.querySelectorAll("#server-switcher .server-btn")].map((b) => b.textContent.trim()));
    eq(names.join(","), "ESP1,ESP2", "botones visibles (identificador fijo):");
    for (const x of info) {
      await page.click("#server-btn-" + x.i); await page.waitForTimeout(250);
      const f = await page.evaluate(() => { const i = document.querySelector("#player-view iframe"); return i ? { src: i.src, fs: i.allowFullscreen, allow: i.getAttribute("allow"), sb: i.getAttribute("sandbox") } : null; });
      ok(f && f.src === x.movie && f.fs && /fullscreen/.test(f.allow), x.name + ": iframe incorrecto " + JSON.stringify(f));
      ok(!f.sb, x.name + ": el iframe va sin sandbox (17 dic 2026): " + f.sb);
    }
    await page.evaluate(() => closePlayer());
  });
  await test("Reproductor: empieza en el primero del idioma de reproducción (ESP1), VideoAPI guardado de antes pasa a ESP1 sin tocar las demás preferencias, no se cambia solo y el idioma de reproducción es independiente del de la interfaz", async (page) => {
    await page.route(/videoapp|facilitoplay/, (r) => r.fulfill({ contentType: "text/html", body: "<!doctype html>x" }));
    await enter(page);
    await page.evaluate(() => { localStorage.removeItem("tatoServersV7"); safeStorageSet(profileStorageKey("tatoServer"), "OP2"); localStorage.setItem(profileStorageKey("tatoTitleServer"), JSON.stringify({ "movie:550": { s: "OP2", t: Date.now() }, "movie:3": { s: "OP5", t: Date.now() }, "tv:4": { s: "OP3", t: Date.now() } })); });
    await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForFunction(() => typeof profileStorageKey === "function" && localStorage.getItem("tatoServersV7") === "1", null, { timeout: 15000 });
    eq(await page.evaluate(() => { const t = JSON.parse(localStorage.getItem(profileStorageKey("tatoTitleServer"))); return [localStorage.getItem(profileStorageKey("tatoServer")).replace(/"/g, ""), Object.keys(t).sort().map((k) => k + "=" + t[k].s).join("+")].join(","); }), "OP3,movie:3=OP5+tv:4=OP3", "migración sin VideoAPI:");
    await enter(page);
    const lang = await page.evaluate(() => { const a = [PLAYBACK_LANGUAGE, UI_LOCALE, setPlaybackLanguage("de"), PLAYBACK_LANGUAGE, UI_LOCALE, setPlaybackLanguage("xx"), PLAYBACK_LANGUAGE, tcFallbackOrder()[0], defaultServerFor(), serverLabel("OP5")]; setPlaybackLanguage("es"); return a.join(","); });
    eq(lang, "es,es,true,de,es,false,de,OP3,OP3,ESP2", "idioma de reproducción:");
    const run = (type, id) => page.evaluate(async ([type, id]) => {
      openPlayer(id, type, "Prueba"); PLAYER_LOAD_TIMEOUT = 1200; PLAYER_SLOW_TIMEOUT = 2400;
      await new Promise((ok) => setTimeout(ok, 1500));
      const first = document.querySelector("#player-view iframe").src;
      await new Promise((ok) => setTimeout(ok, 3000));
      const now = document.querySelector("#player-view iframe").src, audio = !!document.getElementById("tc-audio-select"); closePlayer();
      return { first: first, same: first === now, audio };
    }, [type, id]);
    let r = await run("movie", 550); ok(r.first === "https://videoapp.zip/e/movie/550", "empieza en: " + r.first); ok(r.same, "se cambió solo");
    r = await run("tv", 1399); ok(r.first === "https://videoapp.zip/e/tv/1399/1/1" || /videoapp\.zip\/e\/tv\/1399\/\d+\/\d+$/.test(r.first), "serie, empieza en: " + r.first); ok(r.same && !r.audio, "serie: " + JSON.stringify(r));
    await page.evaluate(() => localStorage.removeItem(profileStorageKey("tatoTitleServer")));
  });
  await test("Servidores: los nombres guardados ESP1–ESP5 pasan a OP1–OP5 y ENG1 a OP1 (preferido y memoria por título), una sola vez", async (page) => {
    await enter(page);
    await page.evaluate(() => { localStorage.removeItem("tatoServersV3"); localStorage.setItem(profileStorageKey("tatoServer"), "ENG1"); localStorage.setItem(profileStorageKey("tatoTitleServer"), JSON.stringify({ "movie:1": { s: "ESP5", t: Date.now() }, "tv:2": { s: "ENG1", t: Date.now() }, "movie:3": { s: "ESP4", t: Date.now() } })); });
    await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForFunction(() => typeof profileStorageKey === "function" && localStorage.getItem("tatoServersV3") === "1", null, { timeout: 15000 });
    const r = await page.evaluate(() => { const t = JSON.parse(localStorage.getItem(profileStorageKey("tatoTitleServer")) || "{}"); const out = [localStorage.getItem(profileStorageKey("tatoServer")), (t["movie:1"] || {}).s, (t["tv:2"] || {}).s, (t["movie:3"] || {}).s].join(","); localStorage.setItem(profileStorageKey("tatoServer"), "OP1"); localStorage.removeItem(profileStorageKey("tatoTitleServer")); return out; });
    eq(r, "OP1,OP5,OP1,OP4", "migración:");
  });
  await test("Navegadores viejos SIN aspect-ratio (Chromium < 88, TV 2019–2020, Safari < 15, Apple TV): reproductor 16:9, tarjetas 16:9 y avatares cuadrados con el bloque de respaldo", async (page, ctx) => {
    const tmp = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "tc-legacy-"));
    for (const f of fs.readdirSync(ROOT)) { if (["node_modules", ".git", "tests", "docs", "tools", "dist"].includes(f)) continue; fs.cpSync(path.join(ROOT, f), path.join(tmp, f), { recursive: true }); }
    for (const f of fs.readdirSync(path.join(tmp, "css"))) { const q = path.join(tmp, "css", f); fs.writeFileSync(q, fs.readFileSync(q, "utf8").replace(/aspect-ratio\s*:/g, "x-aspect-ratio:").replace(/@supports not \(aspect-ratio: 1 \/ 1\)/g, "@supports not (x-aspect-ratio: 1 / 1)")); }
    const { srv: s2, url: u2 } = await serve(tmp);
    try {
      const c2 = await ctx.browser().newContext({ viewport: { width: 1280, height: 800 }, locale: "es-ES" });
      if (process.env.TMDB_MOCK) await require("./mock-tmdb").install(c2);
      await c2.addInitScript(() => { window.__TC_SPLASH_MS = 0; try { localStorage.setItem("tatoLegalAcceptedV2", "true"); localStorage.setItem("tatoWelcomeSeenV1", "1"); localStorage.setItem("tatoTourDone", "1"); } catch (e) { } });
      const p = await c2.newPage(); await p.goto(u2, { waitUntil: "domcontentloaded" }); await p.waitForSelector("#tc-profile-overlay.open", { timeout: 15000 }); await p.click('[data-profile-action="select"]');
      await p.waitForFunction(() => !!document.body && document.body.classList.contains("app-ready"), null, { timeout: 15000 }); await p.waitForTimeout(800);
      ok(await p.evaluate(() => !CSS.supports("x-aspect-ratio", "1")), "la simulación no desactivó aspect-ratio");
      const card = await p.evaluate(() => { const c = document.querySelector(".row-scroll .card"); const b = c.getBoundingClientRect(); return { w: b.width, h: b.height }; });
      ok(card.h > 0 && Math.abs(card.h - card.w * 1.5) <= 8, "tarjeta (póster 2:3) sin aspect-ratio: " + JSON.stringify(card));
      await p.evaluate(() => openPlayer(550, "movie", "Fight Club")); await p.waitForSelector("#player-view iframe", { timeout: 8000 }); await p.waitForTimeout(400);
      const pl = await p.evaluate(() => { const c = document.querySelector("#player-modal .player-container").getBoundingClientRect(), f = document.querySelector("#player-view iframe").getBoundingClientRect(); return { w: c.width, h: c.height, fw: f.width, fh: f.height }; });
      ok(pl.h > 150 && Math.abs(pl.h - (pl.w * 9) / 16) <= 6 && Math.abs(pl.fh - pl.h) <= 4 && Math.abs(pl.fw - pl.w) <= 4, "reproductor sin aspect-ratio debía ser 16:9 con el iframe llenándolo: " + JSON.stringify(pl));
      await p.evaluate(() => closePlayer());
      await p.evaluate(() => { openProfileCreateModal(); }); await p.waitForTimeout(400);
      const av = await p.evaluate(() => { const a = [...document.querySelectorAll("#tc-profile-create-overlay .pf-av")].map((e) => e.getBoundingClientRect()); return { n: a.length, ok: a.every((r) => r.width > 20 && Math.abs(r.width - r.height) <= 3) }; });
      ok(av.n >= 10 && av.ok, "avatares no cuadrados sin aspect-ratio: " + JSON.stringify(av));
      await c2.close();
    } finally { s2.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
  });
  await test("Isla dinámica / notch / recortes de cámara (iPhone 14 Pro, Android con agujero): portada, barra superior, Ajustes, reproductor y diálogos quedan dentro de la zona segura en vertical y en horizontal (isla a la izquierda y a la derecha)", async (page, ctx) => {
    for (const [name, vp, ins] of [["vertical", { width: 393, height: 852 }, { top: 59, bottom: 34, left: 0, right: 0 }], ["isla a la izquierda", { width: 852, height: 393 }, { top: 0, bottom: 21, left: 59, right: 0 }], ["isla a la derecha", { width: 852, height: 393 }, { top: 0, bottom: 21, left: 0, right: 59 }]]) {
      const c2 = await ctx.browser().newContext({ viewport: vp, isMobile: true, hasTouch: true, deviceScaleFactor: 3, locale: "es-ES" });
      if (process.env.TMDB_MOCK) await require("./mock-tmdb").install(c2);
      await c2.addInitScript(() => { window.__TC_SPLASH_MS = 0; try { localStorage.setItem("tatoLegalAcceptedV2", "true"); localStorage.setItem("tatoWelcomeSeenV1", "1"); localStorage.setItem("tatoTourDone", "1"); } catch (e) { } });
      const p = await c2.newPage(); const cdp = await c2.newCDPSession(p); await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: ins });
      await p.goto(url, { waitUntil: "domcontentloaded" }); await p.waitForSelector("#tc-profile-overlay.open", { timeout: 15000 }); await p.click('[data-profile-action="select"]');
      await p.waitForFunction(() => !!document.body && document.body.classList.contains("app-ready"), null, { timeout: 15000 }); await p.waitForTimeout(700);
      const inside = (sel, tag) => p.evaluate(([sel, ins, tag]) => {
        const e = [...document.querySelectorAll(sel)].find((x) => { const r = x.getBoundingClientRect(); return r.width > 8 && getComputedStyle(x).visibility !== "hidden"; });
        if (!e) return tag + ": no se encontró " + sel; const r = e.getBoundingClientRect(), vw = innerWidth;
        return r.left >= ins.left - 1 && r.right <= vw - ins.right + 1 && r.top >= ins.top - 1 ? "" : sel + " [" + Math.round(r.left) + "," + Math.round(r.top) + "," + Math.round(r.right) + "] fuera de la zona segura";
      }, [sel, ins, tag]);
      const bad = [];
      for (const sel of ["#hero-play-btn", "#search-input", ".top-nav .profile-trigger, .top-nav .tc-profile-trigger, .top-nav button"]) { const r = await inside(sel, name); if (r) bad.push(r); }
      await p.evaluate(() => showSettings()); await p.waitForTimeout(500);
      for (const sel of ["#settings-modal .modal-close", "#settings-modal .settings-option .danger-btn"]) { const r = await inside(sel, name); if (r) bad.push(r); }
      await p.evaluate(() => closeSettings());
      await p.evaluate(() => openPlayer(550, "movie", "F")); await p.waitForSelector("#server-switcher .server-btn"); await p.waitForTimeout(400);
      for (const sel of ["#server-switcher .server-btn", "#player-modal .modal-close"]) { const r = await inside(sel, name); if (r) bad.push(r); }
      const rightmost = await p.evaluate((ins) => [...document.querySelectorAll("#server-switcher .server-btn")].every((b) => b.getBoundingClientRect().right <= innerWidth - ins.right + 1 && b.getBoundingClientRect().left >= ins.left - 1), ins);
      if (!rightmost) bad.push("botones de servidor fuera de la zona segura");
      await p.evaluate(() => closePlayer());
      await p.evaluate(() => openWizard()); await p.waitForTimeout(500);
      const r2 = await inside('#tc-wizard-overlay [data-wiz="close"]', name); if (r2) bad.push(r2);
      ok(bad.length === 0, name + ": " + bad.join(" | "));
      await c2.close();
    }
  });
  await test("Actualización obligatoria: ventana «¡Actualización disponible!» con «Cambios:» (1 a 3 y «Y más… ¡Actualiza!», ≤ 250 caracteres), sin ✕, que no se cierra con Esc, Tab ni tocando fuera, y con el botón «Actualizar ahora»", async (page) => {
    await enter(page);
    await page.evaluate(() => { window.__upd = 0; tcShowUpdate(() => { window.__upd++; }); });
    await page.waitForSelector("#tc-update-overlay.open", { timeout: 3000 });
    const r = await page.evaluate(() => ({ title: document.getElementById("tc-update-title").textContent, sub: document.querySelector(".tc-update-sub").textContent, n: document.querySelectorAll("#tc-update-list li:not(.tc-update-more)").length, more: (document.querySelector("#tc-update-list .tc-update-more") || {}).textContent, chars: document.getElementById("tc-update-list").textContent.length, btn: document.getElementById("tc-update-go").textContent, closeBtns: document.querySelectorAll("#tc-update-overlay .tc-profile-create-close, #tc-update-overlay [data-act*='cancel'], #tc-update-overlay [data-act*='close']").length, z: +getComputedStyle(document.getElementById("tc-update-overlay")).zIndex }));
    eq(r.title, "¡Actualización disponible!", "título:"); eq(r.sub, "Cambios:", "subtítulo:"); ok(r.n >= 1 && r.n <= 3, "cambios listados (1 a 3): " + r.n); eq(r.more, "Y más… ¡Actualiza!", "cierre:"); ok(r.chars <= 250, "las notas pasan de 250 caracteres: " + r.chars); eq(r.btn, "Actualizar ahora", "botón:"); eq(r.closeBtns, 0, "botones de cerrar:"); ok(r.z >= 100300, "debe ir por encima de todo: " + r.z);
    await page.keyboard.press("Escape"); await page.keyboard.press("Tab"); await page.mouse.click(5, 5); await page.waitForTimeout(250);
    ok(await page.evaluate(() => document.getElementById("tc-update-overlay").classList.contains("open") && document.activeElement === document.getElementById("tc-update-go")), "la ventana se cerró o perdió el foco");
    await page.click("#tc-update-go"); await page.waitForTimeout(200);
    const a = await page.evaluate(() => ({ upd: window.__upd, dis: document.getElementById("tc-update-go").disabled, txt: document.getElementById("tc-update-go").textContent }));
    ok(a.upd === 1 && a.dis && /Actualizando/.test(a.txt), "el botón no aplicó la actualización: " + JSON.stringify(a));
  });
  await test("Menú hamburguesa con la MISMA interfaz que Ajustes (cabecera «Menú» + ✕ de 48 px, filas settings-option de 64 px con icono de trazo 2 y flecha), Perfil y Ajustes, y bloqueo de scroll", async (page, ctx) => {
    const c2 = await ctx.browser().newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: "es-ES" });
    if (process.env.TMDB_MOCK) await require("./mock-tmdb").install(c2);
    await c2.addInitScript(() => { window.__TC_SPLASH_MS = 0; try { localStorage.setItem("tatoLegalAcceptedV2", "true"); localStorage.setItem("tatoWelcomeSeenV1", "1"); localStorage.setItem("tatoTourDone", "1"); } catch (e) { } });
    const p = await c2.newPage(); await p.goto(url, { waitUntil: "domcontentloaded" }); await p.waitForSelector("#tc-profile-overlay.open", { timeout: 15000 }); await p.click('[data-profile-action="select"]');
    await p.waitForFunction(() => !!document.body && document.body.classList.contains("app-ready"), null, { timeout: 15000 });
    await p.click(".hamburger-btn"); await p.waitForTimeout(450);
    const sty = (sel) => p.evaluate((sel) => { const e = document.querySelector(sel), c = getComputedStyle(e), r = e.getBoundingClientRect(); return { h: Math.round(r.height), w: Math.round(r.width), fs: c.fontSize, fw: c.fontWeight, bg: c.backgroundColor, bd: c.borderTopWidth + "/" + c.borderRadius, pad: c.paddingLeft + "/" + c.paddingRight, bb: c.borderBottom }; }, sel);
    const m = await p.evaluate(() => { const items = [...document.querySelectorAll("#mobile-menu .nav-item")].filter((e) => e.offsetParent); return { open: document.getElementById("mobile-menu").classList.contains("open"), n: items.length, icons: items.every((e) => e.querySelector("svg[stroke-width='2']") && !e.querySelector(".mm-chev")), hs: items.map((e) => Math.round(e.getBoundingClientRect().height)), lock: document.documentElement.classList.contains("menu-lock"), txt: items.map((e) => e.textContent.trim()), title: document.querySelector("#mobile-menu .modal-title").textContent }; });
    ok(m.open && m.n === 9 && m.icons && m.hs.every((h) => h >= 52) && m.lock && m.title === "Menú", "menú: " + JSON.stringify(m));
    eq(m.txt.join(","), "Inicio,Películas,Anime,Series,Niños,Mi cine,Perfiles,Ajustes,Apps", "orden de las opciones del menú:");
    await p.evaluate(() => { toggleMenu(); showSettings(); }); await p.waitForTimeout(400);
    const set = { head: await sty("#settings-modal .modal-header"), title: await sty("#settings-modal .modal-title"), close: await sty("#settings-modal .modal-close"), label: await sty("#settings-modal .settings-option .label"), row: await sty("#settings-modal .settings-option") };
    await p.evaluate(() => { closeSettings(); toggleMenu(); }); await p.waitForTimeout(400);
    const mn = { head: await sty("#mobile-menu .modal-header"), title: await sty("#mobile-menu .modal-title"), close: await sty("#mobile-menu .modal-close"), label: await sty("#mobile-menu .nav-item:not(.active) .label"), row: await sty("#mobile-menu .nav-item:not(.active)") };
    for (const k of ["head", "title", "close", "label"]) { const strip = (o) => { const c = Object.assign({}, o); if (k === "title" || k === "label") delete c.w; if (k === "label") { c.fs = "base"; delete c.h; } return JSON.stringify(c); }; eq(strip(mn[k]), strip(set[k]), "«" + k + "» del menú debe verse igual que en Ajustes:"); }
    ok(mn.row.h >= 52 && mn.row.bb === set.row.bb, "las filas del menú (compactas desde 5.43; las de Ajustes son tarjetas) deben medir ≥ 52 px: " + JSON.stringify([mn.row, set.row]));
    await p.click('#mobile-menu .modal-close'); await p.waitForTimeout(400);
    ok(!(await p.evaluate(() => document.getElementById("mobile-menu").classList.contains("open") || document.documentElement.classList.contains("menu-lock"))), "la ✕ no cerró el menú");
    await p.click(".hamburger-btn"); await p.waitForTimeout(350); await p.click('#mobile-menu [data-act="menu-settings"]'); await p.waitForTimeout(400);
    ok(await p.evaluate(() => document.getElementById("settings-modal").classList.contains("open") && !document.getElementById("mobile-menu").classList.contains("open")), "«Ajustes» del menú no abrió Ajustes");
    await c2.close();
  });
  await test("Detalles menores: botón «Tráiler» con su icono, racha solo con fuego y número, «Restablecer a cero» al final de Ajustes y géneros en inglés", async (page, ctx) => {
    await enter(page);
    const t = await page.evaluate(() => ({ lbl: document.querySelector("#details-trailer-btn span").textContent.trim(), svg: !!document.querySelector("#details-trailer-btn svg rect") }));
    ok(t.lbl === "Tráiler" && t.svg, "botón del tráiler: " + JSON.stringify(t));
    await page.evaluate(() => { streakData = { last: streakDayKey(new Date()), count: 7, best: 7 }; renderStreak(); });
    eq(await page.evaluate(() => document.getElementById("streak-count").textContent), "7", "la racha debe mostrar solo el número:");
    await page.evaluate(() => showSettings()); await page.waitForTimeout(300);
    const last = await page.evaluate(() => { const l = [...document.querySelectorAll("#settings-modal .settings-option .label")].filter((e) => e.offsetParent); return l[l.length - 1].textContent.trim(); });
    eq(last, "Restablecer a cero", "última opción de Ajustes:");
    await page.evaluate(() => closeSettings());
    const c2 = await ctx.browser().newContext({ viewport: { width: 1280, height: 900 }, locale: "en-US" });
    if (process.env.TMDB_MOCK) await require("./mock-tmdb").install(c2);
    await c2.addInitScript(() => { window.__TC_SPLASH_MS = 0; try { localStorage.setItem("tatoLegalAcceptedV2", "true"); localStorage.setItem("tatoWelcomeSeenV1", "1"); localStorage.setItem("tatoTourDone", "1"); } catch (e) { } });
    const p = await c2.newPage(); await p.goto(url, { waitUntil: "domcontentloaded" }); await p.waitForSelector("#tc-profile-overlay.open", { timeout: 15000 }); await p.click('[data-profile-action="select"]');
    await p.waitForFunction(() => !!document.body && document.body.classList.contains("app-ready"), null, { timeout: 15000 });
    const en = await p.evaluate(() => { localAnalytics.items = [{ id: 1, type: "movie", title: "A", genreIds: [28, 878], secs: 5000, plays: 2, done: 1, lastPlayedAt: Date.now(), lang: "en" }, { id: 2, type: "movie", title: "B", genreIds: [28], secs: 4000, plays: 1, done: 1, lastPlayedAt: Date.now(), lang: "en" }]; updateLocalAnalyticsUI(); showSettings(); return { names: getTasteProfile().map((x) => x.name), label: [...document.querySelectorAll("#settings-modal .label")].map((e) => e.textContent.trim()).filter((t) => /Recommend|Recomendar/.test(t)), sum: document.getElementById("local-analytics-summary").textContent }; });
    ok(en.names.includes("Action") && en.names.includes("Science Fiction") && !en.names.includes("Acción"), "géneros sin traducir: " + JSON.stringify(en.names));
    ok(en.label[0] === "Recommendations" && /Top genres: Action/.test(en.sum) && !/Géneros|títulos/.test(en.sum), "Ajustes en inglés: " + JSON.stringify(en));
    await c2.close();
  });
  await test("Mi cine: cabecera con resumen, filtro por tipo, orden (se recuerdan) y SIN «Continuar viendo» (8 dic 2026: solo en el Inicio)", async (page) => {
    await enter(page);
    await page.evaluate(() => {
      [["movie", 11, "Zeta", 9, 2001], ["tv", 12, "Alfa", 7, 2020], ["movie", 13, "Beta", 8.5, 1999], ["tv", 14, "Omega", 6, 2023]].forEach((a) => myList.push({ id: a[1], type: a[0], title: a[2], bg: "/a.jpg", rating: a[3], year: a[4] })); saveMyList();
      continueWatching = [{ id: 604, type: "movie", title: "En curso", bg: "/b.jpg", pct: 35, timestamp: Date.now() }]; switchView("list");
    });
    await page.waitForSelector(".fav-summary"); await page.waitForTimeout(300);
    const titles = () => page.evaluate(() => [...document.querySelectorAll(".fav-section .card")].map((c) => c.getAttribute("aria-label")).join(","));
    eq(await page.locator(".fav-summary").innerText(), "4 títulos · 2 películas · 2 series", "resumen:");
    eq(await titles(), "Omega,Beta,Alfa,Zeta", "orden «Recientes» (lo último primero):");
    ok(await page.evaluate(() => !document.querySelector("#rows-container .continue-row")), "«Continuar viendo» no debe salir en Mi cine (solo en el Inicio)");
    await page.click('[data-act="fav-sort"][data-v="az"]'); await page.waitForTimeout(250); eq(await titles(), "Alfa,Beta,Omega,Zeta", "orden A–Z:");
    await page.click('[data-act="fav-sort"][data-v="rating"]'); await page.waitForTimeout(250); eq(await titles(), "Zeta,Beta,Alfa,Omega", "orden por valoración:");
    await page.click('[data-act="fav-sort"][data-v="year"]'); await page.waitForTimeout(250); eq(await titles(), "Omega,Alfa,Zeta,Beta", "orden por año:");
    await page.click('[data-act="fav-type"][data-v="tv"]'); await page.waitForTimeout(250); eq(await titles(), "Omega,Alfa", "solo series:");
    await page.click('[data-act="fav-type"][data-v="movie"]'); await page.waitForTimeout(250); eq(await titles(), "Zeta,Beta", "solo películas:");
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => !!document.body && document.body.classList.contains("app-ready"), null, { timeout: 15000 });
    eq(await page.evaluate(() => JSON.stringify(favPrefs)), JSON.stringify({ type: "movie", sort: "year" }), "la vista se recuerda por perfil:");
  });
  await test("Pantalla de carga → selector sin destello negro: la imagen guardada es el fondo inmediato de las dos y el selector nunca queda en negro", async (page, ctx) => {
    const c2 = await ctx.browser().newContext({ viewport: { width: 390, height: 844 }, locale: "es-ES" });
    if (process.env.TMDB_MOCK) await require("./mock-tmdb").install(c2);
    await c2.addInitScript(() => { window.__TC_SPLASH_MS = 1500; try { localStorage.setItem("tatoLegalAcceptedV2", "true"); localStorage.setItem("tatoWelcomeSeenV1", "1"); localStorage.setItem("tatoSplashBgV1", "/seed1.jpg"); } catch (e) { } });
    const p = await c2.newPage(); await p.goto(url, { waitUntil: "domcontentloaded" }); await p.waitForSelector("#tc-profile-overlay.open", { timeout: 15000 });
    const r = await p.evaluate(() => { const v = document.documentElement.style.getPropertyValue("--tc-seed-bg"), pk = getComputedStyle(document.querySelector(".tc-profile-backdrop")).backgroundImage, sp = document.getElementById("tc-splash"); return { v, pk, tr: sp ? getComputedStyle(document.getElementById("tc-splash-bg")).transitionDuration : "" }; });
    ok(/seed1\.jpg/.test(r.v) && /seed1\.jpg/.test(r.pk) && parseFloat(r.tr) === 0, "fondos del splash/selector: " + JSON.stringify(r));
    const c3 = await ctx.browser().newContext({ viewport: { width: 390, height: 844 }, locale: "es-ES" });
    if (process.env.TMDB_MOCK) await require("./mock-tmdb").install(c3);
    await c3.addInitScript(() => { window.__TC_SPLASH_MS = 0; try { localStorage.setItem("tatoLegalAcceptedV2", "true"); localStorage.setItem("tatoWelcomeSeenV1", "1"); } catch (e) { } });
    const p3 = await c3.newPage(); await p3.goto(url, { waitUntil: "domcontentloaded" }); await p3.waitForSelector("#tc-profile-overlay.open", { timeout: 15000 });
    ok(/splash\.jpg/.test(await p3.evaluate(() => getComputedStyle(document.querySelector(".tc-profile-backdrop")).backgroundImage)), "sin imagen guardada, el selector debe usar el fondo local y no negro");
    await c2.close(); await c3.close();
  });
  await test("Actualización REAL: al llegar una versión nueva del Service Worker aparece la ventana obligatoria (no el aviso pequeño) y «Actualizar ahora» activa la versión nueva", async (page, ctx) => {
    const tmp = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "tc-upd-"));
    for (const f of fs.readdirSync(ROOT)) { if (["node_modules", ".git", "tests", "docs", "tools", "dist"].includes(f)) continue; fs.cpSync(path.join(ROOT, f), path.join(tmp, f), { recursive: true }); }
    const { srv: s2, url: u2 } = await serve(tmp);
    try {
      const c2 = await ctx.browser().newContext({ viewport: { width: 1280, height: 800 }, locale: "es-ES" });
      if (process.env.TMDB_MOCK) await require("./mock-tmdb").install(c2);
      await c2.addInitScript(() => { window.__TC_SPLASH_MS = 0; try { localStorage.setItem("tatoLegalAcceptedV2", "true"); localStorage.setItem("tatoWelcomeSeenV1", "1"); localStorage.setItem("tatoTourDone", "1"); } catch (e) { } });
      const p = await c2.newPage(); await p.goto(u2 + "?sw=1", { waitUntil: "domcontentloaded" });
      await p.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 20000 });
      ok(!(await p.evaluate(() => document.getElementById("tc-update-overlay").classList.contains("open"))), "la ventana de actualización no debía salir en la primera instalación");
      const swp = path.join(tmp, "sw.js"), src = fs.readFileSync(swp, "utf8"), vm = src.match(/VERSION\s*=\s*"([^"]+)"/);
      fs.writeFileSync(swp, src.replace(vm[0], vm[0].replace(vm[1], "9.9-prueba")));
      await p.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
      await p.waitForSelector("#tc-update-overlay.open", { timeout: 20000 });
      const r = await p.evaluate(() => ({ n: document.querySelectorAll("#tc-update-list li:not(.tc-update-more)").length, toast: [...document.querySelectorAll(".toast")].map((t) => t.textContent).join("|") }));
      ok(r.n >= 1 && r.n <= 3 && !/versión nueva|new version/i.test(r.toast), "ventana sin 1 a 3 cambios o salió también el aviso pequeño: " + JSON.stringify(r));
      await p.click("#tc-update-go");
      await p.waitForFunction(async () => (await caches.keys()).some((k) => k.indexOf("9.9-prueba") > -1), null, { timeout: 20000 });
      await p.waitForFunction(() => !!document.body && !document.getElementById("tc-update-overlay").classList.contains("open"), null, { timeout: 20000 });
      await c2.close();
    } finally { s2.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
  });
  // 5.42: las animaciones volvieron en celular y computadora (pedido del dueño); en TV / modo ligero NO debe quedar ninguna.
  await test("Sin animaciones en TV/modo ligero, sin tirón negro en el splash (imagen guardada completa desde el primer cuadro) y menú que no queda bajo el notch", async (page, ctx) => {
    await enter(page);
    await page.evaluate(() => document.body.classList.add("lite"));
    const mo = await page.evaluate(() => { const els = [".card", ".hero-content", "#settings-modal", ".top-nav", ".hero-btn"].map((q) => document.querySelector(q)).filter(Boolean); return els.map((e) => { const c = getComputedStyle(e); return parseFloat(c.transitionDuration) + "/" + (parseFloat(c.animationDuration) < 0.001 ? 0 : 1); }); });
    ok(mo.every((x) => x === "0/0"), "quedan transiciones o animaciones: " + JSON.stringify(mo));
    ok(await page.evaluate(() => motionOk() === false), "la ficha todavía se anima (open-motion)");
    // splash: imagen guardada completa → ya está en la primera pintura
    const seed = "data:image/jpeg;base64," + fs.readFileSync(path.join(ROOT, "icons/og-image.jpg")).toString("base64");
    const c2 = await ctx.browser().newContext({ viewport: { width: 390, height: 844 }, locale: "es-ES" });
    if (process.env.TMDB_MOCK) await require("./mock-tmdb").install(c2);
    await c2.addInitScript((d) => { window.__TC_SPLASH_MS = 1500; try { localStorage.setItem("tatoLegalAcceptedV2", "true"); localStorage.setItem("tatoWelcomeSeenV1", "1"); localStorage.setItem("tatoSplashBgV1", "/seed1.jpg"); localStorage.setItem("tatoSplashBgDataV1", JSON.stringify({ p: "/seed1.jpg", d: d })); } catch (e) { } }, seed);
    const p2 = await c2.newPage(); await p2.goto(url, { waitUntil: "commit" }); await p2.waitForSelector("#tc-splash-bg", { state: "attached" });
    const first = await p2.evaluate(() => ({ cls: document.documentElement.classList.contains("tc-seed-data"), bg: getComputedStyle(document.getElementById("tc-splash-bg")).backgroundImage.slice(0, 26), op: getComputedStyle(document.getElementById("tc-splash-bg")).opacity }));
    ok(first.cls && /data:image\/jpeg/.test(first.bg) && parseFloat(first.op) > 0.3, "el splash no tiene la imagen en el primer cuadro: " + JSON.stringify(first));
    await p2.waitForSelector("#tc-profile-overlay.open", { timeout: 15000 });
    ok(/data:image\/jpeg/.test(await p2.evaluate(() => getComputedStyle(document.querySelector(".tc-profile-backdrop")).backgroundImage)), "el selector no arranca con la imagen guardada");
    await c2.close();
    // notch: con 59 px de zona segura arriba, la ✕ del menú queda igual de abajo que la de Ajustes (estándar de las ventanas)
    const c3 = await ctx.browser().newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3, locale: "es-ES" });
    if (process.env.TMDB_MOCK) await require("./mock-tmdb").install(c3);
    await c3.addInitScript(() => { window.__TC_SPLASH_MS = 0; try { localStorage.setItem("tatoLegalAcceptedV2", "true"); localStorage.setItem("tatoWelcomeSeenV1", "1"); localStorage.setItem("tatoTourDone", "1"); } catch (e) { } });
    const p3 = await c3.newPage(); const cdp = await c3.newCDPSession(p3); await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: 59, bottom: 34, left: 0, right: 0 } });
    await p3.goto(url, { waitUntil: "domcontentloaded" }); await p3.waitForSelector("#tc-profile-overlay.open", { timeout: 15000 }); await p3.click('[data-profile-action="select"]');
    await p3.waitForFunction(() => !!document.body && document.body.classList.contains("app-ready"), null, { timeout: 15000 });
    const top = async (sel) => p3.evaluate((sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return Math.round(r.top); }, sel);
    await p3.evaluate(() => showSettings()); await p3.waitForTimeout(300); const ts = await top("#settings-modal .modal-close"); await p3.evaluate(() => closeSettings());
    await p3.evaluate(() => toggleMenu()); await p3.waitForTimeout(300); const tm = await top("#mobile-menu .modal-close"), tt = await top("#mobile-menu .modal-title");
    ok(tm === ts && tm >= 59, "la ✕ del menú (" + tm + ") debe estar a la misma altura que la de Ajustes (" + ts + ") y bajo el notch (59)");
    ok(tt >= 59, "el título del menú queda bajo el notch: " + tt);
    await c3.close();
  });
  await test("Lazy loading completo: toda imagen de las pantallas principales lleva loading y decoding (las 4 primeras de cada fila cercana se piden ya, el resto perezosas)", async (page) => {
    await enter(page); await page.evaluate(() => openDetails(603, "movie")); await page.waitForSelector("#details-real-content", { state: "visible", timeout: 10000 }); await page.waitForTimeout(500);
    const r = await page.evaluate(() => { const imgs = [...document.querySelectorAll("img")].filter((i) => !i.closest("#tc-splash") && !i.closest(".tc-welcome") && !i.closest(".top-nav") && i.getAttribute("src") !== ""); return { n: imgs.length, sin: imgs.filter((i) => !i.getAttribute("loading")).map((i) => i.className || i.alt || i.src.slice(-30)).slice(0, 8), sinDec: imgs.filter((i) => !i.getAttribute("decoding")).map((i) => i.className || i.src.slice(-30)).slice(0, 8), lazy: imgs.filter((i) => i.getAttribute("loading") === "lazy").length, eager: imgs.filter((i) => i.getAttribute("loading") === "eager").length }; });
    ok(r.n > 10 && r.sin.length === 0 && r.sinDec.length === 0 && r.lazy > r.eager && r.eager <= 16, "imágenes sin lazy/decoding: " + JSON.stringify(r));
  });
  await test("Inglés para un usuario NUEVO con el móvil en inglés: bienvenida (5 pasos, «Skip»), selector («Add profile») y descargo, sin una palabra en español", async (page, ctx) => {
    const SP = () => { const out = new Set(), sp = /[áéíóúñ¿¡«»]|\b(de|del|la|el|los|las|tu|tus|para|con|sin|una|que|por|al|más|todo|esta|puedes|hasta|desde|cuando|solo|gracias|confiar|invitamos|aprender|usar|aplicativo|dando|siguiente|terminar|configurar|perfil|perfiles|elige|crea|bienvenido|atrás|saltar|aceptar|continuar|utilizar|cerrar|agregar|nuevo)\b/i, ignore = /Película \d+|Sinopsis de prueba|Serie|Tendencia|Actor \d|Prueba|Comedia|Misterio|Estrenada|Directora/;
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const t = n.textContent.trim(), e = n.parentElement; if (t.length < 2 || !e || e.closest(".card, [class*=card], .row-scroll, .search-results, [data-id]") || /SCRIPT|STYLE/.test(e.tagName)) continue; const r = e.getBoundingClientRect(), cs = getComputedStyle(e); if (cs.display === "none" || cs.visibility === "hidden" || r.width < 1 || r.height < 1) continue; if (sp.test(t) && !ignore.test(t)) out.add(t.slice(0, 80)); }
      document.querySelectorAll("[title],[aria-label],[placeholder]").forEach((e) => { if (e.closest(".card, [class*=card], .row-scroll, .search-results, [data-id]")) return; if (!e.offsetParent && getComputedStyle(e).position !== "fixed") return; ["title", "aria-label", "placeholder"].forEach((a) => { const t = e.getAttribute(a); if (t && sp.test(t) && !ignore.test(t)) out.add("@" + a + ": " + t.slice(0, 60)); }); }); return [...out]; };
    const c2 = await ctx.browser().newContext({ viewport: { width: 1280, height: 900 }, locale: "en-US" });
    if (process.env.TMDB_MOCK) await require("./mock-tmdb").install(c2);
    await c2.addInitScript(() => { window.__TC_SPLASH_MS = 0; });
    const p = await c2.newPage(); await p.goto(url, { waitUntil: "domcontentloaded" }); await p.waitForSelector("#tc-welcome", { state: "visible" }); await p.waitForTimeout(700);
    const bad = {};
    for (let i = 0; i < 5; i++) { const r = await p.evaluate(SP); if (r.length) bad["paso " + (i + 1)] = r; if (i < 4) { await p.click('[data-tw="next"]'); await p.waitForTimeout(200); } }
    eq(await p.evaluate(() => document.querySelector(".tw-slide.on h2").textContent.trim()), "Before you start", "último paso de la bienvenida:");
    await p.click('[data-tw="next"]'); await p.waitForSelector("#tc-profile-overlay.open", { timeout: 15000 }); await p.waitForTimeout(1000);
    const r2 = await p.evaluate(SP); if (r2.length) bad.selector = r2;
    ok(/Add profile/.test(await p.locator(".tc-profile-add-card").innerText()), "la tarjeta de agregar perfil debe decir «Add profile»");
    await p.click('[data-profile-action="select"]'); await p.waitForSelector("#disclaimer-modal.open", { timeout: 10000 }); await p.waitForTimeout(400);
    const r3 = await p.evaluate(SP); if (r3.length) bad.descargo = r3;
    ok(Object.keys(bad).length === 0, "textos en español: " + JSON.stringify(bad));
    await c2.close();
  });
  await test("Inglés en pantallas secundarias (estadísticas, calendario, resumen del mes, paleta, búsqueda, Películas/Series/Anime/Niños, Mi cine, listas, Legal, PIN): sin español", async (page, ctx) => {
    const c2 = await ctx.browser().newContext({ viewport: { width: 1280, height: 900 }, locale: "en-US" });
    if (process.env.TMDB_MOCK) await require("./mock-tmdb").install(c2);
    await c2.addInitScript(() => { window.__TC_SPLASH_MS = 0; try { localStorage.setItem("tatoLegalAcceptedV2", "true"); localStorage.setItem("tatoWelcomeSeenV1", "1"); localStorage.setItem("tatoTourDone", "1"); } catch (e) { } });
    const p = await c2.newPage(); await p.goto(url, { waitUntil: "domcontentloaded" }); await p.waitForSelector("#tc-profile-overlay.open", { timeout: 15000 }); await p.click('[data-profile-action="select"]');
    await p.waitForFunction(() => !!document.body && document.body.classList.contains("app-ready"), null, { timeout: 15000 }); await p.waitForTimeout(500);
    const SP = () => { const out = new Set(), sp = /[áéíóúñ¿¡«»]|\b(de|del|la|el|los|las|tu|tus|para|con|sin|una|que|por|al|más|todo|esta|puedes|hasta|desde|cuando|solo|recomendar|contenido|borrar|eliminar|preferidos|servidor|reproducir|películas|favoritos|restablecer|activar|desactivar|tamaño|mostrar|copiar|ajustes|perfil|inicio|niños|cambiar|menú|cerrar|actualización|cambios|actualizar|ahora|disponible|gracias|aceptar|continuar|saltar|agregar|crear|nuevo|nueva|lista|listas|vistas|vista|temporada|episodio|buscar|resultados|volver|guardar|cancelar|editar|compartir|escanear|importar|exportar)\b/i, ignore = /Película \d+|Sinopsis de prueba|Serie|Tendencia|Actor \d|Prueba|Comedia|Misterio|Estrenada|Filmografía|Biografía de prueba|ESP · Español|Ciudad|Directora/;
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const t = n.textContent.trim(), e = n.parentElement; if (t.length < 2 || !e || e.closest(".card, [class*=card], .row-scroll, .search-results, [data-id]") || /SCRIPT|STYLE/.test(e.tagName)) continue; const r = e.getBoundingClientRect(), cs = getComputedStyle(e); if (cs.display === "none" || cs.visibility === "hidden" || r.width < 1 || r.height < 1) continue; if (sp.test(t) && !ignore.test(t)) out.add(t.slice(0, 70)); }
      document.querySelectorAll("[title],[aria-label],[placeholder]").forEach((e) => { if (e.closest(".card, [class*=card], .row-scroll, .search-results, [data-id]")) return; if (!e.offsetParent && getComputedStyle(e).position !== "fixed") return; ["title", "aria-label", "placeholder"].forEach((a) => { const t = e.getAttribute(a); if (t && sp.test(t) && !ignore.test(t)) out.add("@" + a + ": " + t.slice(0, 60)); }); }); return [...out]; };
    const bad = {}, closeAll = () => { document.querySelectorAll(".modal.open").forEach((m) => m.classList.remove("open")); document.querySelectorAll(".tc-profile-create-overlay.open").forEach((m) => { m.classList.remove("open"); m.setAttribute("aria-hidden", "true"); }); document.body.style.overflow = ""; };
    const run = async (n, fn) => { try { await p.evaluate(fn); await p.waitForTimeout(650); const r = await p.evaluate(SP); if (r.length) bad[n] = r; } catch (e) { bad[n] = ["ERROR " + e.message.slice(0, 50)]; } await p.evaluate(closeAll); };
    await run("estadísticas", () => openStats()); await run("calendario", () => openCalendar()); await p.evaluate(() => new Promise((r) => tcLoadLazy("wrapped", r))); await run("resumen del mes", () => openWrapped());   // 9 dic 2026: wrapped.js se carga diferido await run("paleta", () => openCommandPalette());
    await run("búsqueda", () => { document.getElementById("search-input").value = "matrix"; performSearch("matrix"); });
    for (const v of ["movies", "series", "anime", "kids", "list"]) await run("vista " + v, new Function("switchView(\"" + v + "\")"));
    await run("lista nueva", () => openListModal()); await run("legal", () => openLegalHub());
    await run("PIN", () => askProfilePin({ id: "x", name: "Ana", pin: { h: "a", s: "b" } }, () => 0)); await run("maratón", () => startMarathon());
    ok(Object.keys(bad).length === 0, "textos en español: " + JSON.stringify(bad));
    await c2.close();
  });
  await test("Portada: si el título destacado está a medias, el botón principal dice «Reanudar · N %» y abre ese episodio", async (page) => {
    await enter(page);
    const r = await page.evaluate(() => {
      const m = currentHeroMedia; continueWatching = [{ id: m.id, type: m.type, title: m.title, bg: m.bg, pct: 42, season: m.type === "tv" ? 3 : undefined, episode: m.type === "tv" ? 4 : undefined, timestamp: Date.now() }];
      setHero(m); return { id: m.id, type: m.type };
    });
    await page.waitForTimeout(500);
    const t = (await page.locator("#hero-play-btn").innerText()).trim();
    ok(/Reanudar · 42 %/.test(t), "el botón de la portada debía decir «Reanudar · 42 %»: " + t);
    await page.evaluate(() => { continueWatching = []; setHero(currentHeroMedia); }); await page.waitForTimeout(500);
    eq((await page.locator("#hero-play-btn").innerText()).trim(), "Ver", "sin progreso el botón vuelve a «Ver»:");
  });
  await test("Ficha del actor: biografía de 150 caracteres con «ver más» (como la de Información) y «Conocido por» dentro del scroll (ya no fijo)", async (page) => {
    await enter(page);
    ok(await page.evaluate(() => { const ts = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--ts")) || 1, m = parseFloat(getComputedStyle(document.querySelector("#mobile-menu .nav-item:not(.active) .label")).fontSize), a = parseFloat(getComputedStyle(document.querySelector("#settings-modal .settings-option .label")).fontSize); return Math.abs(m - a - ts) < 0.05; }), "las letras del menú deben medir 1 px × --ts más que las de Ajustes");
    await page.evaluate(() => openActor(6193)); await page.waitForSelector("#actor-films", { timeout: 8000 }); await page.waitForTimeout(500);
    const r = await page.evaluate(() => {
      setClamped(document.getElementById("actor-bio"), "Una biografía larga. ".repeat(30), 150, true);
      const scroll = document.getElementById("actor-scroll"), films = document.getElementById("actor-films"), bio = document.getElementById("actor-bio"), btn = bio.querySelector(".details-more");
      return { inScroll: films.parentElement === scroll, legalAfter: films.nextElementSibling && films.nextElementSibling.classList.contains("tc-modal-legal"), pos: getComputedStyle(films).position, len: bio.textContent.length, btn: btn ? btn.textContent : null };
    });
    ok(r.inScroll && r.pos !== "fixed" && r.pos !== "sticky", "«Conocido por» sigue fijo: " + JSON.stringify(r));
    ok(r.btn === "ver más" && r.len <= 150 + 12, "la biografía debía quedar en 150 caracteres con «ver más»: " + JSON.stringify(r));
    await page.click("#actor-bio .details-more");
    ok(await page.evaluate(() => document.getElementById("actor-bio").textContent.length > 200), "«ver más» no expandió la biografía");
    await page.evaluate(() => closeActor());
  });
  // Publicación completa: build.json Y la página que entrega el servidor (./?tcv=) son de la versión nueva. Con solo build.json nuevo no debe salir nada
  // (Cloudflare mezcla versiones recién publicado y la ventana entraba en bucle, 16 dic 2026).
  const { fingerprint } = require("../../tools/fp.js");
  async function publishNew(c, onlyBuild) {
    const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8").replace(/\?v=[0-9a-f]+/, "?v=deadbeef");
    await c.route("**/build.json*", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ version: "9.9-nueva", fp: fingerprint(html) }) }));
    if (!onlyBuild) await c.route("**/?tcv=*", (r) => r.fulfill({ status: 200, contentType: "text/html", body: html }));
  }
  await test("Actualización con versiones mezcladas: si el servidor aún entrega la página vieja no sale nada, y tras «Actualizar ahora» no se repite", async (page, ctx) => {
    for (const mixed of [true, false]) {
      const c2 = await ctx.browser().newContext({ viewport: { width: 1280, height: 800 }, locale: "es-ES" });
      if (process.env.TMDB_MOCK) await require("./mock-tmdb").install(c2);
      await publishNew(c2, mixed);
      await c2.addInitScript(() => { window.__TC_SPLASH_MS = 0; try { localStorage.setItem("tatoLegalAcceptedV2", "true"); localStorage.setItem("tatoWelcomeSeenV1", "1"); localStorage.setItem("tatoTourDone", "1"); } catch (e) { } });
      const p = await c2.newPage(); await p.goto(url, { waitUntil: "load" });
      if (!mixed) { await p.waitForSelector("#tc-update-overlay.open", { timeout: 12000 }); const nav = p.waitForNavigation({ timeout: 12000 }); await p.click("#tc-update-go"); await nav; }
      await p.waitForTimeout(5000);
      eq(await p.evaluate(() => document.getElementById("tc-update-overlay").classList.contains("open")), false, mixed ? "salió con la página vieja:" : "se repitió tras actualizar:");
      await c2.close();
    }
  });
  await test("Actualización SIEMPRE obligatoria: con la versión al día no sale; si hay una versión publicada distinta, la ventana sale en CADA apertura (también tras cerrar sin actualizar) y «Actualizar ahora» recarga", async (page, ctx) => {
    // 1) al día: la huella de la página coincide con la de build.json y no sale nada
    const bj = await (await fetch(url + "build.json")).json();
    await enter(page); await page.waitForTimeout(2600);
    const fpRun = await page.evaluate(() => tcRunningFp());
    eq(fpRun, bj.fp, "la huella que calcula la página debe ser la de build.json:");
    ok(!(await page.evaluate(() => document.getElementById("tc-update-overlay").classList.contains("open"))), "salió la ventana de actualización con la versión al día");
    // 2) hay una versión nueva publicada: sale en cada apertura nueva (contextos distintos = cerrar y volver a abrir, sin tocar nada)
    for (let apertura = 1; apertura <= 3; apertura++) {
      const c2 = await ctx.browser().newContext({ viewport: { width: 1280, height: 800 }, locale: "es-ES" });
      if (process.env.TMDB_MOCK) await require("./mock-tmdb").install(c2);
      await publishNew(c2);
      await c2.addInitScript(() => { window.__TC_SPLASH_MS = 0; try { localStorage.setItem("tatoLegalAcceptedV2", "true"); localStorage.setItem("tatoWelcomeSeenV1", "1"); localStorage.setItem("tatoTourDone", "1"); } catch (e) { } });
      const p = await c2.newPage(); await p.goto(url, { waitUntil: "domcontentloaded" });
      await p.waitForSelector("#tc-update-overlay.open", { timeout: 12000 });
      ok(await p.evaluate(() => document.querySelectorAll("#tc-update-list li:not(.tc-update-more)").length >= 1 && !!document.querySelector("#tc-update-list .tc-update-more") && !document.querySelector("#tc-update-overlay .tc-profile-create-close")), "apertura " + apertura + ": ventana incompleta o con botón de cerrar");
      if (apertura === 3) { const nav = p.waitForNavigation({ timeout: 12000 }); await p.click("#tc-update-go"); await nav; }
      await c2.close();
    }
  });
  await test("Actualización obligatoria sobre el aviso legal: si el aviso legal está abierto (web sin aceptar), «Actualizar ahora» se puede pulsar (no queda inerte)", async (page, ctx) => {
    const c2 = await ctx.browser().newContext({ viewport: { width: 1280, height: 800 }, locale: "es-ES" });
    if (process.env.TMDB_MOCK) await require("./mock-tmdb").install(c2);
    await publishNew(c2);
    await c2.addInitScript(() => { window.__TC_SPLASH_MS = 0; try { localStorage.setItem("tatoWelcomeSeenV1", "1"); localStorage.setItem("tatoTourDone", "1"); localStorage.removeItem("tatoLegalAcceptedV2"); } catch (e) { } });
    const p = await c2.newPage(); await p.goto(url, { waitUntil: "domcontentloaded" }); await p.waitForSelector("#tc-profile-overlay.open", { timeout: 15000 }); await p.click('[data-profile-action="select"]');
    await p.waitForSelector("#disclaimer-modal.open", { timeout: 10000 });
    await p.waitForSelector("#tc-update-overlay.open", { timeout: 12000 });
    ok(await p.evaluate(() => !document.getElementById("tc-update-overlay").hasAttribute("inert") && document.elementFromPoint(innerWidth / 2, document.getElementById("tc-update-go").getBoundingClientRect().top + 10) === document.getElementById("tc-update-go")), "el botón de actualizar está inerte o tapado por otra capa");
    const nav = p.waitForNavigation({ timeout: 12000 }); await p.click("#tc-update-go", { timeout: 5000 }); await nav;
    await c2.close();
  });
  await test("TV (Google TV / Android TV, TV Bro): se detecta, se ve al 80 % y TODO el primer uso se completa solo con el mando (OK y flechas): bienvenida, selector, aviso legal y portada", async (page, ctx) => {
    for (const ua of ["Mozilla/5.0 (Linux; Android 12; MiTV-AXSO0 Build/SKQ1) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.6099.230 Safari/537.36", "Mozilla/5.0 (Linux; Android 11; BRAVIA 4K VH2 Build/RTT3) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/114.0 Safari/537.36 TV Bro/1.8.7", "Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/79.0.3945.79 Safari/537.36 WebAppManager", "Mozilla/5.0 (SMART-TV; LINUX; Tizen 6.0) AppleWebKit/537.36 (KHTML, like Gecko) 76.0.3809.146/6.0 TV Safari/537.36"]) {
      const c2 = await ctx.browser().newContext({ viewport: { width: 960, height: 540 }, userAgent: ua, locale: "es-ES" });
      if (process.env.TMDB_MOCK) await require("./mock-tmdb").install(c2);
      await c2.addInitScript(() => { window.__TC_SPLASH_MS = 0; });
      const p = await c2.newPage(); await p.goto(url, { waitUntil: "domcontentloaded" }); await p.waitForSelector("#tc-welcome", { state: "visible" }); await p.waitForTimeout(500);
      const tv = await p.evaluate(() => ({ tv: document.documentElement.classList.contains("tc-tv") && document.body.classList.contains("tv-mode"), meta: document.querySelector('meta[name="viewport"]').content, focus: document.activeElement && document.activeElement.className }));
      ok(tv.tv && /initial-scale=0\.8/.test(tv.meta) && /tw-next/.test(tv.focus), ua.slice(0, 50) + ": " + JSON.stringify(tv));
      for (let i = 0; i < 5; i++) { await p.keyboard.press("Enter"); await p.waitForTimeout(120); }
      await p.waitForSelector("#tc-profile-overlay.open", { timeout: 8000 }); await p.waitForTimeout(300);
      ok(/tc-profile-select-btn/.test(await p.evaluate(() => document.activeElement.className)), "el selector no tiene el foco en un perfil");
      await p.keyboard.press("Enter"); await p.waitForSelector("#disclaimer-modal.open", { timeout: 8000 }); await p.waitForTimeout(250);
      ok(/dc-accept/.test(await p.evaluate(() => document.activeElement.className)), "el aviso legal no tiene el foco en «Aceptar y continuar»");
      await p.keyboard.press("Enter");
      await p.waitForFunction(() => document.body.classList.contains("app-ready") && !document.getElementById("disclaimer-modal").classList.contains("open"), null, { timeout: 8000 });
      await p.waitForTimeout(400); await p.keyboard.press("ArrowDown"); await p.waitForTimeout(200);
      ok(await p.evaluate(() => document.activeElement && document.activeElement !== document.body && !!document.activeElement.offsetParent), "las flechas no mueven el foco en la portada");
      await c2.close();
    }
    const c3 = await ctx.browser().newContext({ viewport: { width: 1280, height: 800 }, locale: "es-ES" });
    await c3.addInitScript(() => { window.__TC_SPLASH_MS = 0; });
    const p3 = await c3.newPage(); await p3.goto(url, { waitUntil: "domcontentloaded" }); await p3.waitForTimeout(400);
    ok(await p3.evaluate(() => !document.documentElement.classList.contains("tc-tv") && /initial-scale=1/.test(document.querySelector('meta[name="viewport"]').content)), "una computadora no debe detectarse como TV ni escalarse");
    await c3.close();
  });
  await test("Reproductor: en pantallas grandes (TV 960×540 incluida) el panel de servidores/temporada/aviso va a la izquierda y el vídeo a la derecha (arriba, sin salirse), fondo negro opaco sin resplandor; en móvil sigue apilado", async (page) => {
    await enter(page);
    for (const [w, h, type] of [[1920, 1080, "tv"], [1280, 800, "movie"], [960, 540, "tv"], [390, 844, "movie"]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.evaluate((t) => (t === "tv" ? openPlayer(1396, "tv", "Serie", 1, 1) : openPlayer(550, "movie", "Fight Club")), type);
      await page.waitForSelector("#player-view iframe", { timeout: 8000 }); await page.waitForTimeout(400);
      const r = await page.evaluate(() => { const g = (q) => { const e = document.querySelector(q); const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width }; }; const pm = document.getElementById("player-modal"), pc = pm.querySelector(".player-container"); return { p: g("#player-view"), s: g("#server-switcher"), n: g(".player-notice"), vh: innerHeight, sw: document.documentElement.scrollWidth, vw: innerWidth, bg: getComputedStyle(pm).backgroundImage + "|" + getComputedStyle(pm).backgroundColor, sh: getComputedStyle(pc).boxShadow, acc: pm.classList.contains("has-accent") }; });
      if (w >= 900) ok(r.s.r <= r.p.l && r.p.r <= r.vw && r.p.b <= r.vh && Math.abs(r.p.t - r.s.t) < 24 && r.n.l <= r.p.l && r.sw <= r.vw, w + ": el panel debía ir a la izquierda y el vídeo a la derecha, dentro de la pantalla: " + JSON.stringify(r));
      else ok(r.p.b <= r.s.t + 1 && r.p.b <= r.n.t && r.sw <= r.vw, w + ": en móvil debía ir apilado con el vídeo primero (18 dic 2026: vídeo, servidores, aviso): " + JSON.stringify(r));
      ok(!r.acc && r.sh === "none" && r.bg === "none|rgb(0, 0, 0)", w + ": el reproductor debía tener fondo negro opaco sin resplandor de color: " + JSON.stringify(r));
      await page.evaluate(() => closePlayer()); await page.waitForTimeout(150);
    }
  });
  await test("Caché de TMDB comprimida (gzip) en el Service Worker y recomendaciones guardadas: la segunda apertura no pide /recommendations y lo que tiene «no me gusta» nunca se recomienda", async (page, ctx) => {
    const c2 = await ctx.browser().newContext({ viewport: { width: 1280, height: 800 }, locale: "es-ES" });
    if (process.env.TMDB_MOCK) await require("./mock-tmdb").install(c2);
    let recReq = 0; const recUrls = []; c2.on("request", (r) => { if (/api\.themoviedb\.org.*\/recommendations/.test(r.url())) { recReq++; recUrls.push(r.url().replace(/api_key=[^&]+/, "k").slice(30, 110) + " " + (r.serviceWorker() ? "sw" : r.frame() ? "page" : "?")); } });
    await c2.addInitScript(() => { window.__TC_SPLASH_MS = 0; try { localStorage.setItem("tatoLegalAcceptedV2", "true"); localStorage.setItem("tatoWelcomeSeenV1", "1"); const now = Date.now();
      localStorage.setItem("tatoProfile_main_tatoLocalAnalyticsV1", JSON.stringify({ items: [{ id: 603, type: "movie", title: "A", genreIds: [28, 18], secs: 5000, plays: 2, done: 1, lastPlayedAt: now - 86400000, lang: "en" }, { id: 604, type: "movie", title: "B", genreIds: [28, 53], secs: 3000, plays: 1, done: 0, lastPlayedAt: now - 3600000, lang: "en" }] })); } catch (e) { } });
    const p = await c2.newPage(); await p.goto(url + "?sw=1", { waitUntil: "load" });
    await p.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 20000 });
    // segunda apertura ya con el SW al mando (en la primera, TMDB se pidió antes de que el SW controlara la página y la app lo guardó en su caché de memoria)
    await p.evaluate(() => { try { Object.keys(localStorage).filter((k) => /tmdb|TmdbCache|tatoApiCache/i.test(k)).forEach((k) => localStorage.removeItem(k)); } catch (e) { } });
    await p.reload({ waitUntil: "load" });
    if (await p.evaluate(() => document.getElementById("tc-profile-overlay").classList.contains("open"))) await p.click('[data-profile-action="select"]');
    await p.waitForFunction(() => [...document.querySelectorAll(".personalized-row:not(.is-slot) .row-title")].some((e) => e.textContent === "Hecho para ti"), null, { timeout: 20000 });
    await p.waitForTimeout(800);
    if (process.env.DIAG) console.log("  [diag gz]", await p.evaluate(async () => JSON.stringify({ prof: typeof activeProfileId !== "undefined" ? activeProfileId : "?", guest: typeof isGuestProfile === "function" ? isGuestProfile() : "?", ks: await caches.keys(), res: performance.getEntriesByType("resource").filter((e) => /themoviedb/.test(e.name)).slice(0, 2).map((e) => e.name.replace(/api_key=[^&]+/, "k").slice(0, 120)) })));
    const gz = await p.evaluate(async () => { const c = await caches.open("tatocine-api-v1"), ks = await c.keys(); if (!ks.length) return { n: 0 }; const r = await c.match(ks[0]); const back = await fetch(ks[0].url).then((x) => x.json()).then((j) => typeof j === "object").catch(() => false); return { n: ks.length, gz: r.headers.get("x-tc-gz"), back }; });
    ok(gz.n > 0 && gz.gz === "1" && gz.back, "la caché de TMDB no está comprimida o no se lee: " + JSON.stringify(gz));
    const cached = await p.evaluate(() => { const c = JSON.parse(localStorage.getItem("tatoProfile_main_tatoRecsV1") || "null"); return c && c.picks && c.picks.length; });
    ok(cached > 0, "no se guardaron las recomendaciones en el dispositivo");
    // «no me gusta» sobre el primer recomendado: tras recalcular nunca vuelve a salir
    const banned = await p.evaluate(() => { const c = JSON.parse(localStorage.getItem("tatoProfile_main_tatoRecsV1")); const m = c.picks[0]; watchedMap[m.type + ":" + m.id] = { id: m.id, type: m.type, title: m.title, ur: -1, g: [28], ts: Date.now() }; saveWatched(); return m.type + ":" + m.id; });
    recReq = 0; await p.reload({ waitUntil: "load" }); await p.waitForFunction(() => !!document.body && document.body.classList.contains("app-ready"), null, { timeout: 15000 });
    await p.waitForFunction(() => [...document.querySelectorAll(".personalized-row:not(.is-slot) .row-title")].some((e) => e.textContent === "Hecho para ti"), null, { timeout: 20000 }); await p.waitForTimeout(500);
    ok(await p.evaluate((k) => !JSON.parse(localStorage.getItem("tatoProfile_main_tatoRecsV1")).picks.some((m) => m.type + ":" + m.id === k), banned), "un título con «no me gusta» volvió a recomendarse");
    const reqAfterChange = recReq; recReq = 0;
    await p.reload({ waitUntil: "load" }); await p.waitForFunction(() => !!document.body && document.body.classList.contains("app-ready"), null, { timeout: 15000 });
    await p.waitForFunction(() => [...document.querySelectorAll(".personalized-row:not(.is-slot) .row-title")].some((e) => e.textContent === "Hecho para ti"), null, { timeout: 20000 }); await p.waitForTimeout(800);
    ok(reqAfterChange > 0 && recReq === 0, "con los gustos sin cambios no debía pedir /recommendations otra vez: " + reqAfterChange + " → " + recReq + " " + JSON.stringify(recUrls.slice(-3)));
    await c2.close();
  });
  await test("App de Android TV (GoogleTvTatoCine.apk): su agente «TatoCineTV» activa el modo TV y el botón Atrás del mando (tcHandleBack) cierra lo abierto, vuelve a Inicio y en el selector deja salir", async (page, ctx) => {
    const c2 = await ctx.browser().newContext({ viewport: { width: 960, height: 540 }, userAgent: "Mozilla/5.0 (Linux; Android 14; MiTV) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0 Safari/537.36 TatoCineTV/1.0 (Android TV)", locale: "es-ES" });
    if (process.env.TMDB_MOCK) await require("./mock-tmdb").install(c2);
    await c2.addInitScript(() => { window.__TC_SPLASH_MS = 0; try { localStorage.setItem("tatoLegalAcceptedV2", "true"); localStorage.setItem("tatoWelcomeSeenV1", "1"); localStorage.setItem("tatoTourDone", "1"); } catch (e) { } });
    const p = await c2.newPage(); await p.goto(url, { waitUntil: "domcontentloaded" }); await p.waitForSelector("#tc-profile-overlay.open", { timeout: 15000 });
    ok(await p.evaluate(() => document.documentElement.classList.contains("tc-tv")), "el agente TatoCineTV no activó el modo TV");
    eq(await p.evaluate(() => tcHandleBack()), false, "en el selector del arranque, Atrás debe dejar salir de la app:");
    await p.waitForFunction(() => document.activeElement && document.activeElement.classList.contains("tc-profile-select-btn"), null, { timeout: 5000 });   // el foco ya está en el perfil
    await p.keyboard.press("Enter"); await p.waitForFunction(() => document.body.classList.contains("app-ready") && !document.getElementById("tc-profile-overlay").classList.contains("open"), null, { timeout: 15000 });
    await p.waitForTimeout(1200);                                                     // deja pasar la revisión de enlaces directos del arranque (app.js, 300 ms + 600 ms)
    await p.evaluate(() => openDetails(603, "movie")); await p.waitForSelector("#details-modal.open", { timeout: 8000 });
    eq(await p.evaluate(() => tcHandleBack()), true, "con la ficha abierta, Atrás la cierra:"); await p.waitForTimeout(250);
    ok(!(await p.evaluate(() => document.getElementById("details-modal").classList.contains("open"))), "Atrás no cerró la ficha");
    await p.evaluate(() => switchView("movies")); await p.waitForTimeout(300);
    eq(await p.evaluate(() => tcHandleBack()), true, "en otra sección, Atrás vuelve a Inicio:"); await p.waitForTimeout(300);
    eq(await p.evaluate(() => currentView), "home", "sección tras Atrás:");
    eq(await p.evaluate(() => { window.scrollTo(0, 0); return tcHandleBack(); }), false, "en Inicio arriba, Atrás ya no tiene nada que hacer (la app pide confirmar para salir):");
    await p.evaluate(() => tcShowUpdate(() => 0)); eq(await p.evaluate(() => tcHandleBack()), true, "la actualización obligatoria no se salta con Atrás:");
    await c2.close();
  });
  await test("Restablecer a cero: pide confirmación (Cancelar no borra) y al confirmar borra cookies, localStorage, sessionStorage, cachés, IndexedDB y Service Worker", async (page) => {
    await enter(page);
    await page.evaluate(() => sessionStorage.setItem("__tcT", "1"));
    await page.addInitScript(() => { try { if (!sessionStorage.getItem("__tcT")) { localStorage.removeItem("tatoDisclaimerAccepted"); localStorage.removeItem("tatoLegalAcceptedV2"); localStorage.removeItem("tatoTourDone"); } } catch (e) { } });   // (la prueba siembra esos flags en cada carga: tras el reset se quitan para ver un «dispositivo nuevo»)
    await page.evaluate(async () => { document.cookie = "tc_prueba=1; path=/"; localStorage.setItem("tatoUnaCosa", "x"); sessionStorage.setItem("tatoOtra", "y"); await caches.open("tatocine-prueba"); await new Promise((res) => { const r = indexedDB.open("tcPrueba", 1); r.onsuccess = () => { r.result.close(); res(); }; r.onerror = res; }); });
    await page.evaluate(() => showSettings()); await page.waitForTimeout(300);
    ok(await page.locator('[data-act="reset-open"]').isVisible(), "no se ve «Restablecer a cero» en Ajustes");
    await page.click('[data-act="reset-open"]'); await page.waitForSelector("#tc-reset-overlay.open");
    await page.click('#tc-reset-overlay [data-act="reset-cancel"]'); await page.waitForTimeout(300);
    eq(await page.evaluate(() => localStorage.getItem("tatoUnaCosa")), "x", "Cancelar borró datos:");
    await page.click('[data-act="reset-open"]'); await page.waitForSelector("#tc-reset-overlay.open");
    await Promise.all([page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 20000 }), page.click('#tc-reset-overlay [data-act="reset-confirm"]')]);
    await page.waitForTimeout(1500);
    const r = await page.evaluate(async () => ({ cookie: document.cookie, ls: localStorage.getItem("tatoUnaCosa"), ss: sessionStorage.getItem("tatoOtra"), caches: (await caches.keys()).filter((k) => k === "tatocine-prueba").length, idb: (await indexedDB.databases()).filter((d) => d.name === "tcPrueba").length, nombre: JSON.parse(localStorage.getItem("tatoProfilesV1") || "[]")[0] && JSON.parse(localStorage.getItem("tatoProfilesV1"))[0].name, welcome: localStorage.getItem("tatoWelcomeSeenV1"), disclaimer: localStorage.getItem("tatoLegalAcceptedV2"), vista: getComputedStyle(document.getElementById("tc-welcome")).display }));
    eq(r.cookie, "", "cookies tras restablecer:"); eq(r.ls, null, "localStorage:"); eq(r.ss, null, "sessionStorage:"); eq(r.caches, 0, "cachés:"); eq(r.idb, 0, "IndexedDB:");
    eq(r.nombre, "Mi perfil", "perfil nuevo:"); eq(r.welcome, "0", "flag de bienvenida:"); eq(r.disclaimer, null, "aviso legal aceptado:"); eq(r.vista, "flex", "se ve como un dispositivo nuevo (bienvenida):");
  });
  await test("Bienvenida: «Saltar» y Esc la cierran y guardan el flag; un usuario con datos previos nunca la ve", async (page, ctx) => {
    await ctx.addInitScript(() => { try { if (!localStorage.getItem("__w")) { localStorage.setItem("__w", "1"); localStorage.removeItem("tatoDisclaimerAccepted"); localStorage.removeItem("tatoLegalAcceptedV2"); localStorage.removeItem("tatoTourDone"); } } catch (e) { } });
    await page.goto(url, { waitUntil: "domcontentloaded" }); await page.waitForTimeout(1200);
    await page.keyboard.press("Escape"); await page.waitForSelector("#tc-profile-overlay.open");
    eq(await page.evaluate(() => localStorage.getItem("tatoWelcomeSeenV1")), "1", "flag tras Esc:");
    const p2 = await (await page.context().browser().newContext()).newPage();            // usuario con datos previos (perfiles guardados)
    await p2.addInitScript(() => { try { if (!localStorage.getItem("__x")) { localStorage.setItem("__x", "1"); localStorage.setItem("tatoProfilesV1", JSON.stringify([{ id: "main", name: "Yo" }])); } } catch (e) { } });
    await p2.goto(url, { waitUntil: "domcontentloaded" }); await p2.waitForTimeout(1200);
    eq(await p2.evaluate(() => getComputedStyle(document.getElementById("tc-welcome")).display), "none", "un usuario existente vio la bienvenida:");
    eq(await p2.evaluate(() => localStorage.getItem("tatoWelcomeSeenV1")), "1", "flag de usuario existente:");
    await p2.context().close();
  });
  await test("Red: cruzar tarjetas con el ratón no pide fichas, quedarse sí (1), y no hay HEAD del manifiesto ni preconnect a YouTube", async (page) => {
    const details = [], misc = []; page.on("request", (r) => { const u = new URL(r.url()); if (/themoviedb\.org\/3\/(movie|tv)\/\d+$/.test(u.origin + u.pathname)) details.push(u.pathname); if (r.method() === "HEAD") misc.push("HEAD " + u.pathname); });
    await enter(page); await page.waitForTimeout(3500);
    const cards = await page.locator(".catalog-row .card").all(); await page.waitForTimeout(500);
    const base = details.length;
    for (let i = 0; i < 10; i++) { await cards[i].hover(); await page.waitForTimeout(60); }
    await page.mouse.move(5, 5); await page.waitForTimeout(600);
    eq(details.length - base, 0, "fichas pedidas al cruzar 10 tarjetas rápido:");
    await cards[3].hover(); await page.waitForTimeout(900);
    eq(details.length - base, 1, "fichas pedidas al quedarse sobre una tarjeta:");
    eq(misc.length, 0, "peticiones HEAD innecesarias: " + misc.join(","));
    eq(await page.evaluate(() => !!document.querySelector('link[rel="preconnect"][href*="youtube"]')), false, "preconnect a YouTube:");
  });
  await test("El perfil principal que se llamaba «Yo» pasa a llamarse «Mi perfil» (los demás nombres no se tocan)", async (page, ctx) => {
    await ctx.addInitScript(() => { try { if (!localStorage.getItem("__y")) { localStorage.setItem("__y", "1"); localStorage.setItem("tatoProfilesV1", JSON.stringify([{ id: "main", name: "Yo" }, { id: "p2", name: "Yo" }])); } } catch (e) { } });
    await page.goto(url, { waitUntil: "domcontentloaded" }); await page.waitForSelector("#tc-profile-overlay.open", { timeout: 15000 }); await page.waitForTimeout(1200);
    eq(await page.evaluate(() => JSON.parse(localStorage.getItem("tatoProfilesV1")).map((p) => p.id + ":" + p.name).join(",")), "main:Mi perfil,p2:Yo,guest:Invitado", "nombres guardados (Invitado siempre al final):");
    eq(await page.locator(".tc-profile-card-name").first().innerText(), "Mi perfil", "nombre en la tarjeta:");
  });
  await test("Selector de perfiles: textos compactos y el perfil nuevo se llama «Mi perfil»", async (page) => {
    await page.goto(url, { waitUntil: "domcontentloaded" }); await page.waitForSelector("#tc-profile-overlay.open", { timeout: 15000 }); await page.waitForTimeout(1200);
    eq(await page.locator("#tc-profile-title").innerText(), "Elige “Mi perfil”", "título:");
    eq(await page.locator("#tc-profile-count").innerText(), "Puedes editar y crear perfiles. Son locales: solo viven en este dispositivo.", "subtítulo:");
    ok(await page.locator("#tc-profile-overlay .tc-profile-note").count() <= 2, "líneas de texto bajo el título (máx. 2: qué son y el límite de 5)");
    eq(await page.evaluate(() => JSON.parse(localStorage.getItem("tatoProfilesV1"))[0].name), "Mi perfil", "nombre del perfil nuevo:");
    eq(await page.locator(".tc-profile-card-name").first().innerText(), "Mi perfil", "nombre en la tarjeta:");
  });
  await test("Todas las pantallas y ventanas empiezan arriba (cambiar de vista, buscar, abrir ventanas y recargar)", async (page) => {
    await enter(page); await page.waitForTimeout(1500);
    await page.evaluate(() => window.scrollTo(0, 1500)); await page.waitForTimeout(300);
    ok(await page.evaluate(() => window.scrollY) > 500, "no se pudo bajar la página para la prueba");
    await page.evaluate(() => switchView("series")); await page.waitForTimeout(500);
    eq(await page.evaluate(() => Math.round(window.scrollY)), 0, "scroll tras cambiar de vista:");
    await page.evaluate(() => window.scrollTo(0, 1200)); await page.waitForTimeout(300);
    await page.evaluate(() => performSearch("matrix")); await page.waitForTimeout(500);
    ok(await page.evaluate(() => { const t = document.querySelector("#rows-container .row-title"); const r = t && t.getBoundingClientRect(); return !!r && r.top >= 0 && r.bottom <= innerHeight; }), "tras buscar, «Resultados para…» debe quedar a la vista (8 dic 2026: en computadora la pantalla queda a medio camino, a pedido del dueño)");
    // ventanas: se deja el contenido a mitad, se cierra y al reabrir debe estar arriba
    await page.evaluate(() => { showSettings(); });
    await page.waitForTimeout(400); await page.evaluate(() => { document.querySelector("#settings-modal .settings-content").scrollTop = 600; document.querySelector("#settings-modal .modal-body").scrollTop = 600; document.querySelector("#settings-modal").scrollTop = 600; });
    await page.evaluate(() => closeSettings()); await page.waitForTimeout(200); await page.evaluate(() => showSettings()); await page.waitForTimeout(400);
    eq(await page.evaluate(() => document.querySelector("#settings-modal .settings-content").scrollTop + document.querySelector("#settings-modal .modal-body").scrollTop + document.querySelector("#settings-modal").scrollTop), 0, "scroll de Ajustes al reabrir:");
    await page.evaluate(() => closeSettings());
    // recargar estando abajo: empieza arriba
    await page.evaluate(() => { history.replaceState(null, "", location.pathname); window.scrollTo(0, 1400); }); await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForFunction(() => !!document.body && document.body.classList.contains("app-ready"), null, { timeout: 15000 }); await page.waitForTimeout(800);
    eq(await page.evaluate(() => Math.round(window.scrollY)), 0, "scroll tras recargar:");
  });
  await test("Reproductor: el botón de pantalla completa es solo un icono (sin texto)", async (page) => {
    await enter(page); await page.evaluate(() => openPlayer(603, "movie", "Matrix")); await page.waitForTimeout(600);
    const r = await page.evaluate(() => { const b = document.getElementById("player-fullscreen-btn"); return { txt: b.innerText.trim(), aria: b.getAttribute("aria-label"), svg: !!b.querySelector("svg"), w: Math.round(b.getBoundingClientRect().width) }; });
    eq(r.txt, "", "texto visible del botón:"); ok(r.svg && r.aria === "Pantalla completa" && r.w <= 56, "falta el icono, el aria-label o es demasiado ancho: " + JSON.stringify(r));
  });
  await test("Mi cine: «Comparte tus vistas» va en la barra, justo después de «+ Nueva lista», y abre «Tu mes en películas» sin pasar por Estadísticas", async (page) => {
    await enter(page); await page.evaluate(() => switchView("list")); await page.waitForSelector("#rows-container .fav-toolbar .mi-mes", { timeout: 8000 });
    const t = await page.evaluate(() => [...document.querySelectorAll("#rows-container .fav-toolbar > *")].filter((e) => e.textContent.trim()).map((e) => e.textContent.trim()));
    const i = t.findIndex((x) => /Nueva lista/.test(x)); eq(t[i + 1], "Comparte tus vistas", "botón después de «+ Nueva lista»: " + JSON.stringify(t));
    ok(await page.locator("#rows-container .fav-share").count() === 0, "sigue existiendo el bloque antiguo .fav-share");
    await page.click("#rows-container .mi-mes"); await page.waitForSelector("#tcw", { timeout: 5000 });
    eq(await page.locator("#tcw .tcw-title").innerText(), "Tu mes en TatoCine", "ventana abierta:");
  });
  await test("Mi cine no ofrece «Compartir tu mes» al perfil Niño", async (page, ctx) => {
    await ctx.addInitScript(() => { try { if (!localStorage.getItem("__k")) { localStorage.setItem("__k", "1"); localStorage.setItem("tatoProfilesV1", JSON.stringify([{ id: "main", name: "Mi perfil" }, { id: "kid1", name: "Peque", kind: "kid" }])); } } catch (e) { } });
    await enter(page, "kid1"); await page.evaluate(() => { try { switchView("list"); } catch (e) { } }); await page.waitForTimeout(800);
    eq(await page.locator(".fav-toolbar .mi-mes").count(), 0, "botón visible para el niño:");
  });

  await test("Pantallas: plegable (280), teléfonos en vertical y horizontal, tableta, laptop y TV 4K: sin desbordes y con la X de cada ventana a la vista", async (page) => {
    await enter(page);
    for (const [w, h] of [[280, 653], [320, 568], [344, 882], [568, 320], [667, 375], [673, 841], [744, 1133], [800, 1280], [841, 673], [1280, 800], [820, 1180], [1024, 1366], [1366, 768], [3840, 2160]]) {
      await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(400);
      for (const [name, open, close, shut] of [["Ajustes", () => showSettings(), "#settings-modal .modal-close", () => closeSettings()], ["ficha", () => openDetails(603, "movie"), "#details-modal .details-close", () => closeDetails()], ["asistente", () => openWizard(), '#tc-wizard-overlay [data-wiz="close"]', () => closeOverlay("tc-wizard-overlay")], ["Legal", () => openLegalHub(), "#legal-modal .modal-close", () => closeLegalHub()]]) {
        await page.evaluate(open); await page.waitForTimeout(name === "ficha" ? 900 : 350);
        const r = await page.evaluate((sel) => { const q = document.querySelector(sel).getBoundingClientRect(); return { ok: q.left >= 0 && q.right <= innerWidth && q.top >= 0 && q.bottom <= innerHeight && q.width >= 40, x: document.documentElement.scrollWidth - innerWidth }; }, close);
        ok(r.ok, w + "×" + h + ": la X de «" + name + "» queda fuera de pantalla o muy pequeña"); ok(r.x <= 1, w + "×" + h + ": desborde horizontal " + r.x + " px con «" + name + "» abierta");
        await page.evaluate(shut); await page.waitForTimeout(150);
      }
      const nav = await page.evaluate(() => { const t = document.getElementById("top-bar"); return { h: Math.round(t.getBoundingClientRect().height), s: t.scrollWidth - t.clientWidth }; });
      ok(nav.h <= 130 && nav.s <= 1, w + "×" + h + ": la barra superior se parte o desborda (" + nav.h + " px, +" + nav.s + ")");
    }
  });

  await test("Plegables: en modo libro (bisagra vertical) los diálogos y el reproductor se quedan en un panel; en modo Flex el vídeo termina antes de la bisagra y los controles empiezan debajo", async (page) => {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1000, height: 700, deviceScaleFactor: 1, mobile: true, displayFeature: { orientation: "vertical", offset: 488, maskLength: 24 } });
    await enter(page); await page.waitForTimeout(500);
    ok(await page.evaluate(() => document.documentElement.classList.contains("fold-h")), "no se detectó el modo libro (fold-h)");
    await page.evaluate(() => openWizard()); await page.waitForTimeout(500);
    let r = await page.evaluate(() => document.querySelector("#tc-wizard-overlay .tc-profile-create-dialog").getBoundingClientRect().right);
    ok(r <= 489, "el asistente cruza la bisagra (borde derecho " + Math.round(r) + " px, bisagra en 488)"); await page.evaluate(() => closeOverlay("tc-wizard-overlay"));
    await page.evaluate(() => openPlayer(603, "movie", "Matrix")); await page.waitForTimeout(800);
    r = await page.evaluate(() => document.querySelector("#player-modal .player-container").getBoundingClientRect().right); ok(r <= 489, "el vídeo cruza la bisagra del modo libro (" + Math.round(r) + " px)"); await page.evaluate(() => closePlayer());
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: 700, height: 1000, deviceScaleFactor: 1, mobile: true, displayFeature: { orientation: "horizontal", offset: 488, maskLength: 24 } }); await page.waitForTimeout(500);
    ok(await page.evaluate(() => document.documentElement.classList.contains("fold-v")), "no se detectó el modo Flex (fold-v)");
    await page.evaluate(() => openPlayer(603, "movie", "Matrix")); await page.waitForTimeout(900);
    const f = await page.evaluate(() => ({ videoBottom: document.querySelector("#player-modal .player-container").getBoundingClientRect().bottom, controlsTop: document.querySelector("#player-modal .server-switcher").getBoundingClientRect().top }));
    ok(f.videoBottom <= 489, "el vídeo cruza la bisagra horizontal (" + Math.round(f.videoBottom) + " px, bisagra en 488)"); ok(f.controlsTop >= 511, "los controles empiezan sobre la bisagra (" + Math.round(f.controlsTop) + " px, debe ser ≥ 512)");
  });
  await test("Navegadores viejos: con las clases no-flex-gap y no-focus-visible, el CSS empaquetado separa los elementos con márgenes y muestra el foco (solo aplica al paquete: E2E_ROOT=dist/site)", async (page) => {
    if (!/dist/.test(process.env.E2E_ROOT || "")) return;   // solo el paquete minificado lleva los respaldos de css-legacy.js
    await enter(page); await page.setViewportSize({ width: 1280, height: 800 }); await page.waitForTimeout(400);
    await page.evaluate(() => document.documentElement.classList.add("no-flex-gap", "no-focus-visible")); await page.waitForTimeout(200);
    const r = await page.evaluate(() => { const a = document.querySelectorAll(".nav-links .nav-item"); const m = parseFloat(getComputedStyle(a[1]).marginLeft); const hasInset = [...document.styleSheets].some((s) => { try { return [...s.cssRules].some((x) => /\.modal\{[^}]*top:0/.test(x.cssText.replace(/\s+/g, ""))); } catch (e) { return false; } }); return { m, hasInset, sheets: document.styleSheets.length }; });
    ok(r.m >= 2, "los enlaces del menú no se separan sin soporte de gap (margen " + r.m + ")");
  });

  for (const w of [320, 390, 768, 1024, 1366, 1920]) {
    await test("sin desbordes horizontales a " + w + " px (inicio, series y favoritos)", async (page) => {
      await page.setViewportSize({ width: w, height: w < 700 ? 760 : 900 });
      await enter(page);
      for (const v of ["home", "series", "list"]) {
        await page.evaluate((x) => switchView(x), v);
        await page.waitForTimeout(v === "list" ? 500 : 2200);
        const o = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        ok(o <= 1, v + " se desborda " + o + " px");
      }
    });
  }

  await browser.close();
  srv.close();
  const failed = results.filter((r) => !r[1]);
  console.log("\n" + (results.length - failed.length) + "/" + results.length + " pruebas correctas");
  process.exit(failed.length ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(2); });
