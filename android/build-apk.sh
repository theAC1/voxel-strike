#!/usr/bin/env bash
set -euo pipefail

# Baut eine eigenständige, offline lauffähige Android-APK (WebView-Wrapper) aus dem aktuellen Checkout.
# Voraussetzung: JDK (javac, keytool) + Android SDK (platforms/android-34+, build-tools mit aapt2, d8, zipalign, apksigner).

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/usr/local/lib/android/sdk}}"
[ -d "$SDK" ] || { echo "Android SDK nicht gefunden (ANDROID_HOME setzen)" >&2; exit 1; }

PLAT="$(ls -d "$SDK"/platforms/android-* 2>/dev/null | sort -V | tail -1)"
BT="$(ls -d "$SDK"/build-tools/* 2>/dev/null | sort -V | tail -1)"
[ -f "$PLAT/android.jar" ] || { echo "Kein android.jar unter $SDK/platforms gefunden" >&2; exit 1; }
[ -x "$BT/aapt2" ] && [ -x "$BT/d8" ] && [ -x "$BT/zipalign" ] && [ -x "$BT/apksigner" ] || {
  echo "Android build-tools unvollständig unter $BT" >&2; exit 1;
}

OUT="$ROOT/android/build"
DIST="$ROOT/dist"
APP_NAME="voxel-strike"
if [ "${PREVIEW:-0}" = 1 ]; then APP_NAME="voxel-strike-preview"; fi
APK_OUT="${1:-$DIST/$APP_NAME.apk}"
rm -rf "$OUT"
mkdir -p "$OUT/assets/www" "$OUT/gen" "$OUT/classes" "$OUT/dex" "$(dirname "$APK_OUT")"

# Lokale Vorschau mit eigener App-ID und getrennten Daten neben der regulären APK installieren.
MANIFEST="$ROOT/android/AndroidManifest.xml"
if [ "${PREVIEW:-0}" = 1 ]; then
  sed 's/package="ch.voxelstrike.app"/package="ch.voxelstrike.preview"/;s/android:label="VOXEL STRIKE"/android:label="Voxel Strike Preview"/' "$MANIFEST" > "$OUT/AndroidManifest.xml"
  MANIFEST="$OUT/AndroidManifest.xml"
fi

echo "==> Web-Dateien nach assets/www kopieren …"
cp "$ROOT/index.html" "$ROOT/icon.svg" "$ROOT/manifest.webmanifest" "$OUT/assets/www/"
cp -r "$ROOT/js" "$ROOT/css" "$ROOT/vendor" "$OUT/assets/www/"
if [ -d "$ROOT/assets" ]; then cp -r "$ROOT/assets" "$OUT/assets/www/"; fi

echo "==> Ressourcen mit aapt2 bauen ($(basename "$BT"), $(basename "$PLAT")) …"
"$BT/aapt2" compile --dir "$ROOT/android/res" -o "$OUT/res.zip"
"$BT/aapt2" link \
  -I "$PLAT/android.jar" \
  --manifest "$MANIFEST" \
  --custom-package ch.voxelstrike.app \
  -A "$OUT/assets" \
  --java "$OUT/gen" \
  -o "$OUT/unaligned.apk" \
  "$OUT/res.zip"

echo "==> Java-Quellen kompilieren …"
JAVA_SRCS=()
while IFS= read -r f; do JAVA_SRCS+=("$f"); done < <(find "$ROOT/android/src" "$OUT/gen" -name '*.java')
javac -encoding UTF-8 -source 1.8 -target 1.8 -classpath "$PLAT/android.jar" -d "$OUT/classes" "${JAVA_SRCS[@]}"

echo "==> Dalvik-Bytecode (classes.dex) mit d8 erzeugen …"
CLASS_FILES=()
while IFS= read -r f; do CLASS_FILES+=("$f"); done < <(find "$OUT/classes" -name '*.class')
"$BT/d8" --min-api 24 --lib "$PLAT/android.jar" --output "$OUT/dex" "${CLASS_FILES[@]}"

echo "==> classes.dex verpacken und ausrichten …"
(cd "$OUT/dex" && zip -q "$OUT/unaligned.apk" classes.dex)
"$BT/zipalign" -f -p 4 "$OUT/unaligned.apk" "$OUT/aligned.apk"

KS="${KEYSTORE:-$OUT/voxelstrike-debug.keystore}"
KS_PASS="${KEYSTORE_PASS:-$(date +%s)$$-vs}"
KS_ALIAS="${KEY_ALIAS:-voxelstrike}"
# Die lokale Vorschau bleibt bei späteren Builds im selben Checkout aktualisierbar.
# Der Debug-Schlüssel ist nur für die eigene App-ID vorgesehen.
if [ "${PREVIEW:-0}" = 1 ] && [ -z "${KEYSTORE:-}" ]; then
  mkdir -p -m 700 "$ROOT/android/.preview"
  KS="$ROOT/android/.preview/local.p12"
  KS_ALIAS=voxelstrike-preview
  KS_PASS=android
fi
export VS_BUILD_KS_PASS="$KS_PASS"
if [ ! -f "$KS" ]; then
  echo "==> Lokalen Signaturschlüssel erzeugen …"
  (umask 077
  keytool -genkeypair -keystore "$KS" -storetype PKCS12 \
    -alias "$KS_ALIAS" -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass:env VS_BUILD_KS_PASS -keypass:env VS_BUILD_KS_PASS \
    -dname "CN=Voxel Strike, OU=Mobile, O=Voxel Strike, C=CH" >/dev/null)
fi

echo "==> APK signieren und prüfen …"
"$BT/apksigner" sign \
  --ks "$KS" --ks-pass env:VS_BUILD_KS_PASS --ks-key-alias "$KS_ALIAS" --key-pass env:VS_BUILD_KS_PASS \
  --out "$APK_OUT" "$OUT/aligned.apk"
"$BT/apksigner" verify --verbose "$APK_OUT"

ls -lh "$APK_OUT"
