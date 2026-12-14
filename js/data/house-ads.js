/**
 * TatoCine · js/data/house-ads.js — APPS DEL CREADOR DE TATOCINE (12 dic 2026, pedido del dueño).
 * ─────────────────────────────────────────────────────────────────────────────────────────────────────
 *  Solo se muestran en la pestaña **Apps**, en el bloque «Del creador de TatoCine» (js/features/house-ads.js). Ya NO hay anuncios en Inicio,
 *  secciones, ficha, Ajustes ni ventanas: la única ventana que queda es «Sígueme en Instagram» (js/features/follow-ig.js).
 *  Cada app: nombre, texto (es/en; los demás idiomas salen del diccionario de traducciones a partir del inglés), icono (icons/ads/…),
 *  y enlace (12 dic 2026: solo TiniTravel, UtzScan (antes UFOScan) y TuTuQui, pedido del dueño).
 */
var TC_HOUSE_ADS = {
  title: { es: "Del creador de TatoCine", en: "From the creator of TatoCine" },
  sub: { es: "Otras apps hechas por el mismo creador de TatoCine. No son anuncios de terceros.", en: "Other apps made by the same creator of TatoCine. Not third-party ads." },
  by: { es: "Por el creador de TatoCine", en: "By the creator of TatoCine" },
  cta: { es: "Conocer", en: "Learn more" },
  items: [
    { id: "tinitravel", name: "TiniTravel", icon: "icons/ads/tinitravel.png", url: "https://tinitravel.vercel.app",
      text: { es: "Planea tu viaje: itinerario, visas, boletos y documentos en un solo lugar.", en: "Plan your trip: itinerary, visas, tickets and documents in one place." } },
    { id: "ufoscan", name: "UtzScan", icon: "icons/ads/ufoscan.png", url: "",   // 14 dic 2026: ufoscan.vercel.app es de OTRA persona; UtzScan no tiene web pública (el dueño no la publica en Vercel)
      text: { es: "Escanea un papel y conviértelo en PDF, texto o tarjetas para estudiar. Todo en tu dispositivo.", en: "Scan a paper and turn it into a PDF, text or study cards. All on your device." } },
    { id: "tutuqui", name: "TuTuQui", icon: "icons/ads/tutuqui.png", url: "https://tuqui-frontend.onrender.com/",
      text: { es: "Decisiones financieras más claras para Guatemala.", en: "Clearer financial decisions for Guatemala." } }
  ]
};
