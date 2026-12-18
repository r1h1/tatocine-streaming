/**
 * TatoCine · js/profiles/profile-store.js
 * Perfiles: modelo, almacenamiento, idioma, PIN (hash con sal) y reglas de perfil infantil.
 * Script clásico (sin módulos): comparte el ámbito global con el resto de js/ para que los
 * manejadores inline y las funciones de otras capas sigan funcionando. Orden de carga: ver index.html.
 */
    const PROFILE_STORAGE_KEY = "tatoProfilesV1";
    const ACTIVE_PROFILE_STORAGE_KEY = "tatoActiveProfileV1";
    const PROFILE_SESSION_STORAGE_KEY = "tatoProfileSelectedForSessionV1";
    /** Idioma del dispositivo: español si el primer idioma preferido es español; cualquier otro idioma → inglés. Se usa para los perfiles NUEVOS (y el Invitado). */
    // 12 dic 2026: 9 idiomas (pedido del dueño); 18 dic 2026: + francés, italiano e hindi (12). Código del perfil → nombre nativo. «pt» = portugués de Brasil, «zh» = chino mandarín (simplificado).
    var TC_LANGS = [["es", "Español"], ["en", "English"], ["de", "Deutsch"], ["pt", "Português (BR)"], ["da", "Dansk"], ["tr", "Türkçe"], ["ro", "Română"], ["pl", "Polski"], ["zh", "中文"], ["fr", "Français"], ["it", "Italiano"], ["hi", "हिन्दी"]];
    // «Mi perfil» en los 9 idiomas (ver isDefaultProfileName). Va arriba: initializeLocalProfiles() lo usa al cargar.
    var TC_DEFAULT_PROFILE_NAMES = ["Mi perfil", "My profile", "Mein Profil", "Meu perfil", "Min profil", "Profilim", "Profilul meu", "Mój profil", "我的资料", "Mon profil", "Il mio profilo", "मेरी प्रोफ़ाइल"];
    function tcLangOk(c) { for (var i = 0; i < TC_LANGS.length; i++) if (TC_LANGS[i][0] === c) return true; return false; }
    /** Idioma del dispositivo entre los 9 de la app (el primero de la lista del navegador que esté); cualquier otro → inglés. */
    function deviceLang() {
      try {
        var list = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || navigator.userLanguage || "es"]);
        for (var i = 0; i < list.length; i++) {
          var c = String(list[i] || "").toLowerCase().split(/[-_]/)[0];
          if (c === "nb" || c === "no" || c === "nn") c = "da";        // noruego: el danés se entiende mejor que el inglés
          if (tcLangOk(c)) return c;
        }
        return "en";
      } catch (e) { return "es"; }
    }
    function initializeLocalProfiles() {
      var stored = readLocalJSON(PROFILE_STORAGE_KEY, null);
      if (!Array.isArray(stored) || !stored.length) {
        stored = [{ id: "main", name: "Mi perfil", lang: deviceLang(), createdAt: Date.now() }];
        safeStorageSet(PROFILE_STORAGE_KEY, JSON.stringify(stored));
      }
      stored = stored.filter(function (p) { return p && p.id && p.name; });
      if (!stored.length) stored = [{ id: "main", name: "Mi perfil", lang: deviceLang(), createdAt: Date.now() }];
      // Avatares: se conservan solo los identificadores válidos («a1»…«a10»); los antiguos emojis se retiran sin borrar perfiles ni su actividad.
      stored.forEach(function (p) { if (Object.prototype.hasOwnProperty.call(p, "avatar") && !/^a(10|[1-9])$/.test(String(p.avatar))) delete p.avatar; });
      // Tipo de perfil (adulto/niño) y PIN opcional; los perfiles antiguos pasan a "adulto" sin PIN.
      var migrateLang = false;
      try { migrateLang = !localStorage.getItem("tatoLangMigr12"); localStorage.setItem("tatoLangMigr12", "1"); } catch (e) { }
      stored.forEach(function (p) {
        if (p.kind !== "kid") p.kind = "adult";
        if (!tcLangOk(p.lang)) p.lang = deviceLang();   // 11 dic 2026: sin idioma guardado → el del dispositivo
        if (migrateLang && p.lang === "en" && deviceLang() !== "en" && deviceLang() !== "es") p.lang = deviceLang();   // 12 dic: antes todo lo que no era español quedaba en inglés
        if (TC_DEFAULT_PROFILE_NAMES.indexOf(String(p.name).trim()) !== -1) p.name = "Mi perfil";   // 16 dic: nombre por defecto guardado traducido → vuelve a seguir el idioma
        if (p.id === "main" && p.name === "Yo") p.name = "Mi perfil";       // el perfil principal de usuarios anteriores se llamaba «Yo»: ahora se llama igual que el de los nuevos
        if (!p.pin || typeof p.pin.h !== "string" || typeof p.pin.s !== "string") delete p.pin;
      });
      // «Invitado» existe siempre (no se edita ni se elimina y no guarda nada). El orden es: Mi perfil, los perfiles creados (en el orden en que se crearon) e Invitado AL FINAL.
      var guest = stored.find(function (p) { return p.id === "guest"; }) || { id: "guest", createdAt: Date.now() };
      guest.name = "Invitado";
      guest.kind = "adult";
      guest.guest = true;
      guest.lang = deviceLang();                          // Invitado: el idioma del dispositivo
      delete guest.pin;
      var others = stored.filter(function (p) { return p.id !== "guest"; }).slice(0, 5);   // 6 en total contando al Invitado
      others.sort(function (a, b) { return (a.id === "main" ? 0 : 1) - (b.id === "main" ? 0 : 1); });   // «Mi perfil» siempre primero (sort estable: el resto conserva su orden)
      stored = others.concat([guest]);
      safeStorageSet(PROFILE_STORAGE_KEY, JSON.stringify(stored));
      var active = "";
      try { active = localStorage.getItem(ACTIVE_PROFILE_STORAGE_KEY) || ""; } catch (e) { }
      if (!stored.some(function (p) { return p.id === active; })) active = stored[0].id;
      safeStorageSet(ACTIVE_PROFILE_STORAGE_KEY, active);
      var prefix = "tatoProfile_" + active + "_";
      // El idioma de reproducción es independiente del idioma de la interfaz del perfil.
      // Si ya existía una preferencia global antigua, se conserva para el perfil principal.
      var initialPlaybackLang = "es";
      try {
        var savedPlaybackLang = localStorage.getItem(prefix + "tatoPlaybackLang");
        if (savedPlaybackLang === null && active === "main") {
          savedPlaybackLang = localStorage.getItem("tatoPlaybackLang");
        }
        savedPlaybackLang = String(savedPlaybackLang || "").replace(/^\"|\"$/g, "");
        if (typeof tcPlaybackLangOk === "function" && tcPlaybackLangOk(savedPlaybackLang)) {
          initialPlaybackLang = savedPlaybackLang;
        }
      } catch (e) { }
      var initialPlaybackServer = "OP3";
      try {
        if (typeof tcDefaultServerForLang === "function") {
          initialPlaybackServer = tcDefaultServerForLang(initialPlaybackLang) || "OP3";
        }
      } catch (e) { }
      var legacy = [
        ["tatoList", "[]"],
        ["tatoContinue", "[]"],
        ["tatoLocalAnalyticsV1", '{"items":[]}'],
        ["tatoPlaybackLang", JSON.stringify(initialPlaybackLang)],
        ["tatoServer", JSON.stringify(initialPlaybackServer)],
        ["tatoAutoNextEpisode", "true"]
      ];
      legacy.forEach(function (pair) {
        try {
          if (localStorage.getItem(prefix + pair[0]) === null) {
            var oldValue = active === "main" ? localStorage.getItem(pair[0]) : null;
            safeStorageSet(prefix + pair[0], oldValue === null ? pair[1] : oldValue);
          }
        } catch (e) { safeStorageSet(prefix + pair[0], pair[1]); }
      });
      return { profiles: stored, activeId: active };
    }
    var localProfileSetup = initializeLocalProfiles();
    let localProfiles = localProfileSetup.profiles;
    let activeProfileId = localProfileSetup.activeId;
    var editingLocalProfileId = null;
    var profileBackdropItems = [];
    var profileBackdropIndex = 0;
    var profileBackdropNextIndex = 0;
    var profileBackdropTimer = null;
    var profileBackdropLayerIndex = 0;
    var profileBackdropImageRequest = 0;
    var profileBackdropStarted = false;
    var profileBackdropHasVisibleImage = false;
    var profileBackdropLoading = false;
    var profileBackdropFetchPending = false;
    // El selector se muestra al abrir una sesión nueva (pestaña nueva). Al recargar la página con el perfil ya elegido (y su PIN
    // ya escrito) no se vuelve a pedir; `confirmProfileForSession` guarda esa elección en sessionStorage.
    var profilePickerRequired = (function () {
      try { return sessionStorage.getItem(PROFILE_SESSION_STORAGE_KEY) !== activeProfileId; }
      catch (e) { return true; }
    })();
    function reloadApp(delay) { if (delay) setTimeout(function () { (typeof tcSelfReload === "function" && tcSelfReload(), location.reload()); }, delay); else (typeof tcSelfReload === "function" && tcSelfReload(), location.reload()); }
    function profileStorageKey(key) { return "tatoProfile_" + activeProfileId + "_" + key; }
    function saveLocalProfiles() { return safeStorageSet(PROFILE_STORAGE_KEY, JSON.stringify(localProfiles)); }
    function getActiveProfile() { return localProfiles.find(function (p) { return p.id === activeProfileId; }) || localProfiles[0]; }
    // ---- Idioma de la interfaz del perfil (independiente del idioma de reproducción) ----
    // UI_LOCALE = idioma real del perfil (es, en, de, pt, da, tr, ro, pl, zh, fr, it, hi). UI_LANG/UI_EN siguen siendo «es» o «en»: todo lo que no es español
    // usa el camino del inglés y js/i18n/i18n.js traduce ese inglés al idioma del perfil (diccionarios js/i18n/lang/<código>.json).
    var UI_LOCALE = (function () { var p = getActiveProfile(); return p && tcLangOk(p.lang) ? p.lang : "es"; })();
    var UI_LANG = UI_LOCALE === "es" ? "es" : "en";
    var UI_EN = UI_LANG === "en";
    var TC_BCP47 = { es: "es-MX", en: "en-US", de: "de-DE", pt: "pt-BR", da: "da-DK", tr: "tr-TR", ro: "ro-RO", pl: "pl-PL", zh: "zh-CN", fr: "fr-FR", it: "it-IT", hi: "hi-IN" };
    var TMDB_LANG = TC_BCP47[UI_LOCALE] || "en-US";
    /** Etiqueta para fechas y números (Intl / toLocale…). */
    function tcLocaleTag() { return TC_BCP47[UI_LOCALE] || "es-MX"; }
    // ---- Idioma de REPRODUCCIÓN ----
    // Es independiente de UI_LOCALE: la interfaz puede estar en español y los subtítulos en alemán, por ejemplo.
    // Se guarda por perfil en tatoProfile_<id>_tatoPlaybackLang. Los códigos válidos vienen de config.js.
    function tcPlaybackLanguage(profileId) {
      var targetId = profileId || activeProfileId;
      var value = "";
      try {
        value = String(
          localStorage.getItem("tatoProfile_" + targetId + "_tatoPlaybackLang") || ""
        ).replace(/^\"|\"$/g, "");
      } catch (e) { }
      return typeof tcPlaybackLangOk === "function" && tcPlaybackLangOk(value) ? value : "es";
    }

    /**
     * Guarda la preferencia de reproducción de un perfil.
     * Si el servidor seleccionado no corresponde al nuevo idioma, cambia al predeterminado de ese idioma.
     * No modifica UI_LOCALE ni el idioma de los menús.
     */
    function tcSetPlaybackLanguage(lang, profileId) {
      lang = String(lang || "").toLowerCase().split(/[-_]/)[0];
      if (typeof tcPlaybackLangOk !== "function" || !tcPlaybackLangOk(lang)) return false;

      var targetId = profileId || activeProfileId;
      var profile = Array.isArray(localProfiles)
        ? localProfiles.find(function (p) { return p.id === targetId; })
        : null;
      if (!targetId || (profile && profile.guest)) return false;

      var languageKey = "tatoProfile_" + targetId + "_tatoPlaybackLang";
      var serverKey = "tatoProfile_" + targetId + "_tatoServer";
      var currentServerName = "";

      try {
        currentServerName = String(localStorage.getItem(serverKey) || "").replace(/^\"|\"$/g, "");
        safeStorageSet(languageKey, JSON.stringify(lang));
      } catch (e) {
        return false;
      }

      var currentServer = Array.isArray(SERVERS)
        ? SERVERS.find(function (server) { return server.name === currentServerName; })
        : null;

      // Respeta el servidor manual si ya pertenece al idioma elegido.
      // Si pertenece a otro idioma (o ya no existe), selecciona el servidor predeterminado.
      if (!currentServer || currentServer.lang !== lang) {
        var nextServer = typeof tcDefaultServerForLang === "function"
          ? tcDefaultServerForLang(lang)
          : "OP3";
        if (nextServer) safeStorageSet(serverKey, JSON.stringify(nextServer));
      }

      return true;
    }

    /** Servidor predeterminado del perfil (el activo o el indicado por profileId). */
    function defaultServerFor(profileId) {
      var targetId = profileId || activeProfileId;
      if (Array.isArray(localProfiles) && !localProfiles.some(function (p) { return p.id === targetId; })) {
        targetId = activeProfileId;
      }
      var lang = tcPlaybackLanguage(targetId);
      return typeof tcDefaultServerForLang === "function"
        ? tcDefaultServerForLang(lang)
        : "OP3";
    }
    // ---- Perfiles infantiles, PIN y seguridad local ----
    function isGuestProfile() { var p = getActiveProfile(); return !!p && !!p.guest; }
    /** Solo un perfil adulto (no Niño ni Invitado) administra perfiles. */
    function canManageProfiles() { var p = getActiveProfile(); return !!p && p.kind !== "kid" && !p.guest; }
    /** Nombre mostrado: «Invitado» y el «Mi perfil» por defecto siguen el idioma de la app; un nombre que el usuario escribió se respeta tal cual. */
    // 16 dic 2026: «Mi perfil» en los 9 idiomas. Si alguien editaba el perfil con la app en otro idioma, el campo mostraba
    // la traducción («Profilul meu») y al guardar quedaba como nombre propio para siempre, aunque volviera a español.
    function isDefaultProfileName(n) { return TC_DEFAULT_PROFILE_NAMES.indexOf(String(n || "").trim()) !== -1; }
    function profileDisplayName(p) {
      if (!p) return "";
      if (p.guest) return typeof L === "function" ? L("Invitado", "Guest") : p.name;
      if (isDefaultProfileName(p.name) && typeof L === "function") return L("Mi perfil", "My profile");
      return p.name;
    }
    function isKidProfile() { var p = getActiveProfile(); return !!p && p.kind === "kid"; }
    function adultProfileCount(excludeId) {
      return localProfiles.filter(function (p) { return p.id !== excludeId && p.kind !== "kid" && !p.guest; }).length;
    }
    // Hash simple (cyrb53) con sal: evita guardar el PIN en texto plano. Es una barrera local, no cifrado fuerte.
    function hashPin(pin, salt) {
      var str = salt + ":" + pin, h1 = 0xdeadbeef ^ 7, h2 = 0x41c6ce57 ^ 7;
      for (var i = 0, ch; i < str.length; i++) {
        ch = str.charCodeAt(i);
        h1 = Math.imul(h1 ^ ch, 2654435761);
        h2 = Math.imul(h2 ^ ch, 1597334677);
      }
      h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
      h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
      return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
    }
    function makePin(pin) {
      var salt = Math.random().toString(36).slice(2, 10);
      return { s: salt, h: hashPin(pin, salt) };
    }
    function profileHasPin(p) { return !!(p && p.pin && p.pin.h); }
    var pinCallback = null, pinProfile = null, pinFailures = 0, pinLockedUntil = 0;
    function askProfilePin(profile, callback) {
      if (!profileHasPin(profile)) { callback(); return; }
      pinCallback = callback;
      pinProfile = profile;
      var overlay = document.getElementById("tc-pin-overlay");
      var input = document.getElementById("tc-pin-input");
      var sub = document.getElementById("tc-pin-subtitle");
      var err = document.getElementById("tc-pin-error");
      if (sub) sub.textContent = L("Ingresa el PIN para continuar.", "Enter the PIN to continue.");
      if (err) err.textContent = "";
      if (input) input.value = "";
      overlay.classList.add("open");
      overlay.setAttribute("aria-hidden", "false");
      window.setTimeout(function () { if (input) input.focus(); }, 90);
    }
    function closePinModal() {
      var overlay = document.getElementById("tc-pin-overlay");
      if (overlay) { overlay.classList.remove("open"); overlay.setAttribute("aria-hidden", "true"); }
      var input = document.getElementById("tc-pin-input");
      if (input) input.value = "";
      pinCallback = null;
      pinProfile = null;
    }
    function submitPinModal() {
      var input = document.getElementById("tc-pin-input");
      var err = document.getElementById("tc-pin-error");
      if (!pinProfile || !input) return;
      var wait = pinLockedUntil - Date.now();
      if (wait > 0) { if (err) err.textContent = L("Demasiados intentos. Espera " + Math.ceil(wait / 1000) + " s.", "Too many attempts. Wait " + Math.ceil(wait / 1000) + " s."); return; }
      var value = String(input.value || "").trim();
      if (hashPin(value, pinProfile.pin.s) === pinProfile.pin.h) {
        var cb = pinCallback;
        pinFailures = 0;
        closePinModal();
        if (cb) cb();
        return;
      }
      pinFailures++;
      input.value = "";
      if (pinFailures >= 5) {
        pinFailures = 0;
        pinLockedUntil = Date.now() + 30000;
        if (err) err.textContent = "Demasiados intentos. Espera 30 s.";
      } else if (err) err.textContent = "PIN incorrecto.";
      input.focus();
    }