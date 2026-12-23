/* Presupuesto de rendimiento (8 dic 2026): lo que el navegador descarga AL ARRANCAR no puede crecer sin que alguien lo note.
 * Mide los JS y CSS que enlaza index.html (fuente, sin minificar; el paquete minificado pesa ~45 % menos) y falla si se pasan.
 * Si una función nueva lo justifica, sube el límite AQUÍ a propósito, no por accidente.   node tests/perf-budget.test.js */
const fs = require("fs"), path = require("path"), zlib = require("zlib");
const ROOT = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
const files = (re) => [...html.matchAll(re)].map((m) => m[1]).filter((f) => fs.existsSync(path.join(ROOT, f)));
// las de carga diferida (text/tc-lazy) no cuentan al arrancar
const js = files(/<script\b(?![^>]*text\/tc-lazy)[^>]*\bsrc="((?:js)\/[^"?]+)/g), css = files(/<link rel="stylesheet" href="(css\/[^"?]+)/g);
const size = (l) => l.reduce((a, f) => a + fs.statSync(path.join(ROOT, f)).size, 0);
const gz = (l) => zlib.gzipSync(Buffer.concat(l.map((f) => fs.readFileSync(path.join(ROOT, f))))).length;
const BUDGET = { jsFiles: 128, jsKB: 1150, jsGzKB: 344, cssKB: 560, htmlKB: 110 };
// 18 dic 2026: +2 KB gz a propósito (francés, italiano e hindi: selector, avisos de voz y resumen del QR por partes).
const got = { jsFiles: js.length, jsKB: Math.round(size(js) / 1024), jsGzKB: Math.round(gz(js) / 1024), cssKB: Math.round(size(css) / 1024), htmlKB: Math.round(Buffer.byteLength(html) / 1024) };
let bad = 0;
Object.keys(BUDGET).forEach((k) => { const ok = got[k] <= BUDGET[k]; if (!ok) bad++; console.log((ok ? "✓ " : "✗ ") + k + ": " + got[k] + " (límite " + BUDGET[k] + ")"); });
const big = js.map((f) => [f, fs.statSync(path.join(ROOT, f)).size]).sort((a, b) => b[1] - a[1]).slice(0, 3);
console.log("  más pesados: " + big.map((x) => x[0].replace("js/", "") + " " + Math.round(x[1] / 1024) + " KB").join(", "));
if (bad) { console.error("✗ Presupuesto de rendimiento superado"); process.exit(1); }
console.log("✓ Presupuesto de rendimiento");
