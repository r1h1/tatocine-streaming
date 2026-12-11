/**
 * TatoCine · js/features/legal-hub.js
 * «Legal»: pantalla con cuatro opciones (Legal y no responsabilidad, Código fuente, Créditos, Sitios de terceros),
 * pie legal global al final de cada vista y de las ventanas con scroll, y aviso de terceros debajo del reproductor.
 * La lista de sitios de terceros se genera desde SERVERS (js/core/config.js): si se agrega o quita un servidor, esta pantalla se actualiza sola.
 */
var LEGAL_REPO = "https://github.com/r1h1/tatocine-streaming", LEGAL_AUTHOR_URL = "https://github.com/r1h1/", LEGAL_AUTHOR = "Ma. Ing. Daniel Rivas, Guatemala";

if (typeof i18nAdd === "function") i18nAdd({
  "Legal": "Legal",
  "Aviso legal y descargo de responsabilidad": "Legal notice and disclaimer",
  "Código fuente": "Source code", "Créditos": "Credits", "Sitios de terceros": "Third-party sites",
  "Copiar tus datos (JSON)": "Copy your data (JSON)", "Copiar tus datos (QR)": "Copy your data (QR)",
  "Elige “Mi perfil”": "Choose “My profile”", "Elige un perfil": "Choose a profile", "Mi perfil": "My profile",
  "Puedes editar y crear perfiles. Son locales: solo viven en este dispositivo.": "You can edit and create profiles. They are local: they only live on this device.", "Avatar": "Avatar", "Ocultar": "Hide", "Requisitos": "Requirements", "Cómo instalar": "How to install", "Para computadoras con Windows (instalador .exe).": "For Windows computers (.exe installer).", "Google TV o Android TV 5.0 o superior y la app Downloader (gratis en Google Play) o una memoria USB.": "TV with Google TV or Android TV 5.0 or later, plus the Downloader app (free on Google Play) or a USB drive.", "En la TV, abre Downloader y escribe el enlace de MediaFire del APK.": "On the TV, open Downloader and type the MediaFire link of the APK.", "Cuando lo pida, permite «Instalar apps desconocidas» para Downloader.": "When asked, allow “Install unknown apps” for Downloader.", "Abre el APK descargado y toca Instalar.": "Open the downloaded APK and tap Install.", "Celular o tableta con Android 5.0 o superior.": "Phone or tablet with Android 5.0 or later.", "Descarga el APK desde MediaFire en tu celular.": "Download the APK from MediaFire on your phone.", "Ábrelo y permite «Instalar apps desconocidas» para tu navegador.": "Open it and allow “Install unknown apps” for your browser.", "Toca Instalar.": "Tap Install.", "Windows 10 u 11 de 64 bits.": "Windows 10 or 11, 64-bit.", "Descarga el instalador .exe desde MediaFire.": "Download the .exe installer from MediaFire.", "Ábrelo; si aparece «Windows protegió tu PC», toca «Más información» y luego «Ejecutar de todas formas».": "Open it; if “Windows protected your PC” appears, click “More info” and then “Run anyway”.", "Sigue los pasos y abre TatoCine desde el menú Inicio.": "Follow the steps and open TatoCine from the Start menu.", "Una Mac con macOS 13 o superior y Xcode (gratis en la App Store) para compilarla.": "A Mac with macOS 13 or later and Xcode (free on the App Store) to build it.", "Descarga el proyecto desde MediaFire y descomprímelo.": "Download the project from MediaFire and unzip it.", "Ábrelo en Xcode, elige «My Mac» y pulsa Ejecutar.": "Open it in Xcode, choose “My Mac” and press Run.", "La app queda en tu Mac; la primera vez, clic derecho sobre ella y «Abrir».": "The app stays on your Mac; the first time, right-click it and choose “Open”.", "iOS o iPadOS 16 o superior, una Mac con Xcode, un cable y tu Apple ID (gratis; con una cuenta gratuita la app dura 7 días y se renueva compilándola otra vez).": "iOS or iPadOS 16 or later, a Mac with Xcode, a cable and your Apple ID (free; with a free account the app lasts 7 days and is renewed by building it again).", "Descarga el proyecto desde MediaFire y ábrelo en Xcode en tu Mac.": "Download the project from MediaFire and open it in Xcode on your Mac.", "Conecta el iPhone o iPad, elige tu Apple ID en «Signing & Capabilities» y pulsa Ejecutar.": "Connect the iPhone or iPad, choose your Apple ID under “Signing & Capabilities” and press Run.", "En el equipo: activa el Modo de desarrollador y confía en tu Apple ID en Ajustes → General → VPN y gestión de dispositivos.": "On the device: turn on Developer Mode and trust your Apple ID in Settings → General → VPN & Device Management.", "Descarga TatoCine para cada uno de tus equipos. Cada app funciona por sí sola, directamente en tu dispositivo.": "Download TatoCine for each of your devices. Each app runs on its own, right on your device.", "Próximamente": "Coming soon", "Para televisores con Google TV y Android TV.": "For Google TV and Android TV televisions.", "Para celulares y tabletas Android (APK).": "For Android phones and tablets (APK).", "Para MacBook y computadoras Mac.": "For MacBook and Mac computers.", "Para iPhone y iPad.": "For iPhone and iPad.", "iPhone y iPad": "iPhone and iPad", "Aviso legal, código fuente, créditos y sitios de terceros.": "Legal notice, source code, credits and third-party sites.", "Abrir": "Open", "Hasta 5 perfiles: 4 personas + Invitado.": "Up to 5 profiles: 4 people + Guest."
});

