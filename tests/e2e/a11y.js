/**
 * Accesibilidad automática (axe-core) de TatoCine · 9 dic 2026
 *   cd tests/e2e && npm install && node a11y.js            (necesita la app servida con la clave: A11Y_URL, por defecto http://localhost:8080/)
 * Revisa Inicio, Mi cine, ficha (con «Analizar con IA»), TatoCine IA y Ajustes en escritorio y teléfono.
 * Falla con problemas «serious» o «critical» (contraste, botones sin nombre, imágenes sin alt, ARIA mal usado…).
 */
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const { chromium } = require("playwright-core");
const AXE = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const URL0 = process.env.A11Y_URL || "http://localhost:8080/";
function browser() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const c = path.join(os.homedir(), "Library/Caches/ms-playwright");
  for (const d of fs.existsSync(c) ? fs.readdirSync(c).sort().reverse() : []) for (const sub of ["chrome-headless-shell-mac-arm64/chrome-headless-shell", "chrome-mac-arm64/Chromium.app/Contents/MacOS/Chromium", "chrome-linux64/chrome"]) { const p = path.join(c, d, sub); if (fs.existsSync(p)) return p; }
  throw new Error("Define CHROME_PATH");
}
// Reglas que no aplican: la región principal la arma la app por vista; el orden de encabezados es de diseño.
const SKIP = ["region", "heading-order", "landmark-one-main", "page-has-heading-one", "landmark-unique", "scrollable-region-focusable"];
const SCREENS = [
  ["Inicio", async () => { }],
  ["Mi cine", async (pg) => { await pg.evaluate(() => { myList = [{ id: 157336, type: "movie", title: "Interstellar", bg: "", rating: 8.5, year: "2014" }]; favLists = [{ id: "l1", name: "Navidad" }]; switchView("list"); }); }],
  ["Ficha + análisis IA", async (pg) => { await pg.evaluate(() => openDetails(157336, "movie")); await pg.waitForSelector("#details-real-content", { state: "visible" }); await pg.click("#details-ia-btn"); await pg.waitForSelector("#details-ia .iaa-grid", { timeout: 20000 }); }],
  ["TatoCine IA", async (pg) => { await pg.evaluate(() => openWizard()); await pg.waitForSelector("#tc-wizard-overlay.open #ia-log .ia-msg", { timeout: 15000 }); }],
  ["Ajustes", async (pg) => { await pg.evaluate(() => showSettings()); await pg.waitForTimeout(600); }],
];
(async () => {
  const b = await chromium.launch({ executablePath: browser() });
  let serious = 0;
  for (const [dev, ctxOpts] of [["escritorio", { viewport: { width: 1280, height: 800 } }], ["teléfono", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }]]) {
    for (const [name, go] of SCREENS) {
      const ctx = await b.newContext(Object.assign({ locale: "es-GT", bypassCSP: true }, ctxOpts));   // solo para inyectar axe en la prueba
      await ctx.addInitScript(() => { localStorage.setItem("tatoWelcomeSeenV1", "1"); localStorage.setItem("tatoTourDone", "1"); localStorage.setItem("tatoLegalAcceptedV2", "true"); localStorage.setItem("tatoDisclaimerAccepted", "true"); localStorage.setItem("tatoIaMuted", "1"); });
      const pg = await ctx.newPage();
      await pg.goto(URL0); await pg.waitForTimeout(2000);
      await pg.evaluate(() => { const bt = document.querySelector("#tc-profile-overlay.open .tc-profile-select-btn"); if (bt) bt.click(); }); await pg.waitForTimeout(1500);
      await pg.evaluate(() => { const u = document.getElementById("tc-update-overlay"); if (u) u.remove(); });
      await go(pg); await pg.waitForTimeout(1200);
      await pg.addScriptTag({ content: AXE });
      const res = await pg.evaluate(async (skip) => {
        const r = await axe.run(document, { resultTypes: ["violations"], rules: Object.fromEntries(skip.map((k) => [k, { enabled: false }])) });
        return r.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => ({ id: v.id, impact: v.impact, n: v.nodes.length, help: v.help, ex: v.nodes.slice(0, 3).map((n) => n.target.join(" ") + (n.any[0] && n.any[0].data && n.any[0].data.contrastRatio ? " (contraste " + n.any[0].data.contrastRatio + ")" : "")) }));
      }, SKIP);
      serious += res.length;
      console.log((res.length ? "✗ " : "✓ ") + dev + " · " + name + (res.length ? "" : ": sin problemas graves"));
      res.forEach((v) => console.log("    " + v.impact + " · " + v.id + " (" + v.n + "): " + v.help + "\n      " + v.ex.join("\n      ")));
      await ctx.close();
    }
  }
  await b.close();
  if (serious) { console.error("✗ Accesibilidad: " + serious + " problemas graves"); process.exit(1); }
  console.log("✓ Accesibilidad sin problemas graves");
})();
