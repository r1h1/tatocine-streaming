/**
 * TatoCine · js/ui/cards.js
 * Tarjetas, filas (carruseles) y cuadrículas.
 * Script clásico (sin módulos): comparte el ámbito global con el resto de js/ para que los
 * manejadores inline y las funciones de otras capas sigan funcionando. Orden de carga: ver index.html.
 */
    /** Avance (2–91 %) de un título que se dejó a medias en este perfil; 0 si no hay. Lo usan las tarjetas y la ficha («Reanudar»). */
    function resumePct(id, type) {
      try {
        var list = typeof continueWatching !== "undefined" ? continueWatching : [];
        for (var k = 0; k < list.length; k++) {
          var m = list[k];
          if (m && String(m.id) === String(id) && m.type === (type === "tv" ? "tv" : "movie")) return m.pct > 1 && m.pct < 92 ? Math.round(m.pct) : 0;
        }
      } catch (e) { }
      return 0;
    }
/** Datos para «Reanudar» de un título a medias en este perfil ({ pct, season, episode }) o null. Los usan la portada y la ficha. */
    function resumeInfoFor(id, type) {
      var pct = resumePct(id, type); if (!pct) return null;
      var m = (typeof continueWatching !== "undefined" ? continueWatching : []).filter(function (x) { return String(x.id) === String(id) && x.type === (type === "tv" ? "tv" : "movie"); })[0] || {};
      return { pct: pct, season: type === "tv" ? m.season : null, episode: type === "tv" ? m.episode : null };
    }
    function getCardHTML(i) {
      var s = isSaved(i);
      var cid = Number(i.id) || 0, ctype = i.type === "tv" ? "tv" : "movie";      // nunca se interpolan valores sin validar en los atributos
      var b = i.bg ? escapeHTML(String(i.bg).startsWith("http") ? i.bg : IMG_CARD + i.bg) : "";
      // 7 dic 2026: la tarjeta muestra SIEMPRE el póster oficial (js/ui/posters.js); si aún no se conoce, se busca y se cambia (data-np)
      var pp = typeof tcPosterOf === "function" ? tcPosterOf(ctype, cid, i) : "", np = !pp && typeof tcPosterOf === "function";
      if (pp) b = escapeHTML(tcPosterURL(pp, "card"));
      var upcomingClass = (i.isUpcoming ? "upcoming" : "") + (i.topRank ? " top-ranked" + (Number(i.topRank) >= 10 ? " rank-wide" : "") : "");
      var upcomingBadge = i.isUpcoming
        ? '<div class="badge-upcoming">PRÓXIMAMENTE</div>'
        : "";
      var topRankBadge = i.topRank
        ? '<div class="top10-rank-badge" aria-label="Puesto ' + Number(i.topRank) + '">' + Number(i.topRank) + '</div>'
        : "";
      var ratingBadge =
        !i.isUpcoming && i.rating
          ? '<div class="rating-badge">' +
          icons.star +
          Number(i.rating).toFixed(1) +
          "</div>"
          : "";
      var statusBadge =
        !i.isUpcoming && i.status
          ? '<div class="status-badge ' +
          (isEndedStatus(i.status) ? "ended" : "") +
          (i.rating ? " has-rating" : "") +
          '">' +
          escapeHTML(getStatusText(i.status).toUpperCase()) +
          "</div>"
          : "";
      var rp = resumePct(cid, ctype), resumeBar = rp ? '<div class="continue-progress" aria-hidden="true"><span style="width:' + rp + '%"></span></div>' : "";
      var at = ' data-id="' + cid + '" data-type="' + ctype + '"', stt = ' data-title="' + escapeHTML(i.title) + '"';
      return (
        '<div class="card ' + upcomingClass + (pp ? " has-poster" : " poster-card") + '" tabindex="0" role="group" aria-label="' + escapeHTML(i.title) + '" data-act="open-details" data-hover="prefetch"' + at + '>' +
        '<img alt="' + escapeHTML(i.title) + '" src="' + (b || FALLBACK_IMG) + '" loading="lazy" decoding="async" data-lc="loaded" data-fb="card"' + (np ? ' data-np="1"' : "") + '/>' +
        ratingBadge +
        statusBadge +
        upcomingBadge +
        resumeBar +
        topRankBadge +
        '<button class="share-card-btn" data-act="share-card"' + at + stt + ' title="Compartir" aria-label="Compartir"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg></button>' +
        '<button class="save-btn ' + (s ? "saved" : "") + '" title="Favoritos" aria-label="Favoritos" data-act="toggle-save"' + at + stt + ' data-bg="' + escapeHTML(i.bg || "") + '" data-rating="' + (Number(i.rating) || 0) + '" data-year="' + escapeHTML(String(i.year || "")) + '"><svg width="14" height="14" viewBox="0 0 24 24" fill="' + (s ? "currentColor" : "none") + '" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg></button>' +
        (i.isUpcoming ? "" : '<button type="button" class="card-play-btn" data-act="card-play"' + at + stt + ' data-bg="' + escapeHTML(i.bg || "") + '" title="' + L("Ver", "Watch") + '" aria-label="' + L("Ver", "Watch") + " " + escapeHTML(i.title) + '"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg></button>') +
        '<div class="card-overlay">' + cardGenreHTML(i) + '<div class="card-title">' + escapeHTML(i.title) + "</div>" + "</div></div>"
      );
    }
    /** 5.43 · Etiqueta de género de vidrio (se ve al pasar el ratón). Nombres cortos en el idioma de la app. */
    var CARD_GENRES = { 28: ["Acción", "Action"], 12: ["Aventura", "Adventure"], 16: ["Animación", "Animation"], 35: ["Comedia", "Comedy"], 80: ["Crimen", "Crime"],
      99: ["Documental", "Documentary"], 18: ["Drama", "Drama"], 10751: ["Familia", "Family"], 14: ["Fantasía", "Fantasy"], 36: ["Historia", "History"], 27: ["Terror", "Horror"],
      10402: ["Música", "Music"], 9648: ["Misterio", "Mystery"], 10749: ["Romance", "Romance"], 878: ["Ciencia ficción", "Sci-Fi"], 53: ["Suspenso", "Thriller"], 10752: ["Bélica", "War"],
      37: ["Western", "Western"], 10759: ["Acción", "Action"], 10762: ["Infantil", "Kids"], 10763: ["Noticias", "News"], 10764: ["Reality", "Reality"], 10765: ["Ciencia ficción", "Sci-Fi"],
      10766: ["Telenovela", "Soap"], 10767: ["Entrevistas", "Talk"], 10768: ["Política", "Politics"] };
    function cardGenreHTML(i) {
      var g = (i.genre_ids || []).filter(function (id) { return CARD_GENRES[id]; })[0];
      return g ? '<span class="card-genre">' + CARD_GENRES[g][UI_EN ? 1 : 0] + "</span>" : "";
    }
    function renderRow(t, m) {
      if (!m || m.length === 0) return;
      var d = document.createElement("div");
      d.className = "row catalog-row";
      var h = m.map(getCardHTML).join("");
      // La primera fila es lo primero que se ve: sus primeras imágenes se piden ya (alta prioridad); el resto, perezosas.
      if (!$rowsContainer.querySelector(".catalog-row")) { var eager = 0; h = h.replace(/loading="lazy" decoding="async"/g, function (x) { return eager++ < 4 ? 'loading="eager" fetchpriority="high" decoding="async"' : x; }); }
      d.innerHTML =
        '<div class="row-header"><h2 class="row-title">' +
        escapeHTML(t) +
        '</h2>' + (m.length > 6 ? '<button type="button" class="row-see-all" data-act="row-see-all" aria-expanded="false">' + L("Ver todo", "See all") + "</button>" : "") + '</div><button tabindex="-1" class="row-nav prev" data-act="row-scroll" data-dir="-1" aria-label="Anterior">‹</button><button tabindex="-1" class="row-nav next" data-act="row-scroll" data-dir="1" aria-label="Siguiente">›</button><div class="row-scroll">' +
        h +
        "</div>";
      $rowsContainer.appendChild(d);
      rowWarmObserve(d);
    }
    /** Cuando una fila está a punto de entrar en pantalla (600 px antes), sus imágenes se piden ya en vez de esperar al scroll. */
    var rowWarmIO = null;
    function rowWarmObserve(row) {
      if (!("IntersectionObserver" in window)) return;
      if (!rowWarmIO) rowWarmIO = new IntersectionObserver(function (es) { es.forEach(function (e) { if (!e.isIntersecting) return; rowWarmIO.unobserve(e.target); e.target.querySelectorAll('img[loading="lazy"]').forEach(function (im, k) { if (k < 4) im.loading = "eager"; }); }); }, { rootMargin: "600px 0px" });
      rowWarmIO.observe(row);
    }
    function scrollRow(b, d) {
      var r = b.closest(".row"),
        s = r.querySelector(".row-scroll"),
        a = s.clientWidth * 0.85;
      s.scrollBy({ left: a * d, behavior: "auto" });
    }
    function scrollCast(b, d) {
      var w = b.closest(".cast-wrapper"),
        s = w.querySelector(".details-cast"),
        a = s.clientWidth * 0.85;
      s.scrollBy({ left: a * d, behavior: "auto" });
    }
    function scrollSimilar(b, d) {
      var w = b.closest(".cast-wrapper"),
        s = w.querySelector(".details-cast"),
        a = s.clientWidth * 0.85;
      s.scrollBy({ left: a * d, behavior: "auto" });
    }

