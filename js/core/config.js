/**
 * TatoCine · js/core/config.js
 * Configuración global: clave de TMDB, bases de imágenes, iconos y servidores de reproducción.
 * Script clásico (sin módulos): comparte el ámbito global con el resto de js/ para que los
 * manejadores inline y las funciones de otras capas sigan funcionando. Orden de carga: ver index.html.
 */
    // La clave se configura en config.js (raíz del proyecto), no en este archivo.
    const TMDB_API_KEY = String((window.TATOCINE_CONFIG && window.TATOCINE_CONFIG.TMDB_API_KEY) || "").trim();
    if (!TMDB_API_KEY && window.console) console.error("TatoCine: falta la clave de TMDB. Edita config.js (TMDB_API_KEY).");
    var IMG_BG = "https://image.tmdb.org/t/p/w1280";
    var IMG_CARD = "https://image.tmdb.org/t/p/w300";
    const IMG_W185 = "https://image.tmdb.org/t/p/w185";

    const icons = {
      lightning:
        '<svg viewBox="0 0 24 24"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/></svg>',
      play: '<svg viewBox="0 0 24 24"><polygon points="5 3 19 12 5 21 5 3"/></svg>',
      server:
        '<svg viewBox="0 0 24 24"><rect x="2" y="2" width="20" height="8" rx="2" ry="2"/><rect x="2" y="14" width="20" height="8" rx="2" ry="2"/><line x1="6" y1="6" x2="6.01" y2="6"/><line x1="6" y1="18" x2="6.01" y2="18"/></svg>',
      disc: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/></svg>',
      film: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4"/></svg>',
      globe: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20"/></svg>',
      star: '<svg viewBox="0 0 24 24"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
    };

    // Preferencias de reproducción. Son independientes del idioma de interfaz.
    var TC_TRAILERS = false;
    var TC_TRAILERS_INFO = true;

    var PLAYBACK_LANGUAGES = ["es", "en", "pt", "de", "pl", "tr", "fr"];

    // Constructores comunes. Cada proveedor conserva su propia ruta y sus propios parámetros.
    function tcEmbedUrl(origin, path, params) {
      var url = new URL(path, origin);
      Object.keys(params || {}).forEach(function (key) {
        var value = params[key];
        if (value !== undefined && value !== null && value !== "") {
          url.searchParams.set(key, String(value));
        }
      });
      return url.toString();
    }

    function tcAddLanguageServer(name, provider, lang, play, url, extra) {
      SERVERS.push(Object.assign({
        name: name,
        label: name,
        provider: provider,
        lang: lang,
        play: play,
        icon: icons.globe,
        url: url
      }, extra || {}));
    }

    function tcAddSourceServer(name, provider, url, extra) {
      SERVERS.push(Object.assign({
        name: name,
        label: name,
        provider: provider,
        lang: null,
        play: "native",
        icon: icons.server,
        url: url
      }, extra || {}));
    }

    // IDs internos OP3, OP5 y VIM se conservan para no romper preferencias ya guardadas.
    // OP3 se muestra como ESP1; OP5 como ESP2; VIM como ESP3.
    // VideoAPI (videoapi.la) se elimina: ya no existe en SERVERS.
    const SERVERS = [
      {
        // MovieMaster (moviemaster.lat): opción 1 de nuevo (17 dic 2026, pedido del dueño). Nombre interno MM1 (no OP1: las migraciones
        // viejas borran OP1). Las demás opciones en español corren un número.
        name: "MM1",
        label: "ESP1",
        provider: "MovieMaster",
        lang: "es",
        play: "audio",
        icon: icons.lightning,
        url: function (id, type, season, episode) {
          return type === "tv"
            ? "https://api.moviemaster.lat/e/tv/" + encodeURIComponent(id) + "/" + encodeURIComponent(season) + "/" + encodeURIComponent(episode) + "?color=000000&autoplay=1"
            : "https://api.moviemaster.lat/e/movie/" + encodeURIComponent(id) + "?color=000000&autoplay=1";
        }
      },
      {
        // VideoApp: reproductor externo por ID TMDB.
        name: "OP3",
        label: "ESP2",
        provider: "VideoApp",
        lang: "es",
        play: "audio",
        icon: icons.disc,
        url: function (id, type, season, episode) {
          return type === "tv"
            ? "https://videoapp.zip/e/tv/" + encodeURIComponent(id) + "/" + encodeURIComponent(season) + "/" + encodeURIComponent(episode)
            : "https://videoapp.zip/e/movie/" + encodeURIComponent(id);
        }
      },
      {
        // FacilitoPlay. Mantiene la advertencia de anuncios para adultos.
        name: "OP5",
        label: "ESP3",
        provider: "FacilitoPlay",
        lang: "es",
        play: "audio",
        icon: icons.globe,
        adultAds: true,
        url: function (id, type, season, episode) {
          return type === "tv"
            ? "https://facilitoplay.com/e/serie/" + encodeURIComponent(id) + "/" + encodeURIComponent(season) + "/" + encodeURIComponent(episode)
            : "https://facilitoplay.com/e/pelicula/" + encodeURIComponent(id);
        }
      },
      {
        // Vimeos: solamente la aplicación de TV, películas, resuelto por el puente nativo.
        name: "VIM",
        label: "ESP4",
        provider: "Vimeos",
        lang: "es",
        play: "audio",
        icon: icons.star,
        host: "vimeos.net",
        movieOnly: true,
        avail: function (type) {
          return type !== "tv" && !!(window.TatoNative && window.TatoNative.hsVimeos);
        },
        resolve: function (media) { return tcResolveVimeos(media); },
        url: function () { return "https://vimeos.net/"; }
      }
    ];

    // Códigos específicos de BingeAPI (son códigos de idioma de tres letras).
    var TC_BINGE_LANG = {
      es: "spa",
      en: "eng",
      pt: "por",
      de: "ger",
      pl: "pol",
      tr: "tur",
      fr: "fre"
    };

    // 1) BINGEAPI: subtítulos integrados y fallback de OpenSubtitles.
    // Rutas oficiales:
    // /embed/movie/{tmdb_id}
    // /embed/tv/{tmdb_id}/{season}/{episode}
    Object.keys(TC_BINGE_LANG).forEach(function (lang) {
      var label = {
        es: "ESP5", en: "ENG3", pt: "POR1", de: "DEU1",
        pl: "POL1", tr: "TUR1", fr: "FRA3"
      }[lang];
      tcAddLanguageServer(
        label, "BingeAPI", lang, "sub",
        function (id, type, season, episode) {
          var path = type === "tv"
            ? "/embed/tv/" + encodeURIComponent(id) + "/" + encodeURIComponent(season) + "/" + encodeURIComponent(episode)
            : "/embed/movie/" + encodeURIComponent(id);
          return tcEmbedUrl("https://bingeapi.st", path, {
            sub_lang: TC_BINGE_LANG[lang],
            sub_os: "1"
          });
        }
      );
    });

    // 2) VIDRIFT: subtítulos por sub=ISO-639-1. También tiene selector interno de audio.
    // El audio se cambia dentro del reproductor; no se inventa un parámetro de audio en la URL.
    PLAYBACK_LANGUAGES.forEach(function (lang) {
      var labels = {
        es: "ESP9", en: "ENG6", pt: "POR4", de: "DEU4",
        pl: "POL3", tr: "TUR4", fr: "FRA6"
      };
      tcAddLanguageServer(
        labels[lang], "VidRift", lang, "sub",
        function (id, type, season, episode) {
          var path = type === "tv"
            ? "/embed/tv/" + encodeURIComponent(id) + "/" + encodeURIComponent(season) + "/" + encodeURIComponent(episode)
            : "/embed/movie/" + encodeURIComponent(id);
          return tcEmbedUrl("https://embed.vidrift.net", path, { sub: lang });
        }
      );
    });

    // 3) AUTOEMBED: búsqueda automática de subtítulos con ds_lang.
    PLAYBACK_LANGUAGES.forEach(function (lang) {
      var labels = {
        es: "ESP8", en: "ENG5", pt: "POR3", de: "DEU3",
        pl: "POL2", tr: "TUR3", fr: "FRA5"
      };
      tcAddLanguageServer(
        labels[lang], "AutoEmbed", lang, "sub",
        function (id, type, season, episode) {
          var path = type === "tv"
            ? "/tv/tmdb/" + encodeURIComponent(id) + "-" + encodeURIComponent(season) + "-" + encodeURIComponent(episode)
            : "/movie/tmdb/" + encodeURIComponent(id);
          return tcEmbedUrl("https://autoembed.me", path, { ds_lang: lang });
        }
      );
    });

    // 4) VIDEASY: idioma predeterminado de subtítulos mediante ds_lang.
    PLAYBACK_LANGUAGES.forEach(function (lang) {
      var labels = {
        es: "ESP11", en: "ENG8", pt: "POR6", de: "DEU6",
        pl: "POL5", tr: "TUR6", fr: "FRA8"
      };
      tcAddLanguageServer(
        labels[lang], "Videasy", lang, "sub",
        function (id, type, season, episode) {
          var path = type === "tv"
            ? "/embed/tv/" + encodeURIComponent(id) + "/" + encodeURIComponent(season) + "/" + encodeURIComponent(episode)
            : "/embed/movie/" + encodeURIComponent(id);
          return tcEmbedUrl("https://player.videasy.ws", path, { ds_lang: lang });
        }
      );
    });

    // 5) APIPLAYER: lang selecciona subtítulos y localiza la interfaz.
    // Polaco no se agrega porque no figura en la lista documentada.
    var TC_APIPLAYER_LANGS = ["es", "en", "pt", "de", "tr", "fr"];
    TC_APIPLAYER_LANGS.forEach(function (lang) {
      var labels = {
        es: "ESP12", en: "ENG9", pt: "POR7",
        de: "DEU7", tr: "TUR7", fr: "FRA9"
      };
      tcAddLanguageServer(
        labels[lang], "APIPlayer", lang, "sub",
        function (id, type, season, episode) {
          var path = type === "tv"
            ? "/embed/tv/" + encodeURIComponent(id) + "/" + encodeURIComponent(season) + "/" + encodeURIComponent(episode)
            : "/embed/movie/" + encodeURIComponent(id);
          return tcEmbedUrl("https://apiplayer.ru", path, { lang: lang });
        }
      );
    });

    // 6) CINEFLIX: audio y subtítulos. lang es solo el idioma de los menús.
    // Para alemán/polaco/turco, la petición de audio/subtítulos se envía, pero la pista real depende del título.
    PLAYBACK_LANGUAGES.forEach(function (lang) {
      var labels = {
        es: "ESP7", en: "ENG4", pt: "POR2", de: "DEU2",
        pl: "POL6", tr: "TUR2", fr: "FRA4"
      };
      tcAddLanguageServer(
        labels[lang], "CineFlix", lang, "both",
        function (id, type, season, episode) {
          var path = type === "tv"
            ? "/embed/tv/" + encodeURIComponent(id) + "/" + encodeURIComponent(season) + "/" + encodeURIComponent(episode)
            : "/embed/movie/" + encodeURIComponent(id);
          return tcEmbedUrl("https://cineflix.click", path, {
            audio: lang,
            sub: lang,
            lang: (typeof UI_LANG !== "undefined" && UI_LANG === "en") ? "en" : "es"
          });
        }
      );
    });

    // 7) SCREENSCAPE: el parámetro lan controla la preferencia de audio.
    // Solo se crean las variantes cuyos valores aparecen en la documentación oficial.
    tcAddLanguageServer("ENG1", "ScreenScape", "en", "audio", function (id, type, season, episode) {
      return tcEmbedUrl("https://flix.screenscape.me", "/embed", {
        tmdb: id,
        type: type === "tv" ? "tv" : "movie",
        s: type === "tv" ? season : null,
        e: type === "tv" ? episode : null,
        lan: "eng"
      });
    });
    tcAddLanguageServer("FRA1", "ScreenScape", "fr", "audio", function (id, type, season, episode) {
      return tcEmbedUrl("https://flix.screenscape.me", "/embed", {
        tmdb: id,
        type: type === "tv" ? "tv" : "movie",
        s: type === "tv" ? season : null,
        e: type === "tv" ? episode : null,
        lan: "french"
      });
    });

    // 8) VIDCORE: lang es la pista de audio predeterminada.
    // La API documenta en, fr y es como ejemplos.
    ["es", "en", "fr"].forEach(function (lang) {
      var labels = { es: "ESP6", en: "ENG2", fr: "FRA2" };
      tcAddLanguageServer(
        labels[lang], "VidCore", lang, "audio",
        function (id, type, season, episode) {
          var path = type === "tv"
            ? "/embed/tv/" + encodeURIComponent(id) + "/" + encodeURIComponent(season) + "/" + encodeURIComponent(episode)
            : "/embed/movie/" + encodeURIComponent(id);
          return tcEmbedUrl("https://vidcore.org", path, { lang: lang });
        }
      );
    });

    // 9) VIDFAST: sub define los subtítulos predeterminados.
    // La web oficial expone movie/{id}; la ruta tv/{id}/{season}/{episode} debe validarse en el player antes de publicar.
    PLAYBACK_LANGUAGES.forEach(function (lang) {
      var labels = {
        es: "ESP10", en: "ENG7", pt: "POR5", de: "DEU5",
        pl: "POL4", tr: "TUR5", fr: "FRA7"
      };
      tcAddLanguageServer(
        labels[lang], "VidFast", lang, "sub",
        function (id, type, season, episode) {
          var path = type === "tv"
            ? "/tv/" + encodeURIComponent(id) + "/" + encodeURIComponent(season) + "/" + encodeURIComponent(episode)
            : "/movie/" + encodeURIComponent(id);
          return tcEmbedUrl("https://player.vidfast.vc", path, { sub: lang });
        }
      );
    });

    // 10) VIDSRC: embed de TMDB para películas/series.
    // La documentación pública actual consultada describe las rutas, pero no documenta ds_lang; se integra como fuente general.
    tcAddSourceServer("VIDSRC1", "VidSrc", function (id, type, season, episode) {
      return type === "tv"
        ? "https://vidsrc.sh/embed/tv/" + encodeURIComponent(id) + "/" + encodeURIComponent(season) + "/" + encodeURIComponent(episode)
        : "https://vidsrc.sh/embed/movie/" + encodeURIComponent(id);
    });

    // 11) VIDSRC PK: los endpoints oficiales son /movies/{id} y /tv/{id}/{season}/{episode}.
    tcAddSourceServer("VIDSRCPK1", "VidSrc PK", function (id, type, season, episode) {
      return type === "tv"
        ? "https://embed.vidsrc.pk/tv/" + encodeURIComponent(id) + "/" + encodeURIComponent(season) + "/" + encodeURIComponent(episode)
        : "https://embed.vidsrc.pk/movies/" + encodeURIComponent(id);
    });

    // 12) VIDLINK: acepta TMDB ID. Los subtítulos externos requieren una URL de archivo VTT propia.
    tcAddSourceServer("VIDLINK1", "VidLink", function (id, type, season, episode) {
      return type === "tv"
        ? "https://vidlink.pro/tv/" + encodeURIComponent(id) + "/" + encodeURIComponent(season) + "/" + encodeURIComponent(episode)
        : "https://vidlink.pro/movie/" + encodeURIComponent(id);
    });

    // 13) EMBEDWAVE: no documenta selector de idioma; fuente general.
    tcAddSourceServer("EMBEDWAVE1", "EmbedWave", function (id, type, season, episode) {
      return type === "tv"
        ? "https://embedwave.cc/embed/tv/" + encodeURIComponent(id) + "/" + encodeURIComponent(season) + "/" + encodeURIComponent(episode)
        : "https://embedwave.cc/embed/movie/" + encodeURIComponent(id);
    });

    // 14) EMBEDMASTER: subtítulos externos requieren sub_url[] y sub_label[] con archivos propios.
    tcAddSourceServer("EMBEDMASTER1", "EmbedMaster", function (id, type, season, episode) {
      return type === "tv"
        ? "https://embedmaster.link/tv/" + encodeURIComponent(id) + "/" + encodeURIComponent(season) + "/" + encodeURIComponent(episode)
        : "https://embedmaster.link/movie/" + encodeURIComponent(id);
    });

    // 15) SUPEREMBED: TMDB se indica con tmdb=1.
    tcAddSourceServer("SUPEREMBED1", "SuperEmbed", function (id, type, season, episode) {
      return tcEmbedUrl("https://multiembed.mov", "/", {
        video_id: id,
        tmdb: "1",
        s: type === "tv" ? season : null,
        e: type === "tv" ? episode : null
      });
    });

    /** Servidor inicial por idioma (name interno, permanente). */
    var TC_PLAYBACK_DEFAULT = {
      es: "MM1",
      en: "ENG1",
      pt: "POR1",
      de: "DEU1",
      pl: "POL1",
      tr: "TUR1",
      fr: "FRA1"
    };

    /** ¿Se puede usar este servidor aquí? */
    function serverAvail(sv, type) {
      return !!sv && (!sv.avail || sv.avail(type || (typeof currentMedia !== "undefined" && currentMedia ? currentMedia.type : "movie")));
    }

    /** Identificador visible, permanente; no depende de la posición en SERVERS. */
    function serverLabel(name) {
      for (var x = 0; x < SERVERS.length; x++) {
        if (SERVERS[x].name === name) return SERVERS[x].label || name;
      }
      return name;
    }

    function tcPlaybackLangOk(value) {
      return PLAYBACK_LANGUAGES.indexOf(value) >= 0;
    }

    /** Proveedores del idioma solicitado primero; después, fuentes generales y otros idiomas. */
    function tcServersForLang(lang) {
      var mine = [];
      var general = [];
      var rest = [];

      SERVERS.forEach(function (sv) {
        if (sv.lang === lang) mine.push(sv.name);
        else if (!sv.lang) general.push(sv.name);
        else rest.push(sv.name);
      });

      var preferred = TC_PLAYBACK_DEFAULT[lang];
      var index = mine.indexOf(preferred);
      if (index > 0) {
        mine.splice(index, 1);
        mine.unshift(preferred);
      }

      return mine.concat(general, rest);
    }

    function tcDefaultServerForLang(lang) {
      var safeLang = tcPlaybackLangOk(lang) ? lang : "es";
      var servers = tcServersForLang(safeLang);
      return servers[0] || TC_PLAYBACK_DEFAULT.es;
    }

    /** VIM: pide al puente nativo de la APK el reproductor de vimeos de esta película (hackstore). Recuerda el resultado por película
     *  (encontrado: 7 días; no está: 1 día) para no volver a buscar cada vez. */
    var TC_VIM_KEY = "tatoVimeos";
    function tcResolveVimeos(m) {
      return new Promise(function (ok, no) {
        if (!m || m.type === "tv" || !window.TatoNative || !window.TatoNative.hsVimeos) { no(new Error("na")); return; }
        var cache = {};
        try { cache = JSON.parse(localStorage.getItem(TC_VIM_KEY) || "{}") || {}; } catch (e) { cache = {}; }
        var c = cache[m.id];
        if (c && Date.now() - c.t < (c.u ? 7 : 1) * 864e5) { if (c.u) ok(c.u); else no(new Error("missing")); return; }
        var save = function (u) {
          cache[m.id] = { u: u || "", t: Date.now() };
          var ks = Object.keys(cache); if (ks.length > 300) ks.sort(function (a, b) { return cache[a].t - cache[b].t; }).slice(0, ks.length - 300).forEach(function (k) { delete cache[k]; });
          try { localStorage.setItem(TC_VIM_KEY, JSON.stringify(cache)); } catch (e) { }
        };
        fetchTMDB("/movie/" + m.id).then(function (d) {
          var titles = [], add = function (t) { t = String(t || "").trim(); if (t && titles.indexOf(t) < 0) titles.push(t); };
          add(d && d.title); add(m.title); add(d && d.original_title);
          var year = String((d && d.release_date) || "").slice(0, 4);
          var id = ++tcResolveVimeos.seq, done = false;
          var tm = setTimeout(function () { if (done) return; done = true; delete tcResolveVimeos.cbs[id]; no(new Error("timeout")); }, 20000);
          tcResolveVimeos.cbs[id] = function (u) { if (done) return; done = true; clearTimeout(tm); save(u); if (u) ok(u); else no(new Error("missing")); };
          window.TatoNative.hsVimeos(window.__tcNT || "", id, JSON.stringify({ titles: titles, year: year }));
        }).catch(function (e) { no(e); });
      });
    }
    tcResolveVimeos.seq = 0; tcResolveVimeos.cbs = {};
    // La APK responde aquí (solo acepta un reproductor de vimeos.net con el formato esperado)
    window.__tcHsDone = function (id, u) {
      var f = tcResolveVimeos.cbs[id]; if (!f) return; delete tcResolveVimeos.cbs[id];
      f(/^https:\/\/(www\.)?vimeos\.net\/embed-[a-z0-9]+\.html$/i.test(String(u || "")) ? String(u) : "");
    };
    // Nombres guardados con la lista anterior (servidor preferido y el que funcionó por título, en cada perfil): se traducen UNA vez a los nuevos.
    // Antes: ESP2 tukiplay, ESP3 unlimplay, ESP4 videoapi, ESP5 facilitoplay.  Ahora: ESP2 videoapi, ESP3 tukiplay, ESP4 unlimplay, ESP5 facilitoplay.
    (function migrateServerNames() {
      try {
        if (localStorage.getItem("tatoServersV2") === "1") return;
        var MAP = { ESP2: "ESP3", ESP3: "ESP4", ESP4: "ESP2" };
        for (var n = localStorage.length - 1; n >= 0; n--) {
          var k = localStorage.key(n);
          if (!k) continue;
          if (/(^|_)tatoServer$/.test(k)) {
            var v = String(localStorage.getItem(k) || "").replace(/"/g, "");
            if (MAP[v]) localStorage.setItem(k, k === "tatoServer" ? JSON.stringify(MAP[v]) : MAP[v]);
          } else if (/(^|_)tatoTitleServer$/.test(k)) {
            var o = JSON.parse(localStorage.getItem(k) || "{}");
            if (o && typeof o === "object") { Object.keys(o).forEach(function (t) { if (o[t] && MAP[o[t].s]) o[t].s = MAP[o[t].s]; }); localStorage.setItem(k, JSON.stringify(o)); }
          }
        }
        localStorage.setItem("tatoServersV2", "1");
      } catch (e) { }
    })();
    // Nov 2026: ESP1–ESP5 pasan a llamarse OP1–OP5 (mismo orden y mismos sitios) y ENG1 se quitó (publicidad engañosa). Se traduce UNA vez lo guardado
    // en cada perfil (servidor preferido y memoria por título). Va DESPUÉS de la migración V2, que sigue usando los nombres ESP.
    (function migrateServerNamesV3() {
      try {
        if (localStorage.getItem("tatoServersV3") === "1") return;
        var to = function (v) { return /^ESP[1-5]$/.test(v) ? "OP" + v.slice(3) : v === "ENG1" ? "OP1" : v; };
        for (var n = localStorage.length - 1; n >= 0; n--) {
          var k = localStorage.key(n);
          if (!k) continue;
          if (/(^|_)tatoServer$/.test(k)) {
            var v = String(localStorage.getItem(k) || "").replace(/"/g, ""), w = to(v);
            if (w !== v) localStorage.setItem(k, k === "tatoServer" ? JSON.stringify(w) : w);
          } else if (/(^|_)tatoTitleServer$/.test(k)) {
            var o = JSON.parse(localStorage.getItem(k) || "{}");
            if (o && typeof o === "object") { Object.keys(o).forEach(function (t) { if (o[t] && o[t].s) o[t].s = to(o[t].s); }); localStorage.setItem(k, JSON.stringify(o)); }
          }
        }
        localStorage.setItem("tatoServersV3", "1");
      } catch (e) { }
    })();
    // 7 dic 2026: VideoAPI (nombre interno OP2) pasa a ser el primer servidor. Quien tenía guardado MovieMaster (OP1, el de fábrica) como
    // preferido pasa UNA vez a VideoAPI. La memoria por título (lo que funcionó con cada película) no se toca.
    (function migrateDefaultServerV4() {
      try {
        if (localStorage.getItem("tatoServersV4") === "1") return;
        for (var n = localStorage.length - 1; n >= 0; n--) {
          var k = localStorage.key(n);
          if (!k || !/(^|_)tatoServer$/.test(k)) continue;
          var v = String(localStorage.getItem(k) || "").replace(/"/g, "");
          if (v === "OP1") localStorage.setItem(k, k === "tatoServer" ? JSON.stringify("OP2") : "OP2");
        }
        localStorage.setItem("tatoServersV4", "1");
      } catch (e) { }
    })();
    // 8 dic 2026: MovieMaster (OP1) vuelve a ser el servidor de todos los perfiles en todos los dispositivos (UNA vez; luego se puede cambiar en Ajustes).
    (function migrateDefaultServerV5() {
      try {
        if (localStorage.getItem("tatoServersV5") === "1") return;
        for (var n = localStorage.length - 1; n >= 0; n--) {
          var k = localStorage.key(n);
          if (!k) continue;
          if (/(^|_)tatoServer$/.test(k)) localStorage.setItem(k, k === "tatoServer" ? JSON.stringify("OP1") : "OP1");
          else if (/(^|_)tatoTitleServer$/.test(k)) {   // lo recordado por título con VideoAPI/VideoApp se olvida
            var o = JSON.parse(localStorage.getItem(k) || "{}");
            if (o && typeof o === "object") { Object.keys(o).forEach(function (t) { if (o[t] && (o[t].s === "OP2" || o[t].s === "OP3")) delete o[t]; }); localStorage.setItem(k, JSON.stringify(o)); }
          }
        }
        localStorage.setItem("tatoServersV5", "1");
      } catch (e) { }
    })();
    // 17 dic 2026: sin MovieMaster. Quien lo tenía de preferido o recordado en un título pasa UNA vez a VideoAPI (OP2).
    (function migrateDefaultServerV6() {
      try {
        if (localStorage.getItem("tatoServersV6") === "1") return;
        var gone = /^(OP1|OP1S|OP4)$/;
        for (var n = localStorage.length - 1; n >= 0; n--) {
          var k = localStorage.key(n);
          if (!k) continue;
          if (/(^|_)tatoServer$/.test(k)) {
            if (gone.test(String(localStorage.getItem(k) || "").replace(/"/g, ""))) localStorage.setItem(k, k === "tatoServer" ? JSON.stringify("OP2") : "OP2");
          } else if (/(^|_)tatoTitleServer$/.test(k)) {
            var o = JSON.parse(localStorage.getItem(k) || "{}");
            if (o && typeof o === "object") { Object.keys(o).forEach(function (t) { if (o[t] && gone.test(o[t].s)) delete o[t]; }); localStorage.setItem(k, JSON.stringify(o)); }
          }
        }
        localStorage.setItem("tatoServersV6", "1");
      } catch (e) { }
    })();
    // 17 dic 2026: servidores por idioma. Se quitó VideoAPI (OP2). Quien lo tenía de preferido pasa UNA vez a VideoApp (OP3 = ESP1, el mismo
    // proveedor en otro dominio); lo recordado por título con VideoAPI se olvida. VideoApp (OP3), FacilitoPlay (OP5) y VIM conservan su nombre
    // interno, así que esas preferencias (perfil, película, serie) siguen igual; solo cambia lo que se ve: ESP1, ESP2, ESP3.
    (function migrateServersV7() {
      try {
        if (localStorage.getItem("tatoServersV7") === "1") return;
        for (var n = localStorage.length - 1; n >= 0; n--) {
          var k = localStorage.key(n);
          if (!k) continue;
          if (/(^|_)tatoServer$/.test(k)) {
            if (String(localStorage.getItem(k) || "").replace(/"/g, "") === "OP2") localStorage.setItem(k, k === "tatoServer" ? JSON.stringify("OP3") : "OP3");
          } else if (/(^|_)tatoTitleServer$/.test(k)) {
            var o = JSON.parse(localStorage.getItem(k) || "{}");
            if (o && typeof o === "object") { Object.keys(o).forEach(function (t) { if (o[t] && o[t].s === "OP2") delete o[t]; }); localStorage.setItem(k, JSON.stringify(o)); }
          }
        }
        localStorage.setItem("tatoServersV7", "1");
      } catch (e) { }
    })();

    // 17 dic 2026 · V8: VideoAPI quedó eliminado. Si aún existe una preferencia antigua OP2,
    // pasa a VideoApp (OP3). La memoria por título de VideoAPI se borra porque no representa
    // una reproducción comprobada en el proveedor nuevo.
    (function migrateServersV8() {
      try {
        if (localStorage.getItem("tatoServersV8") === "1") return;

        for (var n = localStorage.length - 1; n >= 0; n--) {
          var key = localStorage.key(n);
          if (!key) continue;

          if (/(^|_)tatoServer$/.test(key)) {
            var saved = String(localStorage.getItem(key) || "").replace(/^"|"$/g, "");
            if (saved === "OP1" || saved === "OP2" || saved === "OP4") {
              localStorage.setItem(
                key,
                key === "tatoServer" ? JSON.stringify("OP3") : "OP3"
              );
            }
          } else if (/(^|_)tatoTitleServer$/.test(key)) {
            var titles = JSON.parse(localStorage.getItem(key) || "{}");
            if (titles && typeof titles === "object") {
              Object.keys(titles).forEach(function (title) {
                if (titles[title] && titles[title].s === "OP2") {
                  delete titles[title];
                }
              });
              localStorage.setItem(key, JSON.stringify(titles));
            }
          }
        }

        localStorage.setItem("tatoServersV8", "1");
      } catch (error) {
        if (window.console) console.warn("TatoCine: migración de servidores V8", error);
      }
    })();