/** Dominios reales de los servicios externos, agrupados por función. */
function legalThirdParty() {
  var players = [];
  try {
    SERVERS.forEach(function (s) {
      var host = new URL(s.url(1, "movie", 1, 1)).hostname;
      if (host && players.indexOf(host) < 0) players.push(host);
    });
  } catch (e) { }
  return [
    { t: L("Catálogo e imágenes", "Catalog and images"), hosts: ["api.themoviedb.org", "image.tmdb.org"] },
    { t: L("Reproductores integrados", "Embedded players"), hosts: players },
    { t: L("Estadísticas anónimas de visitas (sin cookies)", "Anonymous visit statistics (no cookies)"), hosts: ["Vercel Web Analytics", "Vercel Speed Insights"] }
  ];
}

function legalRow(label, sub, control) {
  return '<div class="settings-option"><div><div class="label">' + escapeHTML(label) + '</div><div class="sub-label">' + sub + "</div></div>" + control + "</div>";
}

function renderLegalHub() {
  var groups = legalThirdParty().map(function (g) {
    return '<div class="legal-group"><strong>' + escapeHTML(g.t) + "</strong><ul>" + g.hosts.map(function (h) { return "<li>" + escapeHTML(h) + "</li>"; }).join("") + "</ul></div>";
  }).join("");
  $("legal-body").innerHTML =
    legalRow(L("Legal y no responsabilidad", "Legal and disclaimer"), escapeHTML(L("Aviso legal, descargo de responsabilidad y condiciones de uso.", "Legal notice, disclaimer and terms of use.")),
      '<button type="button" class="danger-btn" data-act="open-disclaimer">' + L("Leer", "Read") + "</button>") +
    legalRow(L("Código fuente", "Source code"), escapeHTML(L("Proyecto de código abierto (GPLv3), gratuito y sin fines de lucro: su autor no obtiene ingresos. Publicado en GitHub.", "Open-source (GPLv3), free, non-profit project: its author earns nothing. Published on GitHub.")),
      '<a class="danger-btn" href="' + LEGAL_REPO + '" target="_blank" rel="noopener noreferrer">' + L("Abrir", "Open") + "</a>") +
    legalRow(L("Créditos", "Credits"), escapeHTML(LEGAL_AUTHOR + L(", creador de la idea, del código fuente y del mantenimiento gratuito de los servidores; no del material audiovisual ni escrito que aquí aparece. Ver «Legal y no responsabilidad».", ", creator of the idea, the source code and the free upkeep of the servers; not of the audiovisual or written material shown here. See “Legal and disclaimer”.")),
      '<a class="danger-btn" href="' + LEGAL_AUTHOR_URL + '" target="_blank" rel="noopener noreferrer">github.com/r1h1</a>') +
    (typeof tcIgButtonHTML === "function" ? legalRow("Instagram", escapeHTML(L("Instagram del creador: novedades, avisos y un lugar para contarme errores o ideas.", "The creator's Instagram: news, notices and a place to tell me about bugs or ideas.")), tcIgButtonHTML()) : "") +
    legalRow(L("Sitios de terceros", "Third-party sites"), escapeHTML(L("Catálogo, reproductores y tráileres que usa TatoCine.", "Catalog, players and trailers used by TatoCine.")),
      '<button type="button" class="danger-btn" data-act="legal-third" aria-expanded="false" aria-controls="legal-third">' + L("Ver", "View") + "</button>") +
    '<section class="legal-third" id="legal-third" hidden>' + groups +
    "<p>" + escapeHTML(L(
      "Los reproductores y servicios externos que aparecen en TatoCine son operados por terceros. TatoCine no controla sus servidores, disponibilidad, anuncios, privacidad, licencias ni el contenido que puedan mostrar. La integración de un iframe no constituye una verificación ni una garantía de que el contenido esté autorizado. Antes de utilizar un servicio externo, cada usuario debe revisar sus términos, avisos y la legislación aplicable. TatoCine no reclama derechos sobre contenido de terceros.",
      "The players and external services shown in TatoCine are operated by third parties. TatoCine does not control their servers, availability, ads, privacy, licenses or the content they may show. Embedding an iframe is neither a verification nor a guarantee that the content is authorized. Before using an external service, each user should review its terms, notices and the applicable law. TatoCine claims no rights over third-party content.")) + "</p>" +
    "</section>" +
    // Atribución de TMDB siempre visible: logotipo oficial (icons/tmdb/tmdb-logo.svg, de themoviedb.org/about/logos-attribution) + aviso exigido
    '<p class="legal-tmdb"><img src="icons/tmdb/tmdb-logo.svg" alt="The Movie Database (TMDB)" width="164" height="21" loading="lazy" decoding="async"><span>' +
    escapeHTML(L("Este producto usa la API de TMDB, pero no está avalado ni certificado por TMDB.", "This product uses the TMDB API but is not endorsed or certified by TMDB.")) + "</span></p>";
}

