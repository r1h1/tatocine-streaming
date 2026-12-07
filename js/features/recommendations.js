/**
 * TatoCine · js/features/recommendations.js
 * Recomendaciones locales («Hecho para ti» y «Porque viste…»).
 * Script clásico (sin módulos): comparte el ámbito global con el resto de js/ para que los
 * manejadores inline y las funciones de otras capas sigan funcionando. Orden de carga: ver index.html.
 */
    // ---- Recomendaciones locales: se activan con 2 títulos empezados (aunque no se terminen) y mejoran con cada uno más ----
    var personalSlot = null;
    /** Reserva (con tarjetas «esqueleto» del mismo tamaño) el lugar de «Hecho para ti» ANTES de que lleguen los datos: así, al llegar, la fila ocupa su hueco y no empuja
     *  hacia abajo las filas que ya se ven (era el mayor salto de diseño de la portada). Solo si el perfil tiene historial suficiente para que la fila vaya a existir. */
    function reservePersonalSlot() {
      personalSlot = null;
      try {
        if (isKidProfile() || engagedTitles().length < 2 || !getTasteProfile().length) return;
        var row = document.createElement("div");
        row.className = "row catalog-row personalized-row is-slot";
        row.setAttribute("aria-hidden", "true");
        row.innerHTML = '<div class="row-header"><h2 class="row-title">&nbsp;</h2></div><div class="row-scroll">' + (typeof skeletonCards === "function" ? skeletonCards(8) : "") + "</div>";
        $rowsContainer.insertBefore(row, $rowsContainer.querySelector(".catalog-row") || null);
        personalSlot = row;
      } catch (e) { personalSlot = null; }
    }
    function releasePersonalSlot() { if (personalSlot && personalSlot.parentNode) personalSlot.parentNode.removeChild(personalSlot); personalSlot = null; }
    function insertPersonalRow(title, picks, anchor, className) {
      var row = (!anchor && personalSlot && personalSlot.parentNode) ? personalSlot : document.createElement("div");   // «Hecho para ti» ocupa el hueco reservado
      if (row === personalSlot) { row.removeAttribute("aria-hidden"); personalSlot = null; }
      row.className = "row catalog-row personalized-row " + (className || "");
      row.innerHTML =
        '<div class="row-header"><h2 class="row-title">' + escapeHTML(title) + '</h2></div><button class="row-nav prev" data-act="row-scroll" data-dir="-1" aria-label="Anterior">‹</button><button class="row-nav next" data-act="row-scroll" data-dir="1" aria-label="Siguiente">›</button><div class="row-scroll">' +
        picks.map(getCardHTML).join("") + "</div>";
      if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(row, anchor.nextSibling);
      else $rowsContainer.insertBefore(row, $rowsContainer.querySelector(".catalog-row") || null);
      return row;
    }
    function loadPersonalizedHomeRow() {
      if (isKidProfile()) { releasePersonalSlot(); return; }
      var items = localAnalytics.items || [];
      var done = engagedTitles();
      var n = done.length;
      if (n < 2) { releasePersonalSlot(); return; }                                   // mínimo 2 títulos vistos (terminados o con ≥ 2 min de reproducción)
      var profile = getTasteProfile();
      if (!profile.length) { releasePersonalSlot(); return; }
      var snapshot = catalogRequestId;
      var now = Date.now();
      var weights = {};
      profile.forEach(function (p) { weights[p.id] = p.score; });
      var maxWeight = profile[0].score || 1;
      var genreCount = n < 5 ? 3 : n < 10 ? 4 : 5;         // más datos = perfil más fino
      var topGenres = profile.slice(0, genreCount).map(function (x) { return x.id; });
      var typeScore = { movie: 0, tv: 0 }, langScore = {}, langTotal = 0;
      done.forEach(function (it) {
        var w = tasteWeight(it) * recencyOf(it);
        typeScore[it.type === "tv" ? "tv" : "movie"] += w;
        if (it.lang) { langScore[it.lang] = (langScore[it.lang] || 0) + w; langTotal += w; }
      });
      var typeTotal = typeScore.movie + typeScore.tv || 1;
      var typeShare = { movie: typeScore.movie / typeTotal, tv: typeScore.tv / typeTotal };
      var topLang = Object.keys(langScore).sort(function (a, b) { return langScore[b] - langScore[a]; })[0];
      var langShare = topLang && langTotal ? langScore[topLang] / langTotal : 0;
      // Señales NEGATIVAS: géneros de lo que marcaste «no me gusta» y de lo que abandonaste (menos de 5 min, sin terminar, hace más de 3 días). Restan puntos
      // a lo parecido (no lo prohíben: un gusto puede cambiar). Los títulos con «no me gusta» nunca se recomiendan.
      var negW = {}, disliked = {}, wm = typeof watchedMap === "object" && watchedMap ? watchedMap : {};
      Object.keys(wm).forEach(function (k) { var r = wm[k]; if (r && r.ur < 0) { disliked[r.type + ":" + r.id] = true; (r.g || []).forEach(function (id) { negW[id] = (negW[id] || 0) + 1; }); } });
      items.forEach(function (it) { if (!it.done && (it.secs || 0) < 300 && now - (it.lastPlayedAt || now) > 3 * 86400000) (it.genreIds || []).forEach(function (id) { negW[id] = (negW[id] || 0) + 0.4; }); });
      var negMax = Math.max.apply(null, [1].concat(Object.keys(negW).map(function (k) { return negW[k]; })));
      // Resultado guardado en el dispositivo (6 h): si tus gustos no cambiaron, «Hecho para ti» y «Porque viste…» salen al instante y sin pedir nada a TMDB.
      var recSig = (function () { var str = done.map(function (x) { return x.type + x.id + ":" + (x.done || 0) + ":" + Math.round((x.secs || 0) / 600); }).join("|") + "|" + myList.length + "|" + Object.keys(wm).length + "|" + (UI_EN ? "en" : "es"), h = 0x811c9dc5; for (var q = 0; q < str.length; q++) { h ^= str.charCodeAt(q); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16); })();
      var recCache = readLocalJSON(profileStorageKey("tatoRecsV1"), null);
      if (recCache && recCache.sig === recSig && now - (recCache.ts || 0) < 6 * 3600000 && Array.isArray(recCache.picks) && recCache.picks.length) {
        var mainC = insertPersonalRow(L("Hecho para ti", "Made for you"), recCache.picks, null, "");
        var rowsC = $rowsContainer.querySelectorAll(".catalog-row"), anchorC = rowsC.length > 4 ? rowsC[3] : rowsC[rowsC.length - 1] || mainC;
        (recCache.because || []).forEach(function (b) { if (b && b.title && Array.isArray(b.items) && b.items.length >= 6) anchorC = insertPersonalRow(b.title, b.items, anchorC, "because-row"); });
        return;
      }
      var seedCount = Math.max(2, Math.min(6, 1 + Math.ceil(n / 2)));
      var seeds = done.slice().sort(function (a, b) {
        function sc(x) { return tasteWeight(x) * recencyOf(x, 30); }
        return sc(b) - sc(a);
      }).slice(0, seedCount);
      var favSeeds = myList.slice(-2).filter(function (f) {
        return !seeds.some(function (s) { return s.type === f.type && String(s.id) === String(f.id); });
      }).map(function (f) { return { type: f.type, id: f.id, title: f.title, fav: true }; });
      var liked = (typeof likedSeeds === "function" ? likedSeeds() : []).filter(function (l) {
        return !seeds.concat(favSeeds).some(function (s) { return s.type === l.type && String(s.id) === String(l.id); });
      });
      var allSeeds = seeds.concat(favSeeds, liked).slice(0, 3);          // máx. 3 semillas con /recommendations
      var genreParam = encodeURIComponent(topGenres.join("|"));
      var pages = [1];                                                     // 1 página de descubrimiento (antes 2 con mucho historial)
      var requests = [];
      pages.forEach(function (pg) {
        requests.push(fetchTMDB("/discover/movie", "&with_genres=" + genreParam + "&sort_by=popularity.desc&vote_count.gte=60&page=" + pg));
        requests.push(fetchTMDB("/discover/tv", "&with_genres=" + genreParam + "&sort_by=popularity.desc&vote_count.gte=30&page=" + pg));
      });
      var seedOffset = requests.length;
      allSeeds.forEach(function (sd) {
        requests.push(fetchTMDB("/" + (sd.type === "tv" ? "tv" : "movie") + "/" + sd.id + "/recommendations"));
      });
      var simOffset = requests.length;                                     // /similar de los 2 títulos más relevantes (segunda señal colaborativa)
      seeds.slice(0, 1).forEach(function (sd) {
        requests.push(fetchTMDB("/" + (sd.type === "tv" ? "tv" : "movie") + "/" + sd.id + "/similar"));
      });
      Promise.all(requests.map(function (p) { return p.catch(function () { return null; }); })).then(function (res) {
        if (snapshot !== catalogRequestId || currentView !== "home") return;
        var seen = {};
        items.forEach(function (x) { seen[x.type + ":" + x.id] = true; });
        myList.forEach(function (x) { seen[x.type + ":" + x.id] = true; });
        if (typeof watchedList === "function") watchedList().forEach(function (x) { seen[x.type + ":" + x.id] = true; });
        var pool = {};
        function add(raw, type, source, seedIdx) {
          if (!raw || !raw.id || seen[type + ":" + raw.id] || disliked[type + ":" + raw.id]) return;
          if (!(raw.backdrop_path || raw.poster_path)) return;
          var key = type + ":" + raw.id;
          if (!pool[key]) pool[key] = { raw: raw, type: type, seedHits: 0, discover: false, seeds: [] };
          if (source === "seed") { pool[key].seedHits++; pool[key].seeds.push(seedIdx); } else if (source === "similar") pool[key].seedHits += 0.5; else pool[key].discover = true;
        }
        pages.forEach(function (pg, i) {
          ((res[i * 2] && res[i * 2].results) || []).forEach(function (x) { add(x, "movie", "discover"); });
          ((res[i * 2 + 1] && res[i * 2 + 1].results) || []).forEach(function (x) { add(x, "tv", "discover"); });
        });
        allSeeds.forEach(function (sd, i) {
          var r = res[seedOffset + i];
          ((r && r.results) || []).forEach(function (x) { add(x, sd.type === "tv" ? "tv" : "movie", "seed", i); });
        });
        seeds.slice(0, 1).forEach(function (sd, i) {
          var r = res[simOffset + i];
          ((r && r.results) || []).forEach(function (x) { add(x, sd.type === "tv" ? "tv" : "movie", "similar"); });
        });
        var userNorm = Math.sqrt(Object.keys(weights).reduce(function (a, k) { return a + weights[k] * weights[k]; }, 0)) || 1;
        var thisYear = new Date().getFullYear();
        var scored = Object.keys(pool).map(function (key) {
          var c = pool[key];
          var g = c.raw.genre_ids || [];
          // Afinidad de género: similitud coseno entre el perfil del usuario y los géneros del título.
          var dot = g.reduce(function (sum, id) { return sum + (weights[id] || 0); }, 0);
          var sim = dot / (userNorm * Math.sqrt(g.length || 1));
          // Calidad con media bayesiana (pocos votos no inflan la nota): WR = v/(v+m)·R + m/(v+m)·C.
          var votes = c.raw.vote_count || 0, R = c.raw.vote_average || 0, WR = (votes / (votes + 200)) * R + (200 / (votes + 200)) * 6.5;
          var quality = Math.max(0, Math.min(1, (WR - 5) / 4));
          var pop = Math.min(1, Math.log10((c.raw.popularity || 0) + 1) / 3);
          var lang = topLang && c.raw.original_language === topLang ? 0.15 * langShare : 0;
          var yr = Number(String(c.raw.release_date || c.raw.first_air_date || "").slice(0, 4)) || 0, age = yr ? thisYear - yr : 99;
          var recent = age <= 2 ? 1 : age <= 5 ? 0.6 : age <= 10 ? 0.3 : 0;
          var neg = g.length ? g.reduce(function (sum, id) { return sum + (negW[id] || 0); }, 0) / (g.length * negMax) : 0;   // 0…1: cuánto se parece a lo que no te gustó
          var score = 1.4 * Math.min(1, sim) + Math.min(3, c.seedHits) * 0.55 + (c.discover ? 0.1 : 0) + quality * 0.8 + pop * 0.2 + typeShare[c.type] * 0.35 + lang + recent * 0.35 - 0.9 * neg + (typeof sagaBoost === "function" ? sagaBoost(c.type, c.raw.id) : 0);   // 7 dic 2026: lo que te falta de tus sagas sube
          var mapped = c.type === "tv" ? mapTvResult(c.raw) : mapMovieResult(c.raw);
          if (mapped.isUpcoming) return null;
          mapped._tasteScore = score;
          mapped._seeds = c.seeds;
          mapped._genres = g;
          return mapped;
        }).filter(Boolean);
        scored.sort(function (a, b) { return b._tasteScore - a._tasteScore; });
        var limit = n < 4 ? 16 : n < 8 ? 20 : 24;
        var cap = {
          movie: Math.max(6, Math.ceil(limit * Math.min(0.85, typeShare.movie + 0.25))),
          tv: Math.max(6, Math.ceil(limit * Math.min(0.85, typeShare.tv + 0.25)))
        };
        var picks = [], counts = { movie: 0, tv: 0 }, used = {};
        // Diversidad (MMR): cada elección penaliza lo muy parecido a lo ya elegido, para no llenar la fila de un solo género.
        function jaccard(x, y) { var a = x._genres || [], b = y._genres || [], inter = a.filter(function (id) { return b.includes(id); }).length, uni = a.length + b.length - inter; return uni ? inter / uni : 0; }
        var exploreN = Math.max(2, Math.round(limit * 0.15)), mainN = limit - exploreN, rest = scored.slice();
        while (picks.length < mainN && rest.length) {
          var bi = -1, bv = -Infinity;
          for (var ri = 0; ri < rest.length; ri++) {
            var cand = rest[ri];
            if (counts[cand.type] >= cap[cand.type]) continue;
            var maxSim = picks.reduce(function (mx, p0) { return Math.max(mx, jaccard(cand, p0)); }, 0);
            var val = cand._tasteScore - 0.45 * maxSim;
            if (val > bv) { bv = val; bi = ri; }
          }
          if (bi < 0) break;
          var ch = rest.splice(bi, 1)[0];
          counts[ch.type]++; used[ch.type + ":" + ch.id] = true; picks.push(ch);
        }
        // Exploración (serendipia): algunos títulos fuera de tus géneros principales, los de mejor calidad.
        var topSet = {}; topGenres.forEach(function (id) { topSet[id] = true; });
        rest.filter(function (m0) { return !(m0._genres || []).some(function (id) { return topSet[id]; }); })
          .sort(function (a0, b0) { return b0._tasteScore - a0._tasteScore; }).slice(0, exploreN)
          .forEach(function (m0) { used[m0.type + ":" + m0.id] = true; picks.push(m0); });
        if (!picks.length) { releasePersonalSlot(); return; }
        var main = insertPersonalRow(L("Hecho para ti", "Made for you"), picks, null, "");
        var mini = function (m) { return { id: m.id, type: m.type, title: m.title, bg: m.bg, rating: m.rating, year: m.year, desc: m.desc, status: m.status }; }, cacheBecause = [];
        // "Porque viste X": recomendaciones directas del título finalizado más relevante.
        // Hasta dos filas por perfil: «Porque viste X» (título más relevante y el siguiente), «Porque guardaste X» o «Porque te gustó X»; sin repetir títulos entre filas.
        var shown = {}; Object.keys(used).forEach(function (k) { shown[k] = true; });
        var rowsNow = $rowsContainer.querySelectorAll(".catalog-row"), anchorRow = rowsNow.length > 4 ? rowsNow[3] : rowsNow[rowsNow.length - 1] || main;   // «Porque viste…» va debajo de lo que se ve al abrir (no empuja nada visible)
        allSeeds.slice(0, 2).forEach(function (sd, i) {
          var rowItems = scored.filter(function (m) { return m._seeds.includes(i) && !shown[m.type + ":" + m.id]; }).slice(0, 16);
          if (rowItems.length < 6 || !sd || !sd.title) return;
          rowItems.forEach(function (m) { shown[m.type + ":" + m.id] = true; });
          var prefix = i < seeds.length ? L("Porque viste ", "Because you watched ") : sd.fav ? L("Porque guardaste ", "Because you saved ") : L("Porque te gustó ", "Because you liked ");
          anchorRow = insertPersonalRow(prefix + sd.title, rowItems, anchorRow, "because-row");
          cacheBecause.push({ title: prefix + sd.title, items: rowItems.map(mini) });
        });
        try { safeStorageSet(profileStorageKey("tatoRecsV1"), JSON.stringify({ sig: recSig, ts: Date.now(), picks: picks.map(mini), because: cacheBecause })); } catch (e) { }
      }).catch(function () { });
    };
    function recencyOf(it, half) {
      var age = Math.max(0, (Date.now() - (it.lastPlayedAt || Date.now())) / 86400000);
      return 0.4 + 0.6 * Math.pow(0.5, age / (half || 45));
    }
