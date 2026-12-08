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
    // Nombres internos OP1–OP5 + VIM (antes ESP1–ESP5; ver migrateServerNamesV3). Lo que ve la gente: serverLabel() (OP1…OP6 según el orden).
    // Servidores, de los que funcionan mejor a los que menos (revisados en una Google TV con El rey león 2019, TMDB 420818): videoapi traía la versión correcta;
    // unlimplay a veces no carga o trae otra película y facilitoplay dio 404 con anuncios para adultos (por eso NO se ofrece en perfiles infantiles: adultAds).
    // El cambio automático de servidor sigue este mismo orden.
    // 8 dic 2026 (pedido del dueño): MovieMaster es OP1 en TODOS los dispositivos y siempre el primero (VideoAPI/VideoApp traen un script de anuncios que
    // los antivirus marcan como virus) → OP1 MovieMaster · (VIM solo TV) · OP2 VideoAPI · OP3 VideoApp · OP4 UnLimPlay · OP5 FacilitoPlay.
    // (antes, 7 dic 2026: NUEVO ORDEN visible → OP1 VideoAPI · OP2 MovieMaster · (VIM solo TV) · OP3 VideoApp · OP4 UnLimPlay · OP5 FacilitoPlay.
    // Los NOMBRES internos no cambian (se conservan el servidor preferido y el recordado por título).
    // ORDEN anterior (30 nov 2026; el botón muestra «OP» + su posición: serverLabel(); el nombre interno no cambia para no perder
    // el servidor preferido ni el recordado por título): OP1 moviemaster (720p estable, latino) · VIM vimeos (1080p dual, solo app de TV) ·
    // OP4 unlimplay (1080p; a veces otra película) · OP2 videoapi (avisa si no tiene el título) · OP3 videoapp (respaldo de OP2) · OP5 (anuncios adultos).
    // 1 dic 2026 (pedido del dueño): SIN tráileres (portada y fichas) para bajar la carga de la TV y de Vercel; lo importante es el reproductor.
    // El código sigue en hero-trailer.js / details.js: poner true para volver a activarlos.
    var TC_TRAILERS = false;
    // 8 dic 2026 (pedido del dueño): tráiler SOLO dentro de «Info» (ficha). Se carga de YouTube únicamente al tocar el botón: no suma carga a la portada.
    var TC_TRAILERS_INFO = true;
    const SERVERS = [
      {
        name: "OP1",                                  // MovieMaster (moviemaster.lat): latino obligatorio
        icon: icons.lightning,
        url: (i, t, s, e) =>
          t === "tv"
            ? `https://api.moviemaster.lat/e/tv/${i}/${s}/${e}?color=000000&lang=LAT&autoplay=1&info=0`
            : `https://api.moviemaster.lat/e/movie/${i}?color=000000&lang=LAT&autoplay=1&info=0`,   // info=0: sin la ficha previa que con el control de la TV no se podía pulsar (7 dic 2026)
      },
      {
        name: "OP2",                                  // VideoAPI (videoapi.la): embed público por ID de TMDB, películas y series (antes ESP4)
        icon: icons.film,
        url: (i, t, s, e) =>
          t === "tv"
            ? `https://videoapi.la/e/tv/${i}/${s}/${e}?autoplay=1`
            : `https://videoapi.la/e/movie/${i}?autoplay=1`,
      },
      {
        // VIMEOS (30 nov 2026, pedido del dueño: «vimeos dual 1080p» de hackstore.is). vimeos NO usa el ID de TMDB sino un código por archivo que
        // solo está en la página de hackstore → SOLO en la app de TV (APK): el puente nativo TatoNative.hsVimeos busca la película en hackstore,
        // lee el botón «vimeos» (/play.php?u=… = base64 + rot13 en capas) y devuelve https://vimeos.net/embed-<código>.html. La web no puede leer
        // hackstore (sin permiso CORS y TatoCine no tiene servidor propio). Solo películas. Trae anuncio previo (Google IMA) como OP2/OP3.
        name: "VIM",
        icon: icons.star,
        host: "vimeos.net",
        movieOnly: true,
        avail: function (type) { return type !== "tv" && !!(window.TatoNative && window.TatoNative.hsVimeos); },
        resolve: function (m) { return tcResolveVimeos(m); },
        url: () => "https://vimeos.net/",
      },
      {
        // VideoApp (videoapp.zip): reproductor externo de la misma empresa que OP2 (videoapi), por ID de TMDB, películas y series; abre el video de
        // vimeos.net (el «vimeos dual 1080p» de hackstore). 30 nov 2026: reemplaza a TukiPlay (tukiplay.com), que daba error 525 de Cloudflare
        // («se rechazó la conexión») con TODAS las películas. Queda como respaldo de OP2 en otro dominio.
        name: "OP3",
        icon: icons.disc,
        url: (i, t, s, e) =>
          t === "tv"
            ? `https://videoapp.zip/e/tv/${i}/${s}/${e}`
            : `https://videoapp.zip/e/movie/${i}`,
      },
      {
        name: "OP4",                                  // UnLimPlay (unlimplay.com) (antes ESP3): a veces no carga o trae otra película
        needsAds: true,                               // 7 dic 2026: exige sus anuncios previos (con bloqueador no reproduce); TatoCine no los muestra ni burla esa comprobación
        icon: icons.play,
        url: (i, t, s, e) =>
          t === "tv"
            ? `https://unlimplay.com/f/embed/tv/${i}/${s}/${e}`
            : `https://unlimplay.com/f/embed/movie/${i}`,
      },
      {
        name: "OP5",                                  // FacilitoPlay (facilitoplay.com): /e/pelicula y /e/serie por ID de TMDB; anuncios para adultos
        icon: icons.globe,
        adultAds: true,
        url: (i, t, s, e) =>
          t === "tv"
            ? `https://facilitoplay.com/e/serie/${i}/${s}/${e}`
            : `https://facilitoplay.com/e/pelicula/${i}`,
      },
      {
        name: "OP1S",                                 // MovieMaster en SUBTITULADO (7 dic 2026): si el título no está en latino, el cambio automático pasa aquí
        icon: icons.lightning,
        sub: true,
        url: (i, t, s, e) =>
          t === "tv"
            ? `https://api.moviemaster.lat/e/tv/${i}/${s}/${e}?color=000000&lang=SUB&autoplay=1&info=0`
            : `https://api.moviemaster.lat/e/movie/${i}?color=000000&lang=SUB&autoplay=1&info=0`,
      },
    ];
    /** ¿Se puede usar este servidor aquí? (VIM: solo app de TV y solo películas) */
    function serverAvail(sv, type) { return !!sv && (!sv.avail || sv.avail(type || (typeof currentMedia !== "undefined" && currentMedia ? currentMedia.type : "movie"))); }
    /** Nombre que ve la gente: «OP» + su posición entre los servidores disponibles (sin los que no aplican aquí ni el de anuncios en perfiles infantiles). */
    function serverLabel(name, type) {
      var kid = typeof isKidProfile === "function" && isKidProfile(), n = 0;
      for (var x = 0; x < SERVERS.length; x++) {
        var sv = SERVERS[x];
        if (!serverAvail(sv, type) || (kid && sv.adultAds)) continue;
        n++;
        if (sv.name === name) return "OP" + n + (sv.sub ? " · Sub" : "");
      }
      return name === "VIM" ? "vimeos" : name;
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
