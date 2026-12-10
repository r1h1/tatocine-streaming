/**
 * TatoCine · js/features/wrapped.js
 * «Tu mes en TatoCine» (2 dic 2026, pedido del dueño): resumen a PANTALLA COMPLETA como Spotify Wrapped / YouTube Music Recap /
 * Apple Music Replay. Varias tarjetas que se deslizan: tu mes (minutos, títulos, terminados, géneros), tus títulos top con su
 * póster, tu título n.º 1, tus géneros, el tiempo que viste y un resumen compacto. Selector de AÑO y MES (arranca en el mes
 * actual) y «Compartir» (la tarjeta que se ve) o «Compartir todas». Imágenes 1080×1920 PNG (historias de Instagram, sin pérdida).
 * Web/PWA y, desde 5.39, también la app de TV (APK) y los navegadores de TV: allí se maneja con el control (← → cambian de tarjeta,
 *  ↑ lleva a los selectores de año y mes, Atrás cierra) y no hay «Compartir» (solo ver). El resumen automático al empezar el mes sigue solo en la web/PWA.
 * Datos: los locales del perfil (nada se sube). Desde 5.37 cada título guarda sus segundos POR MES (`mon`); para meses anteriores
 * se usa el criterio de antes: el título cuenta en el mes de su última reproducción.
 *  · Acceso: Estadísticas → «Tu mes en TatoCine» o Ctrl+K.
 *  · Automático: al empezar un mes se ofrece el del mes recién terminado, una vez por perfil y mes (`tatoMonthlyWrappedShown_<perfil>`).
 * Compatible con Chromium 68 (sin sintaxis moderna); cada tarjeta se dibuja solo cuando se ve.
 */
var WRAP_MARK = "tatoMonthlyWrappedShown_";
var TCW_WEB = !/TatoCine(TV|App)\//.test(navigator.userAgent || "");
var TCW_TV = !TCW_WEB || (typeof IS_TV !== "undefined" && IS_TV);          /* 5.39: modo control remoto (sin compartir) */
function wrapKey(y, m) { return y + "-" + (m < 9 ? "0" : "") + (m + 1); }
function wrapLabel(y, m) {
  var t = wrapKey(y, m);
  try { t = new Intl.DateTimeFormat(UI_EN ? "en" : "es", { month: "long", year: "numeric" }).format(new Date(y, m, 1)); } catch (e) { }
  return t.charAt(0).toUpperCase() + t.slice(1);
}
function wrapMonthName(m) {
  var t = "";
  try { t = new Intl.DateTimeFormat(UI_EN ? "en" : "es", { month: "long" }).format(new Date(2026, m, 1)); } catch (e) { t = String(m + 1); }
  return t.charAt(0).toUpperCase() + t.slice(1);
}
/** Segundos de un título en un mes: los guardados por mes o, si es anterior a 5.37, todo en el mes de la última reproducción. */
function wrapSecsIn(x, key, start, end) {
  if (x.mon && typeof x.mon === "object") return x.mon[key] || 0;
  var t = x.lastPlayedAt || 0;
  return t >= start && t < end ? (x.secs || 0) : 0;
}
/** Datos del mes (y, m = 0-11). Por defecto, el mes actual. */
function wrappedData(y, m) {
  var now = new Date(); if (y == null) { y = now.getFullYear(); m = now.getMonth(); }
  var key = wrapKey(y, m), start = new Date(y, m, 1).getTime(), end = new Date(y, m + 1, 1).getTime();
  var items = (localAnalytics.items || []).map(function (x) { return { x: x, s: wrapSecsIn(x, key, start, end) }; })
    .filter(function (o) { return o.s >= COUNT_SECS || ((o.x.done || 0) > 0 && (o.x.lastPlayedAt || 0) >= start && (o.x.lastPlayedAt || 0) < end); });
  var secs = items.reduce(function (s, o) { return s + o.s; }, 0);
  var top = items.slice().sort(function (a, b) { return b.s - a.s || (b.x.done || 0) - (a.x.done || 0); }).slice(0, 5)
    .map(function (o) { return { id: o.x.id, type: o.x.type, title: bkText(o.x.title, 80), bg: o.x.bg, secs: o.s, done: o.x.done || 0, genreIds: o.x.genreIds || [], cat: o.x.cat || categoryOf(o.x) }; });
  // géneros del mes con el mismo cálculo de gustos, solo sobre los títulos del mes
  var inMonth = {}; items.forEach(function (o) { (o.x.genreIds || []).forEach(function (g) { inMonth[g] = true; }); });
  var saved = localAnalytics.items, genres = [];
  localAnalytics.items = items.map(function (o) { return o.x; });
  try { genres = getTasteProfile().filter(function (g) { return inMonth[g.id]; }).slice(0, 5); } catch (e) { genres = []; } finally { localAnalytics.items = saved; }
  var totalScore = genres.reduce(function (s, g) { return s + g.score; }, 0) || 1;
  genres.forEach(function (g) { g.pct = Math.round(g.score / totalScore * 100); });
  var movies = items.filter(function (o) { return o.x.type !== "tv"; }).length, shows = items.length - movies;
  return { y: y, m: m, key: key, label: wrapLabel(y, m), secs: secs, titles: items.length, finished: items.filter(function (o) { return (o.x.done || 0) > 0; }).length,
    movies: movies, shows: shows, top: top, genres: genres };
}

