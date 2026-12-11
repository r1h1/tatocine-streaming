/**
 * TatoCine · js/data/house-ads.js (11 dic 2026) — ANUNCIOS PROPIOS (apps del creador, no de terceros).
 * ─────────────────────────────────────────────────────────────────────────────────────────────────────
 *  Para ENCENDERLOS: cambia `enabled: false` → `enabled: true`, ejecuta `node tools/stamp.js` y vuelve a empaquetar.
 *  Para VERLOS sin encenderlos (solo en tu navegador): abre el sitio con ?tcads=1 al final de la dirección
 *  (se recuerda en ese navegador; ?tcads=0 lo quita).
 *  Cada anuncio: nombre, texto (es/en), botón (es/en), enlace al producto, icono (icons/ads/…) y color de acento.
 *  Cuando la app tenga su página o su tienda, cambia `url` por ese enlace. Mientras tanto apuntan al Instagram del creador.
 *  `slots`: dónde puede salir cada uno → home (entre filas de la portada), list (al final de búsquedas, secciones y Mi cine),
 *  details (al final de la ficha de una película o serie) y settings (al final de Ajustes). Nunca en el reproductor, el
 *  selector de perfiles, perfiles Niño ni televisores.
 */
var TC_HOUSE_ADS = {
  enabled: false,
  label: { es: "Anuncios propios", en: "Own ads" },
  items: [
    {
      id: "tinitravel", name: "TiniTravel", icon: "icons/ads/tinitravel.png", accent: "#A8E66A",
      text: { es: "Planea tu viaje: itinerario, visas, boletos y documentos en un solo lugar. Muy pronto, para todo el mundo.", en: "Plan your trip: itinerary, visas, tickets and documents in one place. Coming soon, worldwide." },
      cta: { es: "Conocer", en: "Learn more" },
      url: "https://www.instagram.com/tatodrh",
      slots: ["home", "list", "details", "settings"]
    },
    {
      id: "ufoscan", name: "UFOScan", icon: "icons/ads/ufoscan.png", accent: "#7CF2C4",
      text: { es: "Escanea un papel y conviértelo en un PDF impecable, texto, apuntes o tarjetas para estudiar. Todo en tu teléfono. Muy pronto.", en: "Scan a paper and turn it into a clean PDF, text, notes or study cards. All on your phone. Coming soon." },
      cta: { es: "Conocer", en: "Learn more" },
      url: "https://www.instagram.com/tatodrh",
      slots: ["home", "list", "details", "settings"]
    }
  ]
};
