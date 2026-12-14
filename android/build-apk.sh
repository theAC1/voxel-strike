#!/usr/bin/env bash
set +x
set -euo pipefail

# Baut eine eigenständige, offline lauffähige Android-APK (WebView-Wrapper) aus dem aktuellen Checkout.
# Voraussetzung: JDK (javac, keytool) + Android SDK (platforms/android-34+, build-tools mit aapt2, d8, zipalign, apksigner).

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
# Eine reguläre APK darf nie einen neu erzeugten Ersatzschlüssel erhalten.
PREVIEW=${PREVIEW:-0}
case "$PREVIEW" in
  0)
    : "${KEYSTORE:?Pfad zum vorhandenen Signaturschlüssel fehlt}"
    : "${KEYSTORE_PASS:?Passwort für die Signatur fehlt}"
    : "${KEY_ALIAS:?Alias für die Signatur fehlt}"
    [ -f "$KEYSTORE" ] && [ -s "$KEYSTORE" ] && [ -r "$KEYSTORE" ] || {
      echo "Keystore fehlt, ist leer oder nicht lesbar." >&2; exit 1;
    }
    KS="$KEYSTORE"
    KS_ALIAS="$KEY_ALIAS"
    ;;
  1)
    KS="$ROOT/android/.preview/local.p12"
    KS_ALIAS=voxelstrike-preview
    ;;
  *) echo "PREVIEW muss 0 oder 1 sein." >&2; exit 1 ;;
esac
# Die Build-Werkzeuge vor der Signatur benötigen kein Passwort.
export -n KEYSTORE_PASS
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
if [ "$PREVIEW" = 1 ]; then APP_NAME="voxel-strike-preview"; fi
APK_OUT="${1:-$DIST/$APP_NAME.apk}"
rm -rf "$OUT"
mkdir -p "$OUT/assets/www" "$OUT/gen" "$OUT/classes" "$OUT/dex" "$(dirname "$APK_OUT")"

# Lokale Vorschau mit eigener App-ID und getrennten Daten neben der regulären APK installieren.
MANIFEST="$ROOT/android/AndroidManifest.xml"
if [ "$PREVIEW" = 1 ]; then
  sed 's/ch.voxelstrike.app.updates/ch.voxelstrike.preview.updates/;s/package="ch.voxelstrike.app"/package="ch.voxelstrike.preview"/;s/android:label="VOXEL STRIKE"/android:label="Voxel Strike Preview"/' "$MANIFEST" > "$OUT/AndroidManifest.xml"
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

if [ "$PREVIEW" = 1 ]; then
  # Nur die separate Vorschau darf einen eigenen lokalen Schlüssel anlegen.
  pass_file="$ROOT/android/.preview/local.pass"
  mkdir -p -m 700 "$ROOT/android/.preview"
  if [ ! -e "$KS" ] && [ ! -e "$pass_file" ]; then
    (umask 077; set -C; openssl rand -hex 32 > "$pass_file")
  fi
  [ -s "$pass_file" ] || {
    echo "Passwort der bestehenden Vorschau fehlt. Siehe SPIELANLEITUNG.md unter Pakete erstellen." >&2
    exit 1
  }
  KEYSTORE_PASS="$(<"$pass_file")"
  if [ ! -e "$KS" ]; then
    (umask 077
     keytool -genkeypair -keystore "$KS" -storetype PKCS12 \
       -alias "$KS_ALIAS" -keyalg RSA -keysize 2048 -validity 10000 \
       -storepass:file "$pass_file" -keypass:file "$pass_file" \
       -dname "CN=Voxel Strike Preview, OU=Mobile, O=Voxel Strike, C=CH" >/dev/null)
  fi
fi

echo "==> APK signieren und prüfen …"
KEYSTORE_PASS="$KEYSTORE_PASS" "$BT/apksigner" sign \
  --ks "$KS" --ks-pass env:KEYSTORE_PASS --ks-key-alias "$KS_ALIAS" --key-pass env:KEYSTORE_PASS \
  --out "$OUT/signed.apk" "$OUT/aligned.apk"
unset KEYSTORE_PASS
verification="$("$BT/apksigner" verify --verbose --print-certs "$OUT/signed.apk")"
printf '%s\n' "$verification"
if [ -n "${EXPECTED_CERT_SHA256:-}" ]; then
  # Die Build-Tools verwenden je nach Version „Signer #1“ oder „V3.0 Signer:“.
  actual="$(awk '/ certificate SHA-256 digest: / {print $NF}' <<< "$verification" | sort -u)"
  [ "$actual" = "$EXPECTED_CERT_SHA256" ] || {
    echo "Zertifikat stimmt nicht mit der erwarteten Signatur überein." >&2; exit 1;
  }
fi

mv -f "$OUT/signed.apk" "$APK_OUT"
if [ -f "$OUT/signed.apk.idsig" ]; then mv -f "$OUT/signed.apk.idsig" "$APK_OUT.idsig"; fi
ls -lh "$APK_OUT"
