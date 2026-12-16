/**
 * TatoCine · js/features/watch-tracking.js
 * Seguimiento del tiempo visto, títulos finalizados y categorías.
 * Script clásico (sin módulos): comparte el ámbito global con el resto de js/ para que los
 * manejadores inline y las funciones de otras capas sigan funcionando. Orden de carga: ver index.html.
 */
    // ---- Analítica local de visualización (tiempo, finalizados, categoría) ----
    var CAT_LABELS = { movie: "Películas", tv: "Series", anime: "Anime", doc: "Documentales" };
    function analyticsItem(type, id) {
      var items = localAnalytics.items || [];
      for (var i = 0; i < items.length; i++) {
        if (items[i].type === type && String(items[i].id) === String(id)) return items[i];
      }
      return null;
    }
    function categoryOf(it) {
      var g = it.genreIds || [];
      if (g.includes(99)) return "doc";
      if (g.includes(16) && it.lang === "ja") return "anime";
      return it.type === "tv" ? "tv" : "movie";
    }
    /** Solo cuenta un título (en estadísticas y resumen anual) si se vio 5 min o más, o si se terminó: 1 minuto no es «verlo». */
    var COUNT_SECS = 300;
    function countedItems(list) { return (list || []).filter(function (x) { return (x.secs || 0) >= COUNT_SECS || (x.done || 0) > 0; }); }
    function completedTitles() { return (localAnalytics.items || []).filter(function (x) { return x.done > 0; }); }
    /** Títulos «vistos» para las recomendaciones: terminados O empezados de verdad (≥ 2 min de reproducción). Cuantos más, mejor se afina. */
    var ENGAGED_SECS = 61;                                            // 8 dic 2026: cuenta desde que pasa de 1 minuto (pedido del dueño)
    function engagedTitles() { return (localAnalytics.items || []).filter(function (x) { return x.done > 0 || (x.secs || 0) >= ENGAGED_SECS; }); }
    function tasteWeight(it) {
      var d = it.done || 0;
      if (d > 0) return 1.4 + 0.5 * Math.min(3, d) + Math.min(1, (it.secs || 0) / 7200);
      return (it.secs || 0) > 600 ? 0.6 : 0.25;
    }
    var watch = null, watchTimer = null;
    decorate("recordMediaStart", function (original) { return function (media, genreIds) {
      original(media, genreIds);
      var it = analyticsItem(media.type, media.id);
      if (it) {
        if (media.bg && !it.bg) it.bg = media.bg;
        it.secs = it.secs || 0;
        it.done = it.done || 0;
      }
      watch = { type: media.type, id: media.id, epKey: null, epSecs: 0, counted: false, sinceFlush: 0 };
      captureMediaMeta(media);
    }; });
    function captureMediaMeta(media) {
      var endpoint = media.type === "tv" ? "/tv/" + media.id : "/movie/" + media.id;
      var append = media.type === "movie" ? "&append_to_response=recommendations,similar" : "";
      fetchTMDB(endpoint, append).then(function (d) {
        var it = analyticsItem(media.type, media.id);
        if (!it || !d) return;
        (d.genres || []).forEach(function (g) { if (it.genreIds.indexOf(g.id) === -1 && it.genreIds.length < 8) it.genreIds.push(g.id); });
        it.lang = d.original_language || it.lang || "";
        it.runtime = media.type === "tv"
          ? ((d.episode_run_time && d.episode_run_time[0]) || (d.last_episode_to_air && d.last_episode_to_air.runtime) || 40)
          : (d.runtime || 100);
        it.cat = categoryOf(it);
        if (watch) watch.dirty = true;
      }).catch(function () { });
    }
    /** Duración real del episodio/película según TMDB (0 si no se conoce: no se inventa una duración). */
    function watchKnownRuntimeSec() {
      if (!watch) return 0;
      if (watch.duration) return watch.duration;
      var it = analyticsItem(watch.type, watch.id);
      if (watch.type === "tv") {
        var ep = Number($episodeSelect.value || 0);
        var e = (currentTvEpisodes || []).find(function (x) { return Number(x.episode_number) === ep; });
        return e && e.runtime ? e.runtime * 60 : 0;
      }
      return it && it.runtime ? it.runtime * 60 : 0;
    }
    function watchRuntimeSec() {
      if (!watch) return 0;
      if (watch.duration) return watch.duration;
      var it = analyticsItem(watch.type, watch.id);
      if (watch.type === "tv") {
        var ep = Number($episodeSelect.value || 0);
        var e = (currentTvEpisodes || []).find(function (x) { return Number(x.episode_number) === ep; });
        return ((e && e.runtime) || (it && it.runtime) || 40) * 60;
      }
      return ((it && it.runtime) || 100) * 60;
    }
    function continueEntry() {
      for (var i = 0; i < continueWatching.length; i++) {
        var m = continueWatching[i];
        if (watch && m.type === watch.type && String(m.id) === String(watch.id)) return m;
      }
      return null;
    }
    /** Si el reproductor avisa del tiempo (currentTime/duration), se usa el dato real; si no, se estima por reloj. */
    function playerTimeFromMessage(raw) {
      var d = raw;
      if (typeof d === "string") { try { d = JSON.parse(d); } catch (e) { return null; } }
      if (!d || typeof d !== "object") return null;
      var n = d.data && typeof d.data === "object" ? d.data : d;
      var t = Number(n.currentTime != null ? n.currentTime : n.time), du = Number(n.duration != null ? n.duration : n.total);
      if (!isFinite(t) || !isFinite(du) || du < 60 || t < 0 || t > du + 5) return null;
      return { t: t, d: du };
    }
    function setContinuePct(pct) {
      for (var i = 0; i < continueWatching.length; i++) {
        var m = continueWatching[i];
        if (m.type === watch.type && String(m.id) === String(watch.id)) { m.pct = pct; return; }
      }
    }
    function markCompleted() {
      if (!watch || watch.counted) return;
      var it = analyticsItem(watch.type, watch.id);
      if (!it) return;
      watch.counted = true;
      it.done = (it.done || 0) + 1;
      if (typeof autoMarkWatched === "function") autoMarkWatched(it);
      setContinuePct(100);
      flushWatch();
    }
    function flushWatch() {
      if (!watch) return;
      watch.sinceFlush = 0;
      saveLocalAnalytics();
      safeStorageSet(profileStorageKey("tatoContinue"), JSON.stringify(continueWatching));
    }
    function watchTick() {
      if (!watch || !$modal.classList.contains("open") || document.hidden || !activePlayerFrame) return;
      if (typeof tcVideoPaused !== "undefined" && tcVideoPaused) return;                 // app de TV: en pausa no cuenta como tiempo visto
      var it = analyticsItem(watch.type, watch.id);
      if (!it) return;
      if (watch.type === "tv") {
        var k = $seasonSelect.value + ":" + $episodeSelect.value;
        if (k !== watch.epKey) { watch.epKey = k; watch.epSecs = 0; watch.counted = false; watch.nextPrompted = false; watch.inited = false; watch.duration = 0; watch.exact = false; }
      }
      var total = watchRuntimeSec();
      if (!watch.inited && total) {
        // Al volver a un título ya empezado, el progreso continúa desde lo guardado (no vuelve a 0).
        watch.inited = true;
        var saved = continueEntry();
        if (saved && saved.pct > 1 && saved.pct < 100) watch.epSecs = Math.round(saved.pct / 100 * total);
      }
      it.secs = (it.secs || 0) + 5;
      it.lastPlayedAt = Date.now();
      // minutos por MES (2 dic 2026, para «Tu mes en TatoCine»): { "2026-12": segundos }; se guardan los últimos 24 meses
      var dn = new Date(), mk = dn.getFullYear() + "-" + (dn.getMonth() < 9 ? "0" : "") + (dn.getMonth() + 1);
      if (!it.mon || typeof it.mon !== "object") it.mon = {};
      it.mon[mk] = (it.mon[mk] || 0) + 5;
      var mks = Object.keys(it.mon); if (mks.length > 24) { mks.sort(); delete it.mon[mks[0]]; }
      if (!watch.exact) watch.epSecs += 5;
      if (total) setContinuePct(Math.max(1, Math.min(99, Math.round(watch.epSecs / total * 100))));
      if (!watch.counted && total && watch.epSecs >= total * 0.8) markCompleted();
      // Solo si se conoce la duración real y ya se cumplió completa (nunca con una duración supuesta). QA-20: y solo con el tiempo
      // REAL del reproductor (watch.exact): el reloj sigue contando con el vídeo en pausa y saltaba de episodio a mitad.
      var known = watchKnownRuntimeSec();
      if (watch.type === "tv" && autoNextEpisode && known && watch.exact && watch.epSecs >= known - 4 && !watch.nextPrompted) {
        watch.nextPrompted = true;
        showNextEpisodePrompt();
      }
      watch.sinceFlush += 5;
      if (watch.sinceFlush >= 15) flushWatch();
    }
    watchTimer = setInterval(watchTick, 5000);
    window.addEventListener("message", function (event) {
      if (!watch || !activePlayerFrame || event.source !== activePlayerFrame.contentWindow) return;
      var pt = playerTimeFromMessage(event.data);
      if (pt) {
        watch.exact = true; watch.duration = pt.d; watch.epSecs = pt.t;
        setContinuePct(Math.max(1, Math.min(99, Math.round(pt.t / pt.d * 100))));
      }
      if (isEndedPlayerMessage(event.data)) markCompleted();
    });
    document.addEventListener("visibilitychange", function () { if (document.hidden) flushWatch(); });
    window.addEventListener("pagehide", flushWatch);
    decorate("closePlayer", function (original) { return function () {
      flushWatch();
      watch = null;
      return original.apply(this, arguments);
    }; });
    decorate("saveContinueWatching", function (original) { return function (media, season, episode) {
      var old = continueWatching.find(function (m) { return m.id === media.id && m.type === media.type; });
      var pct = old && String(old.season || "") === String(season || "") && String(old.episode || "") === String(episode || "") ? old.pct : 0;
      original(media, season, episode);
      if (pct && continueWatching[0]) continueWatching[0].pct = pct;
    }; });
    function updateLocalAnalyticsUI() {
      var el = $("local-analytics-summary");
      if (!el) return;
      var done = engagedTitles().length;
      var names = getTasteProfile().slice(0, 3).map(function (x) { return x.name; });
      var played = getDistinctPlayedCount();
      el.textContent = L(played + " títulos reproducidos · " + done + " finalizados. ", played + " titles played · " + done + " finished. ") +
        (done < 1 ? L("Mira cualquier título más de 1 minuto para activar «Hecho para ti». ", "Watch any title for more than 1 minute to unlock “Made for you”. ") : (names.length ? L("Géneros principales: ", "Top genres: ") + names.join(", ") + ". " : "")) +
        L("Los datos permanecen en este dispositivo.", "Your data stays on this device.");
    };
