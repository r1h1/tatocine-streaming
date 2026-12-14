/**
 * QA-3 (14 dic 2026): los diccionarios js/i18n/lang/*.json se sirven con caché inmutable de 1 año (/js/*), así que i18n.js los pide con
 * ?v=TC_LANG_SUM. Esta prueba exige que TC_LANG_SUM sea el resumen ACTUAL de los diccionarios: si cambias uno, actualiza el valor
 * (el mensaje de error dice cuál) y la URL cambia para todos los navegadores.
 */
const test = require("node:test"), assert = require("node:assert"), fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const ROOT = path.resolve(__dirname, "..");
function langSum() {
  const dir = path.join(ROOT, "js/i18n/lang"), h = crypto.createHash("sha1");
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".json")).sort()) { h.update(f + "\0"); h.update(fs.readFileSync(path.join(dir, f))); h.update("\0"); }
  return h.digest("hex").slice(0, 8);
}
test("diccionarios de idiomas: la URL lleva la versión de su contenido", () => {
  const src = fs.readFileSync(path.join(ROOT, "js/i18n/i18n.js"), "utf8");
  const m = /var TC_LANG_SUM = "([0-9a-f]{8})";/.exec(src);
  assert.ok(m, "falta var TC_LANG_SUM en js/i18n/i18n.js");
  assert.ok(/"js\/i18n\/lang\/" \+ code \+ "\.json\?v=" \+ TC_LANG_SUM/.test(src), "i18n.js debe pedir el diccionario con ?v=TC_LANG_SUM");
  const want = langSum();
  assert.strictEqual(m[1], want, "los diccionarios cambiaron: pon var TC_LANG_SUM = \"" + want + "\"; en js/i18n/i18n.js");
  console.log("✓ diccionarios versionados (" + want + ")");
});
