/**
 * TatoCine · js/features/saga-progress.js · 7 dic 2026
 * «Tus sagas»: aprende de lo que ves y te dice cuánto llevas de cada saga o universo y qué te falta.
 *   - Sagas = colecciones de TMDB (El Señor de los Anillos, Harry Potter, Rápidos y Furiosos, Batman de Nolan…),
 *     detectadas solas a partir de las películas que viste (belongs_to_collection).
 *   - Universos grandes que no son una colección (Marvel, DC, Monsterverse) por palabra clave de TMDB.
 *   - Progreso = vistas / estrenadas (las que aún no salen no cuentan). Se muestran las que llevas a medias,
 *     con «Llevas 40 % de Marvel · continúa» y las que te faltan en orden de estreno (la siguiente primero).
 *   - En Mi cine (vista «Todo») y como fila en el inicio; además, las recomendaciones dan prioridad a lo que te
 *     falta de tus sagas (sagaBoost, usado por recommendations.js).
 * Todo se calcula en el dispositivo con lo que ya guarda TatoCine (vistas, historial); sin servicios externos.
 * Script clásico: comparte el ámbito global (fetchTMDB, watchedList, getCardHTML, mapMovieResult, L, …).
 */
var SAGA_UNIVERSES = [
  { key: "kw180547", kw: 180547, name: "Marvel" },
  { key: "kw229266", kw: 229266, name: "DC" },
  { key: "kw380322", kw: 380322, name: "Monsterverse" }
];
var SAGA_CACHE_KEY = "tatoSagaCacheV1", SAGA_TTL = 5 * 86400000, sagaLast = null, sagaRunning = null;
var sagaCache = (function () { var c = readLocalJSON(SAGA_CACHE_KEY, null); return c && c.m && c.c ? c : { m: {}, c: {} }; })();
function sagaSave() { try { safeStorageSet(SAGA_CACHE_KEY, JSON.stringify(sagaCache)); } catch (e) { } }
function sagaToday() { return new Date().toISOString().slice(0, 10); }

/** Películas vistas (o casi terminadas) del perfil activo: { id: ts } */
function sagaSeenMovies() {
  var seen = {};
  try { (typeof watchedList === "function" ? watchedList() : []).forEach(function (x) { if (x && x.type === "movie" && x.id) seen[String(x.id)] = x.ts || 1; }); } catch (e) { }
  try { ((typeof localAnalytics !== "undefined" && localAnalytics.items) || []).forEach(function (it) { if (it && it.type === "movie" && ((it.done || 0) > 0 || (it.secs || 0) >= 3000)) seen[String(it.id)] = Math.max(seen[String(it.id)] || 0, it.lastPlayedAt || 1); }); } catch (e) { }
  return seen;
}

/** Partes estrenadas de una colección o universo (en orden de estreno), con caché de 5 días. */
function sagaParts(entry) {
  var c = sagaCache.c[entry.key];
  if (c && Date.now() - c.ts < SAGA_TTL) return Promise.resolve(c);
  var today = sagaToday();
  var clean = function (list) {
    var seenIds = {};
    return list.filter(function (p) { var ok = p && p.id && p.release_date && p.release_date <= today && !p.adult && !seenIds[p.id]; if (ok) seenIds[p.id] = 1; return ok; })
      .sort(function (a, b) { return a.release_date < b.release_date ? -1 : 1; })
      .map(function (p) { return { id: p.id, title: p.title, bg: p.backdrop_path || p.poster_path, poster: p.poster_path, year: (p.release_date || "").slice(0, 4), rating: p.vote_average, desc: p.overview, release_date: p.release_date, genre_ids: p.genre_ids || [], original_language: p.original_language }; });
  };
  var job;
  if (entry.kw) {
    var q = "&with_keywords=" + entry.kw + "&sort_by=primary_release_date.asc&primary_release_date.lte=" + today + "&include_adult=false";
    job = fetchTMDB("/discover/movie", q + "&page=1").then(function (d1) {
      var pages = Math.min(5, (d1 && d1.total_pages) || 1), more = [];
      for (var p = 2; p <= pages; p++) more.push(fetchTMDB("/discover/movie", q + "&page=" + p).catch(function () { return null; }));
      return Promise.all(more).then(function (rest) { return ((d1 && d1.results) || []).concat.apply((d1 && d1.results) || [], rest.map(function (r) { return (r && r.results) || []; })); });
    });
  } else job = fetchTMDB("/collection/" + entry.id).then(function (d) { return (d && d.parts) || []; });
  return job.then(function (list) {
    var out = { ts: Date.now(), name: entry.name, parts: clean(list) };
    sagaCache.c[entry.key] = out; sagaSave();
    return out;
  });
}

