/* Voces de TatoCine IA (23 dic 2026): cada frase de SAY está grabada en español e inglés, con voz de hombre y de mujer (tools/ia-voz.js),
 * no sobra ningún archivo y el peso de cada voz no crece sin que alguien lo note.   node tests/ia-voces.test.js */
const fs = require("fs"), path = require("path"), assert = require("assert");
const ROOT = path.join(__dirname, ".."), DIR = path.join(ROOT, "sounds/ia");
const src = fs.readFileSync(path.join(ROOT, "js/features/tatocine-ia.js"), "utf8");
const SAY = new Function("return " + /var SAY = (\{[\s\S]*?\n  \});/.exec(src)[1])(), clips = [...new Set(Object.keys(SAY).map((k) => SAY[k].clip))];
const MAX_KB = 2700;   // por voz e idioma (hoy ~2400 KB); la app descarga solo la voz elegida
const left = new Set(fs.readdirSync(DIR).filter((f) => f.endsWith(".mp3")));
for (const pre of ["es-", "en-", "es-mujer-", "en-mujer-"]) {
  let kb = 0;
  clips.forEach((c) => { const f = pre + c + ".mp3"; assert.ok(left.has(f), "falta sounds/ia/" + f + " (node tools/ia-voz.js hombre|mujer)"); const n = fs.statSync(path.join(DIR, f)).size; assert.ok(n > 2000, f + " está vacío o cortado"); kb += n / 1024; });
  assert.ok(kb <= MAX_KB, pre + " pesa " + Math.round(kb) + " KB (límite " + MAX_KB + ")");
  console.log("✓ " + pre + "*: " + clips.length + " frases, " + Math.round(kb) + " KB");
}
for (const pre of ["es-", "en-", "es-mujer-", "en-mujer-"]) clips.forEach((c) => left.delete(pre + c + ".mp3"));
assert.deepStrictEqual([...left], [], "grabaciones que ya no usa ninguna frase");
