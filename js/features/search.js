/**
 * TatoCine · js/features/search.js
 * Búsqueda de películas y series.
 * Script clásico (sin módulos): comparte el ámbito global con el resto de js/ para que los
 * manejadores inline y las funciones de otras capas sigan funcionando. Orden de carga: ver index.html.
 */
    function setSearchEmptyState(q) {
      clearInterval(heroInterval);
      heroRequestId++;
      currentHeroMedia = null;
      heroHovered = false;
      $heroSection.classList.add("empty-search");
      $heroVideoWrap.classList.remove("active");
      $heroVideoWrap.innerHTML = "";
      $heroVideoWrap.dataset.key = "";
      heroBgClear();
      $heroTitle.textContent = L("No se encontró «" + q + "»", "Nothing found for “" + q + "”");
      try { window.scrollTo(0, 0); } catch (e) { }
      $heroYear.textContent = L("Sin resultados", "No results");
      $heroMeta.innerHTML = "";
      $heroDesc.textContent =
        "No encontramos películas, series o anime con ese nombre. Prueba con otro título o revisa la escritura.";
      $heroActions.style.display = "none";
      $rowsContainer.innerHTML = "";
      $loadMoreContainer.innerHTML = "";
      $genreContainer.innerHTML = "";
    }
    function setSearchErrorState() {
      clearInterval(heroInterval);
      heroRequestId++;
      currentHeroMedia = null;
      $heroSection.classList.add("empty-search");
      $heroVideoWrap.classList.remove("active");
      $heroVideoWrap.innerHTML = "";
      heroBgClear();
      $heroTitle.textContent = "No se pudo completar la búsqueda";
      $heroYear.textContent = "Comprueba tu conexión";
      $heroMeta.innerHTML = "";
      $heroDesc.textContent =
        "TatoCine no pudo consultar el catálogo en este momento. Inténtalo de nuevo.";
      $heroActions.style.display = "none";
      $rowsContainer.innerHTML = "";
      $loadMoreContainer.innerHTML = "";
    }
    /** Hotfix 7 dic 2026 («le doy buscar y se queda en el menú principal»): la búsqueda respondía tan rápido que los resultados
     *  aparecían debajo de la portada sin que la pantalla se moviera, y parecía que no pasaba nada. Ahora se baja a la fila de
     *  resultados, en TV se enfoca la primera tarjeta y un aviso corto dice cuántos se encontraron. */
    function revealSearchResults(q, n) {
      try {
        var row = $rowsContainer.querySelector(".row");
        if (row) {
          var y0 = window.pageYOffset || document.documentElement.scrollTop || 0;
          var top = row.getBoundingClientRect().top + y0;
          var nav = document.querySelector(".top-nav");
          var navH = nav ? nav.getBoundingClientRect().bottom : 0;
          var off = nav && getComputedStyle(nav).position === "fixed" ? nav.offsetHeight + 8 : 12;
          var target = Math.max(0, top - off);
          // 7 dic 2026 («me baja la barra de búsqueda»): la barra se queda arriba, visible bajo el encabezado; se sube solo
          // hasta ahí y los resultados quedan justo debajo (antes la barra terminaba encima del logo).
          var sb = $searchInput && $searchInput.getBoundingClientRect();
          if (sb && sb.height) target = Math.min(target, Math.max(0, sb.top + y0 - Math.max(navH, 0) - 12));
          window.scrollTo(0, target);
          if (typeof IS_TV !== "undefined" && IS_TV) { var c = row.querySelector(".card, [tabindex]"); if (c && c.focus) { try { c.focus({ preventScroll: true }); } catch (e) { c.focus(); } } }
        }
        if (typeof showToast === "function" && n) showToast(n === 1 ? L("1 resultado para «" + q + "»", "1 result for “" + q + "”") : L(n + " resultados para «" + q + "»", n + " results for “" + q + "”"));
      } catch (e) { }
    }
    function performSearch(q) {
      q = bkText(q, 100);
      if (!q) return;
      var myId = ++searchRequestId;
      catalogRequestId++;
      isSearching = true;
      try {
        var url = new URL(location.href);
        url.searchParams.set("q", q);
        url.searchParams.delete("id");
        url.searchParams.delete("type");
        history.replaceState(null, "", url.toString());
      } catch (e) { }
      clearInterval(heroInterval);
      $genreContainer.innerHTML = "";
      $loadMoreContainer.innerHTML = "";
      $rowsContainer.innerHTML = skeletonRows(2);
      fetchTMDB("/search/multi", "&include_adult=false&query=" + encodeURIComponent(q))
        .then(function (d) {
          if (myId !== searchRequestId) return;
          // Si lo buscado es una persona conocida («brad pitt», «leonardo di caprio»): sus películas y series, no documentales sobre ella
          var top = (d.results || [])[0];
          if (top && top.media_type === "person" && (top.popularity || 0) >= 5 && typeof openPersonCredits === "function" && !kidsContext()) {
            var a = String(top.name || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, ""),
              b = q.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
            if (a === b || (typeof SEARCH_INTENT !== "undefined" && a.length > 6 && SEARCH_INTENT.dist(a, b, 2) <= 2)) { openPersonCredits(top.id, top.name); return; }
          }
          var m = (d.results || [])
            .filter(function (i) {
              return i.media_type === "movie" || i.media_type === "tv";
            })
            .map(function (i) {
              var date = i.release_date || i.first_air_date;
              return {
                id: i.id,
                title: i.title || i.name,
                bg: i.backdrop_path || i.poster_path,
                type: i.media_type,
                desc: i.overview,
                rating: i.vote_average,
                year: date ? date.split("-")[0] : "",
                isUpcoming: isUpcoming(date, i.status, i.media_type),
                status: i.status,
                original_language: i.original_language,
                genre_ids: i.genre_ids || [],
                adult: !!i.adult,
              };
            });
          var showSearchResults = function (list) {
            if (myId !== searchRequestId) return;
            if (list.length > 0) {
              $rowsContainer.innerHTML = "";
              setHero(list[0]);
              var dym = window.tcDidYouMean; window.tcDidYouMean = "";
              renderRow(dym ? L("Quizá quisiste decir «" + dym + "»", "Did you mean “" + dym + "”?") : 'Resultados para "' + q + '"', list);
              startHeroCarousel(list);
              revealSearchResults(q, list.length);
            } else setSearchEmptyState(q);
          };
          var finish = function (list) {
            // En la sección Niños (o en un perfil infantil) solo se muestra contenido apto: se verifica la clasificación de TMDB.
            if (kidsContext()) kidsFilterSearch(list).then(showSearchResults).catch(function () { showSearchResults([]); });
            else showSearchResults(list);
          };
          // Sin ninguna película ni serie: plan B (relleno, personajes, «título + actor», palabra clave) en js/features/search-smart.js
          window.tcDidYouMean = "";
          if (!m.length && typeof searchSmartFallback === "function") searchSmartFallback(q).then(finish).catch(function () { finish([]); });
          else finish(m);
        })
        .catch(function () {
          if (myId !== searchRequestId) return;
          setSearchErrorState();
        });
    }
    $searchInput.addEventListener("change", function (e) {
      var q = e.target.value.trim();
      var sp = document.getElementById("search-suggest");
      if (q.length && IS_TV && sp && sp.classList.contains("open")) return;   // TV: se está bajando a las sugerencias; la búsqueda completa va con la tecla Buscar/Enter del teclado
      if (q.length === 0) {
        isSearching = false;
        try {
          var url = new URL(location.href);
          url.searchParams.delete("q");
          history.replaceState(null, "", url.toString());
        } catch (err) { }
        switchView(currentView, false);
        return;
      }
      performSearch(q);
    });
    $searchInput.addEventListener("keydown", function (e) {
      if (e.key === "Enter") {
        e.preventDefault();
        var q = $searchInput.value.trim();
        if (q.length) {
          clearTimeout(searchDebounceTimer);
          performSearch(q);
        }
      }
    });
    $searchInput.addEventListener("search", function () {
      if (!$searchInput.value.trim()) {
        isSearching = false;
        try {
          var url = new URL(location.href);
          url.searchParams.delete("q");
          history.replaceState(null, "", url.toString());
        } catch (err) { }
        switchView(currentView, false);
      }
    });
