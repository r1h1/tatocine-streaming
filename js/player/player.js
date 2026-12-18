/**
 * TatoCine · js/player/player.js
 * Reproductor: servidores, temporadas y episodios, siguiente automático y pantalla completa.
 * Script clásico (sin módulos): comparte el ámbito global con el resto de js/ para que los
 * manejadores inline y las funciones de otras capas sigan funcionando. Orden de carga: ver index.html.
 */
    function updateAutoNextButton() {
      var button = document.getElementById("auto-next-toggle");
      if (!button) return;
      button.textContent = autoNextEpisode ? "Siguiente: ACTIVADO" : "Siguiente: DESACTIVADO";
      button.classList.toggle("on", !!autoNextEpisode);
      button.setAttribute("aria-pressed", autoNextEpisode ? "true" : "false");
    }
    function toggleAutoNextEpisode() {
      autoNextEpisode = !autoNextEpisode;
      safeStorageSet(profileStorageKey("tatoAutoNextEpisode"), JSON.stringify(autoNextEpisode));
      updateAutoNextButton();
      showToast(autoNextEpisode ? "Siguiente episodio automático activado" : "Reproducción automática desactivada");
    }

    function loadEpisodes(s, n) {
      return fetchTMDB("/tv/" + s + "/season/" + n)
        .then(function (d) {
          var eps = tcAiredEpisodes(tcSplitEpisodes(d.episodes || []));      // episodios dobles → Parte 1 / Parte 2 con la numeración de los servidores; sin los aún no emitidos (QA-18)
          if (!currentMedia || currentMedia.type !== "tv" || String(currentMedia.id) !== String(s)) return eps;   // respuesta tardía de otra serie: no pisa la actual
          currentTvEpisodes = eps.slice();
          $episodeSelect.innerHTML = eps
            .map(function (e) {
              return (
                '<option value="' +
                e.episode_number +
                '">Episodio ' +
                e.episode_number +
                ": " +
                escapeHTML(e.name || "") +
                "</option>"
              );
            })
            .join("");
          if (!eps.length)
            $episodeSelect.innerHTML =
              '<option value="1">Episodio 1</option>';
          return eps;
        })
        .catch(function () {
          currentTvEpisodes = [];
          $episodeSelect.innerHTML = '<option value="1">Episodio 1</option>';
          return [];
        });
    }
    function prepareSimilarQueue(media) {
      similarQueue = [];
      playerEndedHandled = false;
      isAdvancingSimilar = false;
      if (!media) {
        similarQueuePromise = Promise.resolve([]);
        return similarQueuePromise;
      }
      var endpoint =
        media.type === "tv" ? "/tv/" + media.id : "/movie/" + media.id;
      var append =
        media.type === "movie"
          ? "&append_to_response=recommendations,similar"
          : "";
      similarQueuePromise = fetchTMDB(endpoint, append)
        .then(function (d) {
          if (media !== currentMedia) return similarQueue;                   // respuesta tardía de otro título: no pisa la cola actual
          var ids = (d.genres || []).map(function (g) {
            return g.id;
          });
          media.genre_ids = ids;
          updateMediaGenres(media, ids);
          if (media.type !== "movie") return similarQueue;
          var list =
            d.recommendations &&
              d.recommendations.results &&
              d.recommendations.results.length
              ? d.recommendations.results
              : d.similar && d.similar.results
                ? d.similar.results
                : [];
          similarQueue = list
            .filter(function (x) {
              return x.id !== media.id;
            })
            .slice(0, 20)
            .map(function (x) {
              var date = x.release_date || "";
              return {
                id: x.id,
                type: "movie",
                title: x.title || "Siguiente película",
                bg: x.backdrop_path || x.poster_path,
                year: date ? date.split("-")[0] : "",
                rating: x.vote_average,
              };
            });
          return similarQueue;
        })
        .catch(function () {
          similarQueue = [];
          return similarQueue;
        });
      return similarQueuePromise;
    }
    function playNextSimilar() {
      if (
        !currentMedia ||
        currentMedia.type !== "movie" ||
        playerEndedHandled ||
        isAdvancingSimilar
      )
        return;
      playerEndedHandled = true;
      isAdvancingSimilar = true;
      similarQueuePromise.then(function () {
        var next = similarQueue.shift();
        if (!next) {
          isAdvancingSimilar = false;
          showToast(
            "La película terminó. No hay otra recomendación disponible.",
          );
          return;
        }
        showToast("Reproduciendo: " + next.title);
        openPlayer(next.id, next.type, next.title, null, null, next.bg);
      });
    }
    function playNextEpisode() {
      if (!autoNextEpisode || !currentMedia || currentMedia.type !== "tv" || isAdvancingEpisode) return;
      var seasonNumber = Number($seasonSelect.value || 0);
      var episodeNumber = Number($episodeSelect.value || 0);
      var nextEpisode = currentTvEpisodes.slice().sort(function (a, b) {
        return Number(a.episode_number) - Number(b.episode_number);
      }).find(function (episode) { return Number(episode.episode_number) > episodeNumber; });
      var serverIndex = SERVERS.findIndex(function (server) { return server.name === preferredServer; });
      if (serverIndex < 0) serverIndex = 0;
      var serverButton = function () { return document.getElementById("server-btn-" + serverIndex); };
      if (nextEpisode) {
        isAdvancingEpisode = true;
        $episodeSelect.value = String(nextEpisode.episode_number);
        showToast("Siguiente episodio: " + (nextEpisode.name || ("Episodio " + nextEpisode.episode_number)));
        var button = serverButton();
        if (button) playEmbed(serverIndex, button);
        isAdvancingEpisode = false;
        return;
      }
      var nextSeason = currentTvSeasons.slice().sort(function (a, b) {
        return Number(a.season_number) - Number(b.season_number);
      }).find(function (season) {
        return Number(season.season_number) > seasonNumber && Number(season.episode_count || 0) > 0 && !(season.air_date && season.air_date > tcTodayKey());
      });
      if (!nextSeason) {
        showToast("Has llegado al último episodio disponible");
        return;
      }
      isAdvancingEpisode = true;
      $seasonSelect.value = String(nextSeason.season_number);
      loadEpisodes(currentMedia.id, nextSeason.season_number).then(function (episodes) {
        if (!episodes || !episodes.length) {
          isAdvancingEpisode = false;
          showToast("No se pudo cargar la siguiente temporada");
          return;
        }
        var first = episodes.slice().sort(function (a, b) {
          return Number(a.episode_number) - Number(b.episode_number);
        })[0];
        $episodeSelect.value = String(first.episode_number);
        showToast("Siguiente temporada: T" + nextSeason.season_number + " · " + (first.name || ("Episodio " + first.episode_number)));
        var button = serverButton();
        if (button) playEmbed(serverIndex, button);
        isAdvancingEpisode = false;
      }).catch(function () {
        isAdvancingEpisode = false;
        showToast("No se pudo cargar la siguiente temporada");
      });
    }

    function isEndedPlayerMessage(raw) {
      var data = raw;
      if (typeof data === "string") {
        try {
          data = JSON.parse(data);
        } catch (e) {
          return /(^|[^a-z_])(ended|video_ended|player_ended)([^a-z_]|$)/i.test(
            data,
          );
        }
      }
      if (!data || typeof data !== "object") return false;
      var eventName = String(
        data.event || data.type || data.name || data.method || "",
      )
        .toLowerCase()
        .replace(/[\s-]/g, "_");
      if (
        [
          "ended",
          "video_ended",
          "player_ended",
          "on_ended",
          "onended",
          "playback_ended",
        ].includes(eventName)
      )
        return true;
      if (
        eventName === "onstatechange" &&
        (data.info === 0 || data.data === 0 || data.playerState === 0)
      )
        return true;
      if (
        data.event === "onStateChange" &&
        (data.info === 0 || (data.info && data.info.playerState === 0))
      )
        return true;
      if (
        data.data &&
        typeof data.data === "object" &&
        isEndedPlayerMessage(data.data)
      )
        return true;
      if (
        data.payload &&
        typeof data.payload === "object" &&
        isEndedPlayerMessage(data.payload)
      )
        return true;
      return false;
    }
    window.addEventListener("message", function (event) {
      if (
        !activePlayerFrame ||
        event.source !== activePlayerFrame.contentWindow
      )
        return;
      if (isEndedPlayerMessage(event.data)) {
        // Falsos «ended» (fin de un anuncio, etc.): si según la duración conocida faltaba mucho, se ignora (nunca salta a mitad
        // del episodio ni de la película; QA-19: antes la guarda solo valía para series).
        // 16 dic 2026: sin duración conocida antes no había guarda y un «ended» falso abría otra película o el siguiente episodio en plena escena.
        var known = typeof watchKnownRuntimeSec === "function" ? watchKnownRuntimeSec() : 0;
        if (watch && !tcEndedLooksReal(known, watch.epSecs)) return;
        if (currentMedia && currentMedia.type === "tv") {
          if (autoNextEpisode) showNextEpisodePrompt();
        } else playNextSimilar();
      }
    });
    function updateFullscreenButton() {
      var btn = $("player-fullscreen-btn");
      if (!btn) return;
      var active = !!document.fullscreenElement && document.fullscreenElement !== document.documentElement;
      var label = btn.querySelector(".fullscreen-label");
      if (label)
        label.textContent = active
          ? "Salir de pantalla completa"
          : "Pantalla completa";
      btn.title = active ? "Salir de pantalla completa" : "Pantalla completa";
      btn.setAttribute("aria-label", btn.title);
    }
    function togglePlayerFullscreen() {
      var target = $playerView;
      if (document.fullscreenElement && document.fullscreenElement !== document.documentElement) {
        if (document.exitFullscreen)
          document.exitFullscreen().catch(function () { });
        return;
      }
      if (target && target.requestFullscreen) {
        target
          .requestFullscreen()
          .then(updateFullscreenButton)
          .catch(function () {
            if (activePlayerFrame && activePlayerFrame.requestFullscreen)
              activePlayerFrame.requestFullscreen().catch(function () {
                showToast(
                  "El navegador no permite pantalla completa en este reproductor.",
                );
              });
            else
              showToast(
                "El navegador no permite pantalla completa en este reproductor.",
              );
          });
      } else if (activePlayerFrame && activePlayerFrame.requestFullscreen)
        activePlayerFrame.requestFullscreen().catch(function () {
          showToast(
            "El navegador no permite pantalla completa en este reproductor.",
          );
        });
      else
        showToast(
          "La pantalla completa no está disponible en este navegador.",
        );
    }
    document.addEventListener("fullscreenchange", updateFullscreenButton);
    /** 7 dic 2026 (decisión del dueño): un servidor que funciona con anuncios (needsAds, UnLimPlay) NO se abre sin preguntar.
     *  «Ver con anuncios» lo desbloquea solo a él (en la app de TV se apaga el bloqueador únicamente para ese reproductor: TatoNative.adsConsent);
     *  «Cambiar de servidor» pasa al siguiente y el bloqueador sigue. La respuesta vale hasta salir de TatoCine. */
    var tcAdsOk = false;
    /** Cierra el aviso de anuncios (Esc, Atrás o al cerrar el reproductor: QA-2). Devuelve true si estaba abierto. */
    function tcCloseAdsOverlay() {
      var o = document.getElementById("tc-ads-overlay");
      if (!o || !o.classList.contains("open")) return false;
      o.classList.remove("open"); o.setAttribute("aria-hidden", "true");
      return true;
    }
    window.tcCloseAdsOverlay = tcCloseAdsOverlay;
    function askAdsConsent(i, b) {
      var o = document.getElementById("tc-ads-overlay");
      if (!o) {
        o = document.createElement("div");
        o.className = "tc-profile-create-overlay"; o.id = "tc-ads-overlay";
        o.setAttribute("role", "alertdialog"); o.setAttribute("aria-modal", "true"); o.setAttribute("aria-labelledby", "tc-ads-title"); o.setAttribute("aria-hidden", "true");
        o.innerHTML = '<section class="tc-profile-create-dialog tc-delprof-dialog"><span class="tc-delprof-ic tc-ads-ic" aria-hidden="true"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="3"/><path d="M10 9l5 3-5 3z"/></svg></span>' +
          '<h3 id="tc-ads-title"></h3><p class="tc-profile-create-subtitle" id="tc-ads-text"></p>' +
          '<div class="tc-profile-create-actions"><button class="tc-profile-cancel-btn" type="button" data-ads="no"></button><button class="tc-profile-create-btn" type="button" data-ads="yes"></button></div></section>';
        document.body.appendChild(o);
      }
      o.querySelector("#tc-ads-title").textContent = L("Este reproductor funciona con anuncios", "This player runs ads");
      o.querySelector("#tc-ads-text").textContent = L("Para poder ver aquí, el servidor muestra sus anuncios. ¿Quieres verlo así o cambiar de servidor?", "To watch here, the server shows its ads. Do you want to watch it like that or switch servers?");
      o.querySelector('[data-ads="no"]').textContent = L("Otro servidor", "Other server");
      o.querySelector('[data-ads="yes"]').textContent = L("Ver con anuncios", "Watch with ads");
      o.onclick = function (e) {
        var btn = e.target.closest && e.target.closest("[data-ads]");
        if (!btn && e.target !== o) return;
        var yes = btn && btn.getAttribute("data-ads") === "yes";
        o.classList.remove("open"); o.setAttribute("aria-hidden", "true");
        if (!$modal.classList.contains("open")) return;                        // el reproductor ya se cerró: nada que reproducir
        if (yes) {
          tcAdsOk = true;
          try { if (window.TatoNative && TatoNative.adsConsent) TatoNative.adsConsent(window.__tcNT || "", true); } catch (eN) { }
          try { if (typeof fb !== "undefined") fb.manual = true; } catch (eM) { }   // es elección de la persona: el respaldo automático no la cambia
          playEmbed(i, b);
          return;
        }
        if (!activePlayerFrame) tcServerFailed(i, "ads");                      // si ya se veía otro servidor, sigue ese; si no, la persona elige
      };
      o.classList.add("open"); o.setAttribute("aria-hidden", "false");
      setTimeout(function () { var f = o.querySelector('[data-ads="no"]'); if (f) f.focus(); }, 60);
    }
    function playEmbed(i, b) {
      if (!$modal.classList.contains("open") || !currentMedia || !b) return;     // QA-1: con el reproductor cerrado nunca se monta un iframe (respuestas tardías)
      if (SERVERS[i] && SERVERS[i].needsAds && !tcAdsOk) { askAdsConsent(i, b); return; }
      if (SERVERS[i] && SERVERS[i].adultAds && typeof isKidProfile === "function" && isKidProfile()) { i = 0; b = document.getElementById("server-btn-0") || b; }   // perfiles infantiles: jamás OP5
      var s = SERVERS[i];
      // Aviso bajo los servidores: UnLimPlay (needsAds) solo funciona si se permiten sus anuncios
      try {
        var hint = document.getElementById("server-hint");
        if (hint) {
          if (!hint.getAttribute("data-base")) hint.setAttribute("data-base", hint.textContent);
          hint.textContent = s && s.needsAds
            ? L("Este servidor funciona con anuncios (aceptaste verlos). Si dice «desactiva el bloqueador», desactiva el de tu navegador para TatoCine o prueba otro servidor.", "This server runs ads (you agreed to watch them). If it says “disable your ad blocker”, disable your browser's blocker for TatoCine or try another server.")
            : hint.getAttribute("data-base");
          hint.classList.toggle("server-hint-warn", !!(s && s.needsAds));
        }
      } catch (eH) { }
      $playerView.innerHTML = "";
      activePlayerFrame = null;
      $serverSwitcher.querySelectorAll(".server-btn").forEach(function (x) {
        x.classList.remove("active");
      });
      b.classList.add("active");
      setPreferredServer(s.name);
      var u = "";
      if (currentMedia.type === "tv") {
        var se = $seasonSelect.value,
          ep = $episodeSelect.value;
        u = s.url(currentMedia.id, currentMedia.type, se, ep);
        saveContinueWatching(currentMedia, se, ep);
      } else {
        u = s.url(currentMedia.id, currentMedia.type);
        saveContinueWatching(currentMedia);
      }
      if (s.resolve) {                                                                           // Algunos proveedores requieren resolver la URL antes de montar el iframe
        var lv = document.createElement("div"); lv.className = "player-loading"; lv.textContent = L("Buscando en " + serverLabel(s.name) + "...", "Searching " + serverLabel(s.name) + "...");
        $playerView.appendChild(lv);
        var tok = playEmbed._tok = {}, med = currentMedia;
        s.resolve(med).then(function (url) {
          if (playEmbed._tok !== tok || currentMedia !== med || !$modal.classList.contains("open")) return;
          lv.remove(); mountFrame(s, url);
          if (typeof armPlayerWatchdog === "function") armPlayerWatchdog(i);
        }).catch(function () {
          if (playEmbed._tok !== tok || currentMedia !== med || !$modal.classList.contains("open")) return;
          lv.remove(); tcServerFailed(i, "missing");
        });
        return;
      }
      playEmbed._tok = null;
      mountFrame(s, u);
    }
    function mountFrame(s, u) {
      var l = document.createElement("div");
      l.className = "player-loading";
      l.textContent = "Conectando con " + serverLabel(s.name) + "...";
      var f = document.createElement("iframe");
      try { if (window.TatoNative && TatoNative.playerUrl) TatoNative.playerUrl(window.__tcNT || "", u); } catch (eN) { }   // APK de TV: sin animaciones dentro del reproductor
      f.src = u;
      f.setAttribute(
        "allow",
        "autoplay; fullscreen; picture-in-picture; encrypted-media",
      );
      if (s && s.provider === "CineFlix") {
        // Replica el embed de la documentación: sin referrerpolicy personalizado.
        // El navegador aplica su política normal; no se fuerzan audio ni subtítulos en la URL.
        f.id = "cineflix-player";
        f.style.position = "absolute";
        f.style.inset = "0";
        f.style.width = "100%";
        f.style.height = "100%";
        f.style.border = "0";
      } else {
        f.setAttribute("referrerpolicy", "origin");
      }
      // 17 dic 2026 (pedido del dueño): los reproductores van SIN sandbox. Antes llevaban sandbox sin allow-popups ni allow-top-navigation para que no
      // abrieran ventanas de anuncios ni sacaran a la persona de TatoCine; ahora sí pueden hacerlo. La app de TV sigue bloqueándolo por su cuenta.
      f.setAttribute("allowfullscreen", ""); f.allowFullscreen = true; f.setAttribute("webkitallowfullscreen", ""); f.style.border = "0";
      f.onload = function () {
        l.style.display = "none";
      };
      setTimeout(function () {
        if (l.isConnected) l.style.display = "none";
      }, 4000);
      $playerView.appendChild(l);
      $playerView.appendChild(f);
      activePlayerFrame = f;
      updateFullscreenButton();
    }
    var tcOpenSeq = 0;                                                            // QA-1: cada apertura/cierre invalida las respuestas de TMDB pendientes
    /** Servidor activo ahora mismo (el elegido a mano aunque aún no esté confirmado; QA-17). */
    function tcActiveServerIdx(fallback) {
      var a = $serverSwitcher.querySelector(".server-btn.active"), n = a ? Number(a.getAttribute("data-i")) : NaN;
      return isFinite(n) && SERVERS[n] ? n : fallback;
    }


    /** Renderiza grupos de idioma visibles, sin un control desplegable adicional. */
    function tcRenderServerGroups(type) {
      var grouped = Object.create(null);
      var seenProviders = Object.create(null);
      SERVERS.forEach(function (server, index) {
        if (server.adultAds && typeof isKidProfile === "function" && isKidProfile()) return;
        // Oculta los proveedores que no aplican a este tipo de contenido o dispositivo.
        var visible = server && typeof server.visible === "function"
          ? server.visible(type)
          : serverAvail(server, type);
        if (!visible) return;

        var group = typeof tcServerGroupOf === "function"
          ? tcServerGroupOf(server)
          : (server.lang || "other");
        var providerKey = String(server.provider || server.name || "").trim().toLowerCase();
        var uniqueKey = group + "::" + providerKey;
        // Evita duplicar un mismo proveedor dentro de la misma sección aunque una
        // futura configuración registre accidentalmente dos códigos equivalentes.
        if (seenProviders[uniqueKey]) return;
        seenProviders[uniqueKey] = true;
        if (!grouped[group]) grouped[group] = [];
        grouped[group].push({ server: server, index: index });
      });

      var groups = Object.keys(grouped).sort(function (a, b) {
        var order = typeof TC_SERVER_GROUP_ORDER !== "undefined" ? TC_SERVER_GROUP_ORDER : [];
        var ai = order.indexOf(a), bi = order.indexOf(b);
        if (ai < 0) ai = 999;
        if (bi < 0) bi = 999;
        return ai - bi;
      });

      $serverSwitcher.innerHTML = groups.map(function (group) {
        var label = typeof tcServerGroupLabel === "function"
          ? tcServerGroupLabel(group)
          : group.toUpperCase();
        var entries = grouped[group].slice().sort(function (a, b) {
          var aCode = String(serverLabel(a.server.name, type) || a.server.name).toUpperCase();
          var bCode = String(serverLabel(b.server.name, type) || b.server.name).toUpperCase();
          var aMatch = aCode.match(/^([A-Z]+)(\d+)?$/);
          var bMatch = bCode.match(/^([A-Z]+)(\d+)?$/);
          if (aMatch && bMatch && aMatch[1] === bMatch[1]) {
            var aNumber = aMatch[2] ? Number(aMatch[2]) : 1;
            var bNumber = bMatch[2] ? Number(bMatch[2]) : 1;
            return aNumber - bNumber;
          }
          return aCode.localeCompare(bCode);
        });
        var buttons = entries.map(function (entry) {
          var server = entry.server, index = entry.index;
          var preferred = server.name === preferredServer ? " preferred" : "";
          var code = escapeHTML(serverLabel(server.name, type));
          var provider = escapeHTML(server.provider || server.name);
          return '<button type="button" class="server-btn' + preferred + '" id="server-btn-' + index + '" data-act="play-server" data-i="' + index + '" title="' + provider + '" aria-label="' + code + ' — ' + provider + '">' +
            server.icon + '<span class="server-btn-copy"><span class="server-btn-code">' + code + '</span><span class="server-btn-provider">' + provider + '</span></span>' +
            "</button>";
        }).join("");

        return '<section class="server-group" data-server-group="' + escapeHTML(group) + '" aria-label="' + escapeHTML(label) + '">' +
          '<h3 class="server-group-title">' + escapeHTML(label) + '</h3>' +
          '<div class="server-group-buttons">' + buttons + '</div>' +
          '</section>';
      }).join("");
    }
    window.openPlayer = function (i, t, ti, season, episode, bg) {
      var seq = ++tcOpenSeq;
      function stale() { return seq !== tcOpenSeq || !$modal.classList.contains("open"); }
      // 11 dic 2026: al abrir desde la portada, una fila o «Seguir viendo» (sin pasar por la ficha) también se avisa si es una gala,
      // premiación, noticiero o programa de entrevistas (casi nunca están en los servidores). Solo un aviso: se reproduce igual.
      try { var tcWhy = window.tcLikelyUnavailable ? window.tcLikelyUnavailable({ title: ti }, t, ti) : ""; if (tcWhy && typeof showToast === "function") showToast(tcWhy); } catch (e) { }
      currentMedia = {
        id: i,
        type: t,
        title: ti,
        bg: bg || null,
        genre_ids: [],
      };
      currentTvSeasons = [];
      currentTvEpisodes = [];
      isAdvancingEpisode = false;
      updateAutoNextButton();
      recordMediaStart(currentMedia, []);
      $modal.classList.add("open");
      document.documentElement.classList.add("tc-playing");                      // el fondo (portada, filas: ~3000 nodos) deja de pintarse mientras se ve (css/21-fluidez.css)
      document.body.style.overflow = "hidden";
      $modalTitle.textContent = ti;
      $playerView.innerHTML = "";
      activePlayerFrame = null;
      prepareSimilarQueue(currentMedia);
      tcRenderServerGroups(t);
      var isAllowedStart = function (server) {
        return serverAvail(server, t) && !(server.adultAds && typeof isKidProfile === "function" && isKidProfile());
      };
      var preferredIdx = SERVERS.findIndex(function (server) {
        return server.name === preferredServer && isAllowedStart(server);
      });
      var startIdx = preferredIdx >= 0 ? preferredIdx : SERVERS.findIndex(isAllowedStart);
      if (startIdx < 0) startIdx = 0;
      if (t === "tv") {
        $tvControls.classList.add("active");
        fetchTMDB("/tv/" + i)
          .then(function (d) {
            if (stale()) throw "stale";
            var se = (d.seasons || []).filter(function (s) {
              return s.season_number > 0;
            });
            currentTvSeasons = se.slice();
            if (!se.length) throw new Error("No hay temporadas");
            $seasonSelect.innerHTML = se
              .map(function (s) {
                return (
                  '<option value="' +
                  s.season_number +
                  '">Temporada ' +
                  s.season_number +
                  "</option>"
                );
              })
              .join("");
            var targetSeason = season || se[0].season_number;
            $seasonSelect.value = targetSeason;
            return loadEpisodes(i, targetSeason).then(function () {
              if (stale()) throw "stale";
              if (episode) $episodeSelect.value = episode;
            });
          })
          .then(function () {
            if (stale()) return;
            $seasonSelect.onchange = function () {
              loadEpisodes(i, $seasonSelect.value).then(function () {
                if (stale()) return;
                var x = tcActiveServerIdx(startIdx);
                playEmbed(x, document.getElementById("server-btn-" + x));
              });
            };
            $episodeSelect.onchange = function () {
              var x = tcActiveServerIdx(startIdx);
              playEmbed(x, document.getElementById("server-btn-" + x));
            };
            playEmbed(
              startIdx,
              document.getElementById("server-btn-" + startIdx),
            );
          })
          .catch(function () {
            if (stale()) return;
            $tvControls.classList.remove("active");
            playEmbed(
              startIdx,
              document.getElementById("server-btn-" + startIdx),
            );
          });
      } else {
        $tvControls.classList.remove("active");
        playEmbed(
          startIdx,
          document.getElementById("server-btn-" + startIdx),
        );
      }
      updateFullscreenButton();
    };
    function closePlayer() {
      tcOpenSeq++;
      tcCloseAdsOverlay();
      if (document.fullscreenElement && document.fullscreenElement !== document.documentElement && document.exitFullscreen)
        document.exitFullscreen().catch(function () { });
      $modal.classList.remove("open");
      document.documentElement.classList.remove("tc-playing");
      $playerView.innerHTML = "";
      activePlayerFrame = null;
      document.body.style.overflow = "";
    }
    window.closePlayer = closePlayer;

registerAction("play-server", function (el) { playEmbed(Number(el.dataset.i) || 0, el); });