/* Acciones de las tarjetas (ver core/actions.js). Los datos viajan en atributos data-*, ya escapados. */
function cardMedia(el) {
  return { id: Number(el.dataset.id) || 0, type: el.dataset.type === "tv" ? "tv" : "movie", title: el.dataset.title || "", bg: el.dataset.bg || "", rating: Number(el.dataset.rating) || 0, year: el.dataset.year || "" };
}
registerAction("open-details", function (el) { openDetails(Number(el.dataset.id) || 0, el.dataset.type === "tv" ? "tv" : "movie"); });
registerAction("prefetch", function (el) { prefetchDetails(Number(el.dataset.id) || 0, el.dataset.type === "tv" ? "tv" : "movie"); });
registerAction("share-card", function (el, e) { shareCard(e, cardMedia(el)); });
registerAction("toggle-save", function (el, e) { toggleSave(e, cardMedia(el)); });
registerAction("row-scroll", function (el) { scrollRow(el, Number(el.dataset.dir) || 1); });
// 5.43 · ▶ en la tarjeta: reproduce directo (retoma el episodio/minuto si estaba a medias), sin pasar por la ficha
registerAction("card-play", function (el, e) {
  if (e) { e.preventDefault(); e.stopPropagation(); }
  var id = Number(el.dataset.id) || 0, type = el.dataset.type === "tv" ? "tv" : "movie";
  if (!id) return;
  var rp = resumeInfoFor(id, type);
  openPlayer(id, type, el.dataset.title || "", rp && rp.season ? rp.season : null, rp && rp.episode ? rp.episode : null, el.dataset.bg || "");
});
// 5.43 · «Ver todo»: la fila se despliega en cuadrícula (y «Ver menos» la recoge)
registerAction("row-see-all", function (el) {
  var row = el.closest(".row"); if (!row) return;
  var open = row.classList.toggle("row-expanded");
  el.textContent = open ? L("Ver menos", "Show less") : L("Ver todo", "See all");
  el.setAttribute("aria-expanded", open ? "true" : "false");
  var sc = row.querySelector(".row-scroll"); if (sc) sc.scrollLeft = 0;
  if (open) row.querySelectorAll('img[loading="lazy"]').forEach(function (im) { im.loading = "eager"; });
  else try { row.scrollIntoView({ block: "start" }); } catch (x) { }
});
