/* 16 dic 2026 · La ventana «Actualizar ahora» no puede encerrar a nadie (Cloudflare mezcla versiones recién publicado). node tests/update-loop.test.js */
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert"), { fingerprint } = require("../tools/fp.js");
const src = fs.readFileSync(path.join(__dirname, "../js/ui/update-modal.js"), "utf8"), html = fs.readFileSync(path.join(__dirname, "../index.html"), "utf8");
const pick = n => { const i = src.indexOf("function " + n + "("); let d = 0, j = src.indexOf("{", i); for (let k = j; ; k++) { if (src[k] === "{") d++; if (src[k] === "}" && --d === 0) return src.slice(i, k + 1); } };
const c = {}; vm.runInNewContext([pick("tcFpOf"), pick("tcHtmlFp"), pick("tcUpdateCooling")].join("\n"), c);
assert.strictEqual(c.tcHtmlFp(html), fingerprint(html), "misma huella que tools/fp.js");
const t = 1e12;
assert.strictEqual(c.tcUpdateCooling(t, { n: 0, t: 0 }), false, "nunca se intentó: se puede mostrar");
assert.strictEqual(c.tcUpdateCooling(t + 60e3, { n: 1, t }), true, "recién actualizado: no se repite");
assert.strictEqual(c.tcUpdateCooling(t + 11 * 60e3, { n: 1, t }), false);
assert.strictEqual(c.tcUpdateCooling(t + 3600e3, { n: 2, t }), true, "dos intentos seguidos: espera 3 h");
assert.strictEqual(c.tcUpdateCooling(t - 5e3, { n: 2, t }), false, "reloj atrasado: no bloquea");
console.log("update-loop: ok");
