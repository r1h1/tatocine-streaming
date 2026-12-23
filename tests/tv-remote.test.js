/* 16 dic 2026 · Control remoto del reproductor en la TV (js/player/tv-remote.js): modos, teclas y quién puede mandar mensajes. node tests/tv-remote.test.js */
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
const src = fs.readFileSync(path.join(__dirname, "../js/player/tv-remote.js"), "utf8");
function cls() { const s = new Set(); return { add: c => s.add(c), remove: c => s.delete(c), contains: c => s.has(c), toggle(c, v) { v ? s.add(c) : s.delete(c); } }; }
function el(id) { return { id, classList: cls(), children: [], style: {}, setAttribute() { }, addEventListener() { }, appendChild(c) { this.children.push(c); }, insertBefore(c) { this.children.push(c); }, contains(c) { return this.children.includes(c); }, querySelector() { return null; }, focus() { }, blur() { }, getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }) }; }
const calls = [], sent = [], timers = [], listeners = {}, obs = [];
const inner = { length: 0, postMessage: m => sent.push(m) }, top = { length: 1, 0: inner }, stranger = { length: 0, postMessage() { } };
const pm = el("player-modal"), view = el("player-view"), html = el("html"), body = el("body");
const ctx = { IS_TV: true, L: es => es, activePlayerFrame: { contentWindow: top, src: "https://videoapi.la/e/movie/1" }, MutationObserver: function (f) { obs.push(f); this.observe = () => { }; },
  setTimeout: f => { timers.push(f); return timers.length; }, clearTimeout: n => { if (n) timers[n - 1] = null; },
  document: { addEventListener() { }, documentElement: html, body, activeElement: body, getElementById: i => ({ "player-modal": pm, "player-view": view }[i] || null), querySelector: () => null, createElement: () => el("x") } };
ctx.window = ctx; ctx.innerWidth = ctx.innerHeight = 100;
ctx.addEventListener = (n, f) => { (listeners[n] = listeners[n] || []).push(f); };
ctx.TatoNative = { playerMode: (t, m) => calls.push(m), clickAt: () => calls.push("click") };
vm.runInNewContext(src, ctx);
const run = () => { while (timers.some(Boolean)) { const l = timers.slice(); timers.fill(null); l.forEach(f => f && f()); } };
const state = (o, source) => listeners.message.forEach(f => f({ data: Object.assign({ type: "tc:st" }, o), source: source || inner }));
const last = () => calls[calls.length - 1];

pm.classList.add("open"); obs.forEach(f => f()); run();
assert.strictEqual(last(), 1, "al abrir: puntero");
ctx.tcRemote("playpause", 0); assert.strictEqual(last(), "click", "antes de arrancar, Play es el clic que pide el reproductor");
assert.strictEqual(ctx.tcRemoteBack(), false, "sin lista de servidores, Atrás cierra");
{ const g = ctx.document.getElementById; ctx.document.getElementById = i => i === "player-side" ? { offsetHeight: 500, querySelector: () => ({}), insertBefore() { }, firstChild: null } : g(i);   // 23 dic 2026: el servidor no arranca y se quiere elegir otro
  assert.strictEqual(ctx.tcRemoteBack(), true); assert.strictEqual(last(), 3, "sin video, Atrás va a la lista de servidores"); assert.strictEqual(ctx.tcPanelToVideo(), true); assert.strictEqual(last(), 1, "→ vuelve al puntero"); ctx.document.getElementById = g; }
state({ p: false, t: 5, d: 600 }, stranger); assert.notStrictEqual(last(), 2, "una ventana ajena al reproductor no puede cambiar el modo");
state({ p: false, t: 5, d: 600 }); assert.strictEqual(last(), 2, "al reproducir: modo video");
assert(!pm.classList.contains("tv-cine"), "la pantalla completa solo cuando la persona la pide");
ctx.tcFull(true); assert(pm.classList.contains("tv-cine"));
ctx.tcRemote("ok", 0); assert.strictEqual(JSON.stringify(sent.pop()), JSON.stringify({ c: "pause", tc: "cmd" })); assert.strictEqual(ctx.tcVideoPaused, true, "en pausa no se cuenta tiempo visto");
ctx.tcRemote("ok", 3); assert.strictEqual(sent.length, 0, "mantener OK no alterna sin parar");
ctx.tcRemote("ok", 0); assert.strictEqual(sent.pop().c, "play");
ctx.tcRemote("right", 0); ctx.tcRemote("right", 0); ctx.tcRemote("left", 0); run(); const s = sent.filter(x => x.c === "seek"); assert.strictEqual(s.length, 1, "varias flechas = un salto"); assert.strictEqual(s[0].by, 10);
state({ p: false, t: 20, d: 600 });
ctx.tcRemote("down", 0); assert.strictEqual(last(), 1, "↓ puntero"); ctx.tcRemote("idle", 0); assert.strictEqual(last(), 2, "sin tocar nada vuelve al video");
assert.strictEqual(ctx.tcRemoteBack(), true, "Atrás quita la pantalla completa sin cortar el video"); assert(!pm.classList.contains("tv-cine"));
assert.strictEqual(ctx.tcRemoteBack(), true); assert.strictEqual(last(), 3, "Atrás: panel"); assert.strictEqual(ctx.tcRemoteBack(), false, "Atrás en el panel: cierra");
assert.strictEqual(ctx.tcPanelToVideo(), true); assert.strictEqual(last(), 2);
pm.classList.remove("open"); obs.forEach(f => f()); run(); assert.strictEqual(ctx.tcVideoPaused, false, "al cerrar se limpia");
console.log("tv-remote: ok");
