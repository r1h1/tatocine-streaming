#!/usr/bin/env bash
# TatoCine · android-tv/build.sh
# Genera GoogleTvTatoCine.apk (Google TV / Android TV, también teléfonos y tabletas) SIN Gradle, solo con el Android SDK: aapt2 → javac → d8 → zipalign → apksigner.
# La app web va DENTRO de la APK (assets/site, el mismo contenido del ZIP de producción: node tools/package.js).
#
# Uso:  bash android-tv/build.sh [/ruta/al/keystore.jks]
#   · Firma: keystore en $TATO_KEYSTORE (o el argumento; por omisión ~/TatoCine-firma/tatocine-release.jks), alias «tatocine», contraseña en el archivo
#     $TATO_KEYPASS_FILE (por omisión ~/TatoCine-firma/clave.txt). GUARDA ESA CARPETA: sin la misma firma la TV no acepta actualizar la app
#     (habría que desinstalarla, y se pierden perfiles y favoritos guardados en ella).
#   · 14 dic 2026 (QA-15): si el keystore no existe, el script FALLA (nunca crea una firma nueva por un error de ruta). Crear una firma nueva
#     solo con TATO_NEW_KEYSTORE=1 explícito, y nunca sobrescribe un archivo de contraseña existente. Tras firmar se comprueba que el
#     certificado sea el de siempre (SHA-256 que empieza por $TATO_CERT_SHA256, por omisión 96f325929fad7ef8c88dc2).
#   · Plataforma de compilación: $TATO_PLATFORM (p. ej. android-36); por omisión android-36 si está instalada (compilación reproducible).
#   · Resultado: dist/GoogleTvTatoCine.apk
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$(pwd)"
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Android/Sdk}}"
BT="$(ls -d "$SDK"/build-tools/* | sort -V | tail -1)"
PLAT_DIR="$SDK/platforms/${TATO_PLATFORM:-android-36}"
if [ ! -f "$PLAT_DIR/android.jar" ]; then
  [ -n "${TATO_PLATFORM:-}" ] && { echo "✗ No está instalada la plataforma $TATO_PLATFORM en $SDK/platforms" >&2; exit 1; }
  PLAT_DIR="$(ls -d "$SDK"/platforms/android-* | sort -V | tail -1)"
  echo "⚠ android-36 no está instalada: se usa $(basename "$PLAT_DIR") (fija TATO_PLATFORM para una compilación reproducible)"
fi
PLATFORM="$PLAT_DIR/android.jar"
KS="${1:-${TATO_KEYSTORE:-$HOME/TatoCine-firma/tatocine-release.jks}}"
PASSF="${TATO_KEYPASS_FILE:-$HOME/TatoCine-firma/clave.txt}"
CERT_SHA="${TATO_CERT_SHA256:-96f325929fad7ef8c88dc2}"

# 0) firma: se comprueba ANTES de compilar (QA-15). Nunca se crea una firma nueva sin pedirlo.
if [ ! -f "$KS" ] && [ "${TATO_NEW_KEYSTORE:-0}" != 1 ]; then
  echo "✗ No se encuentra el keystore: $KS" >&2
  echo "  Revisa la ruta (argumento, TATO_KEYSTORE o ~/TatoCine-firma/tatocine-release.jks). NO se crea una firma nueva:" >&2
  echo "  con otra firma la TV no acepta la actualización. Solo para una app NUEVA: TATO_NEW_KEYSTORE=1." >&2
  exit 1
fi
if [ -f "$KS" ] && [ ! -f "$PASSF" ]; then
  echo "✗ No se encuentra el archivo de contraseña del keystore: $PASSF (TATO_KEYPASS_FILE)" >&2
  exit 1
fi
OUT="$ROOT/dist/android"
APK="$ROOT/dist/GoogleTvTatoCine.apk"

echo "SDK: $SDK · build-tools: $(basename "$BT") · plataforma: $(basename "$(dirname "$PLATFORM")")"

# 1) contenido web de producción (minificado, con respaldos para WebView viejo)
node tools/package.js >/dev/null
VERSION="$(node -e 'console.log(require("./dist/site/build.json").version)')"
VCODE="$(( $(date +%s) / 60 ))"                            # minutos desde 1970: crece en CADA compilación (antes era por hora y dos APK de la misma hora empataban); > 26111615 de las primeras

rm -rf "$OUT"; mkdir -p "$OUT/assets" "$OUT/gen" "$OUT/classes" "$OUT/dex"
cp -r dist/site "$OUT/assets/site"
rm -rf "$OUT/assets/site/_headers" "$OUT/assets/site/netlify.toml" "$OUT/assets/site/vercel.json" \
  "$OUT/assets/site/_worker.js" "$OUT/assets/site/_routes.json" "$OUT/assets/site/_redirects" "$OUT/assets/site/api"   # solo sirven a los hostings

