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
      // QA-22: sin window.scrollTo (regla del dueño: al buscar no se mueve nada)
      $heroYear.textContent = L("Sin resultados", "No results");
      $heroMeta.innerHTML = "";
      $heroDesc.textContent = L("No encontramos películas, series o anime con ese nombre. Prueba con otro título o revisa la escritura.",
        "We couldn't find movies, series or anime with that name. Try another title or check the spelling.");
      $heroActions.style.display = "none";
      $heroPlayBtn.onclick = null;                                             // QA-4: «Ver» ya no abre el título anterior (los botones se ocultan con .empty-search)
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
      $heroTitle.textContent = L("No se pudo completar la búsqueda", "The search could not be completed");
      $heroYear.textContent = L("Comprueba tu conexión", "Check your connection");
      $heroMeta.innerHTML = "";
      $heroDesc.textContent = L("TatoCine no pudo consultar el catálogo en este momento. Inténtalo de nuevo.",
        "TatoCine could not reach the catalog right now. Please try again.");
      $heroActions.style.display = "none";
      $heroPlayBtn.onclick = null;
      $rowsContainer.innerHTML = "";
      $loadMoreContainer.innerHTML = "";
    }
    /** Hotfix 7 dic 2026 («le doy buscar y se queda en el menú principal»): la búsqueda respondía tan rápido que los resultados
     *  aparecían debajo de la portada sin que la pantalla se moviera, y parecía que no pasaba nada. Ahora se baja a la fila de
     *  resultados, en TV se enfoca la primera tarjeta y un aviso corto dice cuántos se encontraron. */
    /* 8 dic 2026 (pedido del dueño: «la barra no queda en el header, baja a Resultados para…; que quede siempre en medio
     * del header y de los resultados»). Mientras hay una búsqueda, la barra se FIJA justo bajo el encabezado al bajar
     * (un espacio reservado evita saltos) y la pantalla se coloca con «Resultados para…» justo debajo de ella.
     * Al borrar la búsqueda o cambiar de sección vuelve a su lugar. En la TV no se fija (se navega con el control). */
    var sbPin = { on: false, active: false, spacer: null, raf: 0 };
    // Solo computadoras (ratón/trackpad y pantalla ancha): en el iPhone y móviles se deja exactamente como estaba (pedido del dueño)
    // Computadora: ratón/trackpad. La app de Mac (Mac Catalyst) se anuncia como iPad (puntero «coarse»), por eso también se
    // reconoce por «Macintosh» sin pantalla táctil (8 dic 2026: en la app de Mac los resultados seguían quedando abajo). iPhone/iPad: no.
    function sbDesktop() {
      try {
        if (window.innerWidth < 560) return false;
        if (window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches) return true;
        return /Macintosh/.test(navigator.userAgent) && !(navigator.maxTouchPoints > 1);
      } catch (e) { return false; }
    }
    function sbWrap() { return $searchInput ? ($searchInput.closest ? $searchInput.closest(".search-wrap") : null) : null; }
    function sbNavBottom() { var nav = document.querySelector(".top-nav"); if (!nav) return 0; var r = nav.getBoundingClientRect(); return getComputedStyle(nav).position === "fixed" && r.bottom > 0 ? r.bottom : 0; }
    function sbUnpin() {
      var w = sbWrap(); if (!sbPin.on || !w) return;
      sbPin.on = false; w.classList.remove("tc-sb-pinned"); w.style.left = w.style.width = w.style.top = "";
      if (sbPin.spacer && sbPin.spacer.parentNode) sbPin.spacer.parentNode.removeChild(sbPin.spacer); sbPin.spacer = null;
    }
    function sbUpdate() {
      sbPin.raf = 0;
      var w = sbWrap(); if (!w) return;
      if (!sbPin.active || !sbDesktop() || (typeof IS_TV !== "undefined" && IS_TV) || !$searchInput.value.trim()) { sbUnpin(); return; }
      var navB = sbNavBottom(), gap = 8;
      var ref = sbPin.on && sbPin.spacer ? sbPin.spacer : w, r = ref.getBoundingClientRect();
      if (r.top < navB + gap) {
        if (!sbPin.on) {
          var sp = document.createElement("div"); sp.className = "tc-sb-spacer"; sp.setAttribute("aria-hidden", "true");
          var cs = getComputedStyle(w); sp.style.height = w.offsetHeight + "px"; sp.style.marginTop = cs.marginTop; sp.style.marginBottom = cs.marginBottom;
          w.parentNode.insertBefore(sp, w); sbPin.spacer = sp; sbPin.on = true; w.classList.add("tc-sb-pinned"); r = sp.getBoundingClientRect();
        }
        w.style.top = Math.round(navB + gap) + "px"; w.style.left = Math.round(r.left) + "px"; w.style.width = Math.round(r.width) + "px";
      } else sbUnpin();
    }
    function sbSchedule() { if (!sbPin.raf) sbPin.raf = (window.requestAnimationFrame || setTimeout)(sbUpdate); }
    window.addEventListener("scroll", sbSchedule, { passive: true });
    window.addEventListener("resize", sbSchedule);
    function tcSearchMode(on) {
      var nav = document.querySelector(".top-nav");
      if (on && nav) document.documentElement.style.setProperty("--tc-nav-b", Math.round(Math.max(0, nav.getBoundingClientRect().bottom)) + "px");
      document.body.classList.toggle("tc-searching", !!on);
      if (!on) { sbPin.active = false; sbUnpin(); }
    }
    window.tcSearchMode = tcSearchMode;
    /** Buscador vacío: vuelve la portada normal (sin mover la pantalla: switchView con r=false no desplaza). */
    function clearSearchView() {
      // Solo si de verdad hay una búsqueda en pantalla (input + change + search llegan juntos: se repinta una sola vez)
      if (!isSearching && !$heroSection.classList.contains("empty-search") && !/[?&]q=/.test(location.search)) return;
      isSearching = false;
      try {
        var url = new URL(location.href);
        url.searchParams.delete("q");
        history.replaceState(null, "", url.toString());
      } catch (err) { }
      switchView(currentView, false);
    }
    // QA-23: borrar la búsqueda con Retroceso (sin Esc ni la X) también vuelve a la portada; antes quedaban los resultados viejos
    if ($searchInput) $searchInput.addEventListener("input", function () {
      if ($searchInput.value.trim()) return;
      tcSearchMode(false);
      clearSearchView();
    });
    // switchView se carga después (views.js): se decora cuando ya están todos los scripts
    document.addEventListener("DOMContentLoaded", function () {
      if (typeof decorate === "function" && typeof window.switchView === "function") decorate("switchView", function (original) { return function () { tcSearchMode(false); return original.apply(this, arguments); }; });
    });
    function revealSearchResults(q, n) {
      try {
        var row = $rowsContainer.querySelector(".row");
        var tvMode = typeof IS_TV !== "undefined" && IS_TV;
        // 11 dic 2026 (pedido del dueño, explícito: «la barra se queda en el header hasta arriba, que no baje nada»): mientras hay
        // una búsqueda la portada se reduce a la barra, justo bajo el encabezado, y los resultados quedan debajo SIN mover la
        // pantalla. Al borrar la búsqueda o cambiar de sección vuelve la portada. En TV sigue igual (se navega con el control).
        // 11 dic 2026 (pedido EXPLÍCITO del dueño): al buscar NO se mueve nada — la portada (con la barra de búsqueda) se queda
        // arriba tal cual, la pantalla no baja a los resultados y no se oculta nada. Los resultados quedan debajo de la portada.
        if (row && !tvMode) {
          tcSearchMode(false);
        } else if (false && row && !tvMode && sbDesktop()) {
          // Barra fija bajo el encabezado y «Resultados para…» justo debajo de ella
          sbPin.active = true;
          var w0 = sbWrap(), y1 = window.pageYOffset || document.documentElement.scrollTop || 0;
          var navB1 = sbNavBottom(), wh = w0 ? w0.offsetHeight : 44;
          var head = row.querySelector("h2, h3, .row-header, .row-title") || row;
          var want = Math.max(0, head.getBoundingClientRect().top + y1 - (navB1 + 8 + wh + 14));
          window.scrollTo(0, want);
          sbSchedule();
          // Las filas de abajo aún cargan: la página todavía no es tan alta y el navegador corta el desplazamiento.
          // Se reintenta mientras crece (solo si la persona no ha movido la pantalla).
          var last = window.pageYOffset || 0;
          [120, 300, 600, 1000, 1500].forEach(function (ms) {
            setTimeout(function () {
              var y = window.pageYOffset || 0;
              if (Math.abs(y - last) > 3 || y >= want - 2 || !sbPin.active) return;
              window.scrollTo(0, want); last = window.pageYOffset || 0; sbSchedule();
            }, ms);
          });
        } else if (row) {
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
        clearSearchView();
        return;
      }
      performSearch(q);
    });
    $searchInput.addEventListener("keydown", function (e) {
      // 11 dic 2026 (pedido del dueño): Tab = buscar, como antes. En Chrome el Tab se metía en la lista de sugerencias y la
      // dejaba abierta encima de todo (parecía que no buscaba y había que elegir una opción). Ahora se cierra la lista y se
      // busca todo; el foco sigue su camino normal. En la TV no aplica (ahí se baja a las sugerencias con el control).
      if (e.key === "Tab" && !e.shiftKey && !(typeof IS_TV !== "undefined" && IS_TV)) {
        var qt = $searchInput.value.trim();
        if (typeof hideSuggestions === "function") hideSuggestions();
        if (qt.length) { clearTimeout(searchDebounceTimer); performSearch(qt); }
        return;
      }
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
      if (!$searchInput.value.trim()) clearSearchView();
    });
