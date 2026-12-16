/**
 * TatoCine · js/ui/tv-navigation.js
 * Navegación espacial con mando de TV y teclado, botón Atrás y protección básica del código.
 * Script clásico (sin módulos): comparte el ámbito global con el resto de js/ para que los
 * manejadores inline y las funciones de otras capas sigan funcionando. Orden de carga: ver index.html.
 */
    // ---- Teclado, mando de TV y protección básica del código ----
    var FOCUSABLE = 'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]';
    var LAYER_IDS = ["tc-pin-overlay", "tc-install-overlay", "tc-wizard-overlay", "tc-fav-overlay", "tc-list-overlay", "tc-profile-create-overlay", "stats-modal", "tc-profile-overlay", "actor-modal", "filters-modal", "settings-modal", "details-modal", "disclaimer-modal", "mobile-menu", "player-modal", "tc-update-overlay", "tc-welcome", "tc-reset-overlay", "tc-delprof-overlay", "tc-iarec-overlay", "tc-ads-overlay", "tc-adult-warn", "tc-qr-overlay", "tc-cmd-overlay", "legal-modal", "apps-modal", "tc-adult-lock"];
    /** La capa visible más alta (por z-index), sea la que sea: bienvenida, actualización, aviso legal, selector, cualquier ventana o diálogo. Con el mando, el foco
     *  solo se mueve dentro de ella (antes la bienvenida y la actualización no estaban en la lista y las flechas movían el foco a la página de atrás). */
    function topLayer() {
      var best = null, bz = -Infinity;
      document.querySelectorAll(".modal.open, .tc-profile-create-overlay.open, .tc-kid-lock.open, .tc-welcome.open, #tc-profile-overlay.open").forEach(function (el) {
        var cs = getComputedStyle(el); if (cs.display === "none" || cs.visibility === "hidden") return;
        var z = parseInt(cs.zIndex, 10); if (isNaN(z)) z = 0;
        if (z >= bz) { bz = z; best = el; }
      });
      return best;
    }
    function closeV4Overlay() {
      if ($("tc-fav-overlay").classList.contains("open")) { closeFavPicker(); return true; }
      if ($("tc-list-overlay").classList.contains("open")) { closeListModal(); return true; }
      if ($("stats-modal").classList.contains("open")) { closeStats(); return true; }
      if ($("tc-wizard-overlay").classList.contains("open")) { closeWizard(); return true; }
      if ($("tc-install-overlay").classList.contains("open")) { closeInstallHelp(); return true; }
      return false;
    }
    var HAS_CHECK_VISIBILITY = typeof Element !== "undefined" && typeof Element.prototype.checkVisibility === "function";
    /** Candidatos para las flechas. Se descartan primero por posición (barato): también los que quedan muy a la derecha en las filas de tarjetas; el estilo
     *  solo se consulta en los cercanos, con checkVisibility() donde existe (medido en la TV: 19 → 16 ms por pulsación y ~⅓ menos candidatos). */
    /** 16 dic 2026 («cuando bajo a Continuar viendo me lo pone hasta lo último»): orden fijo, como un tabindex bien hecho. Bajando o subiendo se entra a
     *  cada fila por su PRIMER elemento (o por el último que tocaste en esa fila); antes se bajaba en línea recta y, desde «Ver», lo más cercano era
     *  «Limpiar», en el extremo derecho: un OK ahí borraba el historial. Los botones del título de una fila se alcanzan con → al final de la fila. */
    var ROW_GROUP = ".row-scroll, .details-cast, .similar-scroll, .hero-actions";
    document.addEventListener("focusin", function (e) { var g = e.target && e.target.closest ? e.target.closest(ROW_GROUP) : null; if (g) g.__tcLast = e.target; }, true);
    function rowHead(el) { var h = el && el.closest ? el.closest(".row-header") : null; return h && h.parentNode.querySelector(".row-scroll") ? h : null; }   // solo filas que se deslizan; en cuadrículas el título se navega normal
    /** Al cambiar de grupo en vertical: el elemento por el que se entra. */
    function enterGroup(best, ae, list) {
      var g = best.closest(ROW_GROUP);
      if (g) {
        if (g.contains(ae)) return best;
        var last = g.__tcLast;
        if (last && g.contains(last) && last.offsetParent && !last.disabled) return last;
        var it = g.querySelectorAll(FOCUSABLE);
        for (var i = 0; i < it.length; i++) if (!skipFocus(it[i]) && it[i].offsetParent) { if (g.scrollLeft) g.scrollLeft = 0; return it[i]; }
        return best;
      }
      if (best.parentNode === ae.parentNode || best.classList.contains("nav-item")) return best;
      var br = best.getBoundingClientRect(), mid = br.top + br.height / 2, out = best, left = br.left;      // otra línea de botones o una cuadrícula: el de más a la izquierda
      list.forEach(function (c) { if (c.el.parentNode === best.parentNode && c.r.top < mid && c.r.bottom > mid && c.r.left < left) { left = c.r.left; out = c.el; } });
      return out;
    }
    function skipFocus(el) {
      var c = el.classList;
      return c.contains("row-nav") || c.contains("cast-nav") || c.contains("card-play-btn") || c.contains("row-see-all") || c.contains("hero-arrow") || c.contains("share-card-btn") || c.contains("save-btn") || c.contains("continue-remove-btn") || el.getAttribute("tabindex") === "-1" || (IS_TV && c.contains("hero-dot"));
    }
    function visibleFocusables(scope) {
      var out = [], H = window.innerHeight, W = window.innerWidth;
      scope.querySelectorAll(FOCUSABLE).forEach(function (el) {
        if (skipFocus(el)) return;                                                     // 5.42: los puntos de la portada tampoco son paradas con el mando
        var r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2 || r.bottom < -1500 || r.top > H + 1500 || r.right < -W || r.left > 2 * W) return;
        if (HAS_CHECK_VISIBILITY ? !el.checkVisibility({ visibilityProperty: true, checkVisibilityCSS: true }) : (el.closest("[hidden]") || getComputedStyle(el).visibility === "hidden")) return;
        out.push({ el: el, r: r });
      });
      return out;
    }
    /** Campo de texto de una línea (buscador, nombre de perfil, PIN…) */
    function isTvTextInput(el) {
      return !!el && el.tagName === "INPUT" && /^(text|search|tel|number|password|email|url|)$/.test(el.type || "");
    }
    // TV: al llegar con las flechas a un campo de texto NO se abre el teclado de la pantalla (antes salía solo y tapaba media app); se abre al pulsar OK.
    // Si el foco llega por un toque o un clic (teléfono o ratón), el teclado sale como siempre.
    if (IS_TV) {
      var lastPointer = 0;
      var tvKbAllowed = null;                                                            // campo en el que se pulsó OK: ahí sí sale el teclado
      /** OK sobre el campo: lo vuelve editable y abre el teclado de la TV (en la APK, Android lo muestra con TatoNative; el WebView no lo abre solo con focus()). */
      window.tvOpenKeyboard = function (el) {
        if (el.getAttribute("data-tv-im") !== "1") return;                             // ya abierto (keydown y keyup llegan los dos)
        el.readOnly = false; el.removeAttribute("data-tv-im");
        el.blur(); tvKbAllowed = el; el.focus();                                          // tvKbAllowed DESPUÉS del blur (el focusout lo limpia) y antes del focus (el focusin no vuelve a bloquearlo)
        try { if (window.TatoNative && TatoNative.showKeyboard) TatoNative.showKeyboard(window.__tcNT || ""); } catch (err) { }
      };
      // En el WebView de Android, con el campo en solo lectura el OK a veces llega solo como keyup
      window.addEventListener("keyup", function (e) {
        var el = document.activeElement;
        if (e.key === "Enter" && isTvTextInput(el) && el.getAttribute("data-tv-im") === "1") { e.preventDefault(); tvOpenKeyboard(el); }
      }, true);
      document.addEventListener("pointerdown", function () { lastPointer = Date.now(); }, true);
      document.addEventListener("focusin", function (e) {
        var el = e.target;
        if (isTvTextInput(el) && el !== tvKbAllowed && Date.now() - lastPointer > 800 && !el.readOnly) { el.readOnly = true; el.setAttribute("data-tv-im", "1"); }   // solo lectura: sin teclado y OK sí llega a la página (con inputmode=none el WebView se lo comía)
      }, true);
      document.addEventListener("focusout", function (e) {
        var el = e.target;
        if (el === tvKbAllowed && document.hasFocus()) tvKbAllowed = null;
        if (el && el.getAttribute && el.getAttribute("data-tv-im") === "1") { el.readOnly = false; el.removeAttribute("data-tv-im"); }
      }, true);
      // 5.42 · Al elegir perfil con el mando, el foco quedaba en el <body> (nada seleccionado). Ahora va a «Ver» de la portada en cuanto aparece.
      (function profileFocus() {
        var ov = document.getElementById("tc-profile-overlay"), wasOpen = false;
        if (!ov) return;
        new MutationObserver(function () {
          var open = ov.classList.contains("open");
          if (wasOpen && !open) {
            var tries = 0, t = setInterval(function () {
              var ae = document.activeElement, btn = document.getElementById("hero-play-btn");
              if (ae && ae !== document.body && !ov.contains(ae)) { clearInterval(t); return; }
              if (btn && !btn.disabled && btn.offsetParent) { btn.focus({ preventScroll: true }); clearInterval(t); return; }
              if (++tries > 40) clearInterval(t);
            }, 150);
          }
          wasOpen = open;
        }).observe(ov, { attributes: true, attributeFilter: ["class"] });
      })();
      // Ficha del título: su contenido llega después de abrirla (TMDB) y el foco caía en lo único que había, el enlace «Aviso legal» del final (fuera de la
      // pantalla): OK parecía no hacer nada. En TV el foco espera al botón «Ver» (o «Reanudar») y se pone ahí.
      (function detailsFocus() {
        var dm = document.getElementById("details-modal"), was = false, timer = 0;
        if (!dm) return;
        new MutationObserver(function () {
          var open = dm.classList.contains("open");
          if (open && !was) {
            var tries = 0;
            clearInterval(timer);
            timer = setInterval(function () {
              var b = document.getElementById("details-play-btn"), a = document.activeElement;
              if (!dm.classList.contains("open") || ++tries > 40) { clearInterval(timer); return; }
              var moved = a && dm.contains(a) && a !== b && !a.classList.contains("tc-legal-link") && !a.classList.contains("details-close") && a.getAttribute("data-tv-auto") !== "1";
              if (moved && tries > 1) { clearInterval(timer); return; }               // el usuario ya se movió: no se le roba el foco
              if (b && !b.disabled && b.offsetParent && b.getBoundingClientRect().height > 0) {
                clearInterval(timer);
                b.focus({ preventScroll: true });
                try { b.scrollIntoView({ block: "center" }); } catch (err) { }
              }
            }, 75);
          }
          was = open;
        }).observe(dm, { attributes: true, attributeFilter: ["class"] });
      })();
      // Reproductor (APK de Google TV): el vídeo es un iframe de otro sitio y el mando no puede entrar en él. Mientras #player-modal está abierto, Android dibuja un
      // PUNTERO virtual (flechas = mover, OK = pulsar, Atrás = cerrar); al cerrarse desaparece. Empieza en el centro del vídeo.
      (function playerPointer() {
        var pm = document.getElementById("player-modal"), on = false, back = null;
        if (!pm || !window.TatoNative || !TatoNative.setPointer) return;
        function send(open) {
          var fx = 0.62, fy = 0.4, f = open && (pm.querySelector("#player-view iframe") || document.getElementById("player-view"));
          if (f) { var r = f.getBoundingClientRect(); if (r.width > 10 && r.height > 10) { fx = (r.left + r.width / 2) / window.innerWidth; fy = (r.top + r.height / 2) / window.innerHeight; } }
          try { TatoNative.setPointer(window.__tcNT || "", open, fx, fy); } catch (err) { }
          document.documentElement.classList.toggle("tc-pointer", !!open);           // con el puntero, el aro de foco de un botón del reproductor confundía (CSS lo oculta)
          if (open && pm.contains(document.activeElement)) document.activeElement.blur();
        }
        function sync() {
          var open = pm.classList.contains("open");
          if (open === on) return;
          on = open;
          if (open) {
            back = document.activeElement !== document.body ? document.activeElement : null;   // botón desde el que se abrió (Ver, Reanudar, un episodio…)
            setTimeout(function () { if (on) send(true); }, 120);                 // tras pintar el reproductor (para centrar el puntero en el vídeo)
          } else {
            send(false);
            setTimeout(function () {                                                // al cerrar, el mando vuelve a ese botón (antes quedaba el foco perdido)
              var a = document.activeElement;
              if (a && a !== document.body && !pm.contains(a)) return;
              // Candidatos en orden: el botón desde el que se abrió, «Ver» de la portada y el primer botón visible. Se prueba hasta que uno acepte el foco
              // (la portada rota mientras se ve el vídeo: si el título nuevo es «Próximamente», su «Ver» está desactivado y no lo acepta).
              var l = topLayer(), cands = [back];
              if (!l) cands.push($heroPlayBtn);
              visibleFocusables(l || document).forEach(function (c) { if (!c.el.closest(".search-wrap") && c.r.top > window.innerHeight * 0.12 && c.r.bottom <= window.innerHeight) cands.push(c.el); });
              for (var i = 0; i < cands.length; i++) {
                var t = cands[i];
                if (!t || !document.contains(t) || t.disabled || !t.offsetParent || pm.contains(t)) continue;
                t.focus({ preventScroll: true });
                if (document.activeElement === t) break;
              }
            }, 200);
          }
        }
        new MutationObserver(sync).observe(pm, { attributes: true, attributeFilter: ["class"] });
        sync();
      })();
    }
    // 5.43: desplazamiento suave como Apple TV (en TV también), salvo «Reducir movimiento», alto contraste o navegadores viejos
    function tvSmooth() {
      var b = document.body, h = document.documentElement;
      if (b.classList.contains("rm") || b.classList.contains("hc") || h.classList.contains("tc-br-old") || h.classList.contains("hz-low")) return false;
      try { if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false; } catch (e) { }
      return true;
    }
    function spatialMove(key) {
      var layer = topLayer();
      if (layer && layer.id === "player-modal") {
        if (!document.documentElement.classList.contains("tc-panel") || !window.tcPanelScope) return false;      // con el puntero o el video, las flechas son de js/player/tv-remote.js
        layer = window.tcPanelScope();
      }
      var scope = layer || document;
      var ae = document.activeElement;
      if (!ae || ae === document.body || !scope.contains(ae)) {
        var start = (!layer && $heroPlayBtn && !$heroPlayBtn.disabled && $heroPlayBtn.offsetParent) ? $heroPlayBtn : null;
        if (!start) {                                                                      // sin foco (la vista se volvió a pintar): el primero del contenido, no el menú
          var vf = visibleFocusables(scope), main = layer ? null : vf.filter(function (c) { return c.r.top >= 0 && !c.el.closest(".top-nav") && !rowHead(c.el); })[0];
          start = (main || vf[0] || {}).el;
        }
        if (start) { start.focus(); return true; }
        return false;
      }
      // Distancia entre BORDES (no entre centros): lo que se superpone en el otro eje cuenta como «justo encima/al lado». Antes, desde «Ver», ↑ saltaba al menú
      // porque el centro del buscador (muy ancho) quedaba lejos a la derecha; ahora va al buscador, que está encima.
      var cur = ae.getBoundingClientRect(), cx = cur.left + cur.width / 2, cy = cur.top + cur.height / 2, best = null, bestScore = Infinity;
      var horiz = key === "ArrowLeft" || key === "ArrowRight";
      // 5.43: dentro de una fila de tarjetas, ← → van a la tarjeta vecina por ORDEN (exacto aunque se mantenga presionada la flecha
      // mientras la fila aún se desliza). En los extremos sigue la búsqueda normal.
      var inRow = horiz && ae.classList.contains("card") && ae.parentNode && ae.parentNode.classList && ae.parentNode.classList.contains("row-scroll");
      if (inRow) {
        var sib = key === "ArrowRight" ? ae.nextElementSibling : ae.previousElementSibling;
        while (sib && !(sib.classList.contains("card") && sib.offsetParent)) sib = key === "ArrowRight" ? sib.nextElementSibling : sib.previousElementSibling;
        if (sib) best = sib;
      }
      // 5.42 · Menú superior: ↑ no tiene a dónde ir (antes «se colaba» hacia el buscador de abajo); ↓ baja al buscador o a «Ver».
      if (!layer && ae.classList.contains("nav-item")) {
        if (key === "ArrowUp") return true;
      }
      // 5.42 · Primero la FILA más cercana en la dirección de la flecha y, dentro de ella, la más alineada (como las TV): antes, desde el
      // corazón de la portada, ↑ saltaba al menú (alineado pero lejos) en vez del buscador que está justo encima.
      var band = Infinity, head = rowHead(ae), list = best ? [] : visibleFocusables(scope);
      // Desde un botón del título de la fila («Limpiar»): ↓ y ← vuelven a las tarjetas de esa misma fila
      if (!best && head && (key === "ArrowDown" || key === "ArrowLeft")) {
        var own = head.parentNode.querySelector(".row-scroll"), sibB = key === "ArrowLeft" ? ae.previousElementSibling : null;
        if (sibB && sibB.tagName === "BUTTON" && sibB.offsetParent) best = sibB;
        else if (own) { var lastIn = own.__tcLast; best = lastIn && own.contains(lastIn) && lastIn.offsetParent ? lastIn : own.querySelector('.card, [tabindex="0"], button'); }
      }
      if (!best) {
      if (!horiz) list.forEach(function (c) {
        if (c.el !== ae && rowHead(c.el)) return;
        if (c.el === ae || c.el.contains(ae) || ae.contains(c.el)) return;
        var r = c.r, y = r.top + r.height / 2, d;
        if (key === "ArrowDown") { if (y <= cy + 4) return; d = r.top - cur.bottom; } else { if (y >= cy - 4) return; d = cur.top - r.bottom; }
        if (Math.max(d, 0) < band) band = Math.max(d, 0);
      });
      var bandMax = band + Math.max(28, cur.height * 0.6);
      list.forEach(function (c) {
        if (c.el === ae || c.el.contains(ae) || ae.contains(c.el)) return;
        if (rowHead(c.el) && !(horiz && head)) return;
        var r = c.r, x = r.left + r.width / 2, y = r.top + r.height / 2, prim;
        if (key === "ArrowRight") { if (x <= cx + 4) return; prim = r.left - cur.right; }
        else if (key === "ArrowLeft") { if (x >= cx - 4) return; prim = cur.left - r.right; }
        else if (key === "ArrowDown") { if (y <= cy + 4) return; prim = r.top - cur.bottom; }
        else if (key === "ArrowUp") { if (y >= cy - 4) return; prim = cur.top - r.bottom; }
        else return;
        if (!horiz && Math.max(prim, 0) > bandMax) return;                               // fuera de la fila más cercana
        var gap = horiz ? Math.max(0, Math.max(r.top, cur.top) - Math.min(r.bottom, cur.bottom))      // separación en el eje perpendicular (0 = se superponen)
                        : Math.max(0, Math.max(r.left, cur.left) - Math.min(r.right, cur.right));
        if (horiz && gap > 0) return;                                                    // ← → nunca cambian de línea (antes → desde el corazón bajaba a otra fila)
        var off = horiz ? Math.abs(y - cy) : Math.abs(x - cx);                                         // desempate: el más alineado
        if (!horiz && cur.width > r.width * 1.6) off = Math.abs(r.left - cur.left);                    // 5.42: desde algo ancho (buscador) se alinea por la izquierda: ↓ va a «Ver», no a «Info»
        var score = Math.max(prim, 0) + 3 * gap + 0.08 * off;
        if (score < bestScore) { bestScore = score; best = c.el; }
      });
      if (best && !horiz) best = enterGroup(best, ae, list);
      if (!best && key === "ArrowRight") {                                               // final de la fila: los botones de su título («Limpiar»)
        var rowOf = !head && ae.closest(".row"), hb = rowOf && rowOf.querySelector(".row-header button:not([disabled])");
        if (hb && hb.offsetParent) best = hb;
        else if (document.documentElement.classList.contains("tc-panel") && window.tcPanelToVideo && window.tcPanelToVideo()) return true;
      }
      }
      // Al subir al menú superior, el foco va a la sección en la que estás (p. ej. «Inicio»), no a la que quede más cerca
      if (key === "ArrowUp" && best && best.classList.contains("nav-item") && !ae.classList.contains("nav-item")) {
        var act = best.parentNode && best.parentNode.querySelector(".nav-item.active");
        if (act && act.offsetParent) best = act;
      }
      if (!best) return IS_TV && horiz;                                                  // borde: se queda donde está
      best.focus({ preventScroll: true });
      var row = best.closest && best.closest(".row-scroll, .details-cast, .similar-scroll");
      if (row && horiz) {                                                               // 5.43: dentro de una fila se avanza de una en una, sin recentrar toda la fila
        var rr = row.getBoundingClientRect(), br = best.getBoundingClientRect(), pad = Math.max(24, br.width * 0.35);
        var dx = br.right > rr.right - pad ? br.right - (rr.right - pad) : (br.left < rr.left + pad ? -((rr.left + pad) - br.left) : 0);
        if (dx) { if (tvSmooth() && row.scrollBy) row.scrollBy({ left: dx, behavior: "smooth" }); else row.scrollLeft += dx; }
      } else {
        try { best.scrollIntoView({ block: "center", inline: "nearest", behavior: tvSmooth() ? "smooth" : "auto" }); } catch (e) { best.scrollIntoView(); }
      }
      return true;
    }
    window.addEventListener("keydown", function (e) {
      // Protección básica: sin F12, inspector ni ver código (no aplica en localhost para poder desarrollar).
      if (!IS_LOCAL_DEV) {
        var k = String(e.key || "").toLowerCase();
        var ctrl = e.ctrlKey || e.metaKey;
        if (e.key === "F12" || (ctrl && e.shiftKey && k.length === 1 && "ijcke".includes(k)) || (ctrl && !e.shiftKey && k === "u") || (e.metaKey && e.altKey && k.length === 1 && "ijcu".includes(k))) {
          e.preventDefault();
          e.stopImmediatePropagation();
          return;
        }
      }
      if (document.getElementById("tcw")) return;                                       // 5.39: «Tu mes en TatoCine» atiende sus propias teclas (js/features/wrapped.js)
      // Escape / botón Atrás del mando
      if (e.key === "Escape" || e.key === "BrowserBack" || e.key === "GoBack" || e.keyCode === 461 || e.keyCode === 10009) {
        if (closeV4Overlay()) { e.preventDefault(); e.stopImmediatePropagation(); return; }
        if (e.key !== "Escape") {
          e.preventDefault();
          document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
          return;
        }
      }
      var ae = document.activeElement;
      // Enter / Espacio sobre tarjetas enfocadas
      if ((e.key === "Enter" || e.key === " ") && ae && ae.tagName === "DIV" && /(^|\s)(card|similar-card|cast-item|ep-item|suggest-item|list-card)(\s|$)/.test(ae.className)) {
        e.preventDefault();
        ae.click();
        return;
      }
      // TV: listas del buscador (sugerencias y búsquedas recientes): ↑ ↓ recorren solo la lista (↑ desde la primera vuelve al buscador; ↓ en la última se queda,
      // porque la lista tapa la portada) y «Borrar» se alcanza con → (antes ↑ desde la primera caía en «Borrar» y un OK borraba el historial).
      var pnl = IS_TV && ae && ae.closest ? ae.closest("#recent-searches.open, #search-suggest.open") : null;
      if (pnl && ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].indexOf(e.key) >= 0 && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
        var items = Array.prototype.slice.call(pnl.querySelectorAll(".recent-item, .suggest-item")), idx = items.indexOf(ae), clr = pnl.querySelector("[data-clear]"), to = null;
        if (e.key === "ArrowDown") {
          to = idx < 0 ? items[0] : items[idx + 1];
          if (!to) {                                                                          // ↓ en la última: se cierra la lista y se baja a la portada («Ver» o el primer botón activo)
            pnl.classList.remove("open");
            to = document.querySelector(".hero-actions .hero-btn:not([disabled])") || ae;
          }
        }
        else if (e.key === "ArrowUp") to = idx > 0 ? items[idx - 1] : $searchInput;
        else if (e.key === "ArrowRight") to = idx >= 0 && clr ? clr : ae;
        else to = idx < 0 ? items[0] : ae;
        e.preventDefault(); e.stopImmediatePropagation();
        if (to && to !== ae) to.focus({ preventScroll: true });
        return;
      }
      // TV: un campo de texto (buscador) ya no atrapa el foco. ↑ ↓ siempre salen; ← → salen desde el borde del texto. OK abre el teclado de la TV.
      if (IS_TV && isTvTextInput(ae) && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
        if (e.key === "Enter" && ae.getAttribute("data-tv-im") === "1") { e.preventDefault(); e.stopImmediatePropagation(); tvOpenKeyboard(ae); return; }
        if (e.key === "ArrowDown" && ae.id === "search-input") {                          // ↓ desde el buscador: directo a la primera sugerencia o búsqueda reciente (no a «Borrar»)
          var first = document.querySelector("#search-suggest.open .suggest-item, #recent-searches.open .recent-item");
          if (first && first.offsetParent) { e.preventDefault(); e.stopImmediatePropagation(); first.focus({ preventScroll: true }); return; }
        }
        var len = (ae.value || "").length, s0 = ae.selectionStart, s1 = ae.selectionEnd, edge = s0 == null;
        var leave = e.key === "ArrowUp" || e.key === "ArrowDown" || (e.key === "ArrowLeft" && (edge || (s0 === 0 && s1 === 0))) || (e.key === "ArrowRight" && (edge || (s0 === len && s1 === len)));
        if (leave) {
          if (spatialMove(e.key)) { e.preventDefault(); e.stopImmediatePropagation(); }
          return;
        }
      }
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
        // QA-9: en la TV un <select> cerrado (Idioma en Ajustes) no atrapa ↑ ↓: el foco sigue bajando y OK abre su lista
        var tvSel = IS_TV && ae && ae.tagName === "SELECT" && (e.key === "ArrowUp" || e.key === "ArrowDown");
        if ((isTypingTarget(ae) && !tvSel) || (document.body.classList.contains("cp-active") && !document.body.classList.contains("cp-details"))) return;     // «Decidir en pareja» usa ← → para responder
        if (tvSel) { e.preventDefault(); e.stopImmediatePropagation(); spatialMove(e.key); return; }   // nunca cambia el idioma sin querer
        var kb = false;
        try { kb = !!ae && ae !== document.body && ae.matches(":focus-visible"); } catch (err) { }
        if (IS_TV && ae && ae !== document.body) kb = true;                                // 5.43: en TV el control SIEMPRE navega foco a foco (WebViews sin :focus-visible saltaban ~5 tarjetas)
        var tvIdle = (!ae || ae === document.body) && (IS_TV ? (e.key === "ArrowDown" || e.key === "ArrowUp") : (e.key === "ArrowLeft" || e.key === "ArrowRight"));   // en escritorio, ← → sin foco empiezan a recorrer las filas
        if (kb || tvIdle) {
          if (spatialMove(e.key)) { e.preventDefault(); e.stopImmediatePropagation(); }
        }
      }
    }, true);
    if (!IS_LOCAL_DEV) {
      document.addEventListener("contextmenu", function (e) { if (!isTypingTarget(e.target)) e.preventDefault(); });
    }

