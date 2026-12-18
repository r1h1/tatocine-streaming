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

    var PLAYBACK_LANGUAGES = ["es", "en", "pt", "de", "pl", "tr", "fr", "it"];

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

    // Servidores cuyo código de idioma solo fija el subtítulo inicial.
    // Se registra una sola instancia por proveedor para no repetir el mismo reproductor
    // en Español, English, Português, etc. El idioma inicial de subtítulos es español.
    function tcAddSubtitleServer(name, provider, url) {
      tcAddSourceServer(name, provider, url, {
        label: name,
        lang: null,
        group: "sub",
        play: "sub",
        icon: icons.globe
      });
    }

    // OP3 y OP5 conservan sus identificadores internos para las preferencias antiguas.
    // Numeración visible estable: MM1=ESP1, VideoApp/OP3=ESP2, ESP3 queda libre y FacilitoPlay/OP5=ESP4.
    // No se renumeran los demás servidores al retirar proveedores.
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
        label: "ESP4",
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
      }
    ];

    // BingeAPI: los códigos ESP5, ENG3, POR1, DEU1, POL1, TUR1 y FRA3
    // abrían el mismo reproductor; solo cambiaban el subtítulo predeterminado.
    // Se conserva una sola entrada SUB. Español queda como pista inicial y BingeAPI
    // permite cambiar a las demás pistas desde sus controles internos.
    tcAddSourceServer(
      "BINGE_SUB", "BingeAPI",
      function (id, type, season, episode) {
        var path = type === "tv"
          ? "/embed/tv/" + encodeURIComponent(id) + "/" + encodeURIComponent(season) + "/" + encodeURIComponent(episode)
          : "/embed/movie/" + encodeURIComponent(id);
        return tcEmbedUrl("https://bingeapi.st", path, {
          sub_lang: "spa",
          sub_os: "1"
        });
      },
      { label: "SUB", group: "sub", lang: null, play: "sub", icon: icons.globe }
    );

    // 2) VIDRIFT: sub=ISO-639-1 fija el subtítulo inicial. Una sola instancia SUB2.
    tcAddSubtitleServer("SUB2", "VidRift", function (id, type, season, episode) {
      var path = type === "tv"
        ? "/embed/tv/" + encodeURIComponent(id) + "/" + encodeURIComponent(season) + "/" + encodeURIComponent(episode)
        : "/embed/movie/" + encodeURIComponent(id);
      return tcEmbedUrl("https://embed.vidrift.net", path, { sub: "es" });
    });

    // 3) AUTOEMBED: ds_lang fija el idioma de búsqueda de subtítulos. Una sola instancia SUB3.
    tcAddSubtitleServer("SUB3", "AutoEmbed", function (id, type, season, episode) {
      var path = type === "tv"
        ? "/tv/tmdb/" + encodeURIComponent(id) + "-" + encodeURIComponent(season) + "-" + encodeURIComponent(episode)
        : "/movie/tmdb/" + encodeURIComponent(id);
      return tcEmbedUrl("https://autoembed.me", path, { ds_lang: "es" });
    });

    // 4) VIDEASY: ds_lang fija el idioma predeterminado de subtítulos. Una sola instancia SUB4.
    tcAddSubtitleServer("SUB4", "Videasy", function (id, type, season, episode) {
      var path = type === "tv"
        ? "/embed/tv/" + encodeURIComponent(id) + "/" + encodeURIComponent(season) + "/" + encodeURIComponent(episode)
        : "/embed/movie/" + encodeURIComponent(id);
      return tcEmbedUrl("https://player.videasy.ws", path, { ds_lang: "es" });
    });

    // 5) APIPLAYER: lang=es establece la interfaz y los subtítulos iniciales. Una sola instancia SUB5.
    tcAddSubtitleServer("SUB5", "APIPlayer", function (id, type, season, episode) {
      var path = type === "tv"
        ? "/embed/tv/" + encodeURIComponent(id) + "/" + encodeURIComponent(season) + "/" + encodeURIComponent(episode)
        : "/embed/movie/" + encodeURIComponent(id);
      return tcEmbedUrl("https://apiplayer.ru", path, { lang: "es" });
    });

    // 6) CINEFLIX: integra el embed oficial tal como aparece en su ejemplo.
    // lang cambia únicamente el idioma de los menús (es, en, pt, fr, it).
    // No se envían audio ni sub: CineFlix elige el audio según el navegador/título y
    // el usuario puede cambiar audio y subtítulos dentro de su propio reproductor.
    // La URL base coincide con la guía: /embed/movie/{id} o /embed/tv/{id}/{season}/{episode}.
    var TC_CINEFLIX_LANGUAGES = [
      { lang: "es", label: "ESP7" },
      { lang: "en", label: "ENG4" },
      { lang: "pt", label: "POR2" },
      { lang: "fr", label: "FRA4" },
      { lang: "it", label: "ITA1" }
    ];
    TC_CINEFLIX_LANGUAGES.forEach(function (entry) {
      tcAddLanguageServer(
        entry.label, "CineFlix", entry.lang, "audio",
        function (id, type, season, episode) {
          var path = type === "tv"
            ? "/embed/tv/" + encodeURIComponent(id) + "/" + encodeURIComponent(season) + "/" + encodeURIComponent(episode)
            : "/embed/movie/" + encodeURIComponent(id);
          return tcEmbedUrl("https://cineflix.click", path, {
            color: "000000",
            autoplay: "1",
            lang: entry.lang
          });
        },
        { label: entry.label, group: entry.lang, icon: icons.globe }
      );
    });

    // 9) VIDFAST: sub fija el subtítulo predeterminado. Una sola instancia SUB6.
    tcAddSubtitleServer("SUB6", "VidFast", function (id, type, season, episode) {
      var path = type === "tv"
        ? "/tv/" + encodeURIComponent(id) + "/" + encodeURIComponent(season) + "/" + encodeURIComponent(episode)
        : "/movie/" + encodeURIComponent(id);
      return tcEmbedUrl("https://player.vidfast.vc", path, { sub: "es" });
    });

    // 10) VIDSRC: se clasifica en English. No se agrega una variante de audio
    // español porque la integración no expone un parámetro de doblaje documentado.
    tcAddLanguageServer("VIDSRC1", "VidSrc", "en", "audio", function (id, type, season, episode) {
      return type === "tv"
        ? "https://vidsrc.sh/embed/tv/" + encodeURIComponent(id) + "/" + encodeURIComponent(season) + "/" + encodeURIComponent(episode)
        : "https://vidsrc.sh/embed/movie/" + encodeURIComponent(id);
    }, { label: "ENG10", group: "en", icon: icons.server });

    // 11) VIDLINK: se clasifica en English según la reproducción indicada.
    tcAddLanguageServer("VIDLINK1", "VidLink", "en", "audio", function (id, type, season, episode) {
      return type === "tv"
        ? "https://vidlink.pro/tv/" + encodeURIComponent(id) + "/" + encodeURIComponent(season) + "/" + encodeURIComponent(episode)
        : "https://vidlink.pro/movie/" + encodeURIComponent(id);
    }, { label: "ENG11", group: "en", icon: icons.server });

    // 12) EMBEDWAVE: clasificado en Hindi según la reproducción comprobada por el usuario.
    tcAddSourceServer("EMBEDWAVE1", "EmbedWave", function (id, type, season, episode) {
      return type === "tv"
        ? "https://embedwave.cc/embed/tv/" + encodeURIComponent(id) + "/" + encodeURIComponent(season) + "/" + encodeURIComponent(episode)
        : "https://embedwave.cc/embed/movie/" + encodeURIComponent(id);
    }, { label: "HIN1", lang: "hi", group: "hi", play: "audio", icon: icons.server });

    // 13) EMBEDMASTER: clasificado en Hindi según la reproducción comprobada por el usuario.
    tcAddSourceServer("EMBEDMASTER1", "EmbedMaster", function (id, type, season, episode) {
      return type === "tv"
        ? "https://embedmaster.link/tv/" + encodeURIComponent(id) + "/" + encodeURIComponent(season) + "/" + encodeURIComponent(episode)
        : "https://embedmaster.link/movie/" + encodeURIComponent(id);
    }, { label: "HIN2", lang: "hi", group: "hi", play: "audio", icon: icons.server });

    // 14) SUPEREMBED: TMDB se indica con tmdb=1. Clasificado en Hindi según la reproducción observada.
    tcAddSourceServer("SUPEREMBED1", "SuperEmbed", function (id, type, season, episode) {
      return tcEmbedUrl("https://multiembed.mov", "/", {
        video_id: id,
        tmdb: "1",
        s: type === "tv" ? season : null,
        e: type === "tv" ? episode : null
      });
    }, { label: "HIN3", lang: "hi", group: "hi", play: "audio", icon: icons.server });

    /** Servidor inicial por idioma (name interno, permanente). */
    var TC_PLAYBACK_DEFAULT = {
      es: "MM1",
      en: "ENG4",
      pt: "POR2",
      de: "DEU2",
      pl: "POL6",
      tr: "TUR2",
      fr: "FRA4",
      it: "ITA1",
      hi: "EMBEDWAVE1"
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
      return PLAYBACK_LANGUAGES.indexOf(value) >= 0 || value === "hi";
    }

    /** Categoría visible del servidor en el reproductor. No crea un desplegable de idioma. */
    function tcServerGroupOf(server) {
      return server && (server.group || server.lang) ? (server.group || server.lang) : "other";
    }

    /** Títulos de los grupos. Las opciones SUB agrupan proveedores que solo fijan subtítulos. */
    function tcServerGroupLabel(group) {
      var labels = {
        es: ["ESPAÑOL", "SPANISH"],
        en: ["ENGLISH", "ENGLISH"],
        sub: ["SUBTÍTULOS MÚLTIPLES", "MULTI SUBTITLES"],
        hi: ["HINDI", "HINDI"],
        pt: ["PORTUGUÊS", "PORTUGUESE"],
        de: ["DEUTSCH", "GERMAN"],
        pl: ["POLSKI", "POLISH"],
        tr: ["TÜRKÇE", "TURKISH"],
        fr: ["FRANÇAIS", "FRENCH"],
        it: ["ITALIANO", "ITALIAN"],
        other: ["OTROS", "OTHER"]
      };
      var pair = labels[group] || labels.other;
      return typeof L === "function" ? L(pair[0], pair[1]) : pair[0];
    }

    /** Orden fijo para no mezclar servidores de idiomas distintos. */
    var TC_SERVER_GROUP_ORDER = ["es", "en", "sub", "hi", "pt", "de", "pl", "tr", "fr", "it", "other"];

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
    // proveedor en otro dominio); lo recordado por título con VideoAPI se olvida. VideoApp (OP3) y FacilitoPlay (OP5)
    // conservan sus identificadores internos para mantener las preferencias existentes.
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

    // 18 dic 2026 · V9: consolida los códigos antiguos de BingeAPI en SUB y retira VidSrc PK.
    // Solo cambia preferencias guardadas; no borra datos de perfiles, listas ni progreso.
    (function migrateServersV9() {
      try {
        if (localStorage.getItem("tatoServersV9") === "1") return;
        var map = {
          ESP5: "BINGE_SUB",
          ENG3: "BINGE_SUB",
          POR1: "BINGE_SUB",
          DEU1: "BINGE_SUB",
          POL1: "BINGE_SUB",
          TUR1: "BINGE_SUB",
          FRA3: "BINGE_SUB",
          VIDSRCPK1: "VIDLINK1"
        };

        function migrateName(value) {
          return Object.prototype.hasOwnProperty.call(map, value) ? map[value] : value;
        }

        for (var n = localStorage.length - 1; n >= 0; n--) {
          var key = localStorage.key(n);
          if (!key) continue;

          if (/(^|_)tatoServer$/.test(key)) {
            var saved = String(localStorage.getItem(key) || "").replace(/^"|"$/g, "");
            var next = migrateName(saved);
            if (next !== saved) localStorage.setItem(key, key === "tatoServer" ? JSON.stringify(next) : next);
          } else if (/(^|_)tatoTitleServer$/.test(key)) {
            var titles = JSON.parse(localStorage.getItem(key) || "{}");
            if (titles && typeof titles === "object") {
              Object.keys(titles).forEach(function (title) {
                if (titles[title] && typeof titles[title].s === "string") {
                  titles[title].s = migrateName(titles[title].s);
                }
              });
              localStorage.setItem(key, JSON.stringify(titles));
            }
          }
        }

        localStorage.setItem("tatoServersV9", "1");
      } catch (error) {
        if (window.console) window.console.warn("TatoCine: migración de servidores V9", error);
      }
    })();


    // 18 dic 2026 · V10: cada proveedor que solo cambia el subtítulo inicial queda una sola vez en SUB.
    // CineFlix conserva cinco variantes para elegir el idioma de sus menús; no fuerza audio ni subtítulos.
    (function migrateServersV10() {
      try {
        if (localStorage.getItem("tatoServersV10") === "1") return;
        var map = {
          ESP9: "SUB2", ENG6: "SUB2", POR4: "SUB2", DEU4: "SUB2", POL3: "SUB2", TUR4: "SUB2", FRA6: "SUB2",
          ESP8: "SUB3", ENG5: "SUB3", POR3: "SUB3", DEU3: "SUB3", POL2: "SUB3", TUR3: "SUB3", FRA5: "SUB3",
          ESP11: "SUB4", ENG8: "SUB4", POR6: "SUB4", DEU6: "SUB4", POL5: "SUB4", TUR6: "SUB4", FRA8: "SUB4",
          ESP12: "SUB5", ENG9: "SUB5", POR7: "SUB5", DEU7: "SUB5", TUR7: "SUB5", FRA9: "SUB5",
          ESP10: "SUB6", ENG7: "SUB6", POR5: "SUB6", DEU5: "SUB6", POL4: "SUB6", TUR5: "SUB6", FRA7: "SUB6",
          ESP5: "BINGE_SUB", ENG3: "BINGE_SUB", POR1: "BINGE_SUB", DEU1: "BINGE_SUB",
          POL1: "BINGE_SUB", TUR1: "BINGE_SUB", FRA3: "BINGE_SUB",
          VIDSRCPK1: "VIDLINK1"
        };
        function migrateName(value) {
          return Object.prototype.hasOwnProperty.call(map, value) ? map[value] : value;
        }
        for (var n = localStorage.length - 1; n >= 0; n--) {
          var key = localStorage.key(n);
          if (!key) continue;
          if (/(^|_)tatoServer$/.test(key)) {
            var saved = String(localStorage.getItem(key) || "").replace(/^"|"$/g, "");
            var next = migrateName(saved);
            if (next !== saved) localStorage.setItem(key, key === "tatoServer" ? JSON.stringify(next) : next);
          } else if (/(^|_)tatoTitleServer$/.test(key)) {
            var titles = JSON.parse(localStorage.getItem(key) || "{}");
            if (titles && typeof titles === "object") {
              Object.keys(titles).forEach(function (title) {
                if (titles[title] && typeof titles[title].s === "string") {
                  titles[title].s = migrateName(titles[title].s);
                }
              });
              localStorage.setItem(key, JSON.stringify(titles));
            }
          }
        }
        localStorage.setItem("tatoServersV10", "1");
      } catch (error) {
        if (window.console) window.console.warn("TatoCine: migración de servidores V10", error);
      }
    })();


    // 18 dic 2026 · V11: retiro definitivo de Vimeos, ScreenScape y VidCore.
    // No se renumeran los códigos visibles restantes. Las preferencias antiguas pasan a servidores válidos.
    (function migrateRemovedPlaybackServersV11() {
      try {
        if (localStorage.getItem("tatoServersV11") === "1") return;

        var map = {
          VIM: "MM1",
          ESP6: "ESP7",
          ENG1: "ENG4", ENG2: "ENG4",
          FRA1: "FRA4", FRA2: "FRA4",
          VIDSRCPK1: "VIDLINK1"
        };

        function migrateName(value) {
          return Object.prototype.hasOwnProperty.call(map, value) ? map[value] : value;
        }

        for (var n = localStorage.length - 1; n >= 0; n--) {
          var key = localStorage.key(n);
          if (!key) continue;

          if (/(^|_)tatoServer$/.test(key)) {
            var saved = String(localStorage.getItem(key) || "").replace(/^"|"$/g, "");
            var next = migrateName(saved);
            if (next !== saved) {
              localStorage.setItem(key, key === "tatoServer" ? JSON.stringify(next) : next);
            }
          } else if (/(^|_)tatoTitleServer$/.test(key)) {
            var titles = JSON.parse(localStorage.getItem(key) || "{}");
            if (titles && typeof titles === "object" && !Array.isArray(titles)) {
              Object.keys(titles).forEach(function (title) {
                if (titles[title] && typeof titles[title].s === "string") {
                  titles[title].s = migrateName(titles[title].s);
                }
              });
              localStorage.setItem(key, JSON.stringify(titles));
            }
          }
        }

        localStorage.removeItem("tatoVimeos");
        localStorage.setItem("tatoServersV11", "1");
      } catch (error) {
        if (window.console) window.console.warn("TatoCine: migración de servidores V11", error);
      }
    })();