function openLegalHub() {
  renderLegalHub();
  $("legal-modal").classList.add("open");
  var c = $("legal-modal").querySelector(".modal-close"); if (c) setTimeout(function () { c.focus(); }, 60);
}
function closeLegalHub() { $("legal-modal").classList.remove("open"); }
registerAction("open-legal", openLegalHub);
registerAction("close-legal", closeLegalHub);
/* Apps (menú principal, en lugar de Legal): pantalla completa con las descargas (Google TV, Android, Windows, Mac, iPhone/iPad) — «Próximamente» */
function renderAppsView() {
  var tpl = $("tc-apps-tpl"); if (!tpl) return;
  var html = tpl.innerHTML;
  $rowsContainer.innerHTML = '<section class="fav-section tc-apps-page"><header class="fav-head"><h1 class="fav-title">Apps</h1></header>' + html + "</section>";
}
function openAppsModal() { switchView("apps"); }
registerAction("open-apps", openAppsModal);
registerAction("app-how", function (el) {
  var more = el && el.parentNode && el.parentNode.querySelector(".tc-app-more"); if (!more) return;
  var open = more.hidden; more.hidden = !open; el.setAttribute("aria-expanded", String(open));
  el.textContent = open ? L("Ocultar", "Hide") : L("Cómo instalar", "How to install");
});
registerAction("menu-apps", function () { var mm = $("mobile-menu"); if (mm && mm.classList.contains("open") && typeof toggleMenu === "function") toggleMenu(); openAppsModal(); });
document.addEventListener("keydown", function (e) {
  if (e.key !== "Escape") return;
  var l = $("legal-modal");
  if (l && l.classList.contains("open")) { closeLegalHub(); e.stopImmediatePropagation(); }
}, true);
registerAction("open-disclaimer", function () { showDisclaimer(); });
registerAction("legal-third", function (el) {
  var box = $("legal-third"), open = box.hidden; box.hidden = !open;
  if (el) el.setAttribute("aria-expanded", String(open));
  if (open) box.scrollIntoView({ block: "nearest", behavior: "auto" });
});

/* ---------- Pie legal: al final de cada vista y de las ventanas con scroll (nunca fijo ni sobre controles) ---------- */
function legalFooterHTML(cls) {
  return '<div class="' + cls + '"><button type="button" class="tc-legal-link" data-act="open-disclaimer">' + L("Aviso legal y descargo de responsabilidad", "Legal notice and disclaimer") + "</button></div>";
}
(function mountLegalExtras() {
  // 7 dic 2026: sin pie «Aviso legal y descargo de responsabilidad» en las pantallas; Legal vive en Mi cine (botón) y en Ajustes (fila).
  // Aviso de terceros debajo del iframe del reproductor (fuera del iframe y sin empujar la X fuera de pantalla)
  var view = $("player-view");
  if (view && !document.querySelector(".player-notice")) {
    var side = document.getElementById("player-side");                                    // en pantallas grandes va en la columna derecha (css/26-player.css); en móvil, el orden la deja bajo el vídeo
    (side || view).insertAdjacentHTML(side ? "beforeend" : "afterend", '<aside class="player-notice" role="note">' + escapeHTML(L(
      "TatoCine no controla, monetiza, muestra anuncios propios ni tiene injerencia alguna sobre el contenido aquí mostrado por los reproductores de terceros. Los sitios integrados son servicios de terceros y sus políticas, contenidos, licencias y disponibilidad dependen de sus operadores. TatoCine no cobra por los anuncios de esos proveedores ni garantiza la legitimidad del contenido incrustado. Recomendamos revisar la privacidad del navegador y utilizar herramientas de protección de rastreo de confianza, como Brave, si así lo prefieres.",
      "TatoCine does not control, monetize, show its own ads or have any say over the content shown here by third-party players. The embedded sites are third-party services and their policies, content, licenses and availability depend on their operators. TatoCine does not charge for those providers' ads nor guarantees the legitimacy of the embedded content. We recommend reviewing your browser privacy and using a trusted tracking-protection tool, such as Brave, if you wish.")) + "</aside>");
  }
})();
