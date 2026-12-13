/**
 * TatoCine · js/ui/details.js
 * Modal de detalle del título y ficha de actor.
 * Script clásico (sin módulos): comparte el ámbito global con el resto de js/ para que los
 * manejadores inline y las funciones de otras capas sigan funcionando. Orden de carga: ver index.html.
 */
    var detailsMedia = null;
    /** Recorta a n caracteres (corta en palabra y agrega «…»). */
function clipText(t, n) { t = String(t || "").replace(/\s+/g, " ").trim(); if (t.length <= n) return t; var c = t.slice(0, n - 1), i = c.lastIndexOf(" "); return (i > n * 0.6 ? c.slice(0, i) : c).replace(/[\s,;:.\-–—]+$/, "") + "…"; }

/** Texto compacto (n caracteres) con «ver más» al final para expandirlo completo (y «ver menos» para volver a comprimirlo). `breaks`: respeta los saltos de línea al expandir. */
function setClamped(el, full, n, breaks) {
  if (!el) return;
  var plain = String(full || "").replace(/\s+/g, " ").trim(), shown = breaks ? String(full || "").trim() : plain;
  el.textContent = "";
  var short = clipText(plain, n);
  if (short === plain) { el.textContent = shown; return; }
  var txt = document.createElement("span"), btn = document.createElement("button"), open = false;
  btn.type = "button"; btn.className = "details-more";
  function paint() { txt.textContent = open ? shown + " " : short + " "; btn.textContent = open ? L("ver menos", "show less") : L("ver más", "show more"); btn.setAttribute("aria-expanded", open ? "true" : "false"); }
  btn.addEventListener("click", function () { open = !open; paint(); });
  el.appendChild(txt); el.appendChild(btn); paint();
}
/** Descripción de la ficha: 150 caracteres con «ver más». */
function setOverview(full) { setClamped($("details-overview"), full, 150, false); }

