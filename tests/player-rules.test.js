// Reglas del reproductor (js/player/player-rules.js, 16 dic 2026): OP2 sin falsos «no respondió», audio por serie, «ended» falsos y reloj.
const assert = require("node:assert");
const R = require("../js/player/player-rules.js");
const W = R.TC_WATCH_TIMES.web, TV = R.TC_WATCH_TIMES.tv, v = R.tcWatchVerdict;
// OP2 (VideoAPI) cargando todavía a los 8 s (anuncio previo / red lenta): antes salía «OP2 no respondió»; ahora se espera.
assert.ok(v({ kind: "va", loaded: false, sinceStart: 8000 }, W).wait > 0, "OP2 cargando a los 8 s no se da por caído");
assert.ok(v({ kind: "va", loaded: false, sinceStart: 30000 }, W).wait > 0, "ni a los 30 s");
assert.deepStrictEqual(v({ kind: "va", loaded: false, sinceStart: W.vaMax }, W), { fail: true }, "a los 45 s sin cargar sí se avisa");
assert.ok(v({ kind: "va", loaded: false, sinceStart: 50000 }, TV).wait > 0, "en la TV se espera hasta 60 s");
// OP2 cargó: su aviso «bridge_ready» llega ~0,4 s después; si no llega en vaAfterLoad es su página de «no disponible».
assert.deepStrictEqual(v({ kind: "va", loaded: true, sinceStart: 3000, sinceLoad: 500 }, W), { wait: W.vaAfterLoad - 500 });
assert.deepStrictEqual(v({ kind: "va", loaded: true, sinceStart: 9000, sinceLoad: W.vaAfterLoad }, W), { fail: true });
// MovieMaster: cargada o no, hasta `slow`.
assert.deepStrictEqual(v({ kind: "mm", loaded: false, sinceStart: 8000 }, W), { wait: W.slow - 8000 }, "OP1 cargando a los 8 s: se espera (antes fallaba)");
assert.deepStrictEqual(v({ kind: "mm", loaded: true, sinceStart: 20000 }, W), { fail: true });
// Los demás: cargar basta; si siguen cargando, hasta `slow`.
assert.deepStrictEqual(v({ kind: "plain", loaded: true, sinceStart: 8000 }, W), { ok: true });
assert.deepStrictEqual(v({ kind: "plain", loaded: false, sinceStart: 8000 }, W), { wait: W.slow - 8000 });
// Nunca hay otra salida que esperar, quedarse o avisar (no existe «cambiar de servidor»).
for (const kind of ["va", "mm", "plain"]) for (const loaded of [true, false]) for (let t = 0; t <= 70000; t += 2500) {
  const r = v({ kind, loaded, sinceStart: t, sinceLoad: loaded ? t / 2 : 0 }, W);
  assert.deepStrictEqual(Object.keys(r).length, 1); assert.ok(["wait", "fail", "ok"].includes(Object.keys(r)[0]));
}
// Audio por serie: Latino (OP1) / Original (OP1S) elegido a mano se respeta en cada episodio; otros servidores recordados no cambian el inicio.
assert.strictEqual(R.tcStartServerFor("OP1", { s: "OP1S" }), "OP1S");
assert.strictEqual(R.tcStartServerFor("OP1S", { s: "OP1" }), "OP1");
assert.strictEqual(R.tcStartServerFor("OP1", { s: "OP2" }), "OP1", "OP1 sigue siendo el primero");
assert.strictEqual(R.tcStartServerFor("OP1", undefined), "OP1");
assert.strictEqual(R.tcServerForAudio(R.tcAudioOf("OP1S")), "OP1S"); assert.strictEqual(R.tcAudioOf("OP2"), "");
// «ended» falsos: con duración conocida debe faltar poco; sin ella, 10 min vistos como mínimo.
assert.strictEqual(R.tcEndedLooksReal(6000, 1200), false); assert.strictEqual(R.tcEndedLooksReal(6000, 5900), true);
assert.strictEqual(R.tcEndedLooksReal(0, 120), false, "sin duración conocida, a los 2 min no salta a otra película");
assert.strictEqual(R.tcEndedLooksReal(0, 2400), true);
assert.strictEqual(R.tcFmtClock(2537), "42:17"); assert.strictEqual(R.tcFmtClock(4000), "1:06:40"); assert.strictEqual(R.tcFmtClock(65), "1:05");
console.log("✓ reglas del reproductor: OP2 sin falsos «no respondió», audio por serie, «ended» falsos, reloj");
