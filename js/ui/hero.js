/**
 * TatoCine · js/ui/hero.js
 * Portada (hero): metadatos, clasificación por edad, carrusel y descripción.
 * Script clásico (sin módulos): comparte el ámbito global con el resto de js/ para que los
 * manejadores inline y las funciones de otras capas sigan funcionando. Orden de carga: ver index.html.
 */
    // HERO: metadatos y tráiler asociados siempre al título que realmente está visible.
    function heroCategory(m) {
      if (m.category) return m.category;
      if (currentView === "anime") return "Anime";
      if (currentView === "kids")
        return m.type === "movie" ? "Película infantil" : "Serie infantil";
      if (m.type === "movie") return "Película";
      if (
        m.type === "tv" &&
        m.original_language === "ja" &&
        (m.genre_ids || []).includes(16)
      )
        return "Anime";
      return "Serie";
    }
    function normalizeAgeRating(cert) {
      if (!cert) return "";

      var c = String(cert).trim().toUpperCase();

      var ratings = {
        G: "Todo público",
        "TV-G": "Todo público",
        "TV-Y": "Todo público",
        ALL: "Todo público",
        PG: "+7",
        "TV-PG": "+7",
        "TV-Y7": "+7",
        "TV-Y7-FV": "+7",
        "PG-13": "+13",
        "TV-14": "+14",
        12: "+12",
        "12A": "+12",
        13: "+13",
        15: "+15",
        16: "+16",
        R: "+18",
        "NC-17": "+18",
        "TV-MA": "+18",
        18: "+18",
        "18A": "+18",
      };

      if (ratings[c]) return ratings[c];

      if (/^\d{1,2}$/.test(c)) return "+" + c;

      return c;
    }

    function extractCertification(data, type) {
      // Ignorar registros sin una clasificación utilizable.
      function isUsableCertification(value) {
        var cert = String(value || "").trim();
        if (!cert) return false;
        return !/^(NR|N\/A|NA|NOT RATED|UNRATED|NOT RATED YET|-)$/i.test(
          cert,
        );
      }

      if (type === "movie") {
        var groups =
          data.release_dates && data.release_dates.results
            ? data.release_dates.results
            : [];

        function certificationsFromGroup(group) {
          return (group.release_dates || [])
            .map(function (item) {
              return item.certification;
            })
            .filter(isUsableCertification);
        }

        // Prioridad: Guatemala, Estados Unidos y después cualquier país
        // que realmente tenga una certificación. No basta con que exista
        // un registro de Guatemala si su campo certification está vacío.
        var preferredCountries = ["GT", "US"];
        for (var i = 0; i < preferredCountries.length; i++) {
          var preferredGroup = groups.find(function (group) {
            return group.iso_3166_1 === preferredCountries[i];
          });
          if (preferredGroup) {
            var preferredCertifications =
              certificationsFromGroup(preferredGroup);
            if (preferredCertifications.length) {
              return normalizeAgeRating(preferredCertifications[0]);
            }
          }
        }

        for (var j = 0; j < groups.length; j++) {
          var otherCertifications = certificationsFromGroup(groups[j]);
          if (otherCertifications.length) {
            return normalizeAgeRating(otherCertifications[0]);
          }
        }
      } else {
        var ratings =
          data.content_ratings && data.content_ratings.results
            ? data.content_ratings.results
            : [];

        function isUsableTvRating(item) {
          return item && isUsableCertification(item.rating);
        }

        // La misma prioridad se aplica a las clasificaciones de series.
        var preferredTvCountries = ["GT", "US"];
        for (var k = 0; k < preferredTvCountries.length; k++) {
          var preferredTv = ratings.find(function (item) {
            return (
              item.iso_3166_1 === preferredTvCountries[k] &&
              isUsableTvRating(item)
            );
          });
          if (preferredTv) {
            return normalizeAgeRating(preferredTv.rating);
          }
        }

        var anyTvRating = ratings.find(isUsableTvRating);
        if (anyTvRating) {
          return normalizeAgeRating(anyTvRating.rating);
        }
      }

      return "";
    }

    function formatHeroRuntime(data, type) {
      var minutes = 0;

      if (type === "movie") {
        minutes = Number(data.runtime) || 0;
      } else if (data.episode_run_time && data.episode_run_time.length) {
        minutes = Number(data.episode_run_time[0]) || 0;
      }

      if (!minutes) return "";

      if (minutes >= 60) {
        var hours = Math.floor(minutes / 60);
        var remaining = minutes % 60;

        return (
          hours +
          " h" +
          (remaining ? " " + remaining + " min" : " min") +
          (type === "tv" ? "/episodio" : "")
        );
      }

      return minutes + " min" + (type === "tv" ? "/episodio" : "");
    }

    function renderHeroMeta(m, details) {
      var rating = (details && details.vote_average) || m.rating || 0;

      var runtime = details ? formatHeroRuntime(details, m.type) : "";

      var age = details ? extractCertification(details, m.type) : m.age || "";

      var category = heroCategory(m);

      var pieces = [];

      if (rating > 0) {
        pieces.push(
          '<span class="hero-meta-item rating">' +
          icons.star +
          Number(rating).toFixed(1) +
          "</span>",
        );
      }

      if (runtime) {
        pieces.push('<span class="hero-meta-item">' + runtime + "</span>");
      }

      if (age) {
        pieces.push(
          '<span class="hero-meta-item">' + escapeHTML(age) + "</span>",
        );
      }

      if (category) {
        pieces.push(
          '<span class="hero-meta-item">' + escapeHTML(category) + "</span>",
        );
      }

      $heroMeta.innerHTML = pieces.join("");
      renderHeroTags(m, details);
    }
    /** 5.43 · Sobre el título: «En tendencia» (portada de Inicio = Top de la semana) y hasta 2 géneros en píldoras de vidrio (nombres de TMDB en el idioma de la app). */
    function renderHeroTags(m, details) {
      var box = document.getElementById("hero-tags");
      if (!box) {
        box = document.createElement("div"); box.id = "hero-tags"; box.className = "hero-tags";
        $heroTitle.parentNode.insertBefore(box, $heroTitle);
      }
      var tags = [];
      if (typeof currentView !== "undefined" && currentView === "home" && !m.isUpcoming) tags.push('<span class="hero-tag hero-tag-hot"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/></svg>' + L("Tendencia", "Trending") + "</span>");
      var gs = (details && details.genres) || [];
      // 8 dic 2026: TMDB deja sin traducir los géneros de SERIES («Action & Adventure», «Sci-Fi & Fantasy»…): salía «Action» junto a «Misterio»
      var TV_G = { 10759: ["Acción", "Action"], 10762: ["Infantil", "Kids"], 10763: ["Noticias", "News"], 10764: ["Reality", "Reality"], 10765: ["Ciencia ficción", "Sci-Fi"],
        10766: ["Telenovela", "Soap"], 10767: ["Entrevistas", "Talk"], 10768: ["Bélica", "War"] };
      gs.slice(0, 2).forEach(function (g) {
        if (!g || !g.name) return;
        var nm = TV_G[g.id] ? L(TV_G[g.id][0], TV_G[g.id][1]) : String(g.name).replace(/ & .*$/, "");
        tags.push('<span class="hero-tag">' + escapeHTML(nm) + "</span>");
      });
      box.innerHTML = tags.join("");
      box.hidden = !tags.length;
    }

    function truncateHeroDesc(text) {
      var t = String(text || "").replace(/\s+/g, " ").trim();
      if (!t) return "Sin descripción disponible.";
      if (t.length <= 150) return t;
      return t.slice(0, 150).replace(/[\s.,;:!?¡¿-]+$/, "") + "...";
    }
    /** Precarga la imagen (y los tráilers) del SIGUIENTE título para que el cambio sea instantáneo. */
    function heroWarmNext(m) {
      // Solo si este título lleva ≥ 4 s a la vista y la portada se está viendo: si el usuario se va antes, no se pidió nada de más.
      setTimeout(function () {
        if (currentHeroMedia !== m || document.hidden || heroBlocked()) return;
        heroWarmNextNow(m);
      }, 4000);
    }
    function heroWarmNextNow(m) {
      try {
        var list = heroMoviesList || [], i = list.findIndex(function (x) { return x && x.id === m.id && x.type === m.type; });
        var nx = i > -1 && list.length > 1 ? list[i + 1] : null;                 // sin vuelta: en el último título no se precarga nada
        if (!nx) return;
        var nxp = typeof tcPosterOf === "function" ? tcPosterOf(nx.type, nx.id, nx) : "";
        if (nxp) { var imgp = new Image(); imgp.decoding = "async"; imgp.src = tcPosterURL(nxp, "hero"); }
        else if (nx.bg) { var img = new Image(); img.decoding = "async"; img.src = nx.bg.startsWith("http") ? nx.bg : IMG_BG.replace("/t/p/original", "/t/p/w1280") + nx.bg; }   // precarga liviana (el original se baja al mostrarla)
        if (typeof htTrailerKeys === "function") htTrailerKeys(nx);
        fetchTMDB((nx.type === "tv" ? "/tv/" : "/movie/") + nx.id, nx.type === "tv" ? "&append_to_response=content_ratings" : "&append_to_response=release_dates").catch(function () { });
      } catch (e) { }
    }
    /** Muestra el texto de la portada (estaba oculto con visibility para que el diseño no «salte» mientras llegan título, descripción y etiquetas). */
    function heroReady() { document.body.classList.add("hero-ready"); }
    function setHero(m) {
      if (!m) return;
      if (m.isUpcoming && heroMoviesList.length && heroMoviesList.indexOf(m) < 0 && !heroMoviesList[0].isUpcoming) m = heroMoviesList[0];   // sin «Próximamente» en la portada

      var request = ++heroRequestId, heroPainted = false, heroDetails = null;   // si los detalles llegan ANTES del cambio de texto (caché), se guardan y se pintan con él
      // 5.42: el texto de la portada vuelve a entrar con suavidad en cada título (no solo el primero). Reinicia la animación CSS quitando la
      // clase y forzando un reflujo: funciona igual en Chromium 2017+, Safari, Firefox, Tizen, webOS y Fire TV (en TV/modo ligero no hay animación).
      try { var hc = document.getElementById("hero-content"); if (hc) { hc.classList.remove("tc-swap"); void hc.offsetWidth; hc.classList.add("tc-swap"); } } catch (e) { }
      heroShownAt = Date.now();
      heroPlan(HERO_DWELL);          // cada título dura 12 s; si tiene tráiler, hero-trailer.js lo amplía a 20 s
      setHeroLoading(false);

      currentHeroMedia = m;
      heroWarmNext(m);
      updateHeroSaveButton(m);
      updateHeroDots(m);

      $heroSection.classList.remove("empty-search");
      $heroActions.style.display = "";

      $heroVideoWrap.classList.remove("active");
      // 1 dic 2026: el reproductor del tráiler se REUTILIZA entre títulos (hero-trailer.js: crear uno por título trababa la TV ~3 s cada 31 s);
      // aquí solo se oculta. Si no hay reproductor guardado, se limpia como antes.
      if (typeof htFrame === "undefined" || !htFrame || !htFrame.isConnected) { $heroVideoWrap.innerHTML = ""; $heroVideoWrap.dataset.key = ""; }

      $heroContent.classList.add("fading");

      setTimeout(function () {
        if (request !== heroRequestId) return;

        // 7 dic 2026: la portada grande usa SIEMPRE el póster oficial del título (el mismo de su tarjeta).
        // Celular vertical: el póster llena la portada. Pantallas anchas: póster nítido a la derecha sobre el mismo póster difuminado.
        var hp = typeof tcPosterOf === "function" ? tcPosterOf(m.type, m.id, m) : "";
        heroSetPoster(hp, request);
        if (hp) {
          heroSwapBg(heroPosterWide() && document.documentElement.classList.contains("tc-tv") ? tcPosterURL(hp, "card").replace(/\/t\/p\/w\d+\//, "/t/p/w185/") : tcPosterURL(hp, "hero"), request);   // TV: póster pequeño (memoria); web: nítido
        } else if (m.bg) {
          var u = m.bg.startsWith("http") ? m.bg : IMG_BG + m.bg;
          // 5.42 · Portada HD progresiva: con el original (hasta 1,5 MB) se muestra primero la de 1280 px (30–80 KB, al instante) y, al terminar
          // de bajar el original, se cambia con el mismo fundido. Misma calidad final, la portada aparece mucho antes.
          if (/\/t\/p\/original\//.test(u)) {
            heroSwapBg(u.replace("/t/p/original/", "/t/p/w1280/"), request);
            var hd = new Image(); hd.decoding = "async";
            hd.onload = function () { if (request === heroRequestId) heroSwapBg(u, request); };
            hd.src = u;
          } else heroSwapBg(u, request);        // fundido cruzado entre dos capas: sin parpadeo ni salto
        } else {
          heroBgClear();
        }

        $heroTitle.textContent = m.title || "Sin título";
        // 11 dic 2026 (pedido del dueño): títulos largos («La Ley y el Orden: Unidad de Víctimas Especiales») agrandaban la portada
        // más allá de la pantalla. Ahora el texto usa más ancho hacia la derecha y una letra algo menor, así la portada queda a su alto.
        (function (n) { var h = $heroTitle.closest(".hero"); if (!h) return; h.classList.toggle("hero-tl-l", n > 24 && n <= 38); h.classList.toggle("hero-tl-xl", n > 38); })(String(m.title || "").length);

        $heroYear.textContent = m.year || "Año no disponible";

        $heroDesc.textContent = truncateHeroDesc(m.desc);

        renderHeroMeta(m, heroDetails);
        heroPainted = true;
        if (heroDetails) heroReady();                       // texto y etiquetas ya completos: se muestra todo de una vez (sin saltos)

        if (m.isUpcoming) {
          $heroPlayBtn.disabled = true;
          $heroPlayBtn.classList.add("upcoming");
          $heroPlayBtn.innerHTML = "PRÓXIMAMENTE";
          $heroPlayBtn.style.cursor = "default";
          $heroPlayBtn.onclick = null;
        } else {
          $heroPlayBtn.disabled = false;
          $heroPlayBtn.classList.remove("upcoming");
          $heroPlayBtn.style.cursor = "pointer";

          var rp = typeof resumeInfoFor === "function" ? resumeInfoFor(m.id, m.type) : null;           // título a medias: el botón principal dice «Reanudar · N %» y abre ese episodio
          $heroPlayBtn.innerHTML =
            '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">' +
            '<path d="M8 5v14l11-7z"/>' +
            "</svg>" + (rp ? L("Reanudar", "Resume") + " · " + rp.pct + " %" : L("Ver", "Watch"));

          $heroPlayBtn.onclick = function () {
            openPlayer(m.id, m.type, m.title, rp && rp.season ? rp.season : null, rp && rp.episode ? rp.episode : null, m.bg);
          };
        }

        $heroContent.classList.remove("fading");
      }, 180);

      // Consultar únicamente los metadatos necesarios.
      // No solicita vídeos ni tráileres de YouTube.

      var endpoint = m.type === "tv" ? "/tv/" + m.id : "/movie/" + m.id;

      var append =
        m.type === "tv"
          ? "&append_to_response=content_ratings"
          : "&append_to_response=release_dates";

      fetchTMDB(endpoint, append)
        .then(function (data) {
          if (
            request !== heroRequestId ||
            !currentHeroMedia ||
            currentHeroMedia.id !== m.id ||
            currentHeroMedia.type !== m.type
          )
            return;

          heroDetails = data;
          if (heroPainted) { renderHeroMeta(m, data); heroReady(); }
        })
        .catch(function () {
          if (request === heroRequestId) { renderHeroMeta(m, null); if (heroPainted) heroReady(); }
        });
    }
    /** Indicadores del carrusel (uno por título del Top 10); tocar uno salta a ese título. */
    function renderHeroDots() {
      var box = $("hero-dots");
      if (!box) {
        box = document.createElement("div");
        box.id = "hero-dots";
        box.className = "hero-dots";
        box.setAttribute("role", "group");
        box.addEventListener("click", function (e) {
          var b = e.target.closest("[data-i]");
          if (!b) return;
          currentHeroIndex = Number(b.getAttribute("data-i"));
          setHero(heroMoviesList[currentHeroIndex]);
        });
        $heroSection.appendChild(box);
      }
      box.hidden = heroMoviesList.length < 2;
      var ar = $("hero-arrows");
      if (!ar) {
        ar = document.createElement("div"); ar.id = "hero-arrows"; ar.className = "hero-arrows";
        ar.innerHTML = '<button type="button" class="hero-arrow" data-d="-1" aria-label="' + L("Anterior", "Previous") + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg></button>' +
          '<button type="button" class="hero-arrow" data-d="1" aria-label="' + L("Siguiente", "Next") + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg></button>';
        ar.addEventListener("click", function (e) {
          var b = e.target.closest("[data-d]"); if (!b || heroMoviesList.length < 2) return;
          var n = heroMoviesList.length;
          currentHeroIndex = (currentHeroIndex + Number(b.getAttribute("data-d")) + n) % n;
          setHero(heroMoviesList[currentHeroIndex]);
        });
        $heroSection.appendChild(ar);
      }
      ar.hidden = heroMoviesList.length < 2;
      box.innerHTML = heroMoviesList.map(function (x, i) {
        return '<button type="button" class="hero-dot' + (i === currentHeroIndex ? " active" : "") + (i === currentHeroIndex ? "" : '" tabindex="-1') + '" data-i="' + i + '" aria-label="' + (i + 1) + '"></button>';
      }).join("");
    }
    function updateHeroDots(m) {
      var i = heroMoviesList.indexOf(m);
      if (i < 0) return;
      currentHeroIndex = i;
      document.querySelectorAll("#hero-dots .hero-dot").forEach(function (b, n) { b.classList.toggle("active", n === i); if (n === i) b.removeAttribute("tabindex"); else b.setAttribute("tabindex", "-1"); });   // Tab: una sola parada en los puntos
    }
    // Fundido cruzado de la portada: dos capas de fondo; la nueva (siempre encima) aparece sobre la actual ya cargada.
    var heroBgLayers = null, heroBgFront = 0;
    function heroBgInit() {
      if (heroBgLayers) return;
      var b2 = $heroBg.cloneNode(false);
      b2.id = "hero-bg2";
      b2.setAttribute("aria-hidden", "true");
      b2.style.opacity = "0";
      $heroBg.parentNode.insertBefore(b2, $heroBg.nextSibling);
      heroBgLayers = [$heroBg, b2];
    }
    var heroBgHideT = 0;
    function heroSwapBg(url, request) {
      heroBgInit();
      var front = heroBgLayers[heroBgFront], back = heroBgLayers[1 - heroBgFront], img = new Image();
      img.onload = img.onerror = function () {
        if (request !== heroRequestId) return;
        back.style.zIndex = "2"; front.style.zIndex = "1";
        back.style.backgroundImage = "url('" + url + "')";
        back.style.opacity = "1";                       // la capa nueva se funde por encima (transición en CSS)
        heroBgFront = 1 - heroBgFront;
        // 5.42b · Arreglo: con la portada HD progresiva hay DOS cambios seguidos (1280 → original). La orden pendiente del primer cambio
        // escondía la capa que el segundo acababa de poner al frente y la portada desaparecía a los ~0,4 s. Ahora cada cambio cancela la
        // orden anterior y nunca se esconde la capa que está al frente.
        clearTimeout(heroBgHideT);
        heroBgHideT = setTimeout(function () {          // la anterior ya está tapada: se vacía sin animación
          var cur = heroBgLayers[heroBgFront];
          heroBgLayers.forEach(function (l) { if (l !== cur) { l.style.transition = "none"; l.style.opacity = "0"; void l.offsetWidth; l.style.transition = ""; } });
        }, 1000);
      };
      img.src = url;
    }
    function heroPosterWide() { try { return window.matchMedia("(min-width: 761px), (orientation: landscape)").matches; } catch (e) { return true; } }
    var heroPosterEl = null;
    function heroSetPoster(path, request) {
      $heroSection.classList.toggle("hero-has-poster", !!path);
      if (!heroPosterEl) {
        heroPosterEl = document.createElement("div"); heroPosterEl.className = "hero-poster"; heroPosterEl.setAttribute("aria-hidden", "true");
        heroPosterEl.innerHTML = "<img alt=\"\" loading=\"eager\" decoding=\"async\">";   // portada: imagen principal, se pide ya
        $heroBg.parentNode.insertBefore(heroPosterEl, $heroBg.nextSibling && $heroBg.nextSibling.id === "hero-bg2" ? $heroBg.nextSibling.nextSibling : $heroBg.nextSibling);
      }
      var img = heroPosterEl.firstChild;
      if (!path || !heroPosterWide()) { heroPosterEl.classList.remove("on"); return; }
      var url = tcPosterURL(path, "hero");
      if (img.getAttribute("src") === url) { heroPosterEl.classList.add("on"); return; }
      heroPosterEl.classList.remove("on");
      var pre = new Image(); pre.decoding = "async";
      pre.onload = function () { if (request !== heroRequestId) return; img.src = url; heroPosterEl.classList.add("on"); };
      pre.src = url;
    }
    function heroBgClear() {
      heroBgInit();
      heroBgLayers.forEach(function (l) { l.style.backgroundImage = "none"; });
    }
    function heroPreloadNext() {
      if (heroMoviesList.length < 2 || heroBlocked()) return;                       // sin precargar si la portada no se está viendo
      var n = heroMoviesList[(currentHeroIndex + 1) % heroMoviesList.length];        // tras el último toca el primero
      var np = n && typeof tcPosterOf === "function" ? tcPosterOf(n.type, n.id, n) : "";
      if (np) { var i0 = new Image(); i0.src = tcPosterURL(np, "hero"); }
      else if (n && n.bg) { var i = new Image(); i.src = n.bg.startsWith("http") ? n.bg : IMG_BG.replace("/t/p/original", "/t/p/w1280") + n.bg; }   // la imagen ya está lista al llegar su turno
    }
    // Rotación de la portada: UN temporizador por título (no un intervalo global), así cada título dura lo mismo aunque
    // se salte con los puntos, se vuelva de otra pestaña o se espere al selector de perfiles: 12 s (sin tráiler) o 1,8 + 20 + 6 s (con tráiler).
    // 13 dic 2026: en la TV cambia cada 30 s (cada cambio descarga y decodifica una imagen grande)
    var HERO_DWELL = (typeof IS_TV !== "undefined" && IS_TV) ? 30000 : 12000, HERO_LAST_DWELL = (typeof IS_TV !== "undefined" && IS_TV) ? 45000 : 25000, heroShownAt = 0, heroCarouselOn = false;   // 12 s por título (pedido del dueño, 2 dic 2026)
    function heroBlocked() {
      var picker = document.getElementById("tc-profile-overlay");
      return document.hidden || isSearching || heroSectionIsEmpty() || (picker && picker.classList.contains("open")) || document.body.style.overflow === "hidden" ||
        document.body.classList.contains("rm") || window.scrollY > $heroSection.offsetHeight;
    }
    function heroPlan(total) {
      clearTimeout(heroInterval);
      if (!heroCarouselOn) return;
      if (currentHeroIndex >= heroMoviesList.length - 1) total = Math.max(total, HERO_LAST_DWELL);   // 7 dic: el último espera 25 s y luego vuelve al primero
      heroInterval = setTimeout(heroTick, Math.max(400, total - (Date.now() - heroShownAt)));
    }
    function heroTick() {
      if (heroBlocked()) { heroInterval = setTimeout(heroTick, 1000); return; }       // sin rotar (ni descargar) si no se está viendo
      currentHeroIndex = currentHeroIndex >= heroMoviesList.length - 1 ? 0 : currentHeroIndex + 1;   // tras el último, de nuevo el primero
      setHero(heroMoviesList[currentHeroIndex]);
      setTimeout(heroPreloadNext, 1500);
    }
    function startHeroCarousel(m) {
      // 2 dic 2026 (pedido del dueño): en la portada solo lo que YA se puede ver; los «Próximamente» (aún sin estreno) no salen.
      // Si una búsqueda solo trae estrenos futuros, se muestran igual (si no, la portada quedaría vacía).
      var ready = (m || []).filter(function (x) { return x && !x.isUpcoming; });
      heroMoviesList = (ready.length ? ready : (m || [])).slice(0, 10);          // Top 10 de la semana
      currentHeroIndex = 0;
      clearTimeout(heroInterval);
      renderHeroDots();
      heroCarouselOn = heroMoviesList.length >= 2;
      heroShownAt = Date.now();
      heroPlan(HERO_DWELL);
      heroPreloadNext();
    }
    function heroSectionIsEmpty() {
      return $heroSection.classList.contains("empty-search");
    }
    function prefetchDetails(id, type) {
      var key = type + "_" + id;
      if (cachedDetails[key]) return;
      var endpoint = type === "tv" ? "/tv/" + id : "/movie/" + id;
      fetchTMDB(
        endpoint,
        "&append_to_response=credits,videos,similar,recommendations",
      )
        .then(function (d) {
          cachedDetails[key] = d;
        })
        .catch(function () { });
    }
    function openHeroDetails() {
      var media = currentHeroMedia;
      if (!media) {
        showToast("No hay un título destacado disponible");
        return;
      }

      var mediaId = Number(media.id);
      var mediaType = media.type || media.media_type;

      if (!Number.isSafeInteger(mediaId) || mediaId <= 0 ||
        (mediaType !== "movie" && mediaType !== "tv")) {
        console.error("TatoCine: datos inválidos del título destacado", media);
        showToast("No se pudieron identificar los detalles de este título");
        return;
      }

      openDetails(mediaId, mediaType);
    }
// Seguro: si la portada no llega (sin red o error de TMDB), a los 3 s se muestra lo que haya (nunca queda oculta).
setTimeout(function () { document.body.classList.add("hero-ready"); }, 3000);
