# TatoCine · Matriz de pruebas antes de cada versión

Checklist para recorrer **antes de publicar** una versión. Marque cada casilla en una copia (o en el mensaje del commit de la versión).
Lo automático va primero; lo manual solo se puede comprobar en el equipo real.

## 1. Automático (en la Mac, antes de construir)
- [ ] `for t in tests/*.test.js; do node $t; done`: todo en verde (unitarias, compatibilidad con Chromium 68, IA, presupuesto de rendimiento).
- [ ] e2e con TMDB real: `E2E_ROOT=<copia con la clave> node tests/e2e/run.js` (y `ONLY=regex` para repetir una sola).
- [ ] Accesibilidad: `node tests/e2e/a11y.js` (axe: sin problemas graves ni críticos en Inicio, Mi cine, ficha + análisis IA, TatoCine IA y Ajustes).
- [ ] `node tools/stamp.js` y `bash ~/TatoCine-firma/rebuild.sh`; revisar el paquete `dist/site` (carga diferida de la IA y del resumen del mes).
- [ ] Firma de los APK: `apksigner verify --print-certs` debe dar el SHA-256 de siempre (nunca regenerar el keystore).

## 2. Manual por equipo

| Equipo | Qué revisar | ✓ |
|---|---|---|
| **TV Xiaomi / Google TV** (Chromium antiguo, APK) | Arranque, filas, foco visible siempre, «Atrás» cierra lo último y vuelve a la tarjeta, reproductor y cambio de servidor, micrófono de TatoCine IA **hablando** | |
| **Android de gama baja** (APK) | Fluidez del inicio y de la ficha, sin tirones; modo ligero | |
| **iPhone SE** (pantalla pequeña) | Nada cortado: ficha, «Analizar con IA», TatoCine IA, Ajustes, formulario de perfil | |
| **iPhone 18 Pro** (simulador y real) | Isla dinámica / zona segura en vertical y horizontal; vibración (háptica) en la app | |
| **iPad** | Diseño a pantalla grande, teclado externo | |
| **App de Mac** | Instalación en /Applications, Centro de control con lo que se está viendo | |
| **Safari Mac** | Reproducción, PWA, IA con voz | |
| **Chrome Windows** (instalador) | Instalación, reproducción, pantalla completa | |

## 3. Después de publicar
- [ ] La web en producción muestra la versión nueva (`build.json`) y la portada carga.
- [ ] Los enlaces cortos /tv /android /windows /xcode bajan los archivos de la versión nueva.
- [ ] Revisar el registro compacto de errores de la web y de las apps al día siguiente.
