/**
 * TatoCine · js/core/state.js
 * Estado global de la app, caché de TMDB, imagen de respaldo y referencias al DOM.
 * Script clásico (sin módulos): comparte el ámbito global con el resto de js/ para que los
 * manejadores inline y las funciones de otras capas sigan funcionando. Orden de carga: ver index.html.
 */
    const LOCAL_ANALYTICS_KEY = "tatoLocalAnalyticsV1";
    let currentView = "home";
    let myList = readLocalJSON(profileStorageKey("tatoList"), []);
    let continueWatching = readLocalJSON(profileStorageKey("tatoContinue"), []);
    if (!Array.isArray(myList)) myList = [];                         // QA-25: datos con forma inválida ({} o un número) dejaban la portada vacía
    if (!Array.isArray(continueWatching)) continueWatching = [];
    let localAnalytics = readLocalJSON(profileStorageKey(LOCAL_ANALYTICS_KEY), { items: [] });
    if (!localAnalytics || !Array.isArray(localAnalytics.items)) localAnalytics = { items: [] };
    let autoNextEpisode = readLocalJSON(profileStorageKey("tatoAutoNextEpisode"), true) !== false;

    // Idioma de reproducción del perfil, independiente del idioma de interfaz.
    // tcPlaybackLanguage() y tcSetPlaybackLanguage() viven en profile-store.js.
    var PLAYBACK_LANGUAGE = tcPlaybackLanguage();

    // Servidor preferido guardado para este perfil. Si ya no existe o pertenece a otro idioma,
    // se utiliza el servidor predeterminado de PLAYBACK_LANGUAGE.
    let preferredServer = (function () {
      var def = defaultServerFor();
      var saved = def;

      try {
        saved = String(
          localStorage.getItem(profileStorageKey("tatoServer")) || def
        ).replace(/^"|"$/g, "");
      } catch (e) { }

      var selected = Array.isArray(SERVERS)
        ? SERVERS.find(function (server) { return server.name === saved; })
        : null;

      // Conserva una selección manual si es una fuente genérica sin idioma.
      // Si pertenece a otro idioma, cambia al predeterminado de la preferencia actual.
      if (!selected || (selected.lang && selected.lang !== PLAYBACK_LANGUAGE)) {
        saved = def;
        try {
          safeStorageSet(
            profileStorageKey("tatoServer"),
            JSON.stringify(saved)
          );
        } catch (e) { }
      }

      return saved;
    })();

    /**
     * Cambia el idioma de reproducción del perfil activo.
     * Guarda la preferencia y actualiza preferredServer al servidor predeterminado de ese idioma.
     * No modifica UI_LOCALE, UI_LANG ni el idioma de los menús.
     */
    function setPlaybackLanguage(lang) {
      var normalized = String(lang || "").toLowerCase().split(/[-_]/)[0];
      if (typeof tcPlaybackLangOk !== "function" || !tcPlaybackLangOk(normalized)) {
        return false;
      }

      // Delegar el guardado al modelo de perfiles, que también protege el perfil Invitado
      // y sincroniza la preferencia de servidor en localStorage.
      if (typeof tcSetPlaybackLanguage === "function") {
        if (!tcSetPlaybackLanguage(normalized)) return false;
      } else {
        // Compatibilidad temporal si profile-store.js todavía no contiene tcSetPlaybackLanguage.
        if (typeof isGuestProfile === "function" && isGuestProfile()) return false;
        try {
          safeStorageSet(
            profileStorageKey("tatoPlaybackLang"),
            JSON.stringify(normalized)
          );
        } catch (e) {
          return false;
        }
      }

      PLAYBACK_LANGUAGE = tcPlaybackLanguage();

      // profile-store conserva una selección manual si ya corresponde al idioma nuevo.
      // Recuperamos ese valor para no forzar siempre el primer proveedor del idioma.
      var savedServer = "";
      try {
        savedServer = String(
          localStorage.getItem(profileStorageKey("tatoServer")) || ""
        ).replace(/^\"|\"$/g, "");
      } catch (e) { }

      var savedDefinition = Array.isArray(SERVERS)
        ? SERVERS.find(function (server) { return server.name === savedServer; })
        : null;

      if (savedDefinition && (!savedDefinition.lang || savedDefinition.lang === PLAYBACK_LANGUAGE)) {
        preferredServer = savedServer;
      } else {
        preferredServer = defaultServerFor();
        try {
          safeStorageSet(
            profileStorageKey("tatoServer"),
            JSON.stringify(preferredServer)
          );
        } catch (e) { }
      }

      return true;
    }

    let currentMedia = null,
      currentHeroMedia = null;
    let heroInterval = null,
      heroMoviesList = [],
      currentHeroIndex = 0,
      autoScrollInterval = null;
    let isSearching = false,
      currentGenreFilter = "",
      cachedDetails = {};
    let currentPage = 1,
      isLoadingMore = false,
      hasMorePages = false,
      currentMaxPage = 500;
    let filtersState = { year: "", rating: "", sort: "popularity.desc" };
    let searchRequestId = 0,
      heroRequestId = 0,
      searchDebounceTimer = null,
      catalogRequestId = 0;
    let loadMoreObserver = null,
      loadMoreScrollFallback = false,
      autoScrollPaused = false;
    let activePlayerFrame = null,
      currentTvSeasons = [],
      currentTvEpisodes = [],
      isAdvancingEpisode = false,
      similarQueue = [],
      similarQueuePromise = Promise.resolve([]),
      playerEndedHandled = false,
      isAdvancingSimilar = false;

    const tmdbCache = new Map();
    const tmdbPending = new Map();
    const CACHE_TTL = 10 * 60 * 1000;
    const CACHE_MAX_ENTRIES = (typeof IS_TV !== "undefined" && IS_TV) ? 60 : 180;   // 5.43: menos respuestas en RAM en TV
    const MAX_TMDB_PAGE = 500;
    const FALLBACK_IMG =
      "data:image/svg+xml;charset=utf-8,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 400 225%22%3E%3Crect fill=%22%23111%22 width=%22400%22 height=%22225%22/%3E%3Cpath d=%22M180 90v45l40-22.5z%22 fill=%22%23ffffff%22/%3E%3C/svg%3E";

    const $ = (id) => document.getElementById(id);
    const $heroSection = $("hero-section"),
      $heroVideoWrap = $("hero-video-wrap"),
      $heroBg = $("hero-bg"),
      $heroTitle = $("hero-title"),
      $heroYear = $("hero-year"),
      $heroMeta = $("hero-meta"),
      $heroDesc = $("hero-desc"),
      $heroContent = $("hero-content"),
      $heroActions = $("hero-actions"),
      $heroPlayBtn = $("hero-play-btn"),
      $heroDetailsBtn = $("hero-details-btn"),
      $rowsContainer = $("rows-container"),
      $searchInput = $("search-input"),
      $genreContainer = $("genre-filters-container"),
      $loadMoreContainer = $("load-more-container"),
      $modal = $("player-modal"),
      $modalTitle = $("modal-title"),
      $playerView = $("player-view"),
      $serverSwitcher = $("server-switcher"),
      $topBar = $("top-bar"),
      $tvControls = $("tv-controls"),
      $seasonSelect = $("season-select"),
      $episodeSelect = $("episode-select"),
      $disclaimerModal = $("disclaimer-modal"),
      $detailsModal = $("details-modal"),
      $settingsModal = $("settings-modal"),
      $actorModal = $("actor-modal"),
      $filtersModal = $("filters-modal"),
      $offlineBanner = $("offline-banner");