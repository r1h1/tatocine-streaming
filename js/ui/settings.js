/**
 * TatoCine · js/ui/settings.js
 * Ajustes.
 * Script clásico (sin módulos): comparte el ámbito global con el resto de js/ para que los
 * manejadores inline y las funciones de otras capas sigan funcionando. Orden de carga: ver index.html.
 */
    function showSettings() {
      if (typeof isKidProfile === "function" && isKidProfile()) return;   // perfil de niños: sin Ajustes (8 dic 2026)
      // En perfiles infantiles Ajustes solo muestra la copia de seguridad y el QR (el resto es data-adult-only).
      $settingsModal.classList.add("open");
      updateSettingsUI();
      updateLocalAnalyticsUI();
    }
    function closeSettings() {
      $settingsModal.classList.remove("open");
    }
    function clearFavorites() {
      tcConfirm({ title: L("¿Borrar todos tus favoritos?", "Delete all your favorites?"), text: L("Se borran todos los títulos guardados y sus listas quedan vacías.", "All saved titles are removed and your lists become empty.") }, function () {
        safeStorageRemove(profileStorageKey("tatoList"));
        myList = [];
        updateHeroSaveButton(currentHeroMedia);
        closeSettings();
        switchView(currentView, false);
        showToast("Lista borrada");
      });
    }
