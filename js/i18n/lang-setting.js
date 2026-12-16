/**
 * TatoCine · js/i18n/lang-setting.js (12 dic 2026) — Ajustes → «Idioma»: cambio manual del idioma del perfil activo (9 idiomas).
 *  Por defecto cada perfil nuevo toma el idioma del dispositivo (deviceLang en profile-store.js) y el país sale de la zona horaria.
 *  Aquí se elige otro a mano; se guarda en el perfil y la app se recarga en ese idioma. No aparece para Invitado (siempre usa el del dispositivo).
 */
(function langSetting() {
  if (typeof TC_LANGS === "undefined") return;
  function mount() {
    var anchor = document.querySelector(".settings-option.a11y-option");
    if (!anchor || document.getElementById("settings-lang")) return;
    var p = typeof getActiveProfile === "function" ? getActiveProfile() : null;
    if (!p || p.guest) return;
    var el = document.createElement("div");
    el.className = "settings-option";
    el.id = "settings-lang";
    el.setAttribute("data-adult-only", "");
    var opts = TC_LANGS.map(function (l) { return '<option value="' + l[0] + '"' + (l[0] === UI_LOCALE ? " selected" : "") + ">" + l[1] + "</option>"; }).join("");
    el.innerHTML = '<div><div class="label">' + L("Idioma", "Language") + '</div><div class="sub-label">' + L("De este perfil. Al empezar se usa el del dispositivo.", "For this profile. At first it uses your device language.") + "</div></div>" +
      '<select class="tc-lang-select" id="tc-lang-select" data-i18n="skip" aria-label="' + L("Idioma", "Language") + '">' + opts + "</select>";
    anchor.parentNode.insertBefore(el, anchor);
    el.querySelector("select").addEventListener("change", function () {
      var v = this.value, prof = getActiveProfile();
      if (!prof || prof.guest || typeof tcLangOk !== "function" || !tcLangOk(v) || v === UI_LOCALE) return;
      prof.lang = v;
      try { saveLocalProfiles(); } catch (e) { }
      try { safeStorageSet(profileStorageKey("tatoServer"), defaultServerFor(v)); } catch (e) { }
      if (typeof reloadApp === "function") reloadApp(150); else (typeof tcSelfReload === "function" && tcSelfReload(), location.reload());
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
})();