function openDetails(id, type) {
      id = Number(id);
      if (!Number.isSafeInteger(id) || id <= 0 || (type !== "movie" && type !== "tv")) {
        showToast("No se pudieron identificar los detalles de este título");
        return;
      }
      var key = type + "_" + id;
      closeDetailsTrailer();
      var detailsPanel = document.querySelector(
        "#details-modal .details-content",
      );
      var trailerPanel = $("details-trailer");
      if (
        detailsPanel &&
        trailerPanel &&
        trailerPanel.parentNode !== detailsPanel
      )
        detailsPanel.appendChild(trailerPanel);
      $detailsModal.dataset.mediaKey = key;
      $detailsModal.classList.add("open");
      document.body.style.overflow = "hidden";
      try {
        history.pushState(
          { modal: "details" },
          "",
          "?id=" + id + "&type=" + type,
        );
      } catch (e) { }
      $("details-skeleton").style.display = "block";
      $("details-real-content").style.display = "none";
      $("details-backdrop").style.backgroundImage = "none";
      $("details-similar-container").style.display = "none";
      function renderDetails(data) {
        $("details-skeleton").style.display = "none";
        $("details-real-content").style.display = "block";
        var title = data.title || data.name || "Sin título";
        var year = (data.release_date || data.first_air_date || "").split(
          "-",
        )[0];
        var rating = data.vote_average ? data.vote_average.toFixed(1) : "N/A";
        var runtime = data.runtime
          ? data.runtime + " min"
          : data.number_of_seasons
            ? data.number_of_seasons + L(" temporadas", " seasons")
            : "";
        var status = data.status || "";
        var statusText = getStatusText(status);
        var statusClass = isEndedStatus(status) ? "ended" : "";
        var genres = (data.genres || []).map(function (g) {
          return g.name;
        });
        var overview = data.overview || "Sin descripción disponible.";
        var backdrop = data.backdrop_path
          ? IMG_BG + data.backdrop_path
          : data.poster_path
            ? IMG_BG + data.poster_path
            : FALLBACK_IMG;
        var cast = data.credits && data.credits.cast ? data.credits.cast : [];
        var similar =
          data.recommendations &&
            data.recommendations.results &&
            data.recommendations.results.length > 0
            ? data.recommendations.results
            : data.similar && data.similar.results
              ? data.similar.results
              : [];
        var trailer = null;
        if (data.videos && data.videos.results) {
          var candidates = data.videos.results.filter(function (v) {
            return (
              v.site === "YouTube" &&
              (v.type === "Trailer" || v.type === "Teaser")
            );
          });
          var spanish = candidates.filter(function (v) {
            return UI_EN ? v.iso_639_1 === "en" : (v.iso_639_1 === "es" || v.iso_639_1 === "es-MX");
          });
          if (spanish.length > 0) trailer = spanish[0];
          else if (candidates.length > 0) trailer = candidates[0];
        }
        $("details-backdrop").style.backgroundImage =
          "url('" + backdrop + "')";
        $("details-title").textContent = title;
        updatePageSEO(title, overview, type, data);
        $("details-meta").innerHTML =
          (year ? "<span>" + year + "</span>" : "") +
          (rating !== "N/A"
            ? '<span class="rating-meta">' + icons.star + rating + "</span>"
            : "") +
          (runtime ? "<span>" + runtime + "</span>" : "") +
          (statusText
            ? '<span class="status ' +
            statusClass +
            '">' +
            escapeHTML(statusText) +
            "</span>"
            : "");
        $("details-genres").innerHTML = genres
          .map(function (g) {
            return '<span class="details-genre">' + escapeHTML(g) + "</span>";
          })
          .join("");
        setOverview(overview);
        if (cast.length > 0) {
          $("details-cast-container").style.display = "block";
          $("details-cast").innerHTML = cast
            .map(function (c) {
              return (
                '<div class="cast-item" tabindex="0" role="button" data-act="open-actor" data-id="' +
                (Number(c.id) || 0) +
                '"><img class="cast-photo" alt="" loading="lazy" decoding="async" src="' +
                (c.profile_path
                  ? IMG_W185 + c.profile_path
                  : "data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 80 80%22%3E%3Ccircle cx=%2240%22 cy=%2240%22 r=%2240%22 fill=%22%23333%22/%3E%3C/svg%3E") +
                '" data-fb="cast"/><div class="cast-name">' +
                escapeHTML(c.name) +
                '</div><div class="cast-char">' +
                escapeHTML(c.character || "") +
                "</div></div>"
              );
            })
            .join("");
        } else $("details-cast-container").style.display = "none";
        if (similar.length > 0) {
          $("details-similar-container").style.display = "block";
          $("details-similar").innerHTML = similar
            .slice(0, 20)
            .map(function (s) {
              var sTitle = escapeHTML(s.title || s.name || "");
              var sBg = s.poster_path
                ? IMG_CARD + s.poster_path
                : "data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 200 300%22%3E%3Crect fill=%22%23222%22 width=%22200%22 height=%22300%22/%3E%3C/svg%3E";
              return (
                '<div class="similar-card" tabindex="0" role="button" data-act="open-details" data-id="' +
                (Number(s.id) || 0) +
                '" data-type="' +
                (type === "tv" ? "tv" : "movie") +
                '"><img class="similar-poster" alt="" src="' +
                sBg +
                '" loading="lazy" decoding="async" data-fb="poster"/><div class="similar-title">' +
                sTitle +
                "</div></div>"
              );
            })
            .join("");
        }
        var trailerBtn = $("details-trailer-btn");
        if (trailer && ((typeof TC_TRAILERS !== "undefined" && TC_TRAILERS) || (typeof TC_TRAILERS_INFO !== "undefined" && TC_TRAILERS_INFO))) {   // tráiler solo en la ficha (config.js)
          trailerBtn.style.display = "inline-flex";
          trailerBtn.onclick = function () {
            var t = $("details-trailer");
            if (t.classList.contains("active")) {
              closeDetailsTrailer();
              return;
            }
            var panel = document.querySelector(
              "#details-modal .details-content",
            );
            if (panel && t.parentNode !== panel) panel.appendChild(t);
            t.classList.add("active");
            var trailerUrl =
              "https://www.youtube.com/embed/" +
              encodeURIComponent(trailer.key) +
              "?autoplay=1&rel=0&modestbranding=1";
            var watchUrl =
              "https://www.youtube.com/watch?v=" +
              encodeURIComponent(trailer.key);
            t.innerHTML =
              '<iframe title="Tráiler de ' +
              escapeHTML(title) +
              '" src="' +
              trailerUrl +
              '" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" referrerpolicy="origin"></iframe><a class="details-trailer-external" href="' +
              watchUrl +
              '" target="_blank" rel="noopener noreferrer">Abrir en YouTube</a><button class="details-trailer-close" type="button" data-act="close-trailer" aria-label="Cerrar tráiler"><svg class="ic-x" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
            trailerBtn.querySelector("span").textContent = L("Tráiler", "Trailer"); trailerBtn.classList.add("is-on"); trailerBtn.setAttribute("aria-pressed", "true");
          };
        } else trailerBtn.style.display = "none";
        var playBtn = $("details-play-btn");
        var releaseDate = type === "tv" ? data.first_air_date : data.release_date;
        // Una sola regla de disponibilidad para el modal: estado Released o fecha anterior al día local.
        var isAvailable = !isUpcoming(releaseDate, data.status, type);

        var resumeInfo = (function () {                    // título a medias en este perfil: el botón principal ofrece «Reanudar» (y abre justo ese episodio)
          var pct = typeof resumePct === "function" ? resumePct(id, type) : 0; if (!pct) return null;
          var m = (typeof continueWatching !== "undefined" ? continueWatching : []).filter(function (x) { return String(x.id) === String(id) && x.type === (type === "tv" ? "tv" : "movie"); })[0] || {};
          return { pct: pct, season: type === "tv" ? m.season : null, episode: type === "tv" ? m.episode : null };
        })();
        if (playBtn) {
          playBtn.disabled = !isAvailable;
          playBtn.setAttribute("aria-disabled", String(!isAvailable));
          playBtn.style.opacity = isAvailable ? "1" : "0.45";
          playBtn.style.cursor = isAvailable ? "pointer" : "not-allowed";
          playBtn.title = isAvailable
            ? "Reproducir contenido"
            : "Este contenido todavía no está disponible";
          playBtn.innerHTML =
            '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>' +
            (isAvailable ? (resumeInfo ? L("Reanudar", "Resume") + (resumeInfo.pct ? " · " + resumeInfo.pct + " %" : "") + (resumeInfo.season ? " · T" + resumeInfo.season + " E" + resumeInfo.episode : "") : "Ver") : "Próximamente");
          // 9 dic 2026: barra de avance dentro de «Reanudar» (cuánto ya vio)
          if (isAvailable && resumeInfo && resumeInfo.pct) playBtn.innerHTML += '<span class="details-resume-bar" aria-hidden="true"><i style="width:' + Math.max(3, Math.min(100, resumeInfo.pct)) + '%"></i></span>';
          playBtn.onclick = function () {
            if (!isAvailable) return;
            closeDetails(true);
            var bgUrl = data.backdrop_path || data.poster_path || null;
            openPlayer(id, type, title, resumeInfo && resumeInfo.season ? resumeInfo.season : null, resumeInfo && resumeInfo.episode ? resumeInfo.episode : null, bgUrl);
          };
        }

        // 11 dic 2026 (pedido del dueño: «The Grammys no aparece en ningún servidor; ¿se puede avisar antes?»): los servidores son
        // páginas de terceros y no se puede consultar qué tienen; pero las galas y premiaciones, noticieros y programas de
        // entrevistas casi nunca están. Se avisa antes de abrir (sin bloquear: se puede intentar igual).
        (function () {
          var note = $("details-avail-note");
          var why = isAvailable ? tcLikelyUnavailable(data, type, title) : "";
          if (!why) { if (note) note.remove(); return; }
          if (!note && playBtn && playBtn.parentNode) { note = document.createElement("p"); note.id = "details-avail-note"; note.className = "details-avail-note"; playBtn.parentNode.parentNode.insertBefore(note, playBtn.parentNode.nextSibling); }
          if (note) note.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16.5v.5"/></svg><span>' + escapeHTML(why) + "</span>";
        })();

        var detailsShareButton = $("details-share-btn");
        if (detailsShareButton) {
          detailsShareButton.type = "button";
          detailsShareButton.setAttribute("data-media-id", String(id));
          detailsShareButton.setAttribute("data-media-type", String(type));
          detailsShareButton.setAttribute("data-media-title", title);
          detailsShareButton.onclick = window.shareDetailsFromModal;
        }
        detailsMedia = {
          id: id,
          type: type,
          title: title,
          bg: data.backdrop_path || data.poster_path || "",
          rating: Number(data.vote_average) || 0,
          year: year || ""
        };
        updateDetailsFavButton();
        if (typeof renderDetailsExtras === "function") renderDetailsExtras(data, type, id, title);
        if (typeof iaAnalyzeSetup === "function") iaAnalyzeSetup(data, type, id, title);   // «Analizar con IA» (features/ia-analyze.js)
      }
      function showDetailsLoadError(error) {
        if ($detailsModal.dataset.mediaKey !== key) return;
        console.error("TatoCine: no se pudieron renderizar los detalles", error);
        $("details-skeleton").style.display = "none";
        $("details-real-content").style.display = "block";
        $("details-title").textContent = "Error al cargar";
        $("details-overview").textContent =
          "No se pudieron cargar los detalles. Comprueba tu conexión e inténtalo de nuevo.";
      }

      function renderDetailsSafely(data) {
        if ($detailsModal.dataset.mediaKey !== key) return;
        if (!data || data.success === false) {
          showDetailsLoadError(new Error("Respuesta de TMDB no válida"));
          return;
        }
        try {
          renderDetails(data);
        } catch (error) {
          showDetailsLoadError(error);
        }
      }

      if (cachedDetails[key]) {
        renderDetailsSafely(cachedDetails[key]);
      } else {
        var endpoint = type === "tv" ? "/tv/" + id : "/movie/" + id;
        fetchTMDB(
          endpoint,
          "&append_to_response=credits,videos,similar,recommendations&include_video_language=" + (UI_EN ? "en,null" : "es,en,null"),   // sin tráiler en español → el original
        )
          .then(function (data) {
            if ($detailsModal.dataset.mediaKey !== key) return;
            cachedDetails[key] = data;
            renderDetailsSafely(data);
          })
          .catch(showDetailsLoadError);
      }
    }
    function closeDetailsTrailer() {
      var t = $("details-trailer");
      if (t) {
        t.classList.remove("active");
        t.innerHTML = "";
      }
      var btn = $("details-trailer-btn");
      if (btn) {
        var label = btn.querySelector("span");
        if (label) label.textContent = L("Tráiler", "Trailer"); btn.classList.remove("is-on"); btn.setAttribute("aria-pressed", "false");
      }
    }
    function closeDetails(fromPlay) {
      closeDetailsTrailer();
      $detailsModal.classList.remove("open");
      document.body.style.overflow = "";
      resetPageSEO();
      if (
        !fromPlay &&
        location.search &&
        location.search.includes("id=")
      ) {
        try {
          history.replaceState(null, "", location.pathname);
        } catch (e) { }
      }
    }

    /** Biografía corta: 1 o 2 frases (máx. ~220 caracteres), sin paréntesis ni datos de edad o fechas de nacimiento. */
    function shortBio(text) {
      var t = String(text || "").replace(/\s+/g, " ").replace(/\([^)]*\)/g, "").replace(/\s{2,}/g, " ").trim();
      var sentences = (t.match(/[^.!?]+[.!?]+(\s|$)/g) || [t]).map(function (x) { return x.trim(); }).filter(function (x) {
        return x && !/\b(\d+ years? old|\d+ años|nació el|nacido el|born on|born in \d{4}|falleció|died)\b/i.test(x);
      });
      if (!sentences.length) sentences = [t];
      var out = "";
      for (var i = 0; i < sentences.length; i++) {
        if (out && (out + " " + sentences[i]).length > 220) break;
        out = out ? out + " " + sentences[i] : sentences[i];
        if (out.length >= 110) break;
      }
      if (out.length > 240) out = out.slice(0, 237).replace(/[\s.,;:!?-]+\S*$/, "") + "…";
      return out;
    }
    function openActor(actorId) {
      $actorModal.classList.add("open");
      $actorModal.classList.add("is-loading");
      $("actor-name").textContent = "Cargando...";
      $("actor-meta").textContent = "";
      $("actor-bio").textContent = "";
      $("actor-photo").src = FALLBACK_IMG;
      $("actor-photo").alt = "Fotografía de perfil";
      function fetchAndRender(lang) {
        var q = lang ? "&language=" + lang : "";
        fetchTMDB("/person/" + actorId, q)
          .then(function (d) {
            $actorModal.classList.remove("is-loading");
            $("actor-name").textContent = d.name || "Sin nombre";
            var meta = [];
            if (d.known_for_department) meta.push(d.known_for_department);
            if (d.birthday) {
              var age = d.deathday
                ? null
                : Math.floor(
                  (Date.now() - new Date(d.birthday).getTime()) /
                  31557600000,
                );
              meta.push(
                new Date(d.birthday).getFullYear() +
                (age ? " (" + age + L(" años)", " years old)") : ""),
              );
            }
            if (d.deathday)
              meta.push("† " + new Date(d.deathday).getFullYear());
            if (d.place_of_birth) meta.push(d.place_of_birth);
            $("actor-meta").textContent = meta.join(" · ");
            if (d.profile_path)
              $("actor-photo").src = IMG_W185 + d.profile_path;
            if (d.biography && d.biography.trim().length > 20)
              setClamped($("actor-bio"), d.biography, 150, true);                 // 150 caracteres y «ver más» (igual que la descripción de la ficha)
            else if (lang !== "en-US") {
              fetchAndRender("en-US");
              return;
            } else
              $("actor-bio").textContent =
                "Este actor no tiene biografía disponible en TMDB.";
          })
          .catch(function () {
            if (lang !== "en-US") {
              fetchAndRender("en-US");
              return;
            }
            $actorModal.classList.remove("is-loading");
            $("actor-name").textContent = "Error al cargar";
            $("actor-bio").textContent = "No se pudo obtener la biografía.";
          });
      }
      fetchAndRender(null);
    }
    function closeActor() {
      $actorModal.classList.remove("is-loading");
      $actorModal.classList.remove("open");
    }

