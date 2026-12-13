/**
 * TatoCine · js/features/search-intent.js
 * Buscador que entiende lo que se pide, no solo títulos: «pelicuals de terror», «pelis de miedo», «peli de matar», «series de risa»,
 * «las mejores de acción», «anime de magia», «terror 2023»… Si la frase es (solo) un género, un tipo (películas / series / anime), «mejores» o
 * «nuevas» y un año, se muestran las mejores de ese género desde TMDB (discover) en lugar de buscar el texto literal.
 *   - Tolera faltas: cada palabra se compara con el vocabulario con distancia de edición (1 letra; 2 en palabras largas; las transposiciones cuentan 1).
 *   - Conservador: si queda CUALQUIER palabra que no reconoce («el terror de chucky»), se busca el título como siempre.
 *   - En perfiles infantiles o en la sección Niños los resultados pasan por el mismo filtro de contenido apto que la búsqueda normal.
 * SEARCH_INTENT.parse(texto) es una función pura (probada en tests/search-intent.test.js).
 */
var SEARCH_INTENT = (function () {
  // Géneros: palabras (sin tildes) → [id de película, id de serie] en TMDB. null = ese género no existe para series (se usa el más cercano o se omite).
  var GENRES = [
    { label: ["Terror", "Horror"], movie: 27, tv: 9648, words: ["terror", "horror", "miedo", "susto", "sustos", "asustar", "asustan", "aterradora", "aterradoras", "espanto", "zombies", "zombie", "fantasmas", "fantasma", "demonios", "sangre", "slasher", "scary"] },
    { label: ["Acción", "Action"], movie: 28, tv: 10759, words: ["accion", "action", "matar", "matan", "balazos", "balas", "disparos", "tiros", "peleas", "pelea", "golpes", "explosiones", "artes marciales"] },
    { label: ["Aventura", "Adventure"], movie: 12, tv: 10759, words: ["aventura", "aventuras", "adventure"] },
    { label: ["Comedia", "Comedy"], movie: 35, tv: 35, words: ["comedia", "comedias", "comedy", "risa", "risas", "reir", "chistes", "chistosa", "chistosas", "graciosa", "graciosas", "divertida", "divertidas", "humor", "funny"] },
    { label: ["Romance", "Romance"], movie: 10749, tv: 18, words: ["romance", "romantica", "romanticas", "romanticos", "amor", "enamorados", "love"] },
    { label: ["Drama", "Drama"], movie: 18, tv: 18, words: ["drama", "dramas", "dramatica", "dramaticas", "llorar", "tristes", "triste"] },
    { label: ["Ciencia ficción", "Science fiction"], movie: 878, tv: 10765, words: ["ciencia ficcion", "scifi", "sci fi", "espacio", "espaciales", "aliens", "alien", "extraterrestres", "robots", "futuristas", "futurista"] },
    { label: ["Fantasía", "Fantasy"], movie: 14, tv: 10765, words: ["fantasia", "fantasy", "magia", "magos", "brujas", "dragones"] },
    { label: ["Animación", "Animation"], movie: 16, tv: 16, words: ["animacion", "animadas", "animados", "dibujos", "dibujos animados", "caricaturas", "cartoons"] },
    { label: ["Suspenso", "Thriller"], movie: 53, tv: 9648, words: ["suspenso", "suspense", "thriller", "thrillers", "intriga", "psicologicas"] },
    { label: ["Misterio", "Mystery"], movie: 9648, tv: 9648, words: ["misterio", "misterios", "mystery", "detectives", "detective"] },
    { label: ["Crimen", "Crime"], movie: 80, tv: 80, words: ["crimen", "crimenes", "crime", "mafia", "mafias", "narcos", "policias", "policiacas", "policiaca", "gangsters", "robos", "atracos", "asesinos"] },
    { label: ["Documentales", "Documentaries"], movie: 99, tv: 99, words: ["documental", "documentales", "documentary", "documentaries"] },
    { label: ["Guerra", "War"], movie: 10752, tv: 10768, words: ["guerra", "guerras", "belica", "belicas", "war", "soldados", "militares"] },
    { label: ["Western", "Western"], movie: 37, tv: 37, words: ["western", "westerns", "vaqueros", "oeste"] },
    { label: ["Familia", "Family"], movie: 10751, tv: 10751, words: ["familia", "familiares", "familiar", "family", "infantiles", "infantil", "ninos", "kids"] },
    { label: ["Musicales", "Music"], movie: 10402, tv: null, words: ["musicales", "musical", "musica", "music"] },
    { label: ["Historia", "History"], movie: 36, tv: null, words: ["historia", "historicas", "historicos", "epicas", "history"] }
  ];
  /* 8 dic 2026 (pedido del dueño: «películas de boxeo» buscaba títulos que se llamaran «boxeo»). TEMAS concretos: palabras en español
   * → nombres de palabras clave de TMDB (en inglés, se resuelven a su id una vez y quedan en caché). Se busca por tema con /discover. */
  var SUBJECTS = [
    { label: ["Boxeo", "Boxing"], kw: ["boxing", "boxer"], words: ["boxeo", "boxeador", "boxeadores", "boxing", "boxer"] },
    { label: ["Fútbol", "Soccer"], kw: ["football (soccer)", "soccer"], words: ["futbol", "futbolistas", "futbolista", "soccer"] },
    { label: ["Béisbol", "Baseball"], kw: ["baseball"], words: ["beisbol", "baseball"] },
    { label: ["Básquetbol", "Basketball"], kw: ["basketball"], words: ["basquetbol", "basquet", "baloncesto", "basketball"] },
    { label: ["Fútbol americano", "American football"], kw: ["american football"], words: ["futbol americano", "american football"] },
    { label: ["Lucha libre", "Wrestling"], kw: ["wrestling", "lucha libre"], words: ["lucha libre", "luchadores", "wrestling"] },
    { label: ["Artes marciales mixtas", "MMA"], kw: ["mixed martial arts"], words: ["mma", "ufc", "artes marciales mixtas"] },
    { label: ["Carreras de autos", "Car racing"], kw: ["car race", "racing", "formula 1"], words: ["carreras de autos", "carreras", "formula 1", "formula uno", "pilotos", "racing"] },
    { label: ["Surf", "Surfing"], kw: ["surfing"], words: ["surf", "surfistas", "surfing"] },
    { label: ["Ajedrez", "Chess"], kw: ["chess"], words: ["ajedrez", "chess"] },
    { label: ["Dinosaurios", "Dinosaurs"], kw: ["dinosaur"], words: ["dinosaurios", "dinosaurio", "dinosaurs", "dinosaur"] },
    { label: ["Tiburones", "Sharks"], kw: ["shark", "shark attack"], words: ["tiburones", "tiburon", "sharks", "shark"] },
    { label: ["Perros", "Dogs"], kw: ["dog"], words: ["perros", "perritos", "perro", "dogs"] },
    { label: ["Gatos", "Cats"], kw: ["cat"], words: ["gatos", "gatitos", "cats"] },
    { label: ["Caballos", "Horses"], kw: ["horse"], words: ["caballos", "caballo", "horses"] },
    { label: ["Vampiros", "Vampires"], kw: ["vampire"], words: ["vampiros", "vampiro", "vampires", "vampire"] },
    { label: ["Hombres lobo", "Werewolves"], kw: ["werewolf"], words: ["hombres lobo", "hombre lobo", "werewolves", "werewolf"] },
    { label: ["Piratas", "Pirates"], kw: ["pirate"], words: ["piratas", "pirata", "pirates"] },
    { label: ["Superhéroes", "Superheroes"], kw: ["superhero"], words: ["superheroes", "superheroe", "super heroes", "superhero", "superheroes"] },
    { label: ["Espías", "Spies"], kw: ["spy", "espionage"], words: ["espias", "espia", "espionaje", "spies", "spy"] },
    { label: ["Samuráis", "Samurai"], kw: ["samurai"], words: ["samurais", "samurai"] },
    { label: ["Ninjas", "Ninjas"], kw: ["ninja"], words: ["ninjas", "ninja"] },
    { label: ["Dragones", "Dragons"], kw: ["dragon"], words: ["dragones", "dragon", "dragons"] },
    { label: ["Viajes en el tiempo", "Time travel"], kw: ["time travel"], words: ["viajes en el tiempo", "viaje en el tiempo", "time travel"] },
    { label: ["Cárceles", "Prison"], kw: ["prison", "prison escape"], words: ["carcel", "carceles", "prision", "prisiones", "presos", "fuga de prision", "prison"] },
    { label: ["Abogados y juicios", "Courtroom"], kw: ["lawyer", "courtroom"], words: ["abogados", "abogado", "juicios", "juicio", "tribunales", "lawyers", "courtroom"] },
    { label: ["Atracos", "Heists"], kw: ["heist"], words: ["atracos", "asaltos", "golpes maestros", "heist", "heists"] },
    { label: ["Desastres", "Disasters"], kw: ["natural disaster", "disaster"], words: ["desastres", "catastrofes", "terremotos", "tsunamis", "huracanes", "disasters"] },
    { label: ["Aviones", "Airplanes"], kw: ["airplane", "pilot"], words: ["aviones", "avion", "aviacion", "airplanes"] },
    { label: ["Submarinos", "Submarines"], kw: ["submarine"], words: ["submarinos", "submarino", "submarines"] },
    { label: ["Navidad", "Christmas"], kw: ["christmas"], words: ["navidad", "navidenas", "navidenos", "christmas"] },
    { label: ["Cocina", "Cooking"], kw: ["cooking", "chef"], words: ["cocina", "cocineros", "chefs", "chef", "cooking"] },
    { label: ["Baile", "Dance"], kw: ["dance", "dancing"], words: ["baile", "bailes", "bailarines", "danza", "dance"] },
    { label: ["Escuela", "High school"], kw: ["high school"], words: ["colegio", "preparatoria", "secundaria", "high school"] },
    { label: ["Inteligencia artificial", "Artificial intelligence"], kw: ["artificial intelligence (a.i.)", "artificial intelligence"], words: ["inteligencia artificial", "ia", "ai"] },
    { label: ["Hackers", "Hackers"], kw: ["hacker"], words: ["hackers", "hacker"] },
    { label: ["Apocalipsis", "Apocalypse"], kw: ["post-apocalyptic future", "apocalypse"], words: ["apocalipsis", "apocalipticas", "postapocalipticas", "fin del mundo", "apocalypse"] },
    { label: ["Supervivencia", "Survival"], kw: ["survival"], words: ["supervivencia", "sobrevivir", "survival"] },
    { label: ["Nazis y Segunda Guerra Mundial", "World War II"], kw: ["world war ii"], words: ["segunda guerra mundial", "nazis", "hitler", "world war ii"] }
  ];
  var MOVIE = ["pelicula", "peliculas", "peli", "pelis", "film", "films", "movie", "movies", "filme", "filmes", "cine"];
  var TV = ["serie", "series", "show", "shows", "tv", "novela", "novelas", "temporadas"];
  var ANIME = ["anime", "animes"];
  var BEST = ["mejores", "mejor", "top", "buenas", "buenos", "best", "clasicas", "clasicos", "imperdibles", "recomendadas", "valoradas", "aclamadas"];
  var NEW = ["nuevas", "nuevos", "nueva", "estrenos", "estreno", "recientes", "ultimas", "new", "latest"];
  var STOP = ["de", "del", "la", "las", "el", "los", "un", "una", "unos", "unas", "para", "con", "que", "y", "o", "a", "en", "mas", "muy", "algo", "quiero", "ver", "busco",
    "buscar", "dame", "pon", "ponme", "recomiendame", "recomienda", "recomendaciones", "sobre", "tipo", "estilo", "genero", "generos", "me", "mi", "sea", "sean",
    "hay", "alguna", "algunas", "algun", "ah", "of", "the", "some", "and", "to", "watch", "i", "want", "show me", "mucho", "mucha", "bien", "bueno", "buena", "lo", "le", "les"];

  function norm(s) {
    return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9ñ\s-]/g, " ").replace(/-/g, " ").replace(/\s+/g, " ").trim();
  }
  /** Distancia de Damerau-Levenshtein (las transposiciones cuentan 1: «pelicuals» → «peliculas») con tope */
  function dist(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    var d = [], i, j;
    for (i = 0; i <= a.length; i++) { d[i] = [i]; }
    for (j = 0; j <= b.length; j++) d[0][j] = j;
    for (i = 1; i <= a.length; i++) {
      for (j = 1; j <= b.length; j++) {
        var c = a[i - 1] === b[j - 1] ? 0 : 1;
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
    return d[a.length][b.length];
  }
  function near(tok, list) {
    if (list.indexOf(tok) >= 0) return true;
    if (tok.length < 5) return false;                                            // palabras cortas: solo exactas (evita «peli» ≈ «pela»)
    var max = tok.length >= 8 ? 2 : 1;
    for (var i = 0; i < list.length; i++) if (list[i].indexOf(" ") < 0 && list[i].length >= 5 && dist(tok, list[i], max) <= max) return true;
    return false;
  }

  /** → null (búsqueda normal) o { type: "movie"|"tv", genre, best, recent, year, anime, label:[es,en] } */
  function parse(q) {
    var s = " " + norm(q) + " ";
    if (s.length < 4) return null;
    var genre = null, type = null, best = false, recent = false, anime = false, year = null, subject = null;
    // temas de varias palabras primero («lucha libre», «viajes en el tiempo»), luego de una
    SUBJECTS.forEach(function (g) { g.words.forEach(function (w) { if (!subject && s.indexOf(" " + w + " ") >= 0 && (w.indexOf(" ") > 0 || w.length > 3 || /^(mma|ufc|ia|ai)$/.test(w))) { subject = g; s = s.replace(" " + w + " ", " "); } }); });
    // frases de varias palabras primero («ciencia ficcion», «dibujos animados», «artes marciales»)
    GENRES.forEach(function (g) { g.words.forEach(function (w) { if (w.indexOf(" ") > 0 && s.indexOf(" " + w + " ") >= 0) { if (!genre) genre = g; s = s.replace(" " + w + " ", " "); } }); });
    var toks = s.trim().split(" ").filter(Boolean), unknown = 0;
    toks.forEach(function (t) {
      if (/^(19[3-9]\d|20[0-4]\d)$/.test(t)) { year = Number(t); return; }
      if (STOP.indexOf(t) >= 0) return;
      if (near(t, ANIME)) { anime = true; return; }
      if (near(t, MOVIE)) { type = type || "movie"; return; }
      if (near(t, TV)) { type = type || "tv"; return; }
      if (near(t, BEST)) { best = true; return; }
      if (near(t, NEW)) { recent = true; return; }
      for (var i = 0; i < GENRES.length; i++) if (near(t, GENRES[i].words)) { if (!genre) genre = GENRES[i]; return; }
      unknown++;
    });
    if (unknown > 0) return null;                                                 // queda algo que no es género ni tipo: es (parte de) un título
    if (!genre && !anime && !subject) return null;                                // «películas» o «mejores» solos no bastan
    // Hotfix 7 dic 2026: una palabra de género SOLA («robots», «terror») también puede ser parte de un título; la página busca
    // primero los títulos y deja el género después (antes salía «Películas de ciencia ficción» con la misma portada del inicio
    // y parecía que la búsqueda no hacía nada).
    var bare = !type && !best && !recent && !year && !anime;
    if (anime) { type = type || "tv"; }
    type = type || "movie";
    var gid = genre ? (type === "tv" ? genre.tv : genre.movie) : null;
    if (genre && gid == null) { type = "movie"; gid = genre.movie; }              // ese género no existe en series: se muestran películas
    if (subject) return { type: type, genre: gid, best: best, recent: recent, year: year, anime: anime, bare: bare, subject: subject.kw, label: subject.label, isSubject: true };
    return { type: type, genre: gid, best: best, recent: recent, year: year, anime: anime, bare: bare, label: genre ? genre.label : ["Anime", "Anime"] };
  }

  /** Parámetros de /discover para la intención */
  function discoverParams(it) {
    var p = "&include_adult=false&page=1";
    var g = [];
    if (it.genre) g.push(it.genre);
    if (it.anime && g.indexOf(16) < 0) g.push(16);
    if (g.length) p += "&with_genres=" + g.join(",");
    if (it.anime) p += "&with_original_language=ja";
    var today = new Date().toISOString().slice(0, 10);
    var dateKey = it.type === "tv" ? "first_air_date" : "primary_release_date";
    if (it.year) p += it.type === "tv" ? "&first_air_date_year=" + it.year : "&primary_release_year=" + it.year;
    if (it.kw) p += "&with_keywords=" + it.kw;
    // Temas en perfiles adultos: sin caricaturas ni infantiles («tiburones» = Tiburón, no Buscando a Nemo); en Niños, al revés, el filtro de Niños
    if (it.kw && !it.anime && !it.kidsCtx) p += "&without_genres=" + (it.type === "tv" ? "16,10762" : "16,10751");
    if (it.kw && !it.best && !it.recent) p += "&sort_by=popularity.desc&vote_count.gte=" + (it.year ? 5 : 20);
    else if (it.best) p += "&sort_by=vote_average.desc&vote_count.gte=" + (it.kw ? 200 : it.anime ? 300 : 1500);
    else if (it.recent) p += "&sort_by=" + dateKey + ".desc&" + dateKey + ".lte=" + today + "&vote_count.gte=40";
    else p += "&sort_by=popularity.desc&vote_count.gte=" + (it.year ? 50 : 300);
    return p;
  }

  return { parse: parse, discoverParams: discoverParams, norm: norm, dist: dist };
})();
if (typeof module !== "undefined" && module.exports) module.exports = SEARCH_INTENT;