/** Mando de juegos (Gamepad API): cruceta = flechas, A = aceptar, B = atrás. Solo se activa cuando se conecta un mando. */
(function gamepadNav() {
  var timer = 0, last = {};
  function press(name, fn) { return function (down) { if (down && !last[name]) fn(); last[name] = down; }; }
  var map = { 12: press("up", function () { spatialMove("ArrowUp"); }), 13: press("down", function () { spatialMove("ArrowDown"); }), 14: press("left", function () { spatialMove("ArrowLeft"); }), 15: press("right", function () { spatialMove("ArrowRight"); }),
    0: press("a", function () { var ae = document.activeElement; if (ae && ae !== document.body) ae.click(); }), 1: press("b", function () { document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); }) };
  function poll() {
    var pads = navigator.getGamepads ? navigator.getGamepads() : [], p = pads && Array.prototype.find.call(pads, function (x) { return x && x.connected; });
    if (!p) { timer = 0; return; }
    Object.keys(map).forEach(function (b) { map[b](!!(p.buttons[b] && p.buttons[b].pressed)); });
    timer = requestAnimationFrame(poll);
  }
  window.addEventListener("gamepadconnected", function () { document.body.classList.add("tv-mode"); if (!timer) timer = requestAnimationFrame(poll); });
})();