/** Colección de cada película vista (se pregunta a TMDB una sola vez por película; máx. 40 nuevas por pasada). */
function sagaCollectionsOf(ids) {
  var todo = ids.filter(function (id) { return !(id in sagaCache.m); }).slice(0, 40);
  return Promise.all(todo.map(function (id) {
    return fetchTMDB("/movie/" + id).then(function (d) {
      var col = d && d.belongs_to_collection;
      sagaCache.m[id] = col && col.id ? [col.id, String(col.name || "").replace(/\s*[-–:]?\s*(Collection|Colecci[oó]n)\s*$/i, "")] : 0;
    }).catch(function () { });
  })).then(function () { sagaSave(); });
}

/** Calcula las sagas en curso del perfil: [{ key, name, pct, seen, total, missing:[…], next, last }] */
function computeSagas() {
  if (sagaRunning) return sagaRunning;
  var seen = sagaSeenMovies(), ids = Object.keys(seen);
  if (!ids.length || (typeof isKidProfile === "function" && isKidProfile())) return Promise.resolve([]);
  sagaRunning = sagaCollectionsOf(ids).then(function () {
    var entries = {}, last = {};
    ids.forEach(function (id) {
      var m = sagaCache.m[id];
      if (m && m[0]) { var k = "c" + m[0]; entries[k] = entries[k] || { key: k, id: m[0], name: m[1] }; last[k] = Math.max(last[k] || 0, seen[id]); }
    });
    SAGA_UNIVERSES.forEach(function (u) { entries[u.key] = u; });
    var keys = Object.keys(entries);
    return Promise.all(keys.map(function (k) { return sagaParts(entries[k]).catch(function () { return null; }); })).then(function (res) {
      var out = [];
      res.forEach(function (s, i) {
        if (!s || !s.parts || s.parts.length < 2) return;
        var k = keys[i], got = 0, lastTs = last[k] || 0;
        var missing = s.parts.filter(function (p) { var w = !!seen[String(p.id)]; if (w) { got++; lastTs = Math.max(lastTs, seen[String(p.id)]); } return !w; });
        var isUni = !!entries[k].kw;
        if (!got || !missing.length || (isUni && got < 2)) return;          // sin empezar, ya completa, o un universo con una sola vista
        out.push({ key: k, name: entries[k].name || s.name, universe: isUni, seen: got, total: s.parts.length, pct: Math.round(100 * got / s.parts.length), missing: missing, next: missing[0], last: lastTs });
      });
      // Si se muestra un universo (Marvel…), sus sagas internas (Iron Man, Thor…) no se repiten aparte
      var uni = {}; out.forEach(function (s) { if (s.universe) (sagaCache.c[s.key].parts || []).forEach(function (p) { uni[p.id] = 1; }); });
      out = out.filter(function (s) { if (s.universe) return true; var all = (sagaCache.c[s.key] || {}).parts || []; return !all.length || !all.every(function (p) { return uni[p.id]; }); });
      // Primero lo que más cerca estás de terminar y lo que viste hace poco
      out.sort(function (a, b) { return (b.pct + (b.last > Date.now() - 14 * 86400000 ? 25 : 0)) - (a.pct + (a.last > Date.now() - 14 * 86400000 ? 25 : 0)); });
      sagaLast = out;
      return out;
    });
  }).then(function (r) { sagaRunning = null; return r; }, function () { sagaRunning = null; return []; });
  return sagaRunning;
}

/** Bonificación para el motor de recomendaciones: lo siguiente de una saga en curso pesa mucho, el resto algo.
 *  Una saga que tocaste hace poco (30 días) pesa entero; una que dejaste hace tiempo, un 60 %. */