# 2) iconos (lanzador) y banner de Google TV (320×180) a partir de los iconos de la app
python3 -I android-tv/make-icons.py "$ROOT" "$OUT/res"
cp -r android-tv/res/. "$OUT/res/"

# 3) recursos y manifiesto
"$BT/aapt2" compile --dir "$OUT/res" -o "$OUT/res.zip"
"$BT/aapt2" link -o "$OUT/base.apk" -I "$PLATFORM" --manifest android-tv/AndroidManifest.xml -A "$OUT/assets" --java "$OUT/gen" \
  --min-sdk-version 21 --target-sdk-version 35 --version-code "$VCODE" --version-name "$VERSION" --auto-add-overlay "$OUT/res.zip"

# 4) Java → dex
# TATO_DEBUG=1 → compilación de prueba con el inspector del WebView (chrome://inspect por ADB). NUNCA para publicar.
mkdir -p "$OUT/src"
if [ "${TATO_DEBUG:-0}" = 1 ]; then
  sed 's|//@DEBUG@|WebView.setWebContentsDebuggingEnabled(true);|' android-tv/src/app/tatocine/tv/MainActivity.java > "$OUT/src/MainActivity.java"; echo "⚠ COMPILACIÓN DE PRUEBA (inspector activado)"
else
  cp android-tv/src/app/tatocine/tv/MainActivity.java "$OUT/src/MainActivity.java"
fi
javac -nowarn -Xlint:-options -source 8 -target 8 -bootclasspath "$PLATFORM" -d "$OUT/classes" \
  "$OUT/src/MainActivity.java" android-tv/src/org/chromium/support_lib_boundary/*.java "$OUT/gen/app/tatocine/tv/R.java"
"$BT/d8" --release --min-api 21 --lib "$PLATFORM" --output "$OUT/dex" $(find "$OUT/classes" -name '*.class')
(cd "$OUT/dex" && zip -q -j "$OUT/base.apk" classes.dex)

# 5) alinear y firmar (firma v1+v2+v3)
"$BT/zipalign" -p -f 4 "$OUT/base.apk" "$OUT/aligned.apk"
NEW_KS=0
if [ ! -f "$KS" ]; then                                    # solo llega aquí con TATO_NEW_KEYSTORE=1 (ver paso 0)
  if [ -e "$PASSF" ]; then echo "✗ Ya existe $PASSF: no se sobrescribe. Usa otro TATO_KEYPASS_FILE para la firma nueva." >&2; exit 1; fi
  NEW_KS=1
  mkdir -p "$(dirname "$KS")"; chmod 700 "$(dirname "$KS")"
  python3 -c 'import secrets,string;print("".join(secrets.choice(string.ascii_letters+string.digits) for _ in range(32)))' > "$PASSF"; chmod 600 "$PASSF"
  keytool -genkeypair -keystore "$KS" -storetype PKCS12 -alias tatocine -keyalg RSA -keysize 4096 -validity 36500 \
    -storepass:file "$PASSF" -keypass:file "$PASSF" -dname "CN=TatoCine, OU=TatoCine TV, O=TatoCine, C=GT" >/dev/null 2>&1
  chmod 600 "$KS"
  echo "Firma nueva creada en $KS (contraseña en $PASSF). GUARDA ESA CARPETA."
fi
"$BT/apksigner" sign --ks "$KS" --ks-key-alias tatocine --ks-pass "file:$PASSF" --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true --out "$OUT/signed.apk" "$OUT/aligned.apk"
CERTS="$("$BT/apksigner" verify --print-certs "$OUT/signed.apk")"
echo "$CERTS" | head -3
if [ "$NEW_KS" != 1 ] && [ "${TATO_NEW_KEYSTORE:-0}" != 1 ]; then
  GOT="$(echo "$CERTS" | sed -n 's/.*certificate SHA-256 digest: *//p' | head -1)"
  case "$GOT" in
    "$CERT_SHA"*) echo "✓ Firma de siempre (SHA-256 ${GOT:0:16}…)";;
    *) echo "✗ La APK quedó firmada con OTRO certificado (SHA-256 ${GOT:0:16}…, se esperaba ${CERT_SHA}…). No se copia a dist/." >&2; exit 1;;
  esac
fi
mv -f "$OUT/signed.apk" "$APK"
echo "✓ $APK  ($(du -h "$APK" | cut -f1))  ·  versión $VERSION ($VCODE)"
