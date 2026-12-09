/**
 * TatoCine · js/features/favorites-lists.js
 * Favoritos con listas: selector, vista de favoritos y administración de listas.
 * Script clásico (sin módulos): comparte el ámbito global con el resto de js/ para que los
 * manejadores inline y las funciones de otras capas sigan funcionando. Orden de carga: ver index.html.
 */
    // ---- Favoritos con listas ----
    var favLists = readLocalJSON(profileStorageKey("tatoFavLists"), []);
    if (!Array.isArray(favLists)) favLists = [];
    favLists = favLists.filter(function (l) { return l && l.id && l.name; });
    var favFilter = "all", favPickerMedia = null, favPickerAfter = null, editingListId = null;
    // Vista de «Mi cine» (como «Mi lista» de Netflix o la lista de seguimiento de Disney+): tipo (todo / películas / series) y orden, recordados por perfil.
    var favPrefs = (function () {
      var v = readLocalJSON(profileStorageKey("tatoFavView"), null) || {};
      return { type: ["all", "movie", "tv"].indexOf(v.type) > -1 ? v.type : "all", sort: ["recent", "az", "rating", "year"].indexOf(v.sort) > -1 ? v.sort : "recent" };
    })();
    function saveFavPrefs() { safeStorageSet(profileStorageKey("tatoFavView"), JSON.stringify(favPrefs)); }
    /** Aplica el filtro de tipo y el orden elegidos a una lista de títulos (sin tocar la original). «Recientes» = lo último que se agregó va primero. */
    function favApplyView(items) {
      var a = (items || []).filter(function (m) { return favPrefs.type === "all" || (favPrefs.type === "tv" ? m.type === "tv" : m.type !== "tv"); });
      if (favPrefs.sort === "recent") return a.slice().reverse();
      var lang = typeof UI_EN !== "undefined" && UI_EN ? "en" : "es";
      return a.slice().sort(function (x, y) {
        if (favPrefs.sort === "az") return String(x.title || "").localeCompare(String(y.title || ""), lang, { sensitivity: "base" });
        if (favPrefs.sort === "rating") return (Number(y.rating) || 0) - (Number(x.rating) || 0);
        return (parseInt(y.year, 10) || 0) - (parseInt(x.year, 10) || 0);
      });
    }
    function favNoMatch() { return '<p class="fav-empty">' + L("Ningún título coincide con este filtro.", "No titles match this filter.") + "</p>"; }
    function saveFavLists() { return safeStorageSet(profileStorageKey("tatoFavLists"), JSON.stringify(favLists)); }
    function saveMyList() { return safeStorageSet(profileStorageKey("tatoList"), JSON.stringify(myList)); }
    function favListById(id) { return favLists.find(function (l) { return l.id === id; }) || null; }
    function favCount(listId) { return myList.filter(function (m) { return (m.list || null) === (listId || null); }).length; }
    function openOverlay(id) { var o = $(id); o.classList.add("open"); o.setAttribute("aria-hidden", "false"); }
    function closeOverlay(id) { var o = $(id); o.classList.remove("open"); o.setAttribute("aria-hidden", "true"); }
    function renderFavOptions() {
      var html = '<button type="button" class="tc-fav-option" data-list="">General <span>' + favCount(null) + '</span></button>';
      favLists.forEach(function (l) {
        html += '<button type="button" class="tc-fav-option" data-list="' + escapeHTML(l.id) + '" data-i18n="skip">' + escapeHTML(l.name) + ' <span>' + favCount(l.id) + '</span></button>';
      });
      if (favLists.length < 12) html += '<button type="button" class="tc-fav-option tc-fav-option-new" data-new="1">+ Nueva lista</button>';
      $("tc-fav-options").innerHTML = html;
      $("tc-fav-new").hidden = true;
    }
    function openFavPicker(item, after) {
      favPickerMedia = item;
      favPickerAfter = after;
      $("tc-fav-subtitle").textContent = "¿Dónde quieres guardar «" + (item.title || "este título") + "»?";
      renderFavOptions();
      openOverlay("tc-fav-overlay");
      window.setTimeout(function () { var f = $("tc-fav-options").querySelector("button"); if (f) f.focus(); }, 80);
    }
    function closeFavPicker() { closeOverlay("tc-fav-overlay"); favPickerMedia = null; favPickerAfter = null; }
    function commitFavorite(item, listId) {
      var copy = { id: item.id, type: item.type, title: item.title || "Sin título", bg: item.bg || "", rating: Number(item.rating) || 0, year: item.year || "" };
      if (listId) copy.list = listId;
      myList.push(copy);
      saveMyList();
      var l = listId ? favListById(listId) : null;
      showToast(l ? "Guardado en «" + l.name + "»" : "Guardado en Favoritos");
    }
    function pickFavList(listId) {
      var item = favPickerMedia, after = favPickerAfter;
      if (!item) return;
      closeFavPicker();
      commitFavorite(item, listId);
      if (after) after();
    }
    function createFavListNamed(name) {
      name = bkText(name || "", 24);
      if (!name) { showToast("Escribe un nombre para la lista"); return null; }
      if (/^general$/i.test(name) || favLists.some(function (l) { return l.name.toLowerCase() === name.toLowerCase() && l.id !== editingListId; })) {
        showToast("Ya existe una lista con ese nombre");
        return null;
      }
      var l = { id: "l" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: name };
      favLists.push(l);
      saveFavLists();
      return l;
    }
    (function bindFavPicker() {
      $("tc-fav-options").addEventListener("click", function (e) {
        var b = e.target.closest("button");
        if (!b) return;
        if (b.getAttribute("data-new")) {
          $("tc-fav-new").hidden = false;
          var inp = $("tc-fav-new-name");
          inp.value = "";
          inp.focus();
          return;
        }
        pickFavList(b.getAttribute("data-list") || null);
      });
    })();
    /* 8 dic 2026 · «Guardar» de las sagas de la IA: la lista «<saga>» en Mi cine con TODAS sus películas, en orden.
     * Cada título vive en una sola lista: lo que estaba en General o en otra lista pasa a la de la saga (se avisa y se puede deshacer).
     * Si la lista ya existía, volver a guardar la completa y la repara. Al final se comprueba que estén todas. */
    function saveSagaAsList(name, parts) {
      name = bkText(String(name || "").replace(/^Marvel: /, ""), 24) || "Saga";
      var before = { list: myList.map(function (m) { var c = {}; for (var k in m) c[k] = m[k]; return c; }), lists: favLists.slice() };
      var l = favLists.find(function (x) { return String(x.name).toLowerCase() === name.toLowerCase(); }) || null;
      if (!l) { l = { id: "l" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: name }; favLists.push(l); }
      var key = function (m) { return (m.type === "tv" ? "tv" : "movie") + ":" + Number(m.id); };
      var want = [], seen = {};
      (parts || []).forEach(function (m) { var id = m && Number(m.id); if (!id || seen[key(m)]) return; seen[key(m)] = 1; want.push(m); });
      var moved = 0, fromGeneral = 0;
      // Fuera de su sitio actual (General u otra lista) y al final, en el orden de la saga
      myList = myList.filter(function (x) {
        if (!seen[key(x)]) return true;
        if (x.list !== l.id) { if (x.list && favListById(x.list)) moved++; else fromGeneral++; }
        return false;
      });
      want.forEach(function (m) {
        myList.push({ id: Number(m.id), type: m.type === "tv" ? "tv" : "movie", title: bkText(m.title, 120) || "Sin título", bg: m.bg ? bkBg(m.bg) || "" : "", rating: Number(m.rating) || 0, year: m.year ? String(m.year).slice(0, 4) : "", list: l.id });
      });
      var ok = saveFavLists() && saveMyList();
      var inList = myList.filter(function (m) { return m.list === l.id && seen[key(m)]; }).length;
      if (typeof currentHeroMedia !== "undefined" && typeof updateHeroSaveButton === "function") updateHeroSaveButton(currentHeroMedia);
      if (typeof currentView !== "undefined" && currentView === "list") renderFavoritesView();
      return {
        list: l, total: want.length, inList: inList, moved: moved, fromGeneral: fromGeneral, ok: ok,
        undo: function () { myList = before.list; favLists.length = 0; before.lists.forEach(function (x) { favLists.push(x); }); saveFavLists(); saveMyList(); if (currentView === "list") renderFavoritesView(); }
      };
    }
    /* «Borrar todo» de General: primer toque pide confirmar (el botón cambia a «¿Borrar N?»), el segundo borra; con «Deshacer». */
    function clearGeneralFavorites() {
      var n = favCount(null);
      if (!n) return;
      // 8 dic 2026: modal de confirmación de verdad (antes pedía un segundo toque en el mismo botón)
      tcConfirm({ title: L("¿Vaciar General?", "Empty General?"),
        text: L("Se borrarán " + (n === 1 ? "el título" : "los " + n + " títulos") + " de General. Tus listas no se tocan. Podrás deshacerlo justo después.",
          (n === 1 ? "The title" : "The " + n + " titles") + " in General will be removed. Your lists stay as they are. You can undo it right after."),
        ok: L("Sí, borrar " + n, "Yes, delete " + n) }, function () {
        var copy = myList.slice();
        myList = myList.filter(function (m) { return m.list && favListById(m.list); });
        saveMyList();
        if (typeof currentHeroMedia !== "undefined") updateHeroSaveButton(currentHeroMedia);
        renderFavoritesView();
        var msg = L("General vacío · " + n + (n === 1 ? " título borrado" : " títulos borrados"), "General emptied · " + n + " removed");
        if (typeof showToastAction === "function") showToastAction(msg, L("Deshacer", "Undo"), function () { myList = copy; saveMyList(); if (typeof currentHeroMedia !== "undefined") updateHeroSaveButton(currentHeroMedia); if (currentView === "list") renderFavoritesView(); }, 9000);
        else showToast(msg);
      });
    }
    function submitFavNew() {
      var l = createFavListNamed($("tc-fav-new-name").value);
      if (l) pickFavList(l.id);
    }
    function afterFavChange(btn, saved, media) {
      if (media && currentHeroMedia && currentHeroMedia.id === media.id && currentHeroMedia.type === media.type) updateHeroSaveButton(currentHeroMedia);
      if (currentView === "list") { renderFavoritesView(); return; }
      if (btn && btn.isConnected) {
        btn.classList.toggle("saved", saved);
        var svg = btn.querySelector("svg");
        if (svg) svg.setAttribute("fill", saved ? "currentColor" : "none");
      }
    }
    function toggleSave(e, i) {
      e.stopPropagation();
      var btn = e.currentTarget;
      var x = myList.findIndex(function (m) { return m.id === i.id && m.type === i.type; });
      if (x > -1) {
        myList.splice(x, 1);
        saveMyList();
        afterFavChange(btn, false, i);
        return;
      }
      openFavPicker(i, function () { afterFavChange(btn, true, i); });
    };
    function toggleHeroSave(e) {
      if (e) { e.preventDefault(); e.stopPropagation(); }
      var media = currentHeroMedia;
      if (!media || !media.id || !media.type) return;
      var index = myList.findIndex(function (m) { return m.id === media.id && m.type === media.type; });
      if (index > -1) {
        myList.splice(index, 1);
        saveMyList();
        showToast("Eliminado de favoritos");
        afterFavChange(null, false, media);
        return;
      }
      openFavPicker({ id: media.id, type: media.type, title: media.title, bg: media.bg || "", rating: media.rating, year: media.year }, function () {
        afterFavChange(null, true, media);
      });
    };
    // Alta/baja de un favorito desde cualquier superficie (asistente, detalle...). `done(saved)` se llama al terminar.
    function toggleFavoriteMedia(media, done) {
      var index = myList.findIndex(function (m) { return m.id === media.id && m.type === media.type; });
      if (index > -1) {
        myList.splice(index, 1);
        saveMyList();
        showToast("Eliminado de favoritos");
        if (done) done(false);
        return;
      }
      openFavPicker(media, function () { if (done) done(true); });
    }
    // 8 dic 2026 (prueba real: «Universo Marvel (43)» mostraba solo 36 y la carga al bajar no siempre se disparaba): botón «Ver más»
    function markFavTruncated(rest) { favTruncated = true; return '<div class="fav-more-wrap"><button type="button" class="fav-more-btn" data-act="fav-more">' + escapeHTML(L("Ver más", "See more")) + (rest ? " (" + rest + ")" : "") + "</button></div>"; }
    function setFavFilter(id) {
      favLimit = FAV_PAGE; favFilter = id; renderFavoritesView(); }
    function favSection(title, listId, editable) {
      var items = myList.filter(function (m) { return (m.list || null) === (listId || null); }), shown = favApplyView(items);
      var head = '<div class="row-header"><h2 class="row-title"' + (listId ? ' data-i18n="skip"' : "") + '>' + escapeHTML(title) + ' <span class="fav-count">(' + items.length + ')</span></h2>' +
        (listId && favFilter === listId ? '<button type="button" class="fav-close-btn" data-act="fav-filter" data-v="all" aria-label="Cerrar lista" title="Cerrar lista"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg><span>Cerrar lista</span></button>' : "") +
        (!listId && items.length ? '<button type="button" class="fav-close-btn fav-clear-btn" data-act="fav-clear-general" aria-label="' + L("Borrar todos los títulos de General", "Delete everything in General") + '"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg><span>' + L("Borrar todo", "Delete all") + '</span></button>' : "") +
        (editable ? '<button type="button" class="fav-edit-btn" title="Editar lista" aria-label="Editar lista" data-act="open-list" data-id="' + escapeHTML(listId) + '"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z"/></svg></button>' : "") + "</div>";
      // 8 dic 2026: estado vacío con acción (explorar) en vez de solo texto
      if (!items.length) return '<section class="fav-section">' + head + '<p class="fav-empty">Esta lista aún no tiene títulos. Usa el corazón en cualquier título y elige esta lista.</p>' +
        '<p class="fav-empty-act"><button type="button" class="genre-chip chip-primary" data-act="go-movies">' + L("Explorar películas", "Explore movies") + "</button></p></section>";
      if (!shown.length) return '<section class="fav-section">' + head + favNoMatch() + "</section>";
      return '<section class="fav-section">' + head + '<div class="grid-container">' + shown.slice(0, favLimit).map(getCardHTML).join("") + "</div></section>" + (shown.length > favLimit ? markFavTruncated(shown.length - favLimit) : "");
    }
    var FAV_PAGE = 36, favLimit = FAV_PAGE, favTruncated = false;
    var PENCIL_SVG = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z"/></svg>';

    /** Portada de una lista: póster del primer título guardado en ella (se obtiene de TMDB una vez y se recuerda). */
    function listFirstItem(l) { return myList.find(function (m) { return m.list === l.id; }) || null; }
    /** Lista vacía: portada automática según su nombre (género por palabras clave; si no, búsqueda en TMDB; si no, tendencias). */
    var LIST_COVER_HINTS = [
      [/terror|horror|miedo|susto/i, 27], [/comedia|comedy|risa|diver|funny/i, 35], [/romance|amor|love|pareja/i, 10749],
      [/ciencia|sci[- ]?fi|futur|espacio|space/i, 878], [/acci[oó]n|action|pelea/i, 28], [/aventur/i, 12],
      [/animaci|anime|dibujos|cartoon/i, 16], [/drama/i, 18], [/fantas|magia|magic/i, 14], [/misterio|suspen|thriller|intriga/i, 9648],
      [/famil|ni[ñn]os|kids|infantil/i, 10751], [/document/i, 99], [/crimen|crime|polic|mafia/i, 80], [/guerra|war|b[eé]lic/i, 10752],
      [/western|vaquero/i, 37], [/m[uú]sica|music|musical/i, 10402], [/histori/i, 36]
    ];
    function autoListCover(l, el) {
      var tag = "auto:" + l.name.toLowerCase();
      if (l.cover && l.coverFor === tag) { if (el) paintListCover(el, l.cover); return; }
      var genre = null;
      LIST_COVER_HINTS.forEach(function (h) { if (!genre && h[0].test(l.name)) genre = h[1]; });
      var source = genre
        ? fetchTMDB("/discover/movie", "&with_genres=" + genre + "&sort_by=popularity.desc&vote_count.gte=1500&include_adult=false")
        : fetchTMDB("/search/multi", "&include_adult=false&query=" + encodeURIComponent(l.name));
      source.then(function (d) {
        var pool = ((d && d.results) || []).filter(function (x) { return x.poster_path && (!x.media_type || x.media_type === "movie" || x.media_type === "tv"); });
        return pool.length ? pool : fetchTMDB("/trending/movie/week").then(function (t) { return ((t && t.results) || []).filter(function (x) { return x.poster_path; }); });
      }).then(function (pool) {
        if (!pool.length) return;
        var hash = 0; for (var i = 0; i < l.id.length; i++) hash = (hash + l.id.charCodeAt(i)) % 997;
        var pick = pool[hash % Math.min(5, pool.length)];
        l.cover = pick.poster_path;
        l.coverFor = tag;
        saveFavLists();
        if (el && el.isConnected) paintListCover(el, l.cover);
      }).catch(function () { });
    }
    function ensureListCover(l, el) {
      var first = listFirstItem(l);
      if (!first) { autoListCover(l, el); return; }
      var tag = first.type + ":" + first.id;
      if (l.cover && l.coverFor === tag) return;
      fetchTMDB((first.type === "tv" ? "/tv/" : "/movie/") + first.id).then(function (d) {
        var path = d && (d.poster_path || d.backdrop_path);
        if (!path) return;
        l.cover = path;
        l.coverFor = tag;
        saveFavLists();
        if (el && el.isConnected) paintListCover(el, path);
      }).catch(function () { });
    }
    function paintListCover(card, path) {
      var cover = card.querySelector(".list-cover");
      if (!cover) return;
      var img = new Image();
      img.onload = function () { cover.style.backgroundImage = "url('" + IMG_CARD + path + "')"; card.classList.add("has-cover"); };
      img.src = IMG_CARD + path;
    }
    function listCardHTML(l) {
      var count = favCount(l.id), active = favFilter === l.id;
      return '<div class="list-card' + (active ? " active" : "") + '" tabindex="0" role="group" data-list="' + escapeHTML(l.id) + '" data-act="fav-toggle" data-id="' + escapeHTML(l.id) + '" aria-current="' + (active ? "true" : "false") + '" aria-label="' + escapeHTML(l.name) + '">' +
        '<div class="list-cover"></div><div class="list-shade"></div>' +
        '<button type="button" class="fav-edit-btn list-edit" title="Editar lista" aria-label="Editar lista" data-act="open-list" data-id="' + escapeHTML(l.id) + '">' + PENCIL_SVG + '</button>' +
        '<div class="list-info"><div class="list-name" data-i18n="skip">' + escapeHTML(l.name) + ' <span class="list-qty">(' + count + ")</span></div></div></div>";
    }
    function renderFavoritesView() {
      favTruncated = false;
      if (favFilter !== "all" && favFilter !== "general" && favFilter !== "watched" && favFilter !== "later" && !favListById(favFilter)) favFilter = "all";
      var chip = function (id, label, primary) { return '<button class="genre-chip ' + (primary ? "chip-primary " : "") + (favFilter === id ? "active" : "") + '" data-act="fav-filter" data-v="' + id + '">' + label + "</button>"; };
      // «Comparte tus vistas» (imagen 9:16 de «Tu mes en películas» + guardar/compartir) sin pasar por Estadísticas. Va después de «+ Nueva lista». Solo adultos con perfil propio.
      var shareMonth = (isKidProfile() || isGuestProfile()) ? "" :   /* 5.39: también en la app de TV */ '<button type="button" class="genre-chip mi-mes" data-act="open-wrapped"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M16 6l-4-4-4 4M12 2v13"/></svg> ' + L("Comparte tus vistas", "Share your views") + "</button>";
      var toolbar = '<div class="fav-toolbar">' + chip("all", "Todos", true) + chip("general", "General") + chip("watched", "Vistas") + chip("later", L("Ver más tarde", "Watch later") + (laterList.length ? " (" + laterList.length + ")" : "")) +
        '<button class="genre-chip" data-act="start-marathon">' + L("Maratón de películas", "Movie marathon") + '</button>' +
        '<span class="fav-toolbar-gap"></span>' +
        (favLists.length < 12 ? '<button class="genre-chip chip-primary" data-act="open-list" data-id="">+ Nueva lista</button>' : "") + shareMonth +
        '<button class="genre-chip" data-act="open-calendar">' + L("Calendario", "Calendar") + '</button><button class="genre-chip" data-act="open-stats">Estadísticas</button><button class="genre-chip" data-act="open-legal">Legal</button></div>';
      var cards = favLists.length ? '<section class="fav-lists"><div class="row-header"><h2 class="row-title">Mis listas</h2></div><div class="list-cards">' + favLists.map(listCardHTML).join("") + "</div></section>" : "";
      var body = "";
      if (!myList.length && !favLists.length && favFilter !== "later" && favFilter !== "watched") {
        body = emptyStateHTML("favorites", L("Aún no tienes favoritos", "No favorites yet"), L("Toca el corazón de cualquier película, anime o serie para guardarla aquí. También puedes crear listas para organizarlas.", "Tap the heart on any movie, anime or series to save it here. You can also create lists to organize them."), L("Explorar películas", "Explore movies"), "go-movies");
      } else if (favFilter === "all") {
        if (favCount(null) || !favLists.length) body += favSection("General", null, false);
        // Las listas se ven una sola vez, como tarjetas; al tocar una se abre su contenido.
      } else if (favFilter === "watched") body = watchedSection();
      else if (favFilter === "later") body = laterSection();
      else if (favFilter === "general") body = favSection("General", null, false);
      else body = favSection(favListById(favFilter).name, favFilter, false);
      var nm = myList.filter(function (m) { return m.type !== "tv"; }).length, ns = myList.length - nm;
      var plural = function (n, one, many) { return n + " " + (n === 1 ? one : many); };
      var parts = [];
      if (myList.length) { parts.push(UI_EN ? plural(myList.length, "title", "titles") : plural(myList.length, "título", "títulos")); if (nm) parts.push(UI_EN ? plural(nm, "movie", "movies") : plural(nm, "película", "películas")); if (ns) parts.push(plural(ns, "series", "series")); }
      if (favLists.length) parts.push(UI_EN ? plural(favLists.length, "list", "lists") : plural(favLists.length, "lista", "listas"));
      var head = '<header class="fav-head"><h1 class="fav-title">' + L("Mi cine", "My Cinema") + "</h1>" + (parts.length ? '<p class="fav-summary">' + escapeHTML(parts.join(" · ")) + "</p>" : "") + "</header>";
      var seg = function (act, cur, opts) { return '<div class="fav-seg" role="group">' + opts.map(function (o) { return '<button type="button" class="fav-seg-btn' + (cur === o[0] ? " active" : "") + '" data-act="' + act + '" data-v="' + o[0] + '" aria-pressed="' + (cur === o[0]) + '">' + o[1] + "</button>"; }).join("") + "</div>"; };
      var hasAny = myList.length || laterList.length || (typeof watchedList === "function" && watchedList().length);
      var controls = hasAny && (favFilter === "all" || favFilter === "general" || favFilter === "watched" || favFilter === "later" || favListById(favFilter))
        ? '<div class="fav-controls" aria-label="' + L("Filtrar y ordenar", "Filter and sort") + '">' +
          seg("fav-type", favPrefs.type, [["all", L("Todo", "All")], ["movie", L("Películas", "Movies")], ["tv", L("Series", "Series")]]) +
          seg("fav-sort", favPrefs.sort, [["recent", L("Recientes", "Recent")], ["az", "A–Z"], ["rating", L("Mejor valoradas", "Top rated")], ["year", L("Más nuevas", "Newest")]]) + "</div>" : "";
      $rowsContainer.innerHTML = head + toolbar + cards + controls + body;   // 8 dic 2026: «Mis listas» siempre arriba
      // 8 dic 2026 (pedido del dueño): «Continuar viendo» ya NO sale en Mi cine, solo en el Inicio.
      $rowsContainer.querySelectorAll(".list-card").forEach(function (el) {
        var l = favListById(el.getAttribute("data-list"));
        if (!l) return;
        if (l.cover) paintListCover(el, l.cover);
        ensureListCover(l, el);
      });
    }
    function openListModal(id) {
      if (!id && favLists.length >= 12) { showToast("Puedes crear hasta 12 listas"); return; }
      editingListId = id || null;
      var l = id ? favListById(id) : null;
      $("tc-list-title").textContent = l ? "Editar lista" : "Nueva lista";
      $("tc-list-name").value = l ? l.name : "";
      $("tc-list-save-btn").querySelector(".btn-label").textContent = l ? "Guardar" : "Crear";
      $("tc-list-delete-btn").hidden = !l;
      openOverlay("tc-list-overlay");
      window.setTimeout(function () { $("tc-list-name").focus(); }, 80);
    }
    function closeListModal() { closeOverlay("tc-list-overlay"); editingListId = null; }
    function saveListFromModal() {
      var name = $("tc-list-name").value;
      if (!editingListId) {
        var created = createFavListNamed(name);
        if (!created) return;
        closeListModal();
        favFilter = created.id;
        showToast("Lista «" + created.name + "» creada");
        if (currentView === "list") renderFavoritesView();
        return;
      }
      var l = favListById(editingListId);
      if (!l) { closeListModal(); return; }
      var clean = String(name || "").trim().slice(0, 24);
      if (!clean) { showToast("Escribe un nombre para la lista"); return; }
      if (/^general$/i.test(clean) || favLists.some(function (x) { return x.id !== l.id && x.name.toLowerCase() === clean.toLowerCase(); })) { showToast("Ya existe una lista con ese nombre"); return; }
      l.name = clean;
      saveFavLists();
      closeListModal();
      showToast("Lista actualizada");
      if (currentView === "list") renderFavoritesView();
    }
    function deleteListFromModal() {
      var l = favListById(editingListId);
      if (!l) return;
      var n = favCount(l.id);
      // 8 dic 2026 (pedido del dueño): borrar la lista se lleva sus títulos (antes pasaban a General). Con confirmación y «Deshacer».
      tcConfirm({ title: L("¿Borrar la lista «" + l.name + "»?", "Delete the list “" + l.name + "”?"),
        text: n ? L("Se borrará la lista con " + (n === 1 ? "su título" : "sus " + n + " títulos") + ". Podrás deshacerlo justo después.",
          "The list and its " + n + (n === 1 ? " title" : " titles") + " will be removed. You can undo it right after.")
          : L("La lista está vacía.", "The list is empty."),
        ok: L("Sí, borrar", "Yes, delete") }, function () {
        var before = { list: myList.slice(), lists: favLists.slice() };
        myList = myList.filter(function (m) { return m.list !== l.id; });
        favLists = favLists.filter(function (x) { return x.id !== l.id; });
        saveMyList(); saveFavLists();
        if (favFilter === l.id) favFilter = "all";
        closeListModal();
        if (typeof currentHeroMedia !== "undefined") updateHeroSaveButton(currentHeroMedia);
        if (currentView === "list") renderFavoritesView();
        var msg = L("Lista «" + l.name + "» borrada" + (n ? " · " + n + (n === 1 ? " título" : " títulos") : ""), "List “" + l.name + "” deleted" + (n ? " · " + n + " titles" : ""));
        if (typeof showToastAction === "function") showToastAction(msg, L("Deshacer", "Undo"), function () {
          myList = before.list; favLists = before.lists; saveMyList(); saveFavLists();
          if (typeof currentHeroMedia !== "undefined") updateHeroSaveButton(currentHeroMedia);
          if (currentView === "list") renderFavoritesView();
        }, 9000);
        else showToast(msg);
      });
    }

registerAction("fav-filter", function (el) { setFavFilter(el.dataset.v || "all"); });
registerAction("fav-clear-general", function (el) { clearGeneralFavorites(el); });
registerAction("fav-toggle", function (el) { var id = el.dataset.id; setFavFilter(favFilter === id ? "all" : id); });
registerAction("open-list", function (el) { openListModal(el.dataset.id || undefined); });
registerAction("open-stats", function () { openStats(); });
registerAction("fav-more", function () { var y = window.pageYOffset || 0; favLimit += 1000; renderFavoritesView(); window.scrollTo(0, y); });
registerAction("fav-type", function (el) { favPrefs.type = el.dataset.v || "all"; saveFavPrefs(); favLimit = FAV_PAGE; renderFavoritesView(); });
registerAction("fav-sort", function (el) { favPrefs.sort = el.dataset.v || "recent"; saveFavPrefs(); favLimit = FAV_PAGE; renderFavoritesView(); });