function sagaBoost(type, id) {
  if (type !== "movie" || !sagaLast) return 0;
  for (var i = 0; i < sagaLast.length; i++) {
    var s = sagaLast[i], fresh = s.last && Date.now() - s.last < 30 * 86400000 ? 1 : 0.6;
    if (s.next && String(s.next.id) === String(id)) return 0.9 * fresh;
    for (var j = 0; j < s.missing.length; j++) if (String(s.missing[j].id) === String(id)) return 0.35 * fresh;
  }
  return 0;
}

function sagaCards(s) {
  return s.missing.slice(0, 16).map(function (p) { var m = Object.assign({ type: "movie" }, p); return getCardHTML(m); }).join("");
}
function sagaRowHTML(s, extraClass) {
  var label = UI_EN ? "You're " + s.pct + "% through " + s.name + " · keep going" : "Llevas " + s.pct + "% de " + s.name + " · continúa";
  var sub = UI_EN ? s.seen + " of " + s.total + " watched · next: " + s.next.title : s.seen + " de " + s.total + " vistas · sigue: " + s.next.title;
  return '<div class="row catalog-row tc-saga-row ' + (extraClass || "") + '" data-saga="' + escapeHTML(s.key) + '">' +
    '<div class="row-header tc-saga-head"><div class="tc-saga-titles"><h2 class="row-title" data-i18n="skip">' + escapeHTML(label) + '</h2>' +
    '<p class="tc-saga-sub" data-i18n="skip">' + escapeHTML(sub) + '</p><div class="tc-saga-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + s.pct + '"><span style="width:' + s.pct + '%"></span></div></div></div>' +
    '<div class="row-scroll">' + sagaCards(s) + "</div></div>";
}

/** Mi cine («Todo»): sección «Tus sagas» bajo «Seguir viendo». */
function mountSagasInMyCinema() {
  var token = catalogRequestId;
  computeSagas().then(function (list) {
    if (!list.length || currentView !== "list" || token !== catalogRequestId) return;
    var old = $rowsContainer.querySelector(".tc-sagas"); if (old) old.remove();
    var box = document.createElement("section");
    box.className = "tc-sagas";
    box.innerHTML = '<h2 class="tc-sagas-title">' + L("Tus sagas", "Your sagas") + "</h2>" + list.slice(0, 6).map(function (s) { return sagaRowHTML(s); }).join("");
    var anchor = $rowsContainer.querySelector(".continue-row") || $rowsContainer.querySelector(".fav-controls") || $rowsContainer.querySelector(".fav-toolbar");
    if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(box, anchor.nextSibling); else $rowsContainer.appendChild(box);
  });
}

/** Inicio: una fila con la saga más avanzada, justo después de «Hecho para ti» (o del Top 10). */
function mountSagaHomeRow() {
  var token = catalogRequestId;
  computeSagas().then(function (list) {
    if (!list.length || currentView !== "home" || token !== catalogRequestId || $rowsContainer.querySelector(".tc-saga-home")) return;
    var tmp = document.createElement("div"); tmp.innerHTML = sagaRowHTML(list[0], "tc-saga-home");
    var row = tmp.firstChild;
    var anchor = $rowsContainer.querySelector(".personalized-row") || $rowsContainer.querySelector(".top-ranked") && $rowsContainer.querySelector(".top-ranked").closest(".row");
    if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(row, anchor.nextSibling); else $rowsContainer.appendChild(row);
  });
}

(function () {
  if (typeof decorate !== "function") return;
  decorate("renderFavoritesView", function (original) {
    return function () {
      var r = original.apply(this, arguments);
      try { if (typeof favFilter === "undefined" || favFilter === "all") mountSagasInMyCinema(); } catch (e) { }
      return r;
    };
  });
  decorate("loadPersonalizedHomeRow", function (original) {
    return function () {
      var r = original.apply(this, arguments);
      try { mountSagaHomeRow(); } catch (e) { }
      return r;
    };
  });
  // Al marcar algo como visto, el progreso se recalcula en la próxima vista
  decorate("setWatched", function (original) { return function () { var r = original.apply(this, arguments); sagaLast = null; return r; }; });
  // Precarga suave para que el motor de recomendaciones ya tenga las sagas
  setTimeout(function () { try { computeSagas(); } catch (e) { } }, 4000);
  if (typeof i18nAdd === "function") i18nAdd({ "Tus sagas": "Your sagas" });
})();
