# Evaluación: mover TatoCine de Vercel a Cloudflare Pages

> Estado (11 dic 2026, 5.53): **listo para subir el MISMO ZIP a Vercel y a Cloudflare Pages.** Hecho: `_redirects` (enlaces cortos /tv, /android, /windows, /xcode, /apps, generado desde vercel.json por `tools/gen-headers.js`), copia limpia en el Service Worker de las páginas que Cloudflare redirige (`/offline.html` → `/offline`), registro de errores con `_worker.js` + `_routes.json` (solo `/api/*`; lo demás lo sirve Cloudflare directo). `_headers` (seguridad y caché) ya era compatible.
> **Pendiente, solo cuando se decida mudar a la gente:** el paso automático de perfiles e historial al dominio nuevo (punto 2 de abajo) y cambiar el dominio de SEO (punto 3). Mientras tanto cada dominio guarda sus propios perfiles; se pueden pasar con «Copiar tus datos (QR)» o (JSON).
>
> **Subir a Cloudflare Pages:** Workers & Pages → Create → Pages → *Upload assets* → nombre `tatocine` → arrastrar el ZIP de producción (`dist/tatocine-<versión>.zip`, el mismo que va a Vercel). Opcional: crear un bucket R2 y enlazarlo como `ERRLOG` (Settings → Bindings → R2) para guardar el registro de errores.
>
> Estado anterior (3 dic 2026): solo evaluación.

## Por qué se evalúa

En el plan Hobby de Vercel, el recurso que puede llegar al tope son las **CDN Requests** (1 M cada 30 días). Uso de los últimos 30 días:

| Recurso | Usado | Límite Hobby | % |
|---|---|---|---|
| CDN Requests | 327 K | 1 M | 33 % |
| CPU del CDN | 2 min 27 s | 1 h | 4 % |
| Fast Data Transfer | 1,03 GB | 100 GB | 1 % |
| Deployment Storage | 39,5 MB | 10 GB | 0,4 % |
| Web Analytics Events | 339 | 50 K | 0,7 % |

- El conteo es de **30 días móviles**: no se reinicia en una fecha fija.
- Si se pasa, Vercel **pausa toda la cuenta Hobby**, no solo el proyecto. Según su documentación, **la pausa no se quita sola**: hay que pedirlo en vercel.com/help o pasar a Pro. Ya ocurrió con TatoTV (agenda en vivo).
- Con el uso actual hay margen para unas **3 veces más tráfico** (de ~160 a ~450–500 visitantes por semana).
- Cada visitante genera muchas peticiones porque la PWA guarda el sitio completo (164 archivos) al instalarse y otra vez con cada versión nueva. Subir varios ZIP el mismo día multiplica las peticiones.

## Opciones consideradas

1. **Round robin con Bitly / redireccionador entre dos cuentas (tatocine y tatocine2):** descartado tal cual. Perfiles, PIN, favoritos e historial viven en `localStorage`, que el navegador separa **por dominio**: alternar dominios = historial distinto en cada uno. Una variante «pegajosa» (cada dispositivo siempre al mismo) funciona, pero si una cuenta se pausa, su gente llega vacía a la otra. Además, varias cuentas Hobby para esquivar límites puede ir contra las reglas de Vercel.
2. **Dominio propio (~10–12 USD/año):** el historial nunca se pierde (mismo dominio siempre) y, si un hosting falla, se apunta a otro en minutos. No reparte carga.
3. **Cloudflare Pages (gratis):** recomendado. Ver abajo.

## Cloudflare Pages

**Plan gratis (según Cloudflare):** peticiones y transferencia **ilimitadas** para archivos estáticos (sujeto a sus términos de uso); hasta 20 000 archivos por sitio; subida por arrastre de hasta 1 000 archivos y 25 MiB por archivo. TatoCine es 100 % estático: 164 archivos, ~640 KB comprimido.

**Lo que ya es compatible:**
- `_headers` (lo genera `tools/gen-headers.js` para Netlify) usa el mismo formato que Cloudflare Pages: seguridad (CSP, HSTS…) y caché funcionan igual. Tiene 17 reglas; el límite es 100.
- `404.html` se usa automáticamente para las páginas que no existen.
- La analítica de Vercel (`js/core/vercel-insights.js`) solo se carga en `*.vercel.app`: en Cloudflare no se carga y no da errores.
- La app de Google TV lleva el sitio dentro de la APK: no depende del hosting.