/** Botón ATRÁS del mando en la app de Android TV (GoogleTvTatoCine.apk) y en navegadores de TV: cierra lo que esté abierto (como Esc); si no hay nada abierto y no se
 *  está en Inicio, vuelve a Inicio; en Inicio desplazado, vuelve arriba. Devuelve false solo si ya no hay nada que hacer (la app nativa entonces ofrece salir).
 *  La actualización obligatoria y el aviso legal sin aceptar «se tragan» el Atrás (no se pueden saltar). */
window.tcHandleBack = function () {
  try {
    var sf = document.getElementById("tc-srv-fail");                                     // «OPn no respondió»: Atrás = cerrar el aviso (los servidores siguen a la izquierda)
    if (sf && sf.classList.contains("open")) { sf.classList.remove("open"); return true; }
    var sc = document.getElementById("tc-srv-confirm");                                  // «¿Cambiar de servidor?»: Atrás = seguir en el que funciona
    if (sc && sc.classList.contains("open")) { var st = sc.querySelector(".tc-srv-stay"); if (st) st.click(); else sc.classList.remove("open"); return true; }
    if (window.tcRemoteBack && window.tcRemoteBack()) return true;                          // viendo algo: puntero → video → panel → cerrar
    var layer = topLayer(), menu = document.getElementById("mobile-menu");
    if (document.getElementById("tcw")) { document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); return true; }   // 5.39: cierra «Tu mes»
    if (layer && layer.id === "tc-update-overlay") return true;
    if (layer && layer.id === "tc-profile-overlay" && typeof profilePickerRequired !== "undefined" && profilePickerRequired) return false;   // selector al abrir: Atrás = salir de la app (como Netflix)
    if (layer && layer.id === "disclaimer-modal" && layer.classList.contains("is-pending")) return true;
    var sp = document.getElementById("search-suggest"), rs = document.getElementById("recent-searches");
    if (!layer && rs && rs.classList.contains("open") && rs.contains(document.activeElement)) { rs.classList.remove("open"); window.__tcNoRecentOnce = true; var si0 = document.getElementById("search-input"); if (si0) si0.focus({ preventScroll: true }); return true; }
    if (!layer && sp && sp.classList.contains("open")) { if (typeof hideSuggestions === "function") hideSuggestions(); var si = document.getElementById("search-input"); if (si) si.focus({ preventScroll: true }); return true; }
    if (layer || (menu && menu.classList.contains("open"))) { document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); return true; }
    if (typeof currentView !== "undefined" && currentView !== "home" && typeof switchView === "function") { switchView("home"); return true; }
    if ((window.pageYOffset || 0) > 80) { if (window.tcScrollTop) window.tcScrollTop(); var hp = document.getElementById("hero-play-btn"); if (hp && hp.offsetParent) hp.focus({ preventScroll: true }); return true; }
  } catch (e) { }
  return false;
};
