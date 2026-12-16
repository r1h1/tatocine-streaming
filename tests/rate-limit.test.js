// Limitador de recargas (js/core/rate-limit.js, 16 dic 2026): solo cuentan las recargas de la persona, hacen falta 10 seguidas y el bloqueo dura 2 min.
const assert = require("node:assert");
const { TC_RATE, tcRateStep } = require("../js/core/rate-limit.js");
assert.strictEqual(TC_RATE.MAX, 10); assert.strictEqual(TC_RATE.GAP_MS, 1500); assert.strictEqual(TC_RATE.LOCK_MS, 120000);
function run(times, nav, self) { let st = null, locks = 0; for (const t of times) { const r = tcRateStep(st, t, nav, self); st = r.st; if (r.lock) locks++; } return { st, locks }; }
const every = (n, gap) => Array.from({ length: n }, (_, k) => 1e6 + k * gap);
// Antes: 5 recargas a ≤ 1,5 s bloqueaban. Ahora 9 no bloquean y la 10.ª sí.
assert.strictEqual(run(every(5, 1000), "reload").locks, 0, "5 recargas ya no bloquean");
assert.strictEqual(run(every(9, 1400), "reload").locks, 0, "9 recargas seguidas no bloquean");
assert.strictEqual(run(every(10, 1400), "reload").locks, 1, "10 recargas martilleando sí bloquean");
// Una pausa de más de 1,5 s reinicia la racha.
assert.strictEqual(run(every(9, 1400).concat([1e6 + 9 * 1400 + 3000]), "reload").st.n, 1, "tras una pausa la racha vuelve a 1");
// Cargas que no son recargas de la persona: ni suman ni rompen la racha.
assert.strictEqual(run(every(30, 200), "navigate").locks, 0, "navegar (abrir la app, enlaces, la TV al volver) no cuenta");
assert.strictEqual(run(every(30, 200), "back_forward").locks, 0, "atrás/adelante no cuenta");
assert.strictEqual(run(every(30, 200), "reload", true).locks, 0, "recargas de la propia app (perfil, idioma, actualización) no cuentan");
let st = tcRateStep(null, 1000, "reload").st; st = tcRateStep(st, 1500, "navigate").st; assert.deepStrictEqual(st, { n: 1, t: 1000 }, "una navegación en medio no toca la racha");
// Sin dato del tipo de navegación (navegadores viejos) cuenta como antes.
assert.strictEqual(run(every(10, 500), "").locks, 1);
console.log("✓ limitador de recargas: 10 recargas de la persona a ≤ 1,5 s → 2 min; las de la app y la navegación no cuentan");