**Cambios necesarios (no aplicados):**
1. **`sw.js`:** Cloudflare redirige `/offline.html` → `/offline` (URLs sin `.html`). Una respuesta redirigida no se puede servir a una navegación (Safari/Chrome dan error), así que al precachear hay que guardar una copia limpia cuando `res.redirected` (como ya se hace con `index.html` en `putIndex`). En Vercel/Netlify no cambia nada.
2. **Pasar el historial al dominio nuevo** (`js/core/migrate.js`, cargado antes que `js/boot.js`):
   - En `tatocine.vercel.app`: juntar las claves `tato…` de datos del usuario (sin cachés como `tatoSplashBg*`, `tatoVimeos`, `tatoErrLog`), comprimir (`CompressionStream`, deflate-raw) y redirigir a `https://<nuevo>.pages.dev/#tcmig=…`. El fragmento `#` nunca llega a ningún servidor.
   - En el dominio nuevo: aceptar el paquete solo si viene del dominio viejo (`document.referrer`), tiene menos de 10 minutos, el navegador aún no tiene perfiles allí (nunca sobrescribe) y trae solo claves `tato…` con texto. Luego limpiar la dirección y recargar. La app ya valida lo guardado al leerlo.
   - Si el paquete es demasiado grande o el navegador es viejo: ir al dominio nuevo sin datos y usar «Mostrar QR» / copia de seguridad.
   - Salida de emergencia `?nomig=1` para revisar el sitio viejo sin redirigir.
3. **SEO:** actualizar el dominio en `index.html` (canonical/OG), `js/core/seo.js`, `sitemap.xml`, `robots.txt`, `llms.txt` y `llm.txt` (hoy apuntan a `tatocine.netlify.app`).
4. **Analítica:** activar Cloudflare Web Analytics (gratis) si se quieren seguir viendo visitas.

## Pasos propuestos (cuando se decida hacerlo)

1. Crear el proyecto en Cloudflare: *Workers & Pages → Create → Pages → Upload assets*, nombre `tatocine`, y arrastrar el ZIP de producción. Anotar la URL real (si `tatocine` está ocupado, Cloudflare agrega un sufijo).
2. Aplicar los cambios 1–3 con esa URL, nueva versión en el README, `gen-headers` + `stamp` + `package`, pruebas E2E y prueba del ZIP contra TMDB real.
3. Subir **primero** a Cloudflare y validar (portada, ficha, reproductor, sin conexión, PWA).
4. Después subir el mismo ZIP a Vercel: desde ese momento, quien entre a `tatocine.vercel.app` pasa solo al dominio nuevo con sus datos.
5. Mantener Vercel publicado un tiempo para que todos se muden; luego dejarlo como respaldo.

## Riesgos y límites

- **iPhone con TatoCine en la pantalla de inicio:** la app instalada guarda sus datos aparte de Safari; habría que instalarla otra vez desde el dominio nuevo. Para no perder datos en ese caso: «Mostrar QR» / copia de seguridad.
- Dominio nuevo (`*.pages.dev`): los buscadores tardan en reindexar; el dominio viejo deja de recibir visitas propias.
- Los «ilimitados» de Cloudflare están sujetos a sus términos de uso; revisar sus condiciones antes de mudarse.
- Si algún día se compra un dominio propio, conviene apuntarlo a Cloudflare Pages y así no volver a mudar a nadie.

## Fuentes

- [Vercel – Fluid compute pricing (pausa en Hobby)](https://vercel.com/docs/functions/usage-and-pricing)
- [Vercel – Account Plans](https://vercel.com/docs/plans)
- [Vercel Community – Hobby account still paused after monthly usage reset](https://community.vercel.com/t/hobby-account-still-paused-after-monthly-usage-reset/45006)
- [Cloudflare Pages – Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/)
- [Cloudflare blog – Pages: peticiones y transferencia ilimitadas](https://blog.cloudflare.com/big-ideas-on-pages/)
- [Cloudflare changelog – Límite de archivos por sitio](https://developers.cloudflare.com/changelog/post/2026-01-23-pages-file-limit-increase/)