/* ---------- dibujo: fondo del póster difuminado + paneles de vidrio + firma de TatoCine ---------- */
var TCW_W = 1080, TCW_H = 1920, TCW_X = 96;
var TCW_INK = "#f5f5f7", TCW_INK2 = "rgba(245,245,247,.74)", TCW_INK3 = "rgba(245,245,247,.52)";
function tcwFont() { return "-apple-system,\"SF Pro Display\",\"Helvetica Neue\",Roboto,\"Segoe UI\",system-ui,Arial,sans-serif"; }
function tcwRR(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
function tcwFit(c, text, font, max) { c.font = font; text = String(text || ""); if (c.measureText(text).width <= max) return text; while (text.length > 1 && c.measureText(text + "…").width > max) text = text.slice(0, -1); return text.replace(/\s+$/, "") + "…"; }
function tcwWrap(c, text, max, lines) { var w = String(text || "").split(/\s+/), out = [], line = ""; w.forEach(function (x) { var t = line ? line + " " + x : x; if (c.measureText(t).width > max && line) { out.push(line); line = x; } else line = t; }); if (line) out.push(line); return out.slice(0, lines || 9); }
function tcwFmtMin(s) { var m = Math.round((s || 0) / 60); return (m === 1 ? L("1 minuto", "1 minute") : m.toLocaleString(UI_EN ? "en-US" : "es") + L(" minutos", " minutes")); }
function tcwBg(c, img) {
  var g = c.createLinearGradient(0, 0, TCW_W, TCW_H); g.addColorStop(0, "#1b1b22"); g.addColorStop(1, "#050506");
  c.fillStyle = g; c.fillRect(0, 0, TCW_W, TCW_H);
  if (img) {
    // 11 dic 2026 (pedido del dueño: «el fondo se ve súper pixeleado, el blur se ve pixeleado»): antes 24×36 → 240×360 de un
    // salto y luego ×5 más: salían cuadros. Ahora se reduce por mitades (promedia bien los colores) y se vuelve a agrandar POR
    // PASOS ×2 con suavizado alto hasta 384×576: el último estirón es ×3 y queda un desenfoque parejo, sin cuadros.
    var mk = function (w, h) { var k = document.createElement("canvas"); k.width = w; k.height = h; var x = k.getContext("2d"); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high"; return [k, x]; };
    var a = mk(192, 288); a[1].drawImage(img, 0, 0, 192, 288);
    var cur = a[0];
    [[96, 144], [48, 72], [24, 36]].forEach(function (sz) { var n = mk(sz[0], sz[1]); n[1].drawImage(cur, 0, 0, sz[0], sz[1]); cur = n[0]; });
    [[48, 72], [96, 144], [192, 288], [384, 576]].forEach(function (sz) { var n = mk(sz[0], sz[1]); n[1].drawImage(cur, 0, 0, sz[0], sz[1]); cur = n[0]; });
    c.save(); c.globalAlpha = 0.95; c.imageSmoothingEnabled = true; c.imageSmoothingQuality = "high";
    var sc = Math.max(TCW_W / 384, TCW_H / 576) * 1.12; c.drawImage(cur, (TCW_W - 384 * sc) / 2, (TCW_H - 576 * sc) / 2, 384 * sc, 576 * sc); c.restore();
  }
  var v = c.createLinearGradient(0, 0, 0, TCW_H); v.addColorStop(0, "rgba(0,0,0,.36)"); v.addColorStop(0.5, "rgba(0,0,0,.5)"); v.addColorStop(1, "rgba(0,0,0,.8)");
  c.fillStyle = v; c.fillRect(0, 0, TCW_W, TCW_H);
}
function tcwGlass(c, x, y, w, h, r) {
  c.save(); c.shadowColor = "rgba(0,0,0,.35)"; c.shadowBlur = 50; c.shadowOffsetY = 18; c.fillStyle = "rgba(255,255,255,.10)"; tcwRR(c, x, y, w, h, r); c.fill(); c.restore();
  c.save(); c.strokeStyle = "rgba(255,255,255,.18)"; c.lineWidth = 2; tcwRR(c, x + 1, y + 1, w - 2, h - 2, r); c.stroke(); c.restore();
}
function tcwImg(c, img, x, y, w, h, r, letter) {
  c.save(); c.shadowColor = "rgba(0,0,0,.45)"; c.shadowBlur = 30; c.shadowOffsetY = 12; c.fillStyle = "#1c1c1e"; tcwRR(c, x, y, w, h, r); c.fill(); c.restore();
  c.save(); tcwRR(c, x, y, w, h, r); c.clip();
  if (img) { var k = Math.max(w / img.width, h / img.height); c.drawImage(img, x + (w - img.width * k) / 2, y + (h - img.height * k) / 2, img.width * k, img.height * k); }
  else { c.fillStyle = "#2c2c2e"; c.fillRect(x, y, w, h); c.fillStyle = TCW_INK2; c.font = "800 " + Math.round(Math.min(w, h) * 0.4) + "px " + tcwFont(); c.textAlign = "center"; c.fillText(String(letter || "·").charAt(0).toUpperCase(), x + w / 2, y + h * 0.6); c.textAlign = "left"; }
  c.restore();
}
function tcwHeader(c, d, title) {
  var F = tcwFont();
  c.fillStyle = TCW_INK2; c.font = "700 34px " + F; c.fillText(d.label.toUpperCase(), TCW_X, 300);
  c.fillStyle = TCW_INK; c.font = "800 82px " + F;
  var lines = tcwWrap(c, title, TCW_W - 2 * TCW_X, 2); lines.forEach(function (l, i) { c.fillText(l, TCW_X, 392 + i * 92); });
  return 392 + (lines.length - 1) * 92;
}
function tcwTiles(c, list, y, cols) {
  var F = tcwFont(), gap = 24, tw = (TCW_W - 2 * TCW_X - gap * (cols - 1)) / cols, th = 150;
  list.forEach(function (t, i) { var x = TCW_X + (i % cols) * (tw + gap), yy = y + Math.floor(i / cols) * (th + gap); tcwGlass(c, x, yy, tw, th, 36);
    c.fillStyle = TCW_INK; var fs = 56; c.font = "800 " + fs + "px " + F; while (c.measureText(t[0]).width > tw - 60 && fs > 32) { fs -= 2; c.font = "800 " + fs + "px " + F; }
    c.fillText(tcwFit(c, t[0], "800 " + fs + "px " + F, tw - 60), x + 32, yy + 78); c.fillStyle = TCW_INK2; c.font = "600 30px " + F; c.fillText(t[1], x + 32, yy + 122); });
  return y + Math.ceil(list.length / cols) * (th + gap);
}
/* 11 dic 2026 (pedido del dueño): la firma lleva el ícono REAL de TatoCine (la palomera), no un botón de «play». */
var TCW_LOGO = null, tcwLogoImg = null;
function tcwLogoLoad() {
  if (!TCW_LOGO) TCW_LOGO = new Promise(function (res) { var im = new Image(); im.onload = function () { res(im); }; im.onerror = function () { res(null); }; im.src = "icons/palomera2/icon-192.png"; });
  return TCW_LOGO;
}
function tcwBrand(c) {
  var F = tcwFont(), x = TCW_X, y = 1585, S = 60;
  if (tcwLogoImg) { c.save(); tcwRR(c, x, y, S, S, 14); c.clip(); c.drawImage(tcwLogoImg, x, y, S, S); c.restore(); }
  else { c.fillStyle = "#1c1c1e"; tcwRR(c, x, y, S, S, 14); c.fill(); }
  c.fillStyle = TCW_INK; c.font = "700 38px " + F; c.fillText("TatoCine", x + 78, y + 44);
}
function tcwTypeLabel(t) { return t.cat === "anime" ? "Anime" : t.cat === "doc" ? L("Documental", "Documentary") : t.type === "tv" ? L("Serie", "Series") : L("Película", "Movie"); }
var TCW_SLIDES = [
  { id: "intro", label: function () { return L("Tu mes", "Your month"); }, pics: function (d) { return d.top.slice(0, 1); },
    draw: function (c, d, imgs) {
      var F = tcwFont(), name = bkText((getActiveProfile() || {}).name || "", 24);
      c.fillStyle = TCW_INK2; c.font = "700 34px " + F; c.fillText((name ? name + " · " : "") + d.label.toUpperCase(), TCW_X, 300);
      c.fillStyle = TCW_INK; c.font = "900 100px " + F; c.fillText(L("Tu mes en", "Your month in"), TCW_X, 418); c.fillText("TatoCine", TCW_X, 528);
      var pw = 380, ph = 570; tcwImg(c, imgs[0], (TCW_W - pw) / 2, 590, pw, ph, 28, d.top[0] && d.top[0].title);
      tcwTiles(c, [[Math.round(d.secs / 60).toLocaleString(UI_EN ? "en-US" : "es"), L("minutos viendo", "minutes watched")], [String(d.titles), L("títulos", "titles")],
        [String(d.finished), L("terminados", "finished")], [String(d.genres.length), L("géneros", "genres")]], 1210, 2);
      tcwBrand(c);
    } },
  { id: "top", label: function () { return L("Títulos top", "Top titles"); }, pics: function (d) { return d.top; },
    draw: function (c, d, imgs) {
      var F = tcwFont(), y0 = tcwHeader(c, d, L("Lo que más viste", "Your top titles")) + 60, t1 = d.top[0];
      tcwGlass(c, TCW_X, y0, TCW_W - 2 * TCW_X, 380, 44);
      tcwImg(c, imgs[0], TCW_X + 34, y0 + 34, 208, 312, 20, t1 && t1.title);
      var tx = TCW_X + 34 + 208 + 36, tw = TCW_W - TCW_X - 34 - tx;
      c.fillStyle = TCW_INK2; c.font = "800 40px " + F; c.fillText("#1", tx, y0 + 84);
      c.fillStyle = TCW_INK; c.font = "800 52px " + F; tcwWrap(c, t1 ? t1.title : "—", tw, 3).forEach(function (l, i) { c.fillText(l, tx, y0 + 150 + i * 60); });
      c.fillStyle = TCW_INK2; c.font = "500 34px " + F; c.fillText(t1 ? tcwTypeLabel(t1) : "", tx, y0 + 312);
      c.fillStyle = TCW_INK3; c.font = "500 32px " + F; c.fillText(t1 ? tcwFmtMin(t1.secs) : "", tx, y0 + 354);
      for (var i = 1; i < 5; i++) {
        var t = d.top[i]; if (!t) break; var y = y0 + 410 + (i - 1) * 176;
        c.fillStyle = TCW_INK2; c.font = "900 48px " + F; c.textAlign = "center"; c.fillText(String(i + 1), TCW_X + 30, y + 92); c.textAlign = "left";
        tcwImg(c, imgs[i], TCW_X + 80, y + 4, 104, 156, 14, t.title);
        var x2 = TCW_X + 214, w2 = TCW_W - TCW_X - x2;
        c.fillStyle = TCW_INK; c.fillText(tcwFit(c, t.title, "700 42px " + F, w2), x2, y + 66);
        c.fillStyle = TCW_INK2; c.fillText(tcwFit(c, tcwTypeLabel(t), "500 32px " + F, w2), x2, y + 110);
        c.fillStyle = TCW_INK3; c.font = "500 30px " + F; c.fillText(tcwFmtMin(t.secs), x2, y + 148);
      }
      tcwBrand(c);
    } },
  { id: "one", label: function () { return L("Título n.º 1", "Top title"); }, pics: function (d) { return d.top.slice(0, 1); },
    draw: function (c, d, imgs) {
      var F = tcwFont(), t = d.top[0], y0 = tcwHeader(c, d, L("Tu título n.º 1", "Your top title")) + 60;
      tcwGlass(c, TCW_X, y0, TCW_W - 2 * TCW_X, 720, 44);
      var pw = 360, ph = 540; tcwImg(c, imgs[0], (TCW_W - pw) / 2, y0 + 36, pw, ph, 24, t && t.title);
      c.fillStyle = TCW_INK; c.textAlign = "center"; c.fillText(tcwFit(c, t ? t.title : "—", "800 56px " + F, TCW_W - 2 * TCW_X - 80), TCW_W / 2, y0 + 640);
      c.fillStyle = TCW_INK2; c.font = "500 34px " + F; c.fillText(t ? tcwTypeLabel(t) : "", TCW_W / 2, y0 + 690); c.textAlign = "left";
      tcwTiles(c, [[t ? String(Math.round(t.secs / 60)) : "0", L("minutos viéndolo", "minutes watching")], [t && t.done ? L("Sí", "Yes") : L("Aún no", "Not yet"), L("lo terminaste", "finished")]], y0 + 744, 2);
      tcwBrand(c);
    } },
  { id: "genres", label: function () { return L("Géneros", "Genres"); }, when: function (d) { return d.genres.length > 0; }, pics: function () { return []; },
    draw: function (c, d) {
      var F = tcwFont(), y0 = tcwHeader(c, d, L("Tus géneros", "Your genres")) + 60, bw = TCW_W - 2 * TCW_X - 80;
      tcwGlass(c, TCW_X, y0, TCW_W - 2 * TCW_X, 60 + d.genres.length * 150, 44);
      d.genres.forEach(function (g, i) {
        var y = y0 + 40 + i * 150;
        c.fillStyle = TCW_INK2; c.font = "900 44px " + F; c.fillText(String(i + 1), TCW_X + 40, y + 56);
        c.fillStyle = TCW_INK; c.fillText(tcwFit(c, g.name, "800 48px " + F, bw - 200), TCW_X + 100, y + 56);
        c.fillStyle = TCW_INK2; c.font = "700 40px " + F; c.textAlign = "right"; c.fillText(g.pct + " %", TCW_W - TCW_X - 40, y + 56); c.textAlign = "left";
        c.fillStyle = "rgba(255,255,255,.14)"; tcwRR(c, TCW_X + 100, y + 84, bw - 60, 16, 8); c.fill();
        c.fillStyle = "#fff"; tcwRR(c, TCW_X + 100, y + 84, Math.max(24, (bw - 60) * g.pct / 100), 16, 8); c.fill();
      });
      tcwBrand(c);
    } },
  { id: "time", label: function () { return L("Minutos", "Minutes"); }, pics: function () { return []; },
    draw: function (c, d) {
      var F = tcwFont(), y0 = tcwHeader(c, d, L("Viste", "You watched")) + 60, m = Math.round(d.secs / 60);
      tcwGlass(c, TCW_X, y0, TCW_W - 2 * TCW_X, 420, 44);
      var fs = 230, txt = m.toLocaleString(UI_EN ? "en-US" : "es"); c.font = "900 " + fs + "px " + F; while (c.measureText(txt).width > TCW_W - 2 * TCW_X - 100 && fs > 110) { fs -= 10; c.font = "900 " + fs + "px " + F; }
      c.fillStyle = "#fff"; c.fillText(txt, TCW_X + 50, y0 + 60 + fs * 0.82);
      c.fillStyle = TCW_INK; c.font = "800 58px " + F; c.fillText(m === 1 ? L("minuto de pantalla", "minute of screen time") : L("minutos de pantalla", "minutes of screen time"), TCW_X + 50, y0 + 360);
      var now = new Date(), days = (d.y === now.getFullYear() && d.m === now.getMonth()) ? now.getDate() : new Date(d.y, d.m + 1, 0).getDate();
      var yy = tcwTiles(c, [[(Math.round(d.secs / 360) / 10).toLocaleString(UI_EN ? "en-US" : "es"), L("horas", "hours")], [Math.round(m / Math.max(1, days)) + " min", L("al día", "per day")],
        [String(d.movies), L("películas", "movies")], [String(d.shows), L("series", "series")]], y0 + 444, 2);
      tcwBrand(c);
    } },
  { id: "summary", label: function () { return L("Resumen", "Summary"); }, pics: function (d) { return d.top; },
    draw: function (c, d, imgs) {
      var F = tcwFont(), t1 = d.top[0], y0 = tcwHeader(c, d, L("Tu resumen", "Your recap")) + 60;
      tcwGlass(c, TCW_X, y0, TCW_W - 2 * TCW_X, 250, 44);
      tcwImg(c, imgs[0], TCW_X + 30, y0 + 25, 134, 200, 16, t1 && t1.title);
      var tx = TCW_X + 194, tw = TCW_W - TCW_X - 30 - tx;
      c.fillStyle = TCW_INK2; c.font = "600 30px " + F; c.fillText(L("Tu título n.º 1", "Your top title"), tx, y0 + 84);
      c.fillStyle = TCW_INK; c.fillText(tcwFit(c, t1 ? t1.title : "—", "800 52px " + F, tw), tx, y0 + 148);
      c.fillStyle = TCW_INK2; c.font = "500 32px " + F; c.fillText(t1 ? tcwFmtMin(t1.secs) : "", tx, y0 + 196);
      var ly = y0 + 274, colW = (TCW_W - 2 * TCW_X - 90) / 2, cx2 = TCW_X + 60 + colW; tcwGlass(c, TCW_X, ly, TCW_W - 2 * TCW_X, 580, 44);
      c.fillStyle = TCW_INK; c.font = "800 34px " + F; c.fillText(L("Títulos top", "Top titles"), TCW_X + 30, ly + 66); c.fillText(L("Géneros top", "Top genres"), cx2, ly + 66);
      for (var i = 0; i < 5; i++) {
        var y = ly + 96 + i * 96, t = d.top[i], g = d.genres[i];
        if (t) { tcwImg(c, imgs[i], TCW_X + 30, y, 56, 84, 8, t.title); c.fillStyle = TCW_INK; c.fillText(tcwFit(c, t.title, "700 30px " + F, colW - 76), TCW_X + 100, y + 38); c.fillStyle = TCW_INK2; c.fillText(tcwFit(c, tcwFmtMin(t.secs), "500 25px " + F, colW - 76), TCW_X + 100, y + 72); }
        if (g) { c.fillStyle = TCW_INK; c.fillText(tcwFit(c, (i + 1) + ". " + g.name, "700 30px " + F, colW - 10), cx2, y + 38); c.fillStyle = TCW_INK2; c.font = "500 25px " + F; c.fillText(g.pct + " %", cx2, y + 72); }
      }
      var ty = ly + 604, w1 = 300, w2 = TCW_W - 2 * TCW_X - w1 - 24, gl = d.genres[0] ? d.genres[0].name : L("Variado", "Mixed");
      tcwGlass(c, TCW_X, ty, w1, 150, 36); c.fillStyle = TCW_INK; c.fillText(tcwFit(c, Math.round(d.secs / 60).toLocaleString(UI_EN ? "en-US" : "es"), "800 56px " + F, w1 - 60), TCW_X + 32, ty + 78); c.fillStyle = TCW_INK2; c.font = "600 30px " + F; c.fillText(L("minutos", "minutes"), TCW_X + 32, ty + 122);
      tcwGlass(c, TCW_X + w1 + 24, ty, w2, 150, 36); c.fillStyle = TCW_INK; var gs = 56; c.font = "800 " + gs + "px " + F; while (c.measureText(gl).width > w2 - 60 && gs > 34) { gs -= 2; c.font = "800 " + gs + "px " + F; }
      c.fillText(tcwFit(c, gl, "800 " + gs + "px " + F, w2 - 60), TCW_X + w1 + 56, ty + 78); c.fillStyle = TCW_INK2; c.font = "600 30px " + F; c.fillText(L("tu género", "your genre"), TCW_X + w1 + 56, ty + 122);
      tcwBrand(c);
    } }
];

/* ---------- pósters (TMDB, CORS anónimo para poder exportar el PNG) ---------- */
var tcwPosterCache = {};
function tcwPoster(t) {
  if (!t) return Promise.resolve(null);
  var k = t.type + "_" + t.id;
  if (tcwPosterCache[k]) return tcwPosterCache[k];
  tcwPosterCache[k] = fetchTMDB("/" + (t.type === "tv" ? "tv" : "movie") + "/" + t.id).catch(function () { return null; }).then(function (info) {
    var path = (info && info.poster_path) || t.bg;
    if (!path) return null;
    return new Promise(function (res) { var img = new Image(); img.crossOrigin = "anonymous"; img.onload = function () { res(img); }; img.onerror = function () { res(null); }; setTimeout(function () { res(null); }, 8000); img.src = "https://image.tmdb.org/t/p/w780" + path; });
  });
  return tcwPosterCache[k];
}
var tcwCache = {};
function tcwRender(s, d) {
  var k = s.id + "|" + d.key + "|" + Math.round(d.secs / 60) + "|" + d.top.map(function (t) { return t.id; }).join(",") + "|" + (UI_EN ? "en" : "es");
  if (tcwCache[k]) return tcwCache[k];
  tcwCache[k] = Promise.all([tcwLogoLoad()].concat((s.pics(d) || []).map(tcwPoster))).then(function (all) {
    tcwLogoImg = all[0]; var imgs = all.slice(1);
    var cv = document.createElement("canvas"); cv.width = TCW_W; cv.height = TCW_H; var c = cv.getContext("2d"); c.textBaseline = "alphabetic";
    tcwBg(c, imgs[0] || null);
    s.draw(c, d, imgs);
    return new Promise(function (res, rej) { cv.toBlob(function (b) { if (b) res(b); else rej(new Error("sin imagen")); }, "image/png"); });
  });
  tcwCache[k].catch(function () { delete tcwCache[k]; });
  return tcwCache[k];
}

/* ---------- pantalla completa ---------- */
var tcwReturn = null, tcwEl = null, tcwState = { list: [], d: null, i: 0, urls: [], io: null };
function tcwClose() {
  if (!tcwEl) return;
  if (tcwState.io) tcwState.io.disconnect();
  tcwState.urls.forEach(function (u) { URL.revokeObjectURL(u); }); tcwState.urls = [];
  tcwEl.parentNode.removeChild(tcwEl); tcwEl = null;
  document.documentElement.classList.remove("tcw-open");
  var r = tcwReturn; tcwReturn = null;
  if (r && document.contains(r) && r.focus) try { r.focus({ preventScroll: true }); } catch (e) { }
}
function tcwMonthsWithData() {
  var out = {}, now = new Date();
  (localAnalytics.items || []).forEach(function (x) {
    if (x.mon) Object.keys(x.mon).forEach(function (k) { if (x.mon[k] >= COUNT_SECS) out[k] = 1; });
    else if (x.lastPlayedAt && ((x.secs || 0) >= COUNT_SECS || x.done > 0)) { var d = new Date(x.lastPlayedAt); out[wrapKey(d.getFullYear(), d.getMonth())] = 1; }
  });
  out[wrapKey(now.getFullYear(), now.getMonth())] = 1;
  return out;
}
/** Abre el resumen (y, m = 0-11; por defecto el mes actual). */
function openWrapped(y, m) {
  if (typeof y !== "number") { var n0 = new Date(); y = n0.getFullYear(); m = n0.getMonth(); }
  if (isKidProfile() || isGuestProfile()) { showToast(L("No disponible en este perfil", "Not available on this profile")); return; }
  tcwClose();
  var have = tcwMonthsWithData(), now = new Date();
  var years = {}; Object.keys(have).forEach(function (k) { years[k.slice(0, 4)] = 1; });
  var yl = Object.keys(years).sort().reverse();
  tcwReturn = document.activeElement;
  tcwEl = document.createElement("div"); tcwEl.id = "tcw"; if (TCW_TV) tcwEl.className = "tcw-tv"; tcwEl.setAttribute("role", "dialog"); tcwEl.setAttribute("aria-modal", "true"); tcwEl.setAttribute("aria-label", L("Tu mes en TatoCine", "Your month in TatoCine"));
  tcwEl.innerHTML = '<div class="tcw-top"><button type="button" class="tcw-back" aria-label="' + L("Cerrar", "Close") + '"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg></button>' +
    '<b class="tcw-title">' + L("Tu mes en TatoCine", "Your month in TatoCine") + '</b><div class="tcw-sels"><select id="tcw-year" aria-label="' + L("Año", "Year") + '">' + yl.map(function (v) { return '<option value="' + v + '">' + v + "</option>"; }).join("") + '</select>' +
    '<select id="tcw-month" aria-label="' + L("Mes", "Month") + '"></select></div></div><div class="tcw-pager" id="tcw-pager"' + (TCW_TV ? ' tabindex="0"' : '') + '></div><div class="tcw-dots" id="tcw-dots"></div>' +
    (TCW_TV ? '<div class="tcw-hint">' + L("◀ ▶ cambia de tarjeta · ▲ año y mes · Atrás para salir", "◀ ▶ change card · ▲ year and month · Back to exit") + "</div>" : "") +
    '' +
    '<div class="tcw-acts"><button type="button" class="tc-profile-cancel-btn" id="tcw-all">' + L("Compartir todas", "Share all") + '</button><button type="button" class="tc-profile-create-btn" id="tcw-one">' + L("Compartir", "Share") + "</button></div>";
  document.body.appendChild(tcwEl); document.documentElement.classList.add("tcw-open");
  // 11 dic 2026 (pedido del dueño: «está pequeño, no aprovecha la pantalla como las otras ventanas»): en computadora, fondo
  // con la tarjeta actual difuminada a pantalla completa, flechas ‹ › para el mouse y la tarjeta tan grande como permite el alto.
  if (!TCW_TV) {
    var bgl = document.createElement("i"); bgl.className = "tcw-bgimg"; bgl.setAttribute("aria-hidden", "true"); tcwEl.insertBefore(bgl, tcwEl.firstChild);
    var stage = tcwEl.querySelector("#tcw-pager");
    ["prev", "next"].forEach(function (dir) {
      var bt = document.createElement("button"); bt.type = "button"; bt.className = "tcw-nav tcw-" + dir; bt.setAttribute("aria-label", dir === "prev" ? L("Anterior", "Previous") : L("Siguiente", "Next"));
      bt.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="' + (dir === "prev" ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7") + '"/></svg>';
      bt.onclick = function () { tcwGo(tcwState.i + (dir === "prev" ? -1 : 1)); };
      stage.parentNode.insertBefore(bt, stage.nextSibling);
    });
  }
  var ySel = tcwEl.querySelector("#tcw-year"), mSel = tcwEl.querySelector("#tcw-month");
  function fillMonths() {
    var yy = Number(ySel.value), html = "";
    for (var i = 0; i < 12; i++) { var k = wrapKey(yy, i); if (new Date(yy, i, 1) > now) break; html += '<option value="' + i + '"' + (have[k] ? "" : " disabled") + ">" + wrapMonthName(i) + "</option>"; }
    mSel.innerHTML = html;
  }
  ySel.value = String(y); if (ySel.value !== String(y)) ySel.value = yl[0];
  fillMonths(); mSel.value = String(m);
  ySel.onchange = function () { fillMonths(); var ok = [].filter.call(mSel.options, function (o) { return !o.disabled; }); if (ok.length) { mSel.value = ok[ok.length - 1].value; tcwLoad(Number(ySel.value), Number(mSel.value)); } };
  mSel.onchange = function () { tcwLoad(Number(ySel.value), Number(mSel.value)); };
  tcwEl.querySelector(".tcw-back").onclick = tcwClose;
  tcwEl.querySelector("#tcw-one").onclick = function () { tcwShare(false, this); };
  tcwEl.querySelector("#tcw-all").onclick = function () { tcwShare(true, this); };
  var pager = tcwEl.querySelector("#tcw-pager");
  var snapT = 0;
  pager.addEventListener("scroll", function () {
    var i = Math.round(pager.scrollLeft / Math.max(1, pager.clientWidth)); if (i !== tcwState.i) { tcwState.i = i; tcwDots(); }
    // con mouse/trackpad la fila no usa el desplazamiento del sistema (no-hbar.js): al soltar se centra la tarjeta más cercana
    clearTimeout(snapT); snapT = setTimeout(function () { if (tcwEl && Math.abs(pager.scrollLeft - tcwState.i * pager.clientWidth) > 2) tcwGo(tcwState.i); }, 180);
  }, { passive: true });
  tcwLoad(Number(ySel.value), Number(mSel.value));
  if (TCW_TV) setTimeout(function () { if (tcwEl) pager.focus({ preventScroll: true }); }, 60);
}
function tcwDots() {
  var el = tcwEl && tcwEl.querySelector("#tcw-dots"); if (el) el.innerHTML = tcwState.list.map(function (s, i) { return '<i class="' + (i === tcwState.i ? "on" : "") + '"></i>'; }).join("");
  tcwSyncBg();
}
/** Fondo difuminado = la tarjeta que se ve; flechas solo si hay hacia dónde ir. */
function tcwSyncBg() {
  if (!tcwEl) return;
  var bg = tcwEl.querySelector(".tcw-bgimg"), img = tcwEl.querySelector('.tcw-slide[data-i="' + tcwState.i + '"] img');
  if (bg && img && bg.getAttribute("data-src") !== img.src) { bg.setAttribute("data-src", img.src); bg.style.backgroundImage = "url('" + img.src + "')"; bg.classList.add("on"); }
  var n = tcwState.list.length, p = tcwEl.querySelector(".tcw-prev"), x = tcwEl.querySelector(".tcw-next");
  if (p) p.classList.toggle("on", n > 1 && tcwState.i > 0);
  if (x) x.classList.toggle("on", n > 1 && tcwState.i < n - 1);
}
function tcwLoad(y, m) {
  var pager = tcwEl.querySelector("#tcw-pager"), d = wrappedData(y, m);
  if (tcwState.io) tcwState.io.disconnect();
  tcwState.urls.forEach(function (u) { URL.revokeObjectURL(u); }); tcwState.urls = [];
  tcwState.d = d; tcwState.i = 0;
  if (!d.titles) {
    tcwState.list = [];
    pager.innerHTML = '<div class="tcw-empty"><b>' + L("Aún no hay actividad en este mes", "No activity this month yet") + "</b><span>" + L("Un título cuenta cuando lo ves 5 minutos o más.", "A title counts once you watch it for 5 minutes or more.") + "</span></div>";
    tcwEl.querySelector(".tcw-acts").style.display = "none"; tcwDots(); return;
  }
  tcwEl.querySelector(".tcw-acts").style.display = "";
  tcwState.list = TCW_SLIDES.filter(function (s) { return !s.when || s.when(d); });
  pager.innerHTML = tcwState.list.map(function (s, i) { return '<div class="tcw-slide" data-i="' + i + '"><div class="tcw-frame skeleton" aria-label="' + s.label() + '"></div></div>'; }).join("");
  pager.scrollLeft = 0; tcwDots();
  function paint(i) {
    var s = tcwState.list[i]; if (!s) return;
    var fr = pager.querySelector('.tcw-slide[data-i="' + i + '"] .tcw-frame'); if (!fr || fr.getAttribute("data-done")) return;
    fr.setAttribute("data-done", "1");
    tcwRender(s, d).then(function (b) { if (!tcwEl || tcwState.d !== d) return; var u = URL.createObjectURL(b); tcwState.urls.push(u); fr.classList.remove("skeleton"); fr.innerHTML = '<img alt="' + s.label() + '" src="' + u + '">'; if (i === tcwState.i) tcwSyncBg(); void 0; })
      .catch(function () { fr.classList.remove("skeleton"); fr.textContent = L("No se pudo dibujar esta tarjeta.", "Could not draw this card."); });
  }
  if (window.IntersectionObserver) {
    tcwState.io = new IntersectionObserver(function (ents) { ents.forEach(function (e) { if (e.isIntersecting) { var i = Number(e.target.getAttribute("data-i")); paint(i); paint(i + 1); } }); }, { root: pager, threshold: 0.3 });
    [].forEach.call(pager.querySelectorAll(".tcw-slide"), function (n) { tcwState.io.observe(n); });
  } else tcwState.list.forEach(function (s, i) { paint(i); });
}
function tcwShare(all, btn) {
  if (!tcwState.list.length || btn.disabled) return;
  var label = btn.textContent, d = tcwState.d; btn.disabled = true; btn.textContent = L("Preparando…", "Preparing…");
  var pick = all ? tcwState.list.map(function (s, i) { return i; }) : [tcwState.i];
  Promise.all(pick.map(function (i) { return tcwRender(tcwState.list[i], d).then(function (b) { return { blob: b, name: "tatocine-" + d.key + "-" + (i + 1) + "-" + tcwState.list[i].id + ".png" }; }); })).then(function (items) {
    var files = typeof File !== "undefined" ? items.map(function (x) { return new File([x.blob], x.name, { type: "image/png" }); }) : [];
    if (files.length && navigator.canShare && navigator.canShare({ files: files })) return navigator.share({ files: files, title: "TatoCine" }).catch(function () { });
    items.forEach(function (x) { var a = document.createElement("a"); a.href = URL.createObjectURL(x.blob); a.download = x.name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500); });
    showToast(L("Tu navegador no permite compartir imágenes: se guardaron. Súbelas a Instagram desde tu galería.", "Your browser can't share images: they were saved. Upload them to Instagram from your gallery."));
  }).catch(function () { showToast(L("No se pudo compartir", "Could not share")); }).then(function () { btn.disabled = false; btn.textContent = label; });
}
/** Ir a la tarjeta i (control remoto / teclado). */
function tcwGo(i) {
  var pager = tcwEl && tcwEl.querySelector("#tcw-pager"); if (!pager || !tcwState.list.length) return;
  i = Math.max(0, Math.min(tcwState.list.length - 1, i));
  tcwState.i = i; tcwDots();
  pager.scrollLeft = i * pager.clientWidth;
}
/* Teclado y control: Atrás/Escape cierra; ← → cambian de tarjeta; ↑ va a los selectores; ↓ vuelve a las tarjetas. En la TV el foco nunca se escapa
   a la ventana de Estadísticas que queda detrás (tv-navigation.js no conoce esta capa: por eso se atiende aquí, antes que nadie). */
