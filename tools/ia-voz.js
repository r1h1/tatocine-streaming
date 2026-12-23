#!/usr/bin/env node
/**
 * TatoCine · tools/ia-voz.js (23 dic 2026)
 * Graba las frases de TatoCine IA a partir del texto de SAY (js/features/tatocine-ia.js), en español e inglés y en dos voces:
 *   hombre → sounds/ia/<idioma>-<frase>.mp3          mujer → sounds/ia/<idioma>-mujer-<frase>.mp3
 * Las dos pasan por el mismo proceso: sin puntuación al hablar (solo queda el «?» final), sin silencios en las puntas, los mismos
 * efectos y el mismo formato (mono, 24 kHz, 48 kb/s). Solo graba lo que falta; con --rehacer, vuelve a grabar.
 * Si cambias una grabación, sube CLIP_V en tatocine-ia.js. Necesita ffmpeg y edge-tts (o $EDGE_TTS con su ruta).
 *   node tools/ia-voz.js mujer                       todas las que falten
 *   node tools/ia-voz.js hombre voz --rehacer        solo la frase «voz»
 */
const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), { execFile } = require("node:child_process");
const ROOT = path.resolve(__dirname, ".."), OUT = path.join(ROOT, "sounds/ia");
const VOICES = {
  hombre: { es: ["es-US-AlonsoNeural", "-6Hz"], en: ["en-GB-RyanNeural", "-4Hz"], mid: "" },
  mujer: { es: ["es-MX-DaliaNeural", "+0Hz"], en: ["en-US-AvaMultilingualNeural", "+0Hz"], mid: "mujer-" }
};
const TRIM = "silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.05,areverse,silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.08,areverse";
const FX = TRIM + ",highpass=f=75,equalizer=f=140:t=q:w=1:g=3,equalizer=f=2800:t=q:w=1:g=2.5,acompressor,aecho=0.85:0.5:9|17:0.22|0.14,aecho=0.8:0.3:60:0.06,loudnorm=I=-16";
const venv = path.join(os.homedir(), ".venvs/devtools/bin/edge-tts"), EDGE = process.env.EDGE_TTS || (fs.existsSync(venv) ? venv : "edge-tts");

const src = fs.readFileSync(path.join(ROOT, "js/features/tatocine-ia.js"), "utf8");
const SAY = new Function("return " + /var SAY = (\{[\s\S]*?\n  \});/.exec(src)[1])();
const args = process.argv.slice(2), who = args[0], redo = args.includes("--rehacer"), only = args.slice(1).filter((a) => !a.startsWith("--"));
if (!VOICES[who]) { console.error("Uso: node tools/ia-voz.js hombre|mujer [frase…] [--rehacer]"); process.exit(1); }

const spoken = (s) => s.replace(/[.,;:¿¡!?…"«»“”()]+/g, " ").replace(/ +/g, " ").trim() + (/\?$/.test(s) ? "?" : "");
const run = (cmd, a) => new Promise((ok, no) => execFile(cmd, a, (e, o, err) => (e ? no(new Error(String(err || e).trim().split("\n").pop())) : ok())));
const jobs = [];
const phrases = Object.values(SAY).filter((s, i, all) => all.findIndex((x) => x.clip === s.clip) === i);   // «ninos» sirve a dos textos: manda el primero
for (const lang of ["es", "en"]) for (const s of phrases) {
  if (only.length && !only.includes(s.clip)) continue;
  const file = path.join(OUT, lang + "-" + VOICES[who].mid + s.clip + ".mp3");
  if (redo || !fs.existsSync(file)) jobs.push({ lang, file, text: spoken(s[lang]) });
}
let done = 0, bad = 0;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ia-voz-"));
async function lane(n) {
  for (let j; (j = jobs.shift());) {
    const raw = path.join(tmp, n + ".mp3"), [voice, pitch] = VOICES[who][j.lang];
    let err = null;
    for (let i = 0; i < 4; i++) {
      try { await run(EDGE, ["--voice", voice, "--rate=+0%", "--pitch=" + pitch, "--text", j.text, "--write-media", raw]); err = null; break; }
      catch (e) { err = e; await new Promise((r) => setTimeout(r, 2000)); }
    }
    try { if (err) throw err; await run("ffmpeg", ["-nostdin", "-y", "-loglevel", "error", "-i", raw, "-af", FX, "-ac", "1", "-ar", "24000", "-b:a", "48k", j.file]); done++; }
    catch (e) { bad++; console.error("✗ " + path.basename(j.file) + ": " + e.message); }
  }
}
Promise.all([0, 1, 2, 3].map(lane)).then(() => { fs.rmSync(tmp, { recursive: true, force: true }); console.log("✓ " + done + " frases grabadas (" + who + ")" + (bad ? ", " + bad + " con error" : "")); process.exit(bad ? 1 : 0); });
