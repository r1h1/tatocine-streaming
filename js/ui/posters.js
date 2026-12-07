/**
 * TatoCine · js/ui/posters.js
 * Portadas oficiales (póster) en TODAS las tarjetas y en la portada grande del inicio (pedido del dueño, 7 dic 2026:
 * «sí o sí la portada de la película, no otra imagen»). Antes las tarjetas usaban un fotograma (backdrop) que a veces
 * no se parecía al póster y los niños no reconocían la película.
 *  · Cada respuesta de TMDB que trae poster_path se anota en un mapa tipo:id → póster (guardado en localStorage).
 *  · getCardHTML usa ese póster; si un título todavía no lo tiene (p. ej. favoritos guardados antes), la tarjeta se
 *    marca con data-np y aquí se pide /movie|tv/{id} una sola vez para cambiar la imagen por el póster oficial.
 * Script clásico: se carga después de js/core/tmdb.js y antes de js/ui/cards.js.
 */
var TC_POSTER_KEY = "tatoPosterV1", TC_POSTER_MAX = 4000;
var tcPosterMap = (function () { try { return JSON.parse(localStorage.getItem(TC_POSTER_KEY) || "{}") || {}; } catch (e) { return {}; } })();
var tcPosterSaveT = 0;
function tcPosterSave() {
  clearTimeout(tcPosterSaveT);
  tcPosterSaveT = setTimeout(function () {
    try {
      var k = Object.keys(tcPosterMap);
      if (k.length > TC_POSTER_MAX) k.slice(0, k.length - TC_POSTER_MAX).forEach(function (x) { delete tcPosterMap[x]; });
      localStorage.setItem(TC_POSTER_KEY, JSON.stringify(tcPosterMap));
    } catch (e) { }
  }, 1500);
}
function tcPosterPut(type, id, path) {
  if (!id || !path || (type !== "movie" && type !== "tv")) return;
  var k = type + ":" + id;
  if (tcPosterMap[k] !== path) { delete tcPosterMap[k]; tcPosterMap[k] = path; tcPosterSave(); }
}
/** Anota los pósters de una respuesta de TMDB. hint = tipo que implica el endpoint (movie / tv) o "". */
function tcPosterScan(d, endpoint) {
  if (!d || typeof d !== "object") return;
  var ep = String(endpoint || ""), hint = /^\/(discover|search|trending)\/movie|^\/movie\//.test(ep) ? "movie" : /^\/(discover|search|trending)\/tv|^\/tv\//.test(ep) ? "tv" : "";
  var one = function (o, h) {
    if (!o || !o.id || !o.poster_path) return;
    var t = o.media_type === "movie" || o.media_type === "tv" ? o.media_type : (o.title != null && o.name == null ? "movie" : o.name != null && o.title == null ? "tv" : h);
    if (t) tcPosterPut(t, o.id, o.poster_path);
  };
  if (/^\/(movie|tv)\/\d+$/.test(ep.split("?")[0])) one(d, hint);                     // ficha del título (no temporadas, colecciones ni personas)
  ["results", "parts", "cast", "crew"].forEach(function (k) { if (Array.isArray(d[k])) d[k].forEach(function (o) { one(o, k === "parts" ? "movie" : hint); }); });
  ["recommendations", "similar"].forEach(function (k) { if (d[k] && Array.isArray(d[k].results)) d[k].results.forEach(function (o) { one(o, hint); }); });
}
/** Ruta del póster de un título (o ""). */
function tcPosterOf(type, id, item) {
  var p = item && (item.poster || item.poster_path);
  if (p) return String(p);
  return tcPosterMap[(type === "tv" ? "tv" : "movie") + ":" + id] || "";
}
/** URL del póster para tarjetas (size "card") o portada grande ("hero"). */
function tcPosterURL(path, size) {
  if (!path) return "";
  if (/^https?:/.test(path)) return path;
  var dpr = window.devicePixelRatio || 1, lite = typeof LITE_DATA !== "undefined" && LITE_DATA;
  var tv = document.documentElement.classList.contains("tc-tv");
  var w = size === "hero" ? (lite ? "w500" : tv ? "w780" : "w780") : (lite ? "w185" : dpr >= 1.5 && !tv ? "w500" : "w342");
  return "https://image.tmdb.org/t/p/" + w + path;
}

// Todas las respuestas de TMDB pasan por aquí (se envuelve fetchTMDB de js/core/tmdb.js).
(function () {
  if (typeof fetchTMDB !== "function") return;
  var orig = fetchTMDB;
  fetchTMDB = function (e, q) { return orig.apply(this, arguments).then(function (d) { try { tcPosterScan(d, e); } catch (x) { } return d; }); };
})();

// Tarjetas que salieron sin póster: se pide la ficha (una vez, de 4 en 4) y se cambia la imagen.
var tcPosterQueue = [], tcPosterBusy = 0, tcPosterAsked = {};
function tcPosterFixCards(root) {
  var list = (root || document).querySelectorAll("img[data-np]");
  for (var i = 0; i < list.length; i++) {
    var img = list[i], card = img.closest(".card"); if (!card) continue;
    var id = Number(card.getAttribute("data-id")) || 0, type = card.getAttribute("data-type") === "tv" ? "tv" : "movie";
    var known = tcPosterOf(type, id);
    if (known) { img.src = tcPosterURL(known, "card"); img.removeAttribute("data-np"); card.classList.add("has-poster"); continue; }
    var k = type + ":" + id;
    if (!id || tcPosterAsked[k]) continue;
    tcPosterAsked[k] = 1; tcPosterQueue.push([type, id]);
  }
  tcPosterPump();
}
function tcPosterPump() {
  while (tcPosterBusy < 4 && tcPosterQueue.length) {
    var j = tcPosterQueue.shift(); tcPosterBusy++;
    (function (type, id) {
      fetchTMDB("/" + type + "/" + id).then(function (d) {
        if (d && d.poster_path) tcPosterPut(type, id, d.poster_path);
      }).catch(function () { }).then(function () {
        tcPosterBusy--;
        var p = tcPosterOf(type, id);
        if (p) document.querySelectorAll('.card[data-type="' + type + '"][data-id="' + id + '"] img[data-np]').forEach(function (img) {
          img.src = tcPosterURL(p, "card"); img.removeAttribute("data-np"); img.closest(".card").classList.add("has-poster");
        });
        tcPosterPump();
      });
    })(j[0], j[1]);
  }
}
(function () {
  var t = 0;
  var run = function () { clearTimeout(t); t = setTimeout(function () { tcPosterFixCards(); }, 250); };
  var start = function () {
    try { new MutationObserver(function (muts) { for (var i = 0; i < muts.length; i++) if (muts[i].addedNodes.length) { run(); return; } }).observe(document.body, { childList: true, subtree: true }); } catch (e) { }
    run();
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