// ---- En la página: la búsqueda por intención va ANTES de la búsqueda de títulos ----
if (typeof decorate === "function" && typeof document !== "undefined") {
  decorate("performSearch", function (original) {
    return function (q) {
      var it = SEARCH_INTENT.parse(q);
      if (!it) return original.apply(this, arguments);
      var text = bkText(q, 100);
      var myId = ++searchRequestId;
      catalogRequestId++;
      isSearching = true;
      try { var url = new URL(location.href); url.searchParams.set("q", text); url.searchParams.delete("id"); url.searchParams.delete("type"); history.replaceState(null, "", url.toString()); } catch (e) { }
      try { if (typeof rememberSearch === "function") rememberSearch(text); if (typeof hideRecentSearches === "function") hideRecentSearches(); if (typeof hideSuggestions === "function") hideSuggestions(); } catch (e) { }
      clearInterval(heroInterval);
      $genreContainer.innerHTML = "";
      $loadMoreContainer.innerHTML = "";
      $rowsContainer.innerHTML = skeletonRows(2);
      var self = this, args = arguments;
      var kwP = it.subject ? subjectKeywords(it.subject) : Promise.resolve("");
      var map = function (r) { return it.type === "tv" ? mapTvResult(r) : mapMovieResult(r); };
      kwP.then(function (kw) {
        if (it.subject && !kw) { if (myId === searchRequestId) original.apply(self, args); return Promise.reject("kw"); }
        it.kw = kw; it.kidsCtx = typeof kidsContext === "function" && kidsContext();
        var base = "/discover/" + it.type, params = SEARCH_INTENT.discoverParams(it);
        return Promise.all([fetchTMDB(base, params), fetchTMDB(base, params.replace("&page=1", "&page=2"))]);
      }).then(function (pages) {
        if (myId !== searchRequestId) return;
        var seen = {}, list = [];
        pages.forEach(function (d) { (d && d.results || []).forEach(function (r) { if (!seen[r.id] && (r.backdrop_path || r.poster_path)) { seen[r.id] = 1; list.push(map(r)); } }); });
        list = list.filter(function (m) { return !m.isUpcoming; });
        var kind = it.anime ? L("Anime", "Anime") : (it.type === "tv" ? L("Series", "Series") : L("Películas", "Movies"));
        var g = UI_LANG === "en" ? (typeof tcLoc === "function" ? tcLoc(it.label[1]) : it.label[1]) : it.label[0];
        var title = (it.best ? L("Las mejores · ", "Best · ") : it.recent ? L("Lo más nuevo · ", "Newest · ") : "") + kind + (it.isSubject ? L(" de ", ": ") + g.toLowerCase() : it.genre ? (it.anime ? " · " + g : L(" de ", ": ") + g.toLowerCase()) : "") + (it.year ? " · " + it.year : "");
        var show = function (items, titles) {
          if (myId !== searchRequestId) return;
          titles = titles || [];
          if (!items.length && !titles.length) { setSearchEmptyState(text); return; }
          $rowsContainer.innerHTML = "";
          if (titles.length) {                                                    // primero lo que se llama así
            setHero(titles[0]);
            renderRow(L("Resultados para «", "Results for “") + text + L("»", "”"), titles);
            if (items.length) renderRow(L("También: ", "Also: ") + title, items);
            startHeroCarousel(titles.slice(0, 10));
            if (typeof revealSearchResults === "function") revealSearchResults(text, titles.length);
            return;
          }
          setHero(items[0]);
          renderRow(title, items);
          startHeroCarousel(items.slice(0, 10));
          if (typeof revealSearchResults === "function") revealSearchResults(text, items.length);
          if (it.bare && typeof showToast === "function") showToast(L("No hay títulos llamados «" + text + "»: te mostramos " + title.toLowerCase(), "No titles named “" + text + "”: showing " + title.toLowerCase()));
        };
        var withTitles = function (items) {
          if (!it.bare) { show(items); return; }
          fetchTMDB("/search/multi", "&include_adult=false&query=" + encodeURIComponent(text)).then(function (d) {
            var t = ((d && d.results) || []).filter(function (r) { return (r.media_type === "movie" || r.media_type === "tv") && (r.backdrop_path || r.poster_path); })
              .map(function (r) { return r.media_type === "tv" ? mapTvResult(r) : mapMovieResult(r); });
            if (kidsContext()) kidsFilterSearch(t).then(function (k) { show(items, k); }).catch(function () { show(items); });
            else show(items, t);
          }).catch(function () { show(items); });
        };
        if (kidsContext()) kidsFilterSearch(list).then(withTitles).catch(function () { withTitles([]); });
        else withTitles(list);
      }).catch(function (e) { if (e !== "kw" && myId === searchRequestId) setSearchErrorState(); });
    };
  });
  /** Nombres de palabras clave de TMDB → «id|id» (búsqueda exacta por nombre; caché en la sesión). */
  var KW_CACHE = {};
  var subjectKeywords = function (names) {
    var key = names.join(",");
    if (KW_CACHE[key]) return KW_CACHE[key];
    KW_CACHE[key] = Promise.all(names.map(function (n) {
      return fetchTMDB("/search/keyword", "&query=" + encodeURIComponent(n)).then(function (d) {
        var k = ((d && d.results) || []).filter(function (x) { return String(x.name || "").toLowerCase() === n; })[0];
        return k ? k.id : null;
      }).catch(function () { return null; });
    })).then(function (ids) { var out = ids.filter(Boolean).join("|"); if (!out) delete KW_CACHE[key]; return out; });
    return KW_CACHE[key];
  };
}

