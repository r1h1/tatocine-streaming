/**
 * 18 dic 2026 · Cobertura de traducciones (francés, italiano e hindi; también avisa de lo que falte en los demás).
 * tools/i18n-extract.js junta TODOS los textos en inglés de la interfaz: L("es","en"), en: "...", I18N_EXACT / i18nAdd (los textos de
 * index.html, aria-label, title, placeholder, avisos, ventanas, TV e IA pasan por ahí) y las plantillas $1. Esta prueba falla si:
 *   - falta alguna cadena en fr/it/hi (salvo NO_UI: identificadores y palabras clave en español que la IA usa para ENTENDER, no se muestran);
 *   - la traducción quedó igual al inglés sin estar en tests/i18n-same-ok.json (nombres propios y palabras que se escriben igual);
 *   - no conserva los huecos $1, $2…;
 *   - el hindi no está en devanagari.
 */
const test = require("node:test"), assert = require("node:assert"), fs = require("node:fs"), path = require("node:path"), cp = require("node:child_process");
const ROOT = path.resolve(__dirname, "..");
const NO_UI = new Set(["aburrida", "amigos", "buena", "busca", "cinefilo", "cuentame", "dime", "elige", "eligeme", "en-US", "es", "fr", "hc", "hi", "it", "ja", "ko",
  "mi pareja", "muestrame", "muestranos", "ninos", "pasame", "pelicula de", "peliculas", "ponle", "ponme", "ponnos", "puedes", "qr-scan", "qr-show", "quieres",
  "recomiendame", "recomiendanos", "sabes", "tienes", "tr", "ya", "zh"]);
const SAME_OK = JSON.parse(fs.readFileSync(path.join(__dirname, "i18n-same-ok.json"), "utf8"));
const strings = JSON.parse(cp.execFileSync(process.execPath, [path.join(ROOT, "tools/i18n-extract.js")], { encoding: "utf8", maxBuffer: 1 << 26 }));

for (const code of ["fr", "it", "hi"]) {
  test("i18n " + code + ": el 100 % de la interfaz está traducido", () => {
    const dict = JSON.parse(fs.readFileSync(path.join(ROOT, "js/i18n/lang", code + ".json"), "utf8"));
    const ok = SAME_OK[code] || [];
    const missing = [], same = [], holes = [], script = [];
    let checked = 0;
    for (const s of strings) {
      if (NO_UI.has(s)) continue;
      checked++;
      const t = dict[s];
      if (typeof t !== "string" || !t.trim()) { missing.push(s); continue; }
      if (t === s && /[A-Za-z]{3}/.test(s) && ok.indexOf(s) < 0) same.push(s);
      if ((s.match(/\$\d/g) || []).sort().join() !== (t.match(/\$\d/g) || []).sort().join()) holes.push(s);
      if (code === "hi" && /[A-Za-z]{4}/.test(s.replace(/\$\d|TatoCine|TMDB|https?:\S+/g, "")) && !/[\u0900-\u097F]/.test(t) && ok.indexOf(s) < 0) script.push(s);
    }
    const msg = (n, a) => a.length ? n + " (" + a.length + "): " + JSON.stringify(a.slice(0, 15)) : "";
    assert.deepStrictEqual([missing.length, same.length, holes.length, script.length], [0, 0, 0, 0],
      [msg("faltan", missing), msg("igual al inglés", same), msg("huecos $n distintos", holes), msg("hindi sin devanagari", script)].filter(Boolean).join(" · "));
    console.log("✓ " + code + ": " + checked + " cadenas de interfaz, 0 faltantes");
  });
}
