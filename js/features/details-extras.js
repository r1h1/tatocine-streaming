/**
 * TatoCine · js/features/details-extras.js
 * Extras de la ficha del título (se invoca desde ui/details.js tras pintar el detalle):
 *   - Director (películas) o creadores (series), con enlace a sus obras.
 *   - Temporadas y episodios con imagen, duración y sinopsis; al tocar un episodio se reproduce.
 *   - Botones «Marcar como vista» y me gusta/no me gusta (ver watched.js).
 */
var detailsGenres = [];
var episodesRequest = 0;

function renderDetailsExtras(data, type, id, title) {
  detailsGenres = (data.genres || []).map(function (g) { return g.id; });
  renderCreditsLine(data, type);
  renderEpisodes(data, type, id, title);
  if (typeof renderUserActions === "function") renderUserActions();
}

function renderCreditsLine(data, type) {
  var el = $("details-credits");
  if (!el) return;
  var people, label;
  if (type === "movie") {
    people = ((data.credits && data.credits.crew) || []).filter(function (c) { return c.job === "Director"; }).slice(0, 2);
    label = L("Dirigida por", "Directed by");
  } else {
    people = (data.created_by || []).slice(0, 3);
    label = L("Creada por", "Created by");
  }
  el.hidden = !people.length;
  el.innerHTML = people.length ? "<span>" + label + "</span> " + people.map(function (p) {
    return '<button type="button" class="credit-link" data-person="' + p.id + '" data-name="' + escapeHTML(p.name) + '" data-i18n="skip">' + escapeHTML(p.name) + "</button>";
  }).join(", ") : "";
}

function renderEpisodes(data, type, id, title) {
  var box = $("details-episodes");
  if (!box) return;
  var seasons = (data.seasons || []).filter(function (s) { return s.season_number > 0 && s.episode_count > 0; });
  if (type !== "tv" || !seasons.length) { box.hidden = true; box.innerHTML = ""; return; }
  box.hidden = false;
  box.dataset.id = String(id);
  box.dataset.title = title;
  box.dataset.bg = data.backdrop_path || data.poster_path || "";
  box.innerHTML = '<div class="details-cast-title">' + L("Temporadas y episodios", "Seasons and episodes") + "</div>" +
    // 11 dic 2026: flechas ‹ › como en «Reparto» (la web corre en computadoras, TVs, Android e iPhone: no solo se desliza con el dedo)
    '<div class="cast-wrapper ep-seasons-wrap"><button type="button" class="cast-nav prev" data-ep-nav="-1" aria-label="' + L("Temporadas anteriores", "Previous seasons") + '">‹</button>' +
    '<button type="button" class="cast-nav next" data-ep-nav="1" aria-label="' + L("Más temporadas", "More seasons") + '">›</button>' +
    '<div class="ep-seasons" role="tablist" aria-label="' + L("Temporadas", "Seasons") + '">' + seasons.map(function (s) {
      return '<button type="button" class="ep-season-chip" role="tab" data-season="' + s.season_number + '">' + L("Temporada ", "Season ") + s.season_number + "</button>";
    }).join("") + '</div></div><div class="ep-list" id="ep-list" aria-live="polite"></div>';
  loadSeasonEpisodes(id, seasons[0].season_number);
}

/** Fecha de emisión (AAAA-MM-DD de TMDB) en el formato del idioma del perfil; si algo falla, la fecha tal cual. */
function epDate(d) {
  if (!d) return "";
  try { var t = new Date(d + "T12:00:00"); if (isNaN(t)) return d; return t.toLocaleDateString(typeof tcLocaleTag === "function" ? tcLocaleTag() : undefined, { day: "numeric", month: "short", year: "numeric" }); } catch (e) { return d; }
}
function episodeCardHTML(ep, season, isLastAired) {
  var today = new Date().toISOString().slice(0, 10);
  var upcoming = !ep.air_date || ep.air_date > today;
  var img = ep.still_path ? IMG_W185 + ep.still_path : "";
  var meta = [ep.runtime ? ep.runtime + " min" : "", epDate(ep.air_date)].filter(Boolean).join(" · ");
  return '<div class="ep-item' + (upcoming ? " ep-upcoming" : "") + '" tabindex="0" role="button" data-season="' + season + '" data-ep="' + ep.episode_number + '"' + (upcoming ? ' aria-disabled="true"' : "") + ">" +
    '<div class="ep-thumb">' + (img ? '<img loading="lazy" decoding="async" alt="" src="' + escapeHTML(img) + '" data-fb="remove">' : "") +
    '<span class="ep-play" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M8 5v14l11-7z"/></svg></span></div>' +
    '<div class="ep-info"><div class="ep-title" data-i18n="skip">' + ep.episode_number + ". " + escapeHTML(ep.name || "") + "</div>" +
    '<div class="ep-meta">' + (upcoming ? L("Próximamente", "Coming soon") + (ep.air_date ? " · " + escapeHTML(epDate(ep.air_date)) : "") : escapeHTML(meta)) + "</div>" +
    (ep.overview ? '<p class="ep-overview" data-i18n="skip">' + escapeHTML(ep.overview) + "</p>" : "") + "</div></div>";
}