// ---- Sugerencias: si lo que se escribe es un género («pelis de miedo»), la sugerencia es esa búsqueda («Buscar: Películas de terror»), no títulos sueltos ----
if (typeof decorate === "function" && typeof document !== "undefined") {
  decorate("showSuggestions", function (original) {
    return function (q) {
      var it = SEARCH_INTENT.parse(q), panel = document.getElementById("search-suggest");
      if (!it || !panel) return original.apply(this, arguments);
      suggestRun++;                                                                 // anula una petición de sugerencias en curso
      var kind = it.anime ? L("Anime", "Anime") : (it.type === "tv" ? L("Series", "Series") : L("Películas", "Movies"));
      var g = UI_LANG === "en" ? (typeof tcLoc === "function" ? tcLoc(it.label[1]) : it.label[1]) : it.label[0];
      var text = (it.best ? L("Las mejores ", "Best ") + kind.toLowerCase() : kind) + (it.genre && !it.anime ? L(" de ", ": ") + g.toLowerCase() : (it.anime && it.genre ? " · " + g : "")) + (it.year ? " · " + it.year : "");
      panel.innerHTML = '<button type="button" class="suggest-item" data-intent="1"><span class="suggest-thumb"></span><span class="suggest-text"><span class="suggest-title">' +
        escapeHTML(L("Buscar: ", "Search: ") + text) + '</span><span class="suggest-sub">' + escapeHTML(L("Las mejores del género", "Top titles of the genre")) + "</span></span></button>";
      panel.classList.add("open");
    };
  });
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest('#search-suggest [data-intent]');
    if (!b) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (typeof hideSuggestions === "function") hideSuggestions();
    performSearch($searchInput.value);
  }, true);
}
