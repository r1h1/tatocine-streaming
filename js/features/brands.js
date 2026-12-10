/**
 * TatoCine · js/features/brands.js
 * Plataformas y estudios: fila del inicio, imágenes y catálogos.
 * Script clásico (sin módulos): comparte el ámbito global con el resto de js/ para que los
 * manejadores inline y las funciones de otras capas sigan funcionando. Orden de carga: ver index.html.
 */
    // ---- Estudios y plataformas (estilo Disney+, Netflix, Prime, Max...) ----
    var BRANDS = [
      { key: "netflix", name: "Netflix", provider: 8 },
      { key: "disney", name: "Disney+", provider: 337 },
      { key: "max", name: "HBO Max", provider: 1899 },
      { key: "prime", name: "Prime Video", provider: 9 },
      { key: "apple", name: "Apple TV", provider: 350 },
      { key: "hulu", name: "Hulu", provider: 15 },
      { key: "crunchyroll", name: "Crunchyroll", provider: 283 },
      { key: "marvel", name: "Marvel Studios", company: 420 },
      { key: "pixar", name: "Pixar", company: 3 },
      { key: "wdp", name: "Walt Disney Pictures", company: 2 },
      { key: "lucasfilm", name: "Lucasfilm", company: 1 },
      { key: "dc", name: "DC", company: 9993 },
      { key: "warner", name: "Warner Bros.", company: 174 },
      { key: "universal", name: "Universal", company: 33 },
      { key: "paramount", name: "Paramount", company: 4 },
      { key: "ghibli", name: "Studio Ghibli", company: 10342 },
      { key: "a24", name: "A24", company: 41077 }
    ];
    function brandQuery(b, page) {
      var base = "&sort_by=popularity.desc&vote_count.gte=20&page=" + page;
      return b.provider ? "&with_watch_providers=" + b.provider + "&watch_region=US&with_watch_monetization_types=flatrate" + base : "&with_companies=" + b.company + base;
    }
    function loadBrandView(key) {
      var b = BRANDS.find(function (x) { return x.key === key; });
      var snapshot = ++catalogRequestId;
      $loadMoreContainer.innerHTML = "";
      if (!b) { switchView("home"); return; }
      var view = currentView;
      Promise.all([
        fetchTMDB("/discover/movie", brandQuery(b, 1)), fetchTMDB("/discover/movie", brandQuery(b, 2)),
        fetchTMDB("/discover/tv", brandQuery(b, 1)), fetchTMDB("/discover/tv", brandQuery(b, 2))
      ].map(function (p) { return p.catch(function () { return null; }); })).then(function (r) {
        if (snapshot !== catalogRequestId || currentView !== view) return;
        $rowsContainer.innerHTML = "";
        var movies = [].concat((r[0] && r[0].results) || [], (r[1] && r[1].results) || []).map(mapMovieResult);
        var shows = [].concat((r[2] && r[2].results) || [], (r[3] && r[3].results) || []).map(function (i) { return mapTvResult(i); });
        var seen = {};
        function uniq(list) { return list.filter(function (m) { var k = m.type + m.id; if (seen[k]) return false; seen[k] = true; return true; }); }
        movies = uniq(movies); shows = uniq(shows);
        var first = movies[0] || shows[0];
        if (!first) { $rowsContainer.innerHTML = '<div class="empty-state"><h2>Sin resultados</h2><p>No encontramos contenido para ' + escapeHTML(b.name) + ".</p></div>"; return; }
        setHero(first);
        if (movies.length) renderRow("Películas · " + b.name, movies);
        if (shows.length) renderRow("Series · " + b.name, shows);
        startHeroCarousel(movies.slice(0, 3).concat(shows.slice(0, 2)));
      });
    }

    // ---- Plataformas y estudios con imagen de fondo ----
    // 11 dic 2026 (pedido del dueño: «las imágenes salen súper borrosas y no tienen congruencia»):
    //  · nítidas: antes usaban el tamaño de tarjeta (w300, o w185) estirado a 340×191 → en pantallas 2× se veía borroso.
    //    Ahora w1280 en pantallas de alta densidad, w780 en TV y el resto, w300 solo con ahorro de datos.
    //  · con sentido: cada plataforma muestra su título MÁS POPULAR de los últimos 2 años (película, serie o documental),
    //    en su versión SIN texto encima (no choca con el nombre de la plataforma) y con «En tendencia: título» abajo.
    //  · sin logos de las marcas (son marcas registradas): solo el nombre en texto.
    //  · se renueva cada 7 días para seguir lo que está en tendencia.
    function brandImgBase() {          // se calcula al usarla: performance.js (ahorro de datos) carga después de este archivo
      if (typeof LITE_DATA !== "undefined" && LITE_DATA) return "https://image.tmdb.org/t/p/w300";
      return (window.devicePixelRatio || 1) >= 1.5 && !(typeof IS_TV !== "undefined" && IS_TV) ? "https://image.tmdb.org/t/p/w1280" : "https://image.tmdb.org/t/p/w780";
    }
    var BRAND_TTL = 7 * 24 * 3600e3;
    var brandBgStore = readLocalJSON("tatoBrandBgV2", null);
    if (!brandBgStore || typeof brandBgStore.m !== "object") brandBgStore = { m: {} };
    try { localStorage.removeItem("tatoBrandBgV1"); } catch (e) { /* nada */ }
    function applyBrandBg(tile, info) {
      var url = brandImgBase() + info.p, layer = tile.querySelector(".brand-bg");
      tile.classList.add("has-bg");
      if (!layer) { layer = document.createElement("i"); layer.className = "brand-bg"; layer.setAttribute("aria-hidden", "true"); tile.insertBefore(layer, tile.firstChild); }
      var im = new Image();
      im.onload = im.onerror = function () { layer.style.backgroundImage = "url('" + url + "')"; layer.classList.add("loaded"); };
      im.src = url;
      var sub = tile.querySelector(".brand-now");
      if (info.t) {
        if (!sub) { sub = document.createElement("small"); sub.className = "brand-now"; tile.appendChild(sub); }
        sub.textContent = L("En tendencia: ", "Trending: ") + info.t;
      }
    }
    function brandTrendQuery(b, kind) {
      var since = new Date(Date.now() - 730 * 864e5).toISOString().slice(0, 10);
      var date = kind === "tv" ? "&first_air_date.gte=" + since : "&primary_release_date.gte=" + since;
      var who = b.provider ? "&with_watch_providers=" + b.provider + "&watch_region=US&with_watch_monetization_types=flatrate" : "&with_companies=" + b.company;
      return who + date + "&sort_by=popularity.desc&vote_count.gte=40&page=1";
    }
    /** El fondo SIN texto del título (TMDB images con include_image_language=null); si no hay, el fondo normal. */
    function textlessBackdrop(kind, id, fallback) {
      return fetchTMDB("/" + kind + "/" + id + "/images", "&include_image_language=null").then(function (d) {
        var bs = ((d && d.backdrops) || []).filter(function (x) { return x.width >= 1280; }).sort(function (x, y) { return (y.vote_average || 0) - (x.vote_average || 0); });
        return bs.length ? bs[0].file_path : fallback;
      }).catch(function () { return fallback; });
    }
    var brandTaken = {};
    Object.keys(brandBgStore.m).forEach(function (k) { var i = brandBgStore.m[k]; if (i && i.k) brandTaken[i.k] = k; });
    function loadBrandImages(row) {
      var saved = 0;
      function save() { clearTimeout(saved); saved = setTimeout(function () { safeStorageSet("tatoBrandBgV2", JSON.stringify(brandBgStore)); }, 400); }
      function fetchOne(tile) {
        var key = tile.getAttribute("data-key"), b = BRANDS.find(function (x) { return x.key === key; });
        if (!b || tile.__bgBusy) return;
        tile.__bgBusy = true;
        Promise.all([fetchTMDB("/discover/movie", brandTrendQuery(b, "movie")), fetchTMDB("/discover/tv", brandTrendQuery(b, "tv"))].map(function (p) { return p.catch(function () { return null; }); })).then(function (r) {
          var all = [];
          ((r[0] && r[0].results) || []).forEach(function (x) { if (x.backdrop_path) all.push({ kind: "movie", id: x.id, p: x.backdrop_path, t: x.title || x.original_title, pop: x.popularity || 0 }); });
          ((r[1] && r[1].results) || []).forEach(function (x) { if (x.backdrop_path) all.push({ kind: "tv", id: x.id, p: x.backdrop_path, t: x.name || x.original_name, pop: x.popularity || 0 }); });
          if (!all.length) return fetchTMDB("/discover/movie", brandQuery(b, 1)).then(function (d) {      // estudio sin estrenos recientes: su más popular
            var x = ((d && d.results) || []).find(function (y) { return y.backdrop_path; });
            return x ? { kind: "movie", id: x.id, p: x.backdrop_path, t: x.title } : null;
          });
          all.sort(function (x, y) { return y.pop - x.pop; });
          // sin repetir: Disney+ y Hulu (o un estudio y su plataforma) comparten catálogo → la siguiente más popular
          var pick = all.find(function (x) { return !brandTaken[x.kind + x.id]; }) || all[0];
          brandTaken[pick.kind + pick.id] = b.key;
          return pick;
        }).then(function (top) {
          if (!top) { tile.__bgBusy = false; return; }
          return textlessBackdrop(top.kind, top.id, top.p).then(function (path) {
            var info = { p: path, t: top.t, k: top.kind + top.id, ts: Date.now() };
            brandBgStore.m[b.key] = info; applyBrandBg(tile, info); save();
          });
        }).catch(function () { tile.__bgBusy = false; });
      }
      var tiles = row.querySelectorAll(".brand-tile"), io = null;
      if ("IntersectionObserver" in window) io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); fetchOne(e.target); } }); }, { rootMargin: "120px" });
      tiles.forEach(function (tile) {
        var key = tile.getAttribute("data-key"), info = brandBgStore.m[key];
        if (info && info.p) applyBrandBg(tile, info);
        if (!info || !info.p || Date.now() - (info.ts || 0) > BRAND_TTL) { if (io) io.observe(tile); else fetchOne(tile); }
      });
    }
    function renderBrandRow() {
      if (isKidProfile()) return;
      var row = document.createElement("div");
      row.className = "row brand-row";
      row.innerHTML = '<div class="row-header"><h2 class="row-title">Plataformas y estudios</h2></div>' +
        '<button class="row-nav prev" data-act="row-scroll" data-dir="-1" aria-label="Anterior">‹</button><button class="row-nav next" data-act="row-scroll" data-dir="1" aria-label="Siguiente">›</button>' +
        '<div class="row-scroll">' + BRANDS.map(function (b) {
          return '<button type="button" class="brand-tile" data-key="' + b.key + '" data-act="go-view" data-view="brand:' + b.key + '"><span>' + escapeHTML(b.name) + "</span></button>";
        }).join("") + "</div>";
      $rowsContainer.appendChild(row);
      if ("IntersectionObserver" in window) {
        var io = new IntersectionObserver(function (entries) {
          if (entries[0].isIntersecting) { io.disconnect(); loadBrandImages(row); }
        }, { rootMargin: "400px" });
        io.observe(row);
      } else loadBrandImages(row);
    };

registerAction("go-view", function (el) { switchView(el.dataset.view); });
