/**
 * TatoCine · js/player/servers.js
 * Preferencia de servidor de reproducción por perfil.
 * El idioma de reproducción es independiente del idioma de la interfaz.
 */
function setPreferredServer(name) {
  var server = Array.isArray(SERVERS)
    ? SERVERS.find(function (item) { return item.name === name; })
    : null;

  if (!server) {
    if (typeof showToast === "function") showToast("Servidor no disponible");
    return false;
  }

  // Cuando la persona elige manualmente un servidor asociado a un idioma,
  // sincroniza la preferencia de reproducción con ese idioma.
  // Los proveedores genéricos (lang: null) no cambian PLAYBACK_LANGUAGE.
  if (
    server.lang &&
    server.lang !== PLAYBACK_LANGUAGE &&
    typeof setPlaybackLanguage === "function"
  ) {
    setPlaybackLanguage(server.lang);
  }

  preferredServer = name;
  safeStorageSet(profileStorageKey("tatoServer"), JSON.stringify(name));
  updateSettingsUI();
  return true;
}

function updateSettingsUI() {
  var el = $("preferred-server-label");
  if (el) {
    el.textContent = preferredServer
      ? serverLabel(preferredServer, "movie")
      : "Ninguno";
  }
}

function resetPreferredServer() {
  preferredServer = defaultServerFor();
  safeStorageSet(
    profileStorageKey("tatoServer"),
    JSON.stringify(preferredServer)
  );
  updateSettingsUI();
  showToast("Servidor predeterminado restaurado");
}