function loadSeasonEpisodes(id, season) {
  var list = $("ep-list"), box = $("details-episodes");
  if (!list || !box) return;
  var run = ++episodesRequest;
  box.querySelectorAll(".ep-season-chip").forEach(function (c) {
    var on = Number(c.getAttribute("data-season")) === Number(season);
    c.classList.toggle("active", on);
    c.setAttribute("aria-selected", on ? "true" : "false");
    if (on) { var row = c.parentNode; var x = c.offsetLeft - (row.clientWidth - c.offsetWidth) / 2; row.scrollTo({ left: Math.max(0, x), behavior: "smooth" }); }   // la temporada elegida queda a la vista
  });
  tcNavArrows();
  list.innerHTML = skeletonEpisodes(4);
  fetchTMDB("/tv/" + id + "/season/" + season).then(function (d) {
    if (run !== episodesRequest) return;
    var eps = tcSplitEpisodes((d && d.episodes) || []);
    list.innerHTML = eps.length ? eps.map(function (e) { return episodeCardHTML(e, season); }).join("") : '<div class="ep-loading">' + L("Sin episodios disponibles.", "No episodes available.") + "</div>";
  }).catch(function () {
    if (run === episodesRequest) list.innerHTML = '<div class="ep-loading">' + L("No se pudieron cargar los episodios.", "Could not load the episodes.") + ' <button type="button" class="credit-link" data-retry="1">' + L("Reintentar", "Retry") + "</button></div>";
  });
}

(function bindDetailsExtras() {
  var box = $("details-episodes"), credits = $("details-credits");
  if (box) box.addEventListener("click", function (e) {
    var nav = e.target.closest("[data-ep-nav]");
    if (nav) { var row = box.querySelector(".ep-seasons"); if (row) row.scrollBy({ left: row.clientWidth * 0.8 * Number(nav.getAttribute("data-ep-nav")), behavior: "smooth" }); return; }
    var chip = e.target.closest(".ep-season-chip");
    if (chip) { loadSeasonEpisodes(box.dataset.id, chip.getAttribute("data-season")); return; }
    if (e.target.closest("[data-retry]")) { var a = box.querySelector(".ep-season-chip.active"); if (a) loadSeasonEpisodes(box.dataset.id, a.getAttribute("data-season")); return; }
    var item = e.target.closest(".ep-item");
    if (!item || item.classList.contains("ep-upcoming")) return;
    closeDetails(true);
    openPlayer(Number(box.dataset.id), "tv", box.dataset.title, item.getAttribute("data-season"), item.getAttribute("data-ep"), box.dataset.bg || null);
  });
  if (credits) credits.addEventListener("click", function (e) {
    var b = e.target.closest("[data-person]");
    if (!b) return;
    closeDetails(true);
    openPersonCredits(Number(b.getAttribute("data-person")), b.getAttribute("data-name"));
  });
  if (typeof i18nAdd === "function") i18nAdd({ "Temporadas y episodios": "Seasons and episodes" });
})();

// La ✕ de la ficha cierra primero el tráiler (si está abierto) y solo después la ficha: un único botón de salir.
decorate("closeDetails", function (original) {
  return function (fromPlay) {
    var trailer = $("details-trailer");
    if (!fromPlay && trailer && trailer.classList.contains("active")) { closeDetailsTrailer(); return; }
    return original.apply(this, arguments);
  };
});

/* 11 dic 2026 · Flechas ‹ › de Reparto, «Para ti» y Temporadas en TODOS los equipos (computadora, TV, Android, iPhone, tablet):
 * solo aparecen hacia donde hay más para ver (al inicio no hay ‹; al final no hay ›; si todo cabe, no hay ninguna). */
function tcNavArrows() {
  document.querySelectorAll("#details-modal .cast-wrapper").forEach(function (w) {
    var s = w.querySelector(".details-cast, .ep-seasons");
    if (!s) return;
    var max = s.scrollWidth - s.clientWidth;
    w.classList.toggle("can-prev", max > 4 && s.scrollLeft > 4);
    w.classList.toggle("can-next", max > 4 && s.scrollLeft < max - 4);
  });
}
(function bindNavArrows() {
  var raf = 0;
  var later = function () { if (raf) return; raf = requestAnimationFrame(function () { raf = 0; tcNavArrows(); }); };
  document.addEventListener("scroll", function (e) { var t = e.target; if (t && t.classList && (t.classList.contains("details-cast") || t.classList.contains("ep-seasons"))) later(); }, true);
  window.addEventListener("resize", later);
  var modal = $("details-modal");
  if (modal && typeof MutationObserver === "function") new MutationObserver(later).observe(modal, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "style", "hidden"] });
})();