registerAction("open-actor", function (el) { openActor(Number(el.dataset.id) || 0); });
registerAction("close-trailer", function () { closeDetailsTrailer(); });

/** La imagen de la ficha NO es fija: forma parte del contenido y se va con el scroll (envoltorio .details-scroll). */
(function wrapDetailsScroll() {
  var c = document.querySelector("#details-modal .details-content"), bd = document.getElementById("details-backdrop"), body = document.getElementById("details-body");
  if (!c || !bd || !body || document.getElementById("details-scroll")) return;
  var w = document.createElement("div");
  w.id = "details-scroll"; w.className = "details-scroll";
  c.insertBefore(w, bd); w.appendChild(bd); w.appendChild(body);
})();

/** ¿Es un tipo de título que los servidores casi nunca tienen? Devuelve el aviso (o «» si no). 11 dic 2026. */
var TC_GALA_RE = /\b(grammy|grammys|oscars?|academy awards|emmys?|golden globes?|globos de oro|premios?|awards?|ceremon(y|ia|ía)|gala|met gala|bafta|billboard music|latin grammy|mtv vma|video music awards|super bowl halftime|halftime show|miss universe|miss universo|eurovision|teletón|teleton)\b/i;
function tcLikelyUnavailable(data, type, title) {
  data = data || {};
  var name = String(title || data.title || data.name || "") + " " + String(data.original_title || data.original_name || "");
  var g = (data.genres || []).map(function (x) { return x.id; }).concat(data.genre_ids || []);
  if (TC_GALA_RE.test(name))
    return L("Es probable que ningún servidor lo tenga: las galas y premiaciones casi nunca están disponibles. Puedes intentarlo igual.", "No server is likely to have it: award shows and galas are almost never available. You can still try.");
  if (type === "tv" && (/^(News|Talk Show)$/i.test(data.type || "") || g.indexOf(10763) >= 0 || g.indexOf(10767) >= 0))
    return L("Es probable que ningún servidor lo tenga: los noticieros y programas de entrevistas casi nunca están disponibles. Puedes intentarlo igual.", "No server is likely to have it: news and talk shows are almost never available. You can still try.");
  return "";
}
window.tcLikelyUnavailable = tcLikelyUnavailable;
