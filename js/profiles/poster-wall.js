/**
 * TatoCine · js/profiles/poster-wall.js (11 dic 2026)
 * Fondo del selector de perfiles: un mural fijo de cientos de miniaturas de películas y series, inclinado, como la
 * pantalla «¿Quién está viendo?» (inspiración del dueño). Reemplaza la portada que rotaba detrás de la lista.
 *  · Imagen fija: no se mueve ni rota. El orden se mezcla una vez al día (cada día un mural distinto, estable durante el día).
 *  · Cero búsquedas a TMDB: las rutas vienen de js/data/poster-wall.js. Solo se bajan miniaturas w154/w185 (el SW las guarda).
 *  · Televisores y modo ligero: menos miniaturas (w154) y sin fundidos.
 *  · La portada que rotaba (profile-backdrop.js) se sigue preparando UNA vez (la usan la pantalla de carga, la bienvenida y el
 *    formulario de perfil), pero ya no cambia cada 12 s mientras se ve el mural: menos datos.
 * Script clásico (sin módulos). Compatible con Chromium 68: sin gap en flex, sin `inset`, grid con grid-gap.
 */
var tcWallBuilt = false;

function tcWallIsLight() {
  var de = document.documentElement, b = document.body;
  return de.classList.contains("tc-tv") || (b && (b.classList.contains("tv-mode") || b.classList.contains("lite")));
}

/** Mezcla estable para el día (mismo mural todo el día, otro mañana). */
function tcWallOrder(list) {
  var d = new Date(), seed = d.getFullYear() * 1000 + d.getMonth() * 40 + d.getDate();
  var a = list.slice(), i, j, t;
  for (i = a.length - 1; i > 0; i--) {
    seed = (seed * 9301 + 49297) % 233280;
    j = Math.floor((seed / 233280) * (i + 1));
    t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}

function tcWallSize() {
  var w = Math.max(window.innerWidth || 0, 320), h = Math.max(window.innerHeight || 0, 480), light = tcWallIsLight();
  var tile = w <= 760 ? 92 : light ? 118 : w >= 1700 ? 132 : 118;          // ancho de cada miniatura (px CSS)
  var gapX = w <= 760 ? 9 : 12, tileH = Math.round(tile * 1.5);
  // El mural se dibuja más grande que la pantalla porque va inclinado: así no se ven esquinas vacías.
  var cols = Math.ceil((w * 1.45) / (tile + gapX)) + 1, rows = Math.ceil((h * 1.5) / (tileH + gapX)) + 1;
  if (light) { cols = Math.min(cols, 14); rows = Math.min(rows, 6); }
  return { tile: tile, gap: gapX, cols: cols, rows: rows };
}

function tcWallImageSize(tile) {
  var dpr = window.devicePixelRatio || 1;
  if (tcWallIsLight()) return "w154";
  return tile * dpr > 160 ? "w185" : "w154";
}

function buildPosterWall() {
  var overlay = document.getElementById("tc-profile-overlay");
  if (!overlay || typeof TC_POSTER_WALL === "undefined" || !TC_POSTER_WALL.length) return;
  var host = overlay.querySelector(".tc-wall");
  var sz = tcWallSize(), key = sz.cols + "x" + sz.rows + "@" + sz.tile;
  if (host && host.getAttribute("data-k") === key) return;                    // ya está dibujado para este tamaño
  if (!host) {
    host = document.createElement("div");
    host.className = "tc-wall";
    host.setAttribute("aria-hidden", "true");
    var backdrop = document.getElementById("tc-profile-backdrop");
    if (backdrop && backdrop.parentNode) backdrop.parentNode.insertBefore(host, backdrop.nextSibling); else overlay.insertBefore(host, overlay.firstChild);
  }
  host.setAttribute("data-k", key);
  var base = (typeof IMG_BG === "string" ? IMG_BG : "https://image.tmdb.org/t/p/original").replace(/\/t\/p\/[a-z0-9]+$/, "/t/p/" + tcWallImageSize(sz.tile));
  var list = tcWallOrder(TC_POSTER_WALL), n = sz.cols * sz.rows, html = "", i;
  for (i = 0; i < n; i++) {
    var p = list[i % list.length];
    if (!/^\/[A-Za-z0-9_\-]{1,80}\.jpg$/.test(p)) continue;
    html += '<span class="tc-wall-tile"><img src="' + base + p + '" alt="" loading="lazy" decoding="async" width="' + sz.tile + '" height="' + Math.round(sz.tile * 1.5) + '"></span>';
  }
  host.innerHTML = '<div class="tc-wall-grid" style="grid-template-columns:repeat(' + sz.cols + ',' + sz.tile + 'px);grid-auto-rows:' + Math.round(sz.tile * 1.5) + 'px;grid-gap:' + sz.gap + 'px;width:' + (sz.cols * (sz.tile + sz.gap)) + 'px">' + html + "</div>";
  overlay.classList.add("tc-has-wall");
  tcWallBuilt = true;
}

/* La CSP bloquea onload en línea (script-src-attr 'none'): el fundido de cada miniatura se activa escuchando «load» en captura. */
(function wallLoadListener() {
  document.addEventListener("load", function (e) {
    var t = e.target;
    if (t && t.tagName === "IMG" && t.parentNode && t.parentNode.className === "tc-wall-tile") t.className = "on";
  }, true);
})();

(function wireWall() {
  if (typeof decorate !== "function") return;
  // Al abrir el selector se dibuja el mural (o se ajusta si cambió el tamaño de la pantalla).
  decorate("showProfiles", function (original) {
    return function () { var r = original.apply(this, arguments); try { buildPosterWall(); } catch (e) { } return r; };
  });
  // Con el mural a la vista, la portada de fondo ya no rota cada 12 s (solo mientras se lee la bienvenida, que la usa).
  decorate("scheduleNextProfileBackdrop", function (original) {
    return function () { if (tcWallBuilt && !window.tcWelcomeOpen) return; return original.apply(this, arguments); };
  });
  var t = null;
  window.addEventListener("resize", function () {
    if (!tcWallBuilt) return;
    clearTimeout(t);
    t = setTimeout(function () { var o = document.getElementById("tc-profile-overlay"); if (o && o.classList.contains("open")) buildPosterWall(); }, 300);
  });
  // Arranque: el selector puede abrirse antes de que cargue este archivo (picker-open.js / boot).
  var o = document.getElementById("tc-profile-overlay");
  if (o && o.classList.contains("open")) { try { buildPosterWall(); } catch (e) { } }
})();