document.addEventListener("keydown", function (e) {
  if (!tcwEl) return;
  var k = e.key, ae = document.activeElement, inSel = ae && ae.tagName === "SELECT" && tcwEl.contains(ae);
  var back = k === "Escape" || k === "BrowserBack" || k === "GoBack" || e.keyCode === 4 || e.keyCode === 461 || e.keyCode === 10009 || (k === "Backspace" && !inSel);
  if (back) { e.preventDefault(); e.stopImmediatePropagation(); tcwClose(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
  var pager = tcwEl.querySelector("#tcw-pager"), top = [].slice.call(tcwEl.querySelectorAll(".tcw-back, #tcw-year, #tcw-month"));
  var inTop = top.indexOf(ae) >= 0, inActs = ae && ae.closest && ae.closest(".tcw-acts");
  if (k === "ArrowLeft" || k === "ArrowRight") {
    if (inTop) { if (!TCW_TV && inSel) return; var j = top.indexOf(ae) + (k === "ArrowRight" ? 1 : -1); if (top[j]) top[j].focus(); }
    else if (inActs) return;
    else tcwGo(tcwState.i + (k === "ArrowRight" ? 1 : -1));
    e.preventDefault(); e.stopImmediatePropagation(); return;
  }
  if (!TCW_TV) return;                                                   /* en la web ↑ ↓ y Tab funcionan como siempre */
  if (k === "ArrowUp") { if (!inTop) (top[2] || top[0]).focus(); e.preventDefault(); e.stopImmediatePropagation(); return; }
  if (k === "ArrowDown") { if (inTop || ae === tcwEl || !tcwEl.contains(ae)) pager.focus({ preventScroll: true }); e.preventDefault(); e.stopImmediatePropagation(); return; }
  if (k === "Tab") { e.preventDefault(); e.stopImmediatePropagation(); pager.focus({ preventScroll: true }); }
}, true);
registerAction("open-wrapped", function () { openWrapped(); });

/* ---------- Resumen automático al empezar el mes (el del mes recién terminado), una vez por perfil y mes. Solo web/PWA. ---------- */
function wrapPrevMonth() { var d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return [d.getFullYear(), d.getMonth()]; }
function wrapMarkKey() { return WRAP_MARK + (typeof activeProfileId !== "undefined" ? activeProfileId : "main"); }
function wrapBusy() { return !!tcwEl || !!document.querySelector(".modal.open, .tc-profile-create-overlay.open, .tc-kid-lock.open, #tc-profile-overlay.open") || !document.body.classList.contains("app-ready"); }
function monthlyWrappedCheck() {
  try {
    if (!TCW_WEB || isKidProfile() || isGuestProfile() || wrapBusy()) return;
    var pm = wrapPrevMonth(), key = wrapKey(pm[0], pm[1]), shown = "";
    try { shown = localStorage.getItem(wrapMarkKey()) || ""; } catch (e) { }
    if (shown >= key) return;
    var d = wrappedData(pm[0], pm[1]);
    safeStorageSet(wrapMarkKey(), key);
    if (!d.titles) return;
    openWrapped(pm[0], pm[1]);
  } catch (e) { }
}
if (TCW_WEB) {                                                          /* resumen automático: solo web/PWA */
  setTimeout(monthlyWrappedCheck, Math.max(800, 6000 - ((window.performance && performance.now) ? performance.now() : 0)));   // 9 dic 2026: se carga diferido (ia-loader.js)
  setInterval(monthlyWrappedCheck, 60000);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) setTimeout(monthlyWrappedCheck, 800); });
}
{                                                                       /* 5.39: botón en Estadísticas y comando también en la TV */
  decorate("openStats", function (original) {
    return function () {
      var r = original.apply(this, arguments), wrap = document.querySelector("#stats-modal .stats-wrap");
      if (wrap && !wrap.querySelector('[data-act="open-wrapped"]')) wrap.insertAdjacentHTML("afterbegin", '<div class="wrapped-cta"><button type="button" class="hero-btn" data-act="open-wrapped"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/></svg>' + L("Tu mes en TatoCine", "Your month in TatoCine") + "</button></div>");
      return r;
    };
  });
  registerCommand({ id: "wrapped", es: "Tu mes en TatoCine (resumen)", en: "Your month in TatoCine (recap)", keys: "wrapped resumen mensual mes estadisticas recap", adult: true, run: function () { openWrapped(); } });
}
if (typeof i18nAdd === "function") i18nAdd({ "Tu mes en TatoCine": "Your month in TatoCine", "Compartir todas": "Share all" });
