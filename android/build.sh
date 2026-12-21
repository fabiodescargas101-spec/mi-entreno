#!/usr/bin/env bash
# Construye MiEntreno.apk (WebView con la app web dentro) sin Android Studio.
# Requisitos (Ubuntu/Debian): sudo apt-get install -y aapt apksigner android-sdk-platform-23 dalvik-exchange zipalign default-jdk
# Uso: MIENTRENO_KEY_PASS=tu-contraseña android/build.sh   → deja MiEntreno.apk en la raíz del proyecto.
# La clave de firma (android/mientreno.keystore) NO está en el repositorio: guárdala tú en un lugar privado.
set -euo pipefail
cd "$(dirname "$0")"
ROOT="$(cd .. && pwd)"
JAR=/usr/lib/android-sdk/platforms/android-23/android.jar
OUT="$(mktemp -d)"
trap 'rm -r "$OUT"' EXIT

# 1) Archivos de la app web → assets/www
mkdir -p "$OUT/assets/www/icons" "$OUT/assets/www/vendor"
for f in index.html styles.css app.js exercises.js programs.js avatar.js library.js musclemap.js foods.js nutricion.js dot.js coach.js manifest.webmanifest; do
  cp "$ROOT/$f" "$OUT/assets/www/"
done
cp "$ROOT"/icons/* "$OUT/assets/www/icons/"
cp "$ROOT"/vendor/zxing.min.js "$OUT/assets/www/vendor/"

# 2) Java → dex
mkdir -p "$OUT/obj" "$OUT/gen"
aapt package -f -m -J "$OUT/gen" -M AndroidManifest.xml -S res -I "$JAR"   # genera R.java (widget)
if ! javac -nowarn --release 8 -cp "$JAR" -d "$OUT/obj" src/com/fabio/mientreno/*.java "$OUT"/gen/com/fabio/mientreno/R.java 2> "$OUT/javac.log"; then
  cat "$OUT/javac.log"; echo "Error al compilar Java"; exit 1
fi
dalvik-exchange --dex --min-sdk-version=24 --output="$OUT/classes.dex" "$OUT/obj"

# 3) Empaquetar, alinear y firmar
aapt package -f -M AndroidManifest.xml -S res -A "$OUT/assets" -I "$JAR" -F "$OUT/unsigned.apk"
(cd "$OUT" && aapt add unsigned.apk classes.dex >/dev/null)
zipalign -f 4 "$OUT/unsigned.apk" "$OUT/aligned.apk"
KS="${MIENTRENO_KEYSTORE:-mientreno.keystore}"
[ -f "$KS" ] || { echo "Falta la clave de firma ($KS). Copia aquí tu mientreno.keystore guardado."; exit 1; }
apksigner sign --ks "$KS" --ks-pass env:MIENTRENO_KEY_PASS --key-pass env:MIENTRENO_KEY_PASS --out "$ROOT/MiEntreno.apk" "$OUT/aligned.apk"
rm -f "$ROOT/MiEntreno.apk.idsig"
apksigner verify "$ROOT/MiEntreno.apk" && echo "Listo: $ROOT/MiEntreno.apk ($(du -h "$ROOT/MiEntreno.apk" | cut -f1))"
