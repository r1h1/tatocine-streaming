/**
 * TatoCine · js/ui/views.js
 * Navegación entre vistas y carga de catálogos (inicio, películas, series, anime, niños).
 * Script clásico (sin módulos): comparte el ámbito global con el resto de js/ para que los
 * manejadores inline y las funciones de otras capas sigan funcionando. Orden de carga: ver index.html.
 */
    function buildSkeletonRows() { return skeletonRows(3, 5); }
    function switchView(v, r) {
      if (r === undefined) r = true;
      // Perfil infantil: la única sección disponible es Niños.
      if (isKidProfile() && v !== "kids") v = "kids";
      document.body.classList.toggle("kids-view", v === "kids");
      document.body.classList.toggle("brand-view", v.indexOf("brand:") === 0);
      // Al cambiar de pestaña, la vista empieza siempre desde arriba (no donde se quedó el scroll).
      if (r !== false || v !== currentView) {
        try { window.scrollTo({ top: 0, left: 0, behavior: "instant" }); } catch (e) { window.scrollTo(0, 0); }
        var focused = document.activeElement;
        if (focused && focused !== document.body && focused.blur) focused.blur();
      }
      searchRequestId++;
      catalogRequestId++;
      clearTimeout(searchDebounceTimer);
      clearInterval(heroInterval);
      currentView = v;
      isSearching = false;
      currentGenreFilter = "";
      currentPage = 1;
      currentMaxPage = MAX_TMDB_PAGE;
      isLoadingMore = false;
      hasMorePages = false;
      filtersState = { year: "", rating: "", sort: "popularity.desc" };
      if (r) $searchInput.value = "";
      resetPageSEO();
      $heroSection.classList.remove("empty-search");
      $heroActions.style.display = "";
      document.querySelectorAll(".nav-item").forEach(function (b) {
        b.classList.remove("active");
      });
      document
        .querySelectorAll('.nav-item[data-view="' + v + '"]')
        .forEach(function (btn) {
          btn.classList.add("active");
        });
      $genreContainer.innerHTML = "";
      $loadMoreContainer.innerHTML = "";
      $rowsContainer.innerHTML = buildSkeletonRows();
      if (v !== "list" && v !== "apps") { setHeroLoading(true); setTimeout(function () { setHeroLoading(false); }, 12000); }
      if (v === "apps" || v === "list") tcPageBackdrop();                // Mi cine / Apps: portada actual desenfocada arriba (css/30-studio.css §10)
      if (v === "apps") {                                                 // Apps: pantalla completa como Mi cine (js/features/legal-hub.js)
        $heroSection.style.display = "none";
        document.body.classList.add("view-list");
        setHeroLoading(false);
        renderAppsView();
        return;
      }
      if (v === "list") {
        $heroSection.style.display = "none";
        document.body.classList.add("view-list");                          // el espaciado bajo la barra superior (con zona segura) lo da css/20-modales.css
        renderFavoritesView();
        return;
      }
      $heroSection.style.display = "flex";
      document.body.classList.remove("view-list");
      if (v === "home") loadHomeView();
      else if (v === "movies") {
        renderGenreFilters("movies");
        loadMoviesView();
      } else if (v === "series") {
        renderGenreFilters("series");
        loadSeriesView();
      } else if (v === "anime") {
        renderGenreFilters("anime");
        loadAnimeView();
      } else if (v === "kids") {
        renderGenreFilters("kids");
        loadKidsView();
      } else if (v.indexOf("brand:") === 0) {
        loadBrandView(v.slice(6));
      }
    }
    /** Mi cine y Apps: la última portada vista se usa desenfocada como fondo superior de la página (se desvanece hacia el negro). */
    function tcPageBackdrop() {
      try {
        var best = "", ls = document.querySelectorAll("#hero-section .hero-bg");
        for (var i = 0; i < ls.length; i++) { var st = ls[i].style, bi = st.backgroundImage || ""; if (bi && bi !== "none" && (st.opacity === "" || Number(st.opacity) > 0.5)) best = bi; }
        if (!best && currentHeroMedia && currentHeroMedia.bg) best = 'url("' + (String(currentHeroMedia.bg).indexOf("http") === 0 ? currentHeroMedia.bg : IMG_BG + currentHeroMedia.bg) + '")';
        best = best.replace(/\/t\/p\/(original|w1280)\//, "/t/p/w780/");
        if (best) document.body.style.setProperty("--tc-page-bg", best);
      } catch (e) { }
    }
    function buildDiscoverQuery() {
      var parts = [];
      parts.push("&sort_by=" + filtersState.sort);
      if (currentGenreFilter)
        parts.push("&with_genres=" + currentGenreFilter);
      if (filtersState.year)
        parts.push("&primary_release_year=" + filtersState.year);
      if (filtersState.rating)
        parts.push("&vote_average.gte=" + filtersState.rating);
      return parts.join("");
    }

    // Paginación progresiva. TMDB limita la paginación a 500 páginas por consulta.
    function requestMoreWhenNearBottom() {
      if (
        !isLoadingMore &&
        hasMorePages &&
        currentView !== "list" &&
        !isSearching
      )
        loadMore();
    }
    if ("IntersectionObserver" in window) {
      loadMoreObserver = new IntersectionObserver(
        function (entries) {
          if (entries[0] && entries[0].isIntersecting)
            requestMoreWhenNearBottom();
        },
        { root: null, rootMargin: "700px 0px", threshold: 0 },
      );
      loadMoreObserver.observe(document.getElementById("sentinel"));
    } else {
      loadMoreScrollFallback = true;
      var scrollCheckPending = false;
      window.addEventListener(
        "scroll",
        function () {
          if (scrollCheckPending) return;
          scrollCheckPending = true;
          setTimeout(function () {
            scrollCheckPending = false;
            var sentinel = $("sentinel");
            if (!sentinel) return;
            var rect = sentinel.getBoundingClientRect();
            if (
              rect.top <
              (window.innerHeight || document.documentElement.clientHeight) +
              700
            )
              requestMoreWhenNearBottom();
          }, 120);
        },
        false,
      );
    }
    function renderLoadMore(totalPages) {
      if (typeof totalPages === "number" && totalPages > 0)
        currentMaxPage = Math.min(MAX_TMDB_PAGE, totalPages);
      else
        currentMaxPage = Math.min(
          MAX_TMDB_PAGE,
          currentMaxPage || MAX_TMDB_PAGE,
        );
      hasMorePages = currentPage < currentMaxPage;
      if (!hasMorePages) {
        $loadMoreContainer.innerHTML = "";
        return;
      }
      $loadMoreContainer.innerHTML =
        '<button class="load-more-btn" data-act="load-more">Cargar más</button>';
    }

    function mapMovieResult(i) {
      var date = i.release_date;
      return {
        id: i.id,
        title: i.title,
        bg: i.backdrop_path || i.poster_path,
        poster: i.poster_path || "",
        type: "movie",
        desc: i.overview,
        rating: i.vote_average,
        year: date ? date.split("-")[0] : "",
        isUpcoming: isUpcoming(date, i.status, "movie"),
        status: i.status,
        original_language: i.original_language,
        genre_ids: i.genre_ids || [],
      };
    }
    function mapTvResult(i, category) {
      var date = i.first_air_date;
      return {
        id: i.id,
        title: i.name,
        bg: i.backdrop_path || i.poster_path,
        poster: i.poster_path || "",
        type: "tv",
        desc: i.overview,
        rating: i.vote_average,
        year: date ? date.split("-")[0] : "",
        isUpcoming: isUpcoming(date, i.status, "tv"),
        status: i.status,
        original_language: i.original_language,
        genre_ids: i.genre_ids || [],
        category: category || undefined,
      };
    }
    function loadMore() {
      if (isLoadingMore || !hasMorePages || currentPage >= MAX_TMDB_PAGE)
        return;
      if (IS_TV && currentPage >= 8) { hasMorePages = false; return; }          // 5.43: en TV el listado infinito se corta en ~160 títulos (cada tarjeta es memoria del WebView)
      isLoadingMore = true;
      currentPage++;
      var requestedView = currentView;
      var requestedPage = currentPage;
      var requestedCatalogId = catalogRequestId;
      var btn = $loadMoreContainer.querySelector(".load-more-btn");
      if (btn) {
        btn.disabled = true;
        btn.textContent = "Cargando...";
      }
      if (currentView === "kids") {
        var movieQ =
          "&certification_country=US&certification=G&without_genres=27,53,80,10752&sort_by=popularity.desc&page=" +
          currentPage;
        var tvQ =
          "&certification_country=US&certification=TV-Y|TV-Y7|TV-G&without_genres=27,53,80,10752&sort_by=popularity.desc&page=" +
          currentPage;
        if (currentGenreFilter) {
          movieQ += "&with_genres=" + currentGenreFilter;
          tvQ += "&with_genres=" + currentGenreFilter;
        }
        Promise.all([
          fetchTMDB("/discover/movie", movieQ),
          fetchTMDB("/discover/tv", tvQ),
        ])
          .then(function (res) {
            if (
              requestedView !== currentView ||
              requestedCatalogId !== catalogRequestId
            )
              return;
            var mv = res[0],
              tv = res[1];
            if (mv.results && mv.results.length)
              renderRow(
                "Películas para Niños · página " + currentPage,
                mv.results.map(mapMovieResult),
              );
            if (tv.results && tv.results.length)
              renderRow(
                "Series para Niños · página " + currentPage,
                tv.results.map(function (i) {
                  return mapTvResult(i, "Serie infantil");
                }),
              );
            var max = Math.max(mv.total_pages || 1, tv.total_pages || 1);
            isLoadingMore = false;
            renderLoadMore(max);
          })
          .catch(function () {
            currentPage = Math.max(1, currentPage - 1);
            isLoadingMore = false;
            if (btn) {
              btn.disabled = false;
              btn.textContent = "Reintentar";
            }
          });
        return;
      }
      var endpoint = "",
        query = "",
        title = "Página " + currentPage;
      if (currentView === "home") {
        endpoint = "/trending/movie/week";
        query = "&page=" + currentPage;
        title = "Más tendencias";
      } else if (currentView === "movies") {
        endpoint = "/discover/movie";
        query = buildDiscoverQuery() + "&page=" + currentPage;
      } else if (currentView === "series") {
        endpoint = "/discover/tv";
        query = buildDiscoverQuery() + "&page=" + currentPage;
      } else if (currentView === "anime") {
        endpoint = "/discover/tv";
        query =
          "&with_genres=16&with_original_language=ja&sort_by=popularity.desc&page=" +
          currentPage;
        if (filtersState.year)
          query += "&first_air_date_year=" + filtersState.year;
        if (filtersState.rating)
          query += "&vote_average.gte=" + filtersState.rating;
        if (filtersState.sort !== "popularity.desc")
          query = query.replace(
            "sort_by=popularity.desc",
            "sort_by=" + filtersState.sort,
          );
      }
      if (!endpoint) {
        isLoadingMore = false;
        return;
      }
      fetchTMDB(endpoint, query)
        .then(function (d) {
          if (
            requestedView !== currentView ||
            requestedCatalogId !== catalogRequestId
          )
            return;
          if (d.results && d.results.length) {
            var m = d.results.map(function (i) {
              return currentView === "movies" || currentView === "home"
                ? mapMovieResult(i)
                : mapTvResult(
                  i,
                  currentView === "anime" ? "Anime" : undefined,
                );
            });
            renderRow(
              currentView === "home"
                ? title
                : currentView === "movies"
                  ? "Películas · página " + currentPage
                  : currentView === "series"
                    ? "Series · página " + currentPage
                    : "Anime · página " + currentPage,
              m,
            );
          } else {
            currentMaxPage = currentPage;
          }
          isLoadingMore = false;
          renderLoadMore(d.total_pages || currentMaxPage);
        })
        .catch(function () {
          currentPage = Math.max(1, currentPage - 1);
          isLoadingMore = false;
          if (btn) {
            btn.disabled = false;
            btn.textContent = "Reintentar";
          }
        });
    }

    function loadTop10AndCollections(snapshot, skipTop10) {
      var collections = [
        { title: "Colección · Acción y aventura", query: "&with_genres=28|12&sort_by=popularity.desc&vote_count.gte=80&page=1" },
        { title: "Colección · Ciencia ficción y fantasía", query: "&with_genres=878|14&sort_by=popularity.desc&vote_count.gte=60&page=1" },
        { title: "Colección · Misterio, suspenso y terror", query: "&with_genres=9648|53|27&sort_by=popularity.desc&vote_count.gte=50&page=1" }
      ];
      var requests = [fetchTMDB("/trending/all/week")].concat(collections.map(function (item) {
        return fetchTMDB("/discover/movie", item.query);
      }));
      Promise.all(requests).then(function (results) {
        if (snapshot !== catalogRequestId || currentView !== "home") return;
        var ranked = (results[0].results || []).filter(function (item) {
          return item && item.id && (item.media_type === "movie" || item.media_type === "tv" || item.title || item.name);
        }).slice(0, 10).map(function (item, index) {
          var media = item.media_type === "tv" ? mapTvResult(item) : mapMovieResult(item);
          media.topRank = index + 1;
          return media;
        });
        if (ranked.length && !skipTop10) renderRow("Top 10 de la semana", ranked);
        collections.forEach(function (collection, index) {
          var data = results[index + 1];
          if (!data || !data.results || !data.results.length) return;
          renderRow(collection.title, data.results.map(mapMovieResult));
        });
      }).catch(function () {
        if (snapshot !== catalogRequestId || currentView !== "home") return;
        renderRowError("Top 10 de la semana", function () { loadTop10AndCollections(catalogRequestId); return true; });
      });
    }

    // Hero: siempre el Top 10 de la semana de cada sección (Inicio, Películas, Series, Anime, Niños).
    function heroTop10(view, snapshot) {
      var jobs;
      if (view === "movies") jobs = [["/trending/movie/week", "", "movie"]];
      else if (view === "series") jobs = [["/trending/tv/week", "", "tv"]];
      else if (view === "anime") jobs = [["/discover/tv", "&with_genres=16&with_original_language=ja&sort_by=popularity.desc&page=1", "tv"]];
      else if (view === "kids") jobs = [
        ["/discover/movie", "&certification_country=US&certification=G&without_genres=27,53,80,10752&sort_by=popularity.desc&page=1", "movie"],
        ["/discover/tv", "&certification_country=US&certification=TV-Y|TV-Y7|TV-G&without_genres=27,53,80,10752&sort_by=popularity.desc&page=1", "tv"]
      ];
      else jobs = [["/discover/movie", tcRegionTrendQuery(), "movie"], ["/discover/tv", tcRegionTrendQuery(), "tv"]];      // 5.43: Top 10 del país del usuario
      Promise.all(jobs.map(function (j) { return fetchTMDB(j[0], j[1]).catch(function () { return null; }); })).then(function (res) {
        if (snapshot !== catalogRequestId || currentView !== view) return;
        var lists = res.map(function (r, i) {
          return ((r && r.results) || []).filter(function (x) { return x && x.id && (x.backdrop_path || x.poster_path); }).map(function (x) {
            var t = jobs[i][2] === "all" ? x.media_type : jobs[i][2];
            if (t !== "movie" && t !== "tv") return null;
            return t === "tv" ? mapTvResult(x, view === "anime" ? "Anime" : view === "kids" ? "Serie infantil" : undefined) : mapMovieResult(x);
          }).filter(Boolean);
        });
        var top = [];
        for (var k = 0; top.length < 10 && k < 10; k++) lists.forEach(function (l) { if (l[k] && top.length < 10) top.push(l[k]); });
        if (view === "home" && top.length < 3) {                                       // sin datos de ese país: tendencias globales como antes
          return fetchTMDB("/trending/all/week").then(function (d) {
            if (snapshot !== catalogRequestId || currentView !== view || currentHeroIndex > 0) return;
            var g = ((d && d.results) || []).filter(function (x) { return x && x.id && (x.backdrop_path || x.poster_path) && (x.media_type === "movie" || x.media_type === "tv"); })
              .slice(0, 10).map(function (x) { return x.media_type === "tv" ? mapTvResult(x) : mapMovieResult(x); });
            if (g.length >= 3) { startHeroCarousel(g); setHero(g[0]); }
          }).catch(function () { });
        }
        if (top.length < 3 || currentHeroIndex > 0) return;
        startHeroCarousel(top);
        setHero(top[0]);
      });
    }

    /** Fila del catálogo: si la petición falló (data === null) muestra el título con «Reintentar» solo para esa fila. */
    function rowOrRetry(title, path, query, mapFn, data) {
      function paint(d) { renderRow(title, d.results.map(mapFn)); }
      if (data && data.results && data.results.length) return paint(data);
      if (data) return;                                                   // respondió pero sin resultados: no hay nada que mostrar
      renderRowError(title, function () {
        return fetchTMDB(path, query).then(function (d) { if (!d || !d.results || !d.results.length) return false; paint(d); return true; }).catch(function () { return false; });
      });
    }
    /** Carga las filas de abajo de la portada solo cuando el final del contenido se acerca a la pantalla (IntersectionObserver; sin él, evento de scroll). */
    var homeLazyIO = null, homeLazyScroll = null;
    function lazyHomeRows(snapshot, tasks) {
      var tail = document.getElementById("home-lazy-tail");
      if (!tail) { tail = document.createElement("div"); tail.id = "home-lazy-tail"; tail.setAttribute("aria-hidden", "true"); tail.style.height = "1px"; $rowsContainer.insertAdjacentElement("afterend", tail); }
      var queue = tasks.slice(), busy = false;
      function valid() { return snapshot === catalogRequestId && currentView === "home"; }
      function cleanup() {
        if (homeLazyIO) { homeLazyIO.disconnect(); homeLazyIO = null; }
        if (homeLazyScroll) { window.removeEventListener("scroll", homeLazyScroll); homeLazyScroll = null; }
      }
      function near() { return tail.getBoundingClientRect().top < window.innerHeight + 700; }
      function check() {
        if (!valid() || !queue.length) { cleanup(); return; }
        if (busy || !near()) return;
        busy = true;
        Promise.resolve().then(queue.shift()).catch(function () { }).then(function () { busy = false; setTimeout(check, 200); });   // tras cargar una fila se vuelve a medir
      }
      cleanup();
      if ("IntersectionObserver" in window) {
        homeLazyIO = new IntersectionObserver(function (es) { if (es.some(function (e) { return e.isIntersecting; })) check(); }, { rootMargin: "0px 0px 700px 0px" });
        homeLazyIO.observe(tail);
      } else {
        var wait = null;
        homeLazyScroll = function () { if (!wait) wait = setTimeout(function () { wait = null; check(); }, 150); };
        window.addEventListener("scroll", homeLazyScroll, { passive: true });
      }
      setTimeout(check, 50);
    }

    // 5.43 · País del usuario para las tendencias, SIN servicios externos: zona horaria del equipo (America/Guatemala → GT) y, si no
    // alcanza, la región del idioma (es-CR → CR). Las tendencias de Inicio son lo más popular disponible en ese país (TMDB watch_region).
    var TC_TZ_REGION = { "America/Guatemala": "GT", "America/Costa_Rica": "CR", "America/El_Salvador": "SV", "America/Tegucigalpa": "HN", "America/Managua": "NI",
      "America/Panama": "PA", "America/Belize": "BZ", "America/Mexico_City": "MX", "America/Cancun": "MX", "America/Monterrey": "MX", "America/Merida": "MX", "America/Tijuana": "MX",
      "America/Chihuahua": "MX", "America/Hermosillo": "MX", "America/Mazatlan": "MX", "America/Bahia_Banderas": "MX", "America/Matamoros": "MX", "America/Bogota": "CO", "America/Lima": "PE",
      "America/Santiago": "CL", "America/Punta_Arenas": "CL", "America/Montevideo": "UY", "America/Asuncion": "PY", "America/La_Paz": "BO", "America/Caracas": "VE",
      "America/Guayaquil": "EC", "America/Santo_Domingo": "DO", "America/Puerto_Rico": "PR", "America/Havana": "CU", "America/Port-au-Prince": "HT", "America/Jamaica": "JM",
      "Europe/Madrid": "ES", "Atlantic/Canary": "ES", "Europe/Lisbon": "PT", "Europe/London": "GB", "Europe/Paris": "FR", "Europe/Berlin": "DE", "Europe/Rome": "IT",
      "America/Toronto": "CA", "America/Vancouver": "CA", "America/Edmonton": "CA", "America/Winnipeg": "CA", "America/Halifax": "CA" };
    function tcUserRegion() {
      if (tcUserRegion.v) return tcUserRegion.v;
      var r = "";
      try {
        var tz = (Intl.DateTimeFormat().resolvedOptions().timeZone || "");
        r = TC_TZ_REGION[tz] || (/^America\/Argentina\//.test(tz) || tz === "America/Buenos_Aires" ? "AR" : "") ||
          (/^America\/(Sao_Paulo|Fortaleza|Recife|Bahia|Belem|Manaus|Cuiaba|Campo_Grande|Porto_Velho|Boa_Vista|Rio_Branco|Maceio|Araguaina|Santarem|Noronha)$/.test(tz) ? "BR" : "") ||
          (/^America\/(New_York|Chicago|Denver|Los_Angeles|Phoenix|Anchorage|Detroit|Indiana\/.+|Kentucky\/.+|Boise)$|^Pacific\/Honolulu$/.test(tz) ? "US" : "");
      } catch (e) { }
      if (!r) { var langs = navigator.languages || [navigator.language || ""]; for (var i = 0; i < langs.length && !r; i++) { var m = /^[a-z]{2,3}-([A-Z]{2})$/i.exec(langs[i] || ""); if (m) r = m[1].toUpperCase(); } }
      tcUserRegion.v = r || (UI_EN ? "US" : "MX");
      return tcUserRegion.v;
    }
    var TC_REGION_ES = { GT: "Guatemala", CR: "Costa Rica", SV: "El Salvador", HN: "Honduras", NI: "Nicaragua", PA: "Panamá", BZ: "Belice", MX: "México", CO: "Colombia", PE: "Perú",
      CL: "Chile", AR: "Argentina", UY: "Uruguay", PY: "Paraguay", BO: "Bolivia", VE: "Venezuela", EC: "Ecuador", DO: "República Dominicana", PR: "Puerto Rico", CU: "Cuba", BR: "Brasil",
      US: "Estados Unidos", CA: "Canadá", ES: "España", PT: "Portugal", GB: "Reino Unido", FR: "Francia", DE: "Alemania", IT: "Italia", HT: "Haití", JM: "Jamaica" };
    function tcRegionName(r) {
      try { if (window.Intl && Intl.DisplayNames) return new Intl.DisplayNames([typeof tcLocaleTag === "function" ? tcLocaleTag() : (UI_EN ? "en" : "es")], { type: "region" }).of(r); } catch (e) { }
      return UI_EN ? r : (TC_REGION_ES[r] || r);
    }
    /** Lo más popular disponible en el país (películas o series); vacío → la vista usa las tendencias globales. */
    function tcRegionTrendQuery() { return "&watch_region=" + tcUserRegion() + "&with_watch_monetization_types=flatrate|free|ads|rent|buy&sort_by=popularity.desc&page=1"; }

    function loadHomeView() {
      var snapshot = catalogRequestId;
      var upQ = "&region=" + tcUserRegion();
      Promise.all([
        fetchTMDB("/discover/movie", tcRegionTrendQuery()).then(function (d) { return d && d.results && d.results.length >= 6 ? d : fetchTMDB("/trending/movie/week"); }, function () { return fetchTMDB("/trending/movie/week"); }),
        fetchTMDB("/movie/upcoming", upQ),
        fetchTMDB("/movie/popular"),
        fetchTMDB("/tv/popular"),
        fetchTMDB("/trending/all/week"),                                     // Top 10 de la semana (va justo después de las tendencias del país)
      ].map(function (pr) { return pr.catch(function () { return null; }); }))      // una fila que falla no tumba la portada
        .then(function (res) {
          if (snapshot !== catalogRequestId || currentView !== "home") return;
          if (!res[0] && !res[1] && !res[2] && !res[3]) throw new Error("catalog");
          var t = res[0] || {},
            u = res[1],
            p = res[2],
            s = res[3];
          $rowsContainer.innerHTML = "";
          var h = null;
          renderContinueRow();
          // Orden (pedido del dueño, 7 dic): Continuar viendo → Plataformas y estudios → Tendencias en <país> → Top 10 de la semana →
          // Hecho para ti → Próximos estrenos → Series populares → Películas populares → resto (colecciones, mejor calificadas…).
          renderBrandRow();
          if (t.results && t.results.length) {
            var m = t.results.map(mapMovieResult);
            h = m[0];
            renderRow(L("Tendencias en ", "Trending in ") + tcRegionName(tcUserRegion()), m);
            startHeroCarousel(m);
          }
          if (!res[0]) rowOrRetry("Tendencias de la semana", "/trending/movie/week", "", mapMovieResult, null);
          var tw = res[4], ranked = ((tw && tw.results) || []).filter(function (it) { return it && it.id && (it.media_type === "movie" || it.media_type === "tv"); })
            .slice(0, 10).map(function (it, i) { var md = it.media_type === "tv" ? mapTvResult(it) : mapMovieResult(it); md.topRank = i + 1; return md; });
          if (ranked.length) renderRow("Top 10 de la semana", ranked);
          if (typeof reservePersonalSlot === "function") reservePersonalSlot();   // hueco de «Hecho para ti» (sin saltos)
          rowOrRetry("Próximos Estrenos", "/movie/upcoming", upQ, mapMovieResult, u);
          rowOrRetry("Series Populares", "/tv/popular", "", mapTvResult, s);
          rowOrRetry("Películas Populares", "/movie/popular", "", mapMovieResult, p);
          if (h) setHero(h);
          heroTop10("home", snapshot);
          renderLoadMore(t.total_pages || 1);
          // Las filas no esenciales se escalonan para mostrar primero el catálogo principal.
          // Cada tarea comprueba el identificador de vista para no insertar resultados obsoletos.
          window.setTimeout(function () {
            if (snapshot === catalogRequestId && currentView === "home") loadPersonalizedHomeRow();
          }, 250);
          // Filas de abajo: solo se piden cuando el final del contenido se acerca a la pantalla (un scroll corto basta). Si el usuario se
          // queda en la portada, no se hacen estas peticiones. Cada tarea comprueba la vista para no insertar resultados obsoletos.
          lazyHomeRows(snapshot, [
            function () { return loadTop10AndCollections(snapshot, true); },
            function () {
              return fetchTMDB("/discover/movie", "&sort_by=vote_average.desc&vote_count.gte=300&page=1")
                .then(function (d) {
                  if (snapshot !== catalogRequestId || currentView !== "home" || !d.results || !d.results.length) return;
                  var top = d.results.map(mapMovieResult).sort(function (a, b) { return (b.rating || 0) - (a.rating || 0); });
                  renderRow("Películas mejor calificadas", top);
                }).catch(function () {
                  if (snapshot !== catalogRequestId || currentView !== "home") return;
                  renderRowError("Películas mejor calificadas", function () {
                    return fetchTMDB("/discover/movie", "&sort_by=vote_average.desc&vote_count.gte=300&page=1").then(function (d) { if (!d || !d.results || !d.results.length) return false; renderRow("Películas mejor calificadas", d.results.map(mapMovieResult).sort(function (a, b) { return (b.rating || 0) - (a.rating || 0); })); return true; });
                  });
                });
            },
            function () {
              return fetchTMDB("/discover/tv", "&sort_by=vote_average.desc&vote_count.gte=150&page=1")
                .then(function (d) {
                  if (snapshot !== catalogRequestId || currentView !== "home" || !d.results || !d.results.length) return;
                  var top = d.results.map(mapTvResult).sort(function (a, b) { return (b.rating || 0) - (a.rating || 0); });
                  renderRow("Series mejor calificadas", top);
                }).catch(function () {
                  if (snapshot !== catalogRequestId || currentView !== "home") return;
                  renderRowError("Series mejor calificadas", function () {
                    return fetchTMDB("/discover/tv", "&sort_by=vote_average.desc&vote_count.gte=150&page=1").then(function (d) { if (!d || !d.results || !d.results.length) return false; renderRow("Series mejor calificadas", d.results.map(mapTvResult).sort(function (a, b) { return (b.rating || 0) - (a.rating || 0); })); return true; });
                  });
                });
            }
          ]);
        })
        .catch(function () {
          if (snapshot !== catalogRequestId || currentView !== "home") return;
          $rowsContainer.innerHTML =
            emptyOffline();
        });
    }

    function loadMoviesView() {
      var snapshot = ++catalogRequestId;
      isLoadingMore = false;
      $loadMoreContainer.innerHTML = "";
      var query = buildDiscoverQuery() + "&page=1";
      fetchTMDB("/discover/movie", query)
        .then(function (d) {
          if (snapshot !== catalogRequestId || currentView !== "movies")
            return;
          $rowsContainer.innerHTML = "";
          if (d.results && d.results.length) {
            var m = d.results.map(mapMovieResult);
            setHero(m[0]);
            renderRow("Películas", m);
            startHeroCarousel(m);
            heroTop10("movies", snapshot);
            renderLoadMore(d.total_pages || 1);
          } else {
            $rowsContainer.innerHTML =
              emptyNone();
          }
        })
        .catch(function () {
          if (snapshot === catalogRequestId && currentView === "movies")
            $rowsContainer.innerHTML =
              emptyOffline();
        });
    }
    function loadSeriesView() {
      var snapshot = ++catalogRequestId;
      isLoadingMore = false;
      $loadMoreContainer.innerHTML = "";
      var query = buildDiscoverQuery() + "&page=1";
      fetchTMDB("/discover/tv", query)
        .then(function (d) {
          if (snapshot !== catalogRequestId || currentView !== "series")
            return;
          $rowsContainer.innerHTML = "";
          if (d.results && d.results.length) {
            var m = d.results.map(mapTvResult);
            setHero(m[0]);
            renderRow("Series", m);
            startHeroCarousel(m);
            heroTop10("series", snapshot);
            renderLoadMore(d.total_pages || 1);
          } else {
            $rowsContainer.innerHTML =
              emptyNone();
          }
        })
        .catch(function () {
          if (snapshot === catalogRequestId && currentView === "series")
            $rowsContainer.innerHTML =
              emptyOffline();
        });
    }
    function loadAnimeView() {
      var snapshot = ++catalogRequestId;
      isLoadingMore = false;
      $loadMoreContainer.innerHTML = "";
      var query =
        "&with_genres=16&with_original_language=ja&sort_by=popularity.desc&page=1";
      if (filtersState.year)
        query += "&first_air_date_year=" + filtersState.year;
      if (filtersState.rating)
        query += "&vote_average.gte=" + filtersState.rating;
      if (filtersState.sort !== "popularity.desc")
        query = query.replace(
          "sort_by=popularity.desc",
          "sort_by=" + filtersState.sort,
        );
      fetchTMDB("/discover/tv", query)
        .then(function (d) {
          if (snapshot !== catalogRequestId || currentView !== "anime")
            return;
          $rowsContainer.innerHTML = "";
          if (d.results && d.results.length) {
            var m = d.results.map(function (i) {
              return mapTvResult(i, "Anime");
            });
            setHero(m[0]);
            renderRow("Anime", m);
            startHeroCarousel(m);
            heroTop10("anime", snapshot);
            renderLoadMore(d.total_pages || 1);
          } else {
            $rowsContainer.innerHTML =
              emptyNone();
          }
        })
        .catch(function () {
          if (snapshot === catalogRequestId && currentView === "anime")
            $rowsContainer.innerHTML =
              emptyOffline();
        });
    }
    function loadKidsView() {
      var snapshot = ++catalogRequestId;
      isLoadingMore = false;
      $loadMoreContainer.innerHTML = "";
      var movieQ =
        "&certification_country=US&certification=G&without_genres=27,53,80,10752&sort_by=popularity.desc&page=1";
      var tvQ =
        "&certification_country=US&certification=TV-Y|TV-Y7|TV-G&without_genres=27,53,80,10752&sort_by=popularity.desc&page=1";
      if (currentGenreFilter) {
        movieQ += "&with_genres=" + currentGenreFilter;
        tvQ += "&with_genres=" + currentGenreFilter;
      }
      Promise.all([
        fetchTMDB("/discover/movie", movieQ),
        fetchTMDB("/discover/tv", tvQ),
      ])
        .then(function (res) {
          if (snapshot !== catalogRequestId || currentView !== "kids") return;
          var mv = res[0],
            tv = res[1];
          $rowsContainer.innerHTML = "";
          var h = null,
            combined = [];
          if (mv.results && mv.results.length) {
            var m = mv.results.map(function (i) {
              var x = mapMovieResult(i);
              x.category = "Película infantil";
              return x;
            });
            h = m[0];
            combined = combined.concat(m);
            renderRow("Películas para Niños", m);
          }
          if (tv.results && tv.results.length) {
            var m = tv.results.map(function (i) {
              return mapTvResult(i, "Serie infantil");
            });
            if (!h) h = m[0];
            combined = combined.concat(m);
            renderRow("Series para Niños", m);
          }
          if (h) {
            setHero(h);
            startHeroCarousel(combined);
            heroTop10("kids", snapshot);
            renderLoadMore(
              Math.max(mv.total_pages || 1, tv.total_pages || 1),
            );
          } else {
            $rowsContainer.innerHTML =
              emptyNone();
            $loadMoreContainer.innerHTML = "";
          }
        })
        .catch(function () {
          if (snapshot === catalogRequestId && currentView === "kids")
            $rowsContainer.innerHTML =
              emptyOffline();
        });
    }

registerAction("load-more", function () { loadMore(); });
