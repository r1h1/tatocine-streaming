/**
 * TatoCine · js/features/recommendations.js
 * Recomendaciones locales («Hecho para ti» y «Porque viste…»).
 * Script clásico (sin módulos): comparte el ámbito global con el resto de js/ para que los
 * manejadores inline y las funciones de otras capas sigan funcionando. Orden de carga: ver index.html.
 *
 * Motor de gustos v2 (7 dic 2026). Todo se calcula y se guarda EN EL DISPOSITIVO (por perfil); solo se pregunta a TMDB.
 *   · Señales positivas con peso que decae con el tiempo: lo visto/terminado, lo marcado como visto a mano, «me gusta» y favoritos.
 *   · Señales negativas: «no me gusta», lo abandonado a los pocos minutos y lo que se ignora en la portada varias veces.
 *   · Afinidad por género, idioma, década, actores/directores y estudios (créditos de TMDB de lo que viste, guardados 10 días).
 *   · Filtrado colaborativo ligero: /recommendations de TMDB de lo que viste, ponderado por cuánto te gustó cada título.
 *   · Variedad: penaliza lo muy parecido a lo ya elegido, máximo 2 de la misma saga y ningún género acaparando la fila.
 *   · Contexto: TV de noche → más películas; celular → más series (episodios cortos).
 *   · Explicación corta bajo el título de la fila («Porque viste X y Y»).
 *   · Aprende solo: anota qué recomendación se mostró, se abrió y se terminó, y ajusta el peso de cada fuente.
 * Presupuesto en TVs de gama baja: como máximo ~10 peticiones por carga del inicio (y ninguna si el resultado guardado sigue válido).
 */
    // ---- Claves por perfil ----
    var REC_CACHE_KEY = "tatoRecsV1", REC_META_KEY = "tatoRecMetaV1", REC_FEED_KEY = "tatoRecFeedV1";
    var REC_META_TTL = 10 * 86400000, REC_ABANDON_SECS = 480, REC_DAY = 86400000;
    var REC_SOURCES = ["cf", "genre", "person", "lang", "saga", "explore"];
    // Géneros de series que equivalen a varios de películas (y al revés) para comparar películas con series
    var REC_GENRE_CANON = { 10759: [28, 12], 10765: [878, 14], 10768: [10752], 10762: [10751, 16] };
    var REC_TV_GENRE = { 28: 10759, 12: 10759, 878: 10765, 14: 10765, 10752: 10768, 27: 9648, 53: 9648 };

    function recDecay(ts, half) {
      var age = Math.max(0, (Date.now() - (ts || Date.now())) / REC_DAY);
      return 0.35 + 0.65 * Math.pow(0.5, age / (half || 45));
    }
    /** Se conserva por compatibilidad (otras capas pueden usarla). */
    function recencyOf(it, half) {
      var age = Math.max(0, (Date.now() - (it.lastPlayedAt || Date.now())) / REC_DAY);
      return 0.4 + 0.6 * Math.pow(0.5, age / (half || 45));
    }
    function recCanon(ids) {
      var out = [], s = {};
      (ids || []).forEach(function (id) {
        id = Number(id);
        (REC_GENRE_CANON[id] || [id]).forEach(function (g) { if (g && !s[g]) { s[g] = 1; out.push(g); } });
      });
      return out;
    }
    function recHash(str) { var h = 0x811c9dc5; for (var q = 0; q < str.length; q++) { h ^= str.charCodeAt(q); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16); }

    // ---- Señales del perfil (rápido: solo lee lo que ya está en memoria) ----
    function recSignals() {
      var now = Date.now(), pos = {}, neg = {}, disliked = {}, seen = {};
      var wm = typeof watchedMap === "object" && watchedMap ? watchedMap : {};
      var cont = {};
      try { (typeof continueWatching !== "undefined" ? continueWatching : []).forEach(function (m) { if (m) cont[m.type + ":" + m.id] = m.pct || 0; }); } catch (e) { }
      function addPos(k, type, id, title, w, g, ts, kind, lang) {
        var e = pos[k];
        if (!e) e = pos[k] = { k: k, type: type === "tv" ? "tv" : "movie", id: id, title: "", w: 0, g: [], ts: 0, kind: kind, lang: "" };
        e.w += w;
        if (title && !e.title) e.title = title;
        if (lang && !e.lang) e.lang = lang;
        (g || []).forEach(function (x) { x = Number(x); if (x && e.g.indexOf(x) < 0) e.g.push(x); });
        e.ts = Math.max(e.ts, ts || 0);
        if (kind === "like" || e.kind === "fav") e.kind = kind;
      }
      (localAnalytics.items || []).forEach(function (it) {
        if (!it || !it.id) return;
        var k = it.type + ":" + it.id, r = wm[k];
        seen[k] = true;
        // Abandonado: empezado hace más de 2 días, menos de 8 min y sin terminar (ni marcado como visto, ni a medias de verdad)
        if (!(it.done > 0) && (it.secs || 0) > 0 && (it.secs || 0) < REC_ABANDON_SECS && now - (it.lastPlayedAt || now) > 2 * REC_DAY && !(r && r.w) && !((cont[k] || 0) >= 15)) {
          neg[k] = { k: k, type: it.type, id: it.id, g: recCanon(it.genreIds), w: 0.5 * recDecay(it.lastPlayedAt, 30) };
          return;
        }
        if (!(it.done > 0 || (it.secs || 0) >= ENGAGED_SECS)) return;
        addPos(k, it.type, it.id, it.title, tasteWeight(it) * recDecay(it.lastPlayedAt), it.genreIds, it.lastPlayedAt, "watch", it.lang);
      });
      Object.keys(wm).forEach(function (k) {
        var r = wm[k];
        if (!r || !r.id) return;
        var type = r.type === "tv" ? "tv" : "movie";
        if (r.ur < 0) { disliked[k] = true; seen[k] = true; neg[k] = { k: k, type: type, id: r.id, g: recCanon(r.g), w: 1.6 * recDecay(r.ts, 90) }; delete pos[k]; return; }
        if (r.w === false) return;                                           // «no vista» explícita: no suma
        var w = 0;
        if (r.w) { seen[k] = true; if (!pos[k]) w += 1.5 * recDecay(r.ts); }    // marcada como vista a mano (o sin datos de reproducción)
        if (r.ur > 0) w += 1.3 * recDecay(r.ts, 90);
        if (w) addPos(k, type, r.id, r.title, w, r.g, r.ts, r.ur > 0 ? "like" : "manual");
      });
      (typeof myList !== "undefined" && myList ? myList : []).forEach(function (f, i, arr) {
        if (!f || !f.id) return;
        var k = (f.type === "tv" ? "tv" : "movie") + ":" + f.id;
        seen[k] = true;
        if (i >= arr.length - 4 && !disliked[k]) addPos(k, f.type, f.id, f.title, 0.6, f.genre_ids, 0, "fav");
      });
      var list = Object.keys(pos).map(function (k) { return pos[k]; }).sort(function (a, b) { return b.w - a.w; });
      var n = list.filter(function (s) { return s.kind !== "fav"; }).length;
      return { pos: list, neg: Object.keys(neg).map(function (k) { return neg[k]; }), disliked: disliked, seen: seen, n: n };
    }

    // ---- Metadatos de lo visto (créditos, idioma, década, estudio): 1 petición por título, guardada 10 días ----
    function recMetaLoad() { var m = readLocalJSON(profileStorageKey(REC_META_KEY), null); return m && typeof m === "object" && !Array.isArray(m) ? m : {}; }
    function recMetaSave(meta) {
      var keys = Object.keys(meta).sort(function (a, b) { return (meta[b].ts || 0) - (meta[a].ts || 0); });
      keys.slice(40).forEach(function (k) { delete meta[k]; });                 // máx. 40 títulos (unos 12 KB)
      try { safeStorageSet(profileStorageKey(REC_META_KEY), JSON.stringify(meta)); } catch (e) { }
    }
    function recCompactMeta(type, d) {
      var cr = d.credits || {}, pair = function (x) { return [Number(x.id) || 0, String(x.name || "").slice(0, 40)]; };
      var dirs = type === "tv" ? (d.created_by || []) : (cr.crew || []).filter(function (c) { return c.job === "Director"; });
      var date = d.release_date || d.first_air_date || "";
      return {
        ts: Date.now(),
        t: String(d.title || d.name || "").slice(0, 80),
        g: (d.genres || []).map(function (g) { return g.id; }).slice(0, 6),
        l: d.original_language || "",
        y: Number(String(date).slice(0, 4)) || 0,
        p: (cr.cast || []).slice(0, 4).map(pair),
        d: dirs.slice(0, 2).map(pair),
        c: (d.production_companies || []).slice(0, 2).map(pair),
        col: d.belongs_to_collection && d.belongs_to_collection.id ? d.belongs_to_collection.id : 0
      };
    }
    function recEnsureMeta(list, meta, maxNew) {
      var now = Date.now(), todo = list.filter(function (s) { var m = meta[s.type + ":" + s.id]; return !m || now - (m.ts || 0) > REC_META_TTL; }).slice(0, maxNew);
      if (!todo.length) return Promise.resolve(0);
      return Promise.all(todo.map(function (s) {
        return fetchTMDB("/" + s.type + "/" + s.id, "&append_to_response=credits").then(function (d) {
          if (d && d.id) meta[s.type + ":" + s.id] = recCompactMeta(s.type, d);
        }).catch(function () { });
      })).then(function () { recMetaSave(meta); return todo.length; });
    }

    // ---- Medición de aciertos: qué se mostró, qué se abrió y qué se terminó (por fuente de la recomendación) ----
    var recFeedCache = null, recFeedPid = null;
    function recFeed() {
      var pid = typeof activeProfileId !== "undefined" ? activeProfileId : "";
      if (recFeedCache && recFeedPid === pid) return recFeedCache;
      var f = readLocalJSON(profileStorageKey(REC_FEED_KEY), null);
      if (!f || typeof f !== "object" || !f.log || typeof f.log !== "object" || !f.st || typeof f.st !== "object") f = { log: {}, st: {} };
      REC_SOURCES.forEach(function (s) { var x = f.st[s]; if (!x || typeof x !== "object") f.st[s] = { i: 0, o: 0, f: 0 }; });
      Object.keys(f.log).forEach(function (k) {                               // datos guardados: se validan antes de usarlos
        var e = f.log[k];
        if (!e || typeof e !== "object" || !/^(movie|tv):\d+$/.test(k)) { delete f.log[k]; return; }
        if (REC_SOURCES.indexOf(e.s) < 0) e.s = "genre";
        if (!Array.isArray(e.g)) e.g = [];
      });
      recFeedCache = f; recFeedPid = pid;
      return f;
    }
    function recFeedSave() {
      var f = recFeed(), now = Date.now(), keys = Object.keys(f.log);
      keys.forEach(function (k) { if (now - (f.log[k].ls || 0) > 30 * REC_DAY) delete f.log[k]; });   // se olvida lo de hace más de 30 días
      keys = Object.keys(f.log);
      if (keys.length > 300) keys.sort(function (a, b) { return (f.log[a].ls || 0) - (f.log[b].ls || 0); }).slice(0, keys.length - 300).forEach(function (k) { delete f.log[k]; });
      try { safeStorageSet(profileStorageKey(REC_FEED_KEY), JSON.stringify(f)); } catch (e) { }
    }
    /** Las primeras tarjetas de la fila cuentan como «vistas en la portada» (una vez cada 3 h por título). */
    function recNoteImpressions(picks) {
      var f = recFeed(), now = Date.now(), changed = false;
      picks.slice(0, 8).forEach(function (m) {
        var k = m.type + ":" + m.id, src = REC_SOURCES.indexOf(m._src) >= 0 ? m._src : "genre", e = f.log[k];
        if (!e) e = f.log[k] = { s: src, n: 0, ls: 0, g: (m.genre_ids || m._genres || []).slice(0, 3) };
        if (now - (e.ls || 0) < 3 * 3600000) return;
        e.n = (e.n || 0) + 1; e.ls = now; f.st[e.s].i++; changed = true;
      });
      if (changed) recFeedSave();
    }
    function recNoteOpen(type, id) {
      try {
        var f = recFeed(), e = f.log[(type === "tv" ? "tv" : "movie") + ":" + id];
        if (!e || e.o || Date.now() - (e.ls || 0) > 14 * REC_DAY) return;
        e.o = Date.now(); f.st[e.s].o++; recFeedSave();
      } catch (er) { }
    }
    /** Terminado = finalizado en el reproductor, película con 40 min o más, o marcado como visto después de abrirlo. */
    function recFeedReconcile() {
      var f = recFeed(), changed = false, wm = typeof watchedMap === "object" && watchedMap ? watchedMap : {};
      Object.keys(f.log).forEach(function (k) {
        var e = f.log[k];
        if (e.f) return;
        var p = k.split(":"), it = typeof analyticsItem === "function" ? analyticsItem(p[0], p[1]) : null, r = wm[k];
        var played = it && (it.firstPlayedAt || it.lastPlayedAt || 0) >= (e.ls || 0) - 14 * REC_DAY;
        if (played && !e.o) { e.o = it.lastPlayedAt || Date.now(); f.st[e.s].o++; changed = true; }
        var finished = (played && ((it.done || 0) > 0 || (p[0] === "movie" && (it.secs || 0) >= 2400))) || (e.o && r && r.w && (r.ts || 0) >= e.o && !(r.ur < 0));
        if (finished) { if (!e.o) { e.o = Date.now(); f.st[e.s].o++; } e.f = Date.now(); f.st[e.s].f++; changed = true; }
      });
      if (changed) recFeedSave();
    }
    /** Peso aprendido por fuente (0,75…1,3): tasa de aciertos (abrir + 2·terminar) de la fuente frente a la media, con prior bayesiano. */
    function recLearnedMult() {
      var f = recFeed(), I = 0, H = 0, mult = {};
      REC_SOURCES.forEach(function (s) { var x = f.st[s]; I += x.i || 0; H += (x.o || 0) + 2 * (x.f || 0); mult[s] = 1; });
      if (I < 20) return mult;                                                 // pocos datos: todavía no se ajusta nada
      var base = (H + 1) / (I + 10);
      REC_SOURCES.forEach(function (s) {
        var x = f.st[s], rate = ((x.o || 0) + 2 * (x.f || 0) + 15 * base) / ((x.i || 0) + 15);
        mult[s] = Math.max(0.75, Math.min(1.3, rate / base));
      });
      return mult;
    }
    /** Ignorados en la portada: mostrados 3+ veces sin abrirlos restan; 5+ veces se dejan de mostrar (hasta que pase un mes). */
    function recSkipState() {
      var f = recFeed(), pen = {}, hide = {}, negG = {}, count = 0;
      Object.keys(f.log).forEach(function (k) {
        var e = f.log[k];
        if (e.o || (e.n || 0) < 3) return;
        count++;
        if (e.n >= 5) hide[k] = true; else pen[k] = 0.25 * (e.n - 2);
        recCanon(e.g).forEach(function (g) { negG[g] = (negG[g] || 0) + 0.12; });
      });
      return { pen: pen, hide: hide, negG: negG, count: count };
    }

    // ---- Perfil de gustos ponderado ----
    function recBuildProfile(sig, meta, skip) {
      var P = { g: {}, l: {}, dec: {}, p: {}, pc: {}, pn: {}, c: {}, cc: {}, cn: {}, type: { movie: 0, tv: 0 }, negG: {}, tot: 0, lTot: 0, dTot: 0, col: {} };
      sig.pos.forEach(function (s) {
        var m = meta[s.type + ":" + s.id] || null, w = s.w, once = {};
        recCanon(m && m.g && m.g.length ? m.g : s.g).forEach(function (id) { P.g[id] = (P.g[id] || 0) + w; });
        P.type[s.type] += w; P.tot += w;
        var lang = (m && m.l) || s.lang;
        if (lang) { P.l[lang] = (P.l[lang] || 0) + w; P.lTot += w; }
        if (!m) return;
        if (m.y) { var dc = Math.floor(m.y / 10) * 10; P.dec[dc] = (P.dec[dc] || 0) + w; P.dTot += w; }
        if (m.col) P.col[m.col] = true;
        function person(x, ww) { if (!x || !x[0]) return; P.p[x[0]] = (P.p[x[0]] || 0) + ww; P.pn[x[0]] = x[1]; if (!once[x[0]]) { once[x[0]] = 1; P.pc[x[0]] = (P.pc[x[0]] || 0) + 1; } }
        (m.p || []).forEach(function (x, i) { person(x, w * (i < 2 ? 0.6 : 0.35)); });
        (m.d || []).forEach(function (x) { person(x, w * 0.9); });
        (m.c || []).forEach(function (x) { if (!x || !x[0]) return; P.c[x[0]] = (P.c[x[0]] || 0) + w * 0.5; P.cn[x[0]] = x[1]; P.cc[x[0]] = (P.cc[x[0]] || 0) + 1; });
      });
      sig.neg.forEach(function (x) { x.g.forEach(function (id) { P.negG[id] = (P.negG[id] || 0) + x.w; }); });
      Object.keys(skip.negG).forEach(function (id) { P.negG[id] = (P.negG[id] || 0) + skip.negG[id]; });
      P.topGenres = Object.keys(P.g).sort(function (a, b) { return P.g[b] - P.g[a]; }).map(Number);
      P.norm = Math.sqrt(Object.keys(P.g).reduce(function (a, k) { return a + P.g[k] * P.g[k]; }, 0)) || 1;
      P.negMax = Math.max.apply(null, [1].concat(Object.keys(P.negG).map(function (k) { return P.negG[k]; })));
      // Persona o estudio «favorito»: aparece en 2 o más títulos que viste (un solo título no basta para afirmar un gusto)
      var bestP = Object.keys(P.p).filter(function (id) { return P.pc[id] >= 2; }).sort(function (a, b) { return P.p[b] - P.p[a]; })[0];
      var bestC = Object.keys(P.c).filter(function (id) { return P.cc[id] >= 2; }).sort(function (a, b) { return P.c[b] - P.c[a]; })[0];
      P.focus = bestP ? { kind: "person", id: Number(bestP), name: P.pn[bestP] } : bestC ? { kind: "company", id: Number(bestC), name: P.cn[bestC] } : null;
      return P;
    }
    function recContext() {
      var h = new Date().getHours(), night = h >= 19 || h < 3;
      var tv = typeof IS_TV !== "undefined" && IS_TV;
      var mobile = !tv && ((window.innerWidth || 1024) < 760 || /iPhone|Android.+Mobile/i.test(navigator.userAgent || ""));
      return { key: (tv ? "t" : mobile ? "m" : "d") + (night ? "n" : "d"), bias: { movie: tv && night ? 0.25 : mobile ? -0.05 : 0, tv: mobile ? 0.2 : tv && night ? -0.1 : 0 } };
    }

    // ---- Hueco reservado y filas ----
    var personalSlot = null;
    /** Reserva (con tarjetas «esqueleto» del mismo tamaño) el lugar de «Hecho para ti» ANTES de que lleguen los datos: así, al llegar, la fila ocupa su hueco y no empuja
     *  hacia abajo las filas que ya se ven (era el mayor salto de diseño de la portada). Solo si el perfil tiene historial suficiente para que la fila vaya a existir. */
    function reservePersonalSlot() {
      personalSlot = null;
      try {
        if (isKidProfile() || recSignals().n < 1) return;
        var row = document.createElement("div");
        row.className = "row catalog-row personalized-row is-slot";
        row.setAttribute("aria-hidden", "true");
        row.innerHTML = '<div class="row-header tc-saga-head"><div class="tc-saga-titles"><h2 class="row-title">&nbsp;</h2><p class="tc-saga-sub">&nbsp;</p></div></div><div class="row-scroll">' + (typeof skeletonCards === "function" ? skeletonCards(8) : "") + "</div>";
        $rowsContainer.insertBefore(row, $rowsContainer.querySelector(".catalog-row") || null);
        personalSlot = row;
      } catch (e) { personalSlot = null; }
    }
    function releasePersonalSlot() { if (personalSlot && personalSlot.parentNode) personalSlot.parentNode.removeChild(personalSlot); personalSlot = null; }
    function insertPersonalRow(title, picks, anchor, className, why) {
      var row = (!anchor && personalSlot && personalSlot.parentNode) ? personalSlot : document.createElement("div");   // «Hecho para ti» ocupa el hueco reservado
      if (row === personalSlot) { row.removeAttribute("aria-hidden"); personalSlot = null; }
      row.className = "row catalog-row personalized-row " + (className || "");
      // La explicación va en una línea pequeña bajo el título (mismo estilo que el detalle de «Tus sagas»); el título no cambia.
      var head = why ? '<div class="row-header tc-saga-head"><div class="tc-saga-titles"><h2 class="row-title">' + escapeHTML(title) + '</h2><p class="tc-saga-sub" data-i18n="skip">' + escapeHTML(why) + "</p></div></div>"
        : '<div class="row-header"><h2 class="row-title">' + escapeHTML(title) + "</h2></div>";
      row.innerHTML = head + '<button class="row-nav prev" data-act="row-scroll" data-dir="-1" aria-label="Anterior">‹</button><button class="row-nav next" data-act="row-scroll" data-dir="1" aria-label="Siguiente">›</button><div class="row-scroll">' +
        picks.map(getCardHTML).join("") + "</div>";
      if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(row, anchor.nextSibling);
      else $rowsContainer.insertBefore(row, $rowsContainer.querySelector(".catalog-row") || null);
      return row;
    }
    function recJoinTitles(list) {
      var t = list.filter(Boolean).slice(0, 2);
      return t.length === 2 ? t[0] + L(" y ", " and ") + t[1] : t[0] || "";
    }
    /** «Porque viste X y Y · Con Tom Hanks»: las semillas que más aportaron a la fila y, si pesó, la persona o estudio favorito. */
    function recExplain(picks, seeds, P) {
      var bySeed = {}, focusN = 0;
      picks.forEach(function (m) { if (m._why >= 0) bySeed[m._why] = (bySeed[m._why] || 0) + 1; if (m._focus) focusN++; });
      var order = Object.keys(bySeed).sort(function (a, b) { return bySeed[b] - bySeed[a]; }).map(Number);
      var liked = order.filter(function (i) { return seeds[i] && seeds[i].kind === "like"; }), watched = order.filter(function (i) { return seeds[i] && seeds[i].kind !== "like" && seeds[i].kind !== "fav"; });
      var parts = [];
      if (watched.length) parts.push(L("Porque viste ", "Because you watched ") + recJoinTitles(watched.map(function (i) { return seeds[i].title; })));
      else if (liked.length) parts.push(L("Porque te gustó ", "Because you liked ") + recJoinTitles(liked.map(function (i) { return seeds[i].title; })));
      if (P.focus && focusN >= 2 && P.focus.name) parts.push((P.focus.kind === "person" ? L("Con ", "With ") : L("De ", "From ")) + P.focus.name);
      if (!parts.length) {
        var gn = typeof CARD_GENRES === "object" ? P.topGenres.slice(0, 2).filter(function (id) { return CARD_GENRES[id]; }).map(function (id) { return CARD_GENRES[id][UI_EN ? 1 : 0].toLowerCase(); }) : [];
        parts.push(gn.length ? L("Según lo que más ves: ", "Based on what you watch most: ") + recJoinTitles(gn) : L("Según lo que ves", "Based on what you watch"));
      }
      return parts.join(" · ");
    }
    /** Clave de «saga» de un candidato para no repetir la misma en la fila: colección conocida (Tus sagas) o el título sin números ni subtítulo. */
    function recFranchiseKey(m) {
      if (typeof sagaLast !== "undefined" && sagaLast && m.type === "movie") {
        for (var i = 0; i < sagaLast.length; i++) for (var j = 0; j < sagaLast[i].missing.length; j++) if (String(sagaLast[i].missing[j].id) === String(m.id)) return "s:" + sagaLast[i].key;
      }
      var t = String(m.title || "").toLowerCase().split(/[:\-–(]/)[0].replace(/\b(\d+|ii|iii|iv|parte|part|the|el|la|los|las)\b/g, " ").replace(/\s+/g, " ").trim();
      return "t:" + t.split(" ").slice(0, 3).join(" ");
    }

    function loadPersonalizedHomeRow() {
      if (isKidProfile()) { releasePersonalSlot(); return; }
      var sig = recSignals();
      if (sig.n < 1) { releasePersonalSlot(); return; }                     // 8 dic 2026: desde el PRIMER título visto más de 1 minuto (antes, 2)
      var snapshot = catalogRequestId, now = Date.now(), ctx = recContext();
      recFeedReconcile();
      var skip = recSkipState(), mult = recLearnedMult(), f = recFeed();
      // Resultado guardado en el dispositivo (6 h): si tus gustos no cambiaron, «Hecho para ti» y «Porque viste…» salen al instante y sin pedir nada a TMDB.
      var hits = REC_SOURCES.map(function (s) { return f.st[s].o + "." + f.st[s].f; }).join(",");
      var recSig = recHash(sig.pos.map(function (x) { return x.k + ":" + Math.round(x.w * 4); }).join("|") + "#" + sig.neg.map(function (x) { return x.k; }).join("|") +
        "#" + skip.count + "#" + hits + "#" + ctx.key + "#" + (UI_EN ? "en" : "es") + "#v2");
      var recCache = readLocalJSON(profileStorageKey(REC_CACHE_KEY), null);
      if (recCache && recCache.sig === recSig && now - (recCache.ts || 0) < 6 * 3600000 && Array.isArray(recCache.picks) && recCache.picks.length) {
        var mainC = insertPersonalRow(L("Hecho para ti", "Made for you"), recCache.picks, null, "", recCache.why || L("Según lo que ves", "Based on what you watch"));
        recNoteImpressions(recCache.picks.map(function (m) { return { type: m.type, id: m.id, _src: m.s, genre_ids: m.g || [] }; }));
        var rowsC = $rowsContainer.querySelectorAll(".catalog-row"), anchorC = rowsC.length > 4 ? rowsC[3] : rowsC[rowsC.length - 1] || mainC;
        (recCache.because || []).forEach(function (b) { if (b && b.title && Array.isArray(b.items) && b.items.length >= 6) anchorC = insertPersonalRow(b.title, b.items, anchorC, "because-row"); });
        return;
      }
      var meta = recMetaLoad();
      // Semillas: lo que más te gustó (pesos con decaimiento); las de favoritos solo si faltan
      var seeds = sig.pos.filter(function (s) { return s.kind !== "fav"; }).slice(0, 6);
      sig.pos.filter(function (s) { return s.kind === "fav"; }).forEach(function (s) { if (seeds.length < 6) seeds.push(s); });
      // Presupuesto: ≤ 3 fichas nuevas + 2 descubrimiento + ≤ 4 /recommendations + ≤ 1 persona/idioma = 10 como máximo
      recEnsureMeta(seeds, meta, 3).then(function () {
        if (snapshot !== catalogRequestId || currentView !== "home") return;
        var P = recBuildProfile(sig, meta, skip);
        var top = P.topGenres.slice(0, sig.n < 5 ? 3 : sig.n < 10 ? 4 : 5);
        if (!top.length && !seeds.length) { releasePersonalSlot(); return; }
        var avoid = Object.keys(P.negG).filter(function (id) { return P.negG[id] >= 1.5 && !(P.g[id] > P.negG[id]); });
        var movieQ = (top.length ? "&with_genres=" + encodeURIComponent(top.join("|")) : "") + (avoid.length ? "&without_genres=" + encodeURIComponent(avoid.join(",")) : "");
        var tvTop = []; top.forEach(function (id) { var t = REC_TV_GENRE[id] || id; if (tvTop.indexOf(t) < 0) tvTop.push(t); });
        var tvAvoid = avoid.filter(function (id) { return !REC_TV_GENRE[id]; });
        var tvQ = (tvTop.length ? "&with_genres=" + encodeURIComponent(tvTop.join("|")) : "") + (tvAvoid.length ? "&without_genres=" + encodeURIComponent(tvAvoid.join(",")) : "");
        var requests = [
          fetchTMDB("/discover/movie", movieQ + "&sort_by=popularity.desc&vote_count.gte=60&include_adult=false&page=1"),
          fetchTMDB("/discover/tv", tvQ + "&sort_by=popularity.desc&vote_count.gte=30&include_adult=false&page=1")
        ];
        var cfSeeds = seeds.slice(0, 4), cfOffset = requests.length;
        cfSeeds.forEach(function (sd) { requests.push(fetchTMDB("/" + sd.type + "/" + sd.id + "/recommendations")); });
        // Afinidad fuerte por una persona (2+ títulos) o un estudio: sus obras más populares; si no, el idioma que más ves (si no es inglés)
        var extraKind = null, topLang = Object.keys(P.l).sort(function (a, b) { return P.l[b] - P.l[a]; })[0], langShare = topLang && P.lTot ? P.l[topLang] / P.lTot : 0;
        if (P.focus) {
          extraKind = "person";
          requests.push(fetchTMDB("/discover/movie", (P.focus.kind === "person" ? "&with_people=" : "&with_companies=") + P.focus.id + "&sort_by=popularity.desc&vote_count.gte=40&include_adult=false&page=1"));
        } else if (topLang && topLang !== "en" && langShare >= 0.35) {
          extraKind = "lang";
          requests.push(fetchTMDB("/discover/" + (P.type.tv > P.type.movie ? "tv" : "movie"), "&with_original_language=" + encodeURIComponent(topLang) + "&sort_by=popularity.desc&vote_count.gte=40&include_adult=false&page=1"));
        }
        return Promise.all(requests.map(function (p) { return p.catch(function () { return null; }); })).then(function (res) {
          if (snapshot !== catalogRequestId || currentView !== "home") return;
          recRank(res, { sig: sig, P: P, seeds: seeds, cfSeeds: cfSeeds, cfOffset: cfOffset, extraKind: extraKind, topLang: topLang, langShare: langShare, ctx: ctx, skip: skip, mult: mult, recSig: recSig, top: top });
        });
      }).catch(function () { releasePersonalSlot(); });
    }

    /** Puntúa, diversifica y pinta «Hecho para ti» y «Porque viste…». */
    function recRank(res, o) {
      var sig = o.sig, P = o.P, seen = sig.seen, pool = {};
      var seedMax = o.cfSeeds.reduce(function (mx, s) { return Math.max(mx, s.w); }, 0) || 1;
      function add(raw, type, src, seedIdx, rank, len) {
        if (!raw || !raw.id || raw.adult) return;
        var key = type + ":" + raw.id;
        if (seen[key] || sig.disliked[key] || o.skip.hide[key]) return;
        if (!(raw.backdrop_path || raw.poster_path)) return;
        var c = pool[key] || (pool[key] = { raw: raw, type: type, cf: 0, seeds: [], best: -1, bestV: 0, discover: false, focus: false, lang: false });
        if (src === "cf") {
          var v = (o.cfSeeds[seedIdx].w / seedMax) * (1 - rank / (len + 6));
          c.cf += v; c.seeds.push(seedIdx);
          if (v > c.bestV) { c.bestV = v; c.best = seedIdx; }
        } else if (src === "person") c.focus = true;
        else if (src === "lang") c.lang = true;
        else c.discover = true;
      }
      ((res[0] && res[0].results) || []).forEach(function (x) { add(x, "movie", "genre"); });
      ((res[1] && res[1].results) || []).forEach(function (x) { add(x, "tv", "genre"); });
      o.cfSeeds.forEach(function (sd, i) {
        var list = ((res[o.cfOffset + i] && res[o.cfOffset + i].results) || []);
        list.forEach(function (x, r) { add(x, sd.type, "cf", i, r, list.length); });
      });
      var extra = o.extraKind ? res[o.cfOffset + o.cfSeeds.length] : null;
      ((extra && extra.results) || []).forEach(function (x) { add(x, o.extraKind === "lang" && P.type.tv > P.type.movie ? "tv" : "movie", o.extraKind); });

      var typeTotal = P.type.movie + P.type.tv || 1, typeShare = { movie: P.type.movie / typeTotal, tv: P.type.tv / typeTotal };
      var thisYear = new Date().getFullYear(), mult = o.mult;
      var scored = Object.keys(pool).map(function (key) {
        var c = pool[key], raw = c.raw, g = recCanon(raw.genre_ids);
        // Afinidad de género: similitud coseno entre el perfil y los géneros del título
        var dot = g.reduce(function (sum, id) { return sum + (P.g[id] || 0); }, 0);
        var genre = Math.min(1, dot / (P.norm * Math.sqrt(g.length || 1)));
        // Calidad con media bayesiana (pocos votos no inflan la nota): WR = v/(v+m)·R + m/(v+m)·C
        var votes = raw.vote_count || 0, R = raw.vote_average || 0, WR = (votes / (votes + 200)) * R + (200 / (votes + 200)) * 6.5;
        var quality = Math.max(0, Math.min(1, (WR - 5) / 4));
        var pop = Math.min(1, Math.log10((raw.popularity || 0) + 1) / 3);
        var langAff = P.lTot && raw.original_language ? (P.l[raw.original_language] || 0) / P.lTot : 0;
        var yr = Number(String(raw.release_date || raw.first_air_date || "").slice(0, 4)) || 0, age = yr ? thisYear - yr : 99;
        var decAff = yr && P.dTot ? (P.dec[Math.floor(yr / 10) * 10] || 0) / P.dTot : 0;
        var recent = age <= 2 ? 1 : age <= 5 ? 0.6 : age <= 10 ? 0.3 : 0;
        var neg = g.length ? g.reduce(function (sum, id) { return sum + (P.negG[id] || 0); }, 0) / (g.length * P.negMax) : 0;   // 0…1: cuánto se parece a lo que no te gustó
        var saga = typeof sagaBoost === "function" ? sagaBoost(c.type, raw.id) : 0;
        var parts = {
          cf: 1.0 * Math.min(1.6, c.cf) * mult.cf,
          genre: 1.3 * genre * mult.genre,
          person: (c.focus ? 0.55 : 0) * mult.person,
          lang: (0.35 * langAff + (c.lang ? 0.25 : 0)) * mult.lang,
          saga: saga * mult.saga
        };
        var score = parts.cf + parts.genre + parts.person + parts.lang + parts.saga + 0.2 * decAff + (c.discover ? 0.05 : 0) +
          quality * 0.75 + pop * 0.2 + recent * 0.25 + typeShare[c.type] * 0.35 + (o.ctx.bias[c.type] || 0) - 0.9 * neg - (o.skip.pen[key] || 0);
        var src = "genre", sv = -1;
        Object.keys(parts).forEach(function (k) { if (parts[k] > sv) { sv = parts[k]; src = k; } });
        var mapped = c.type === "tv" ? mapTvResult(raw) : mapMovieResult(raw);
        if (mapped.isUpcoming) return null;
        mapped._tasteScore = score;
        mapped._seeds = c.seeds;
        mapped._genres = g;
        mapped._src = src;
        mapped._why = c.cf > 0.15 ? c.best : -1;
        mapped._focus = c.focus;
        return mapped;
      }).filter(Boolean);
      scored.sort(function (a, b) { return b._tasteScore - a._tasteScore; });

      var n = sig.n, limit = n < 4 ? 16 : n < 8 ? 20 : 24;
      var cap = {
        movie: Math.max(6, Math.ceil(limit * Math.min(0.85, typeShare.movie + 0.25 + (o.ctx.bias.movie || 0)))),
        tv: Math.max(6, Math.ceil(limit * Math.min(0.85, typeShare.tv + 0.25 + (o.ctx.bias.tv || 0))))
      };
      var picks = [], counts = { movie: 0, tv: 0 }, used = {}, fr = {}, prim = {}, primCap = Math.max(4, Math.ceil(limit * 0.4));
      // Variedad (MMR): cada elección penaliza lo muy parecido a lo ya elegido; máx. 2 por saga y ningún género principal con más del 40 % de la fila
      function jaccard(x, y) { var a = x._genres || [], b = y._genres || [], inter = a.filter(function (id) { return b.indexOf(id) >= 0; }).length, uni = a.length + b.length - inter; return uni ? inter / uni : 0; }
      var exploreN = Math.max(2, Math.round(limit * 0.15)), mainN = limit - exploreN, rest = scored.slice(0, 150);
      while (picks.length < mainN && rest.length) {
        var bi = -1, bv = -Infinity;
        for (var ri = 0; ri < rest.length; ri++) {
          var cand = rest[ri];
          if (counts[cand.type] >= cap[cand.type]) continue;
          if ((fr[cand._fk || (cand._fk = recFranchiseKey(cand))] || 0) >= 2) continue;
          if (cand._genres[0] && (prim[cand._genres[0]] || 0) >= primCap) continue;
          var maxSim = 0;
          for (var pi = 0; pi < picks.length; pi++) { var js = jaccard(cand, picks[pi]); if (js > maxSim) maxSim = js; }
          var val = cand._tasteScore - 0.45 * maxSim;
          if (val > bv) { bv = val; bi = ri; }
        }
        if (bi < 0) break;
        var ch = rest.splice(bi, 1)[0];
        counts[ch.type]++; used[ch.type + ":" + ch.id] = true; fr[ch._fk] = (fr[ch._fk] || 0) + 1;
        if (ch._genres[0]) prim[ch._genres[0]] = (prim[ch._genres[0]] || 0) + 1;
        picks.push(ch);
      }
      // Exploración (serendipia): algunos títulos fuera de tus géneros principales, los de mejor puntuación
      var topSet = {}; o.top.forEach(function (id) { topSet[id] = true; });
      rest.filter(function (m0) { return !(m0._genres || []).some(function (id) { return topSet[id]; }) && (fr[m0._fk || (m0._fk = recFranchiseKey(m0))] || 0) < 2; })
        .slice(0, exploreN)
        .forEach(function (m0) { used[m0.type + ":" + m0.id] = true; m0._src = "explore"; picks.push(m0); });
      if (!picks.length) { releasePersonalSlot(); return; }

      var why = recExplain(picks, o.cfSeeds, P);
      var main = insertPersonalRow(L("Hecho para ti", "Made for you"), picks, null, "", why);
      recNoteImpressions(picks);
      var mini = function (m) { return { id: m.id, type: m.type, title: m.title, bg: m.bg, poster: m.poster, rating: m.rating, year: m.year, status: m.status, genre_ids: m.genre_ids, s: m._src, g: (m._genres || []).slice(0, 3) }; }, cacheBecause = [];
      // «Porque viste X»: hasta dos filas con las recomendaciones directas de las dos semillas más fuertes; sin repetir títulos entre filas.
      var shown = {}; Object.keys(used).forEach(function (k) { shown[k] = true; });
      var rowsNow = $rowsContainer.querySelectorAll(".catalog-row"), anchorRow = rowsNow.length > 4 ? rowsNow[3] : rowsNow[rowsNow.length - 1] || main;   // «Porque viste…» va debajo de lo que se ve al abrir (no empuja nada visible)
      o.cfSeeds.slice(0, 2).forEach(function (sd, i) {
        var rowItems = scored.filter(function (m) { return m._seeds.indexOf(i) >= 0 && !shown[m.type + ":" + m.id]; }).slice(0, 16);
        if (rowItems.length < 6 || !sd || !sd.title) return;
        rowItems.forEach(function (m) { shown[m.type + ":" + m.id] = true; });
        var prefix = sd.kind === "fav" ? L("Porque guardaste ", "Because you saved ") : sd.kind === "like" ? L("Porque te gustó ", "Because you liked ") : L("Porque viste ", "Because you watched ");
        anchorRow = insertPersonalRow(prefix + sd.title, rowItems, anchorRow, "because-row");
        cacheBecause.push({ title: prefix + sd.title, items: rowItems.map(mini) });
      });
      try { safeStorageSet(profileStorageKey(REC_CACHE_KEY), JSON.stringify({ sig: o.recSig, ts: Date.now(), why: why, picks: picks.map(mini), because: cacheBecause })); } catch (e) { }
    }

    /** Afinidad 0…1 de un resultado crudo de TMDB con tus gustos (para ordenar sugerencias del buscador). Barata: se recalcula como mucho cada minuto. */
    var recAffCache = null;
    function recTasteAffinity(raw) {
      try {
        if (!raw || !raw.id) return 0;
        if (!recAffCache || Date.now() - recAffCache.ts > 60000 || recAffCache.pid !== activeProfileId) {
          var sig = recSignals(), w = {}, l = {}, lt = 0, norm = 0;
          sig.pos.forEach(function (s) { recCanon(s.g).forEach(function (id) { w[id] = (w[id] || 0) + s.w; }); if (s.lang) { l[s.lang] = (l[s.lang] || 0) + s.w; lt += s.w; } });
          Object.keys(w).forEach(function (k) { norm += w[k] * w[k]; });
          recAffCache = { ts: Date.now(), pid: activeProfileId, w: w, norm: Math.sqrt(norm) || 1, l: l, lt: lt, dis: sig.disliked, n: sig.n };
        }
        var c = recAffCache, type = raw.media_type === "tv" ? "tv" : "movie";
        if (c.dis[type + ":" + raw.id]) return -1;
        if (c.n < 1) return 0;
        var g = recCanon(raw.genre_ids), dot = g.reduce(function (s, id) { return s + (c.w[id] || 0); }, 0);
        return Math.min(1, dot / (c.norm * Math.sqrt(g.length || 1))) * 0.8 + (c.lt && raw.original_language ? 0.2 * (c.l[raw.original_language] || 0) / c.lt : 0);
      } catch (e) { return 0; }
    }

    // Aperturas desde cualquier sitio de un título recomendado hace poco cuentan como acierto (la ficha o el reproductor)
    (function () {
      if (typeof decorate !== "function") return;
      decorate("openDetails", function (original) { return function (id, type) { recNoteOpen(type, id); return original.apply(this, arguments); }; });
      decorate("openPlayer", function (original) { return function (i, t) { recNoteOpen(t, i); return original.apply(this, arguments); }; });
      // Al borrar el historial local también se borra lo aprendido por el motor
      decorate("clearLocalAnalytics", function (original) { return function () {
        var r = original.apply(this, arguments);
        if (!(localAnalytics.items || []).length) { [REC_CACHE_KEY, REC_META_KEY, REC_FEED_KEY].forEach(function (k) { try { safeStorageRemove(profileStorageKey(k)); } catch (e) { } }); recFeedCache = null; recAffCache = null; }
        return r;
      }; });
      if (typeof i18nAdd === "function") i18nAdd({ "Según lo que ves": "Based on what you watch" });
    })();
