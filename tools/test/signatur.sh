#!/usr/bin/env bash
# Prüft die Signaturpfade in einer isolierten Kopie ohne echte Release-Zugangsdaten.
set +x
set -euo pipefail
unset KEYSTORE KEYSTORE_PASS KEY_ALIAS EXPECTED_CERT_SHA256 PREVIEW
root="$(cd "$(dirname "$0")/../.." && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf -- "$tmp"' EXIT
sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/usr/local/lib/android/sdk}}"
bt="$(ls -d "$sdk"/build-tools/* | sort -V | tail -1)"
cd "$root"
mkdir "$tmp/android"
cp -R android/{build-apk.sh,AndroidManifest.xml,res,src} "$tmp/android/"
cp -R index.html icon.svg manifest.webmanifest js css vendor assets "$tmp/"
cd "$tmp"

build() { bash android/build-apk.sh > build.log 2>&1 || { cat build.log >&2; return 1; }; }
reject() {
  if bash android/build-apk.sh > build.log 2>&1 || ! grep -Fq "$1" build.log || [ -e dist/voxel-strike.apk ]; then
    echo "Fehler beim erwarteten Abbruch für $1" >&2; exit 1
  fi
}
cert() { "$bt/apksigner" verify --print-certs "$1" | awk '/ certificate SHA-256 digest: / {print $NF}' | sort -u; }

reject KEYSTORE
export KEYSTORE="$tmp/missing.p12"
reject KEYSTORE_PASS
export KEYSTORE_PASS="$(openssl rand -hex 32)"
reject KEY_ALIAS
export KEY_ALIAS=test
reject "Keystore fehlt"
test ! -e "$KEYSTORE"
unset KEYSTORE_PASS KEYSTORE KEY_ALIAS
echo "OK  Fehlende Release-Daten erzeugen weder APK noch Ersatzschlüssel"

PREVIEW=1 build
preview=dist/voxel-strike-preview.apk
"$bt/aapt2" dump badging "$preview" > preview.txt
grep -Fq "package: name='ch.voxelstrike.preview'" preview.txt
fingerprint="$(cert "$preview")"
test "${#fingerprint}" = 64
test -s android/.preview/local.pass
PREVIEW=1 build
test "$(cert "$preview")" = "$fingerprint"
echo "OK  Vorschau behält eigene App-ID und Signatur"

# Nur der temporäre Test-Keystore wird für beide Zertifikatsprüfungen verwendet.
export KEYSTORE="$tmp/android/.preview/local.p12" KEY_ALIAS=voxelstrike-preview
KEYSTORE_PASS="$(<android/.preview/local.pass)"
export KEYSTORE_PASS
EXPECTED_CERT_SHA256=wrong reject "Zertifikat stimmt nicht"
EXPECTED_CERT_SHA256="$fingerprint" build
test "$(cert dist/voxel-strike.apk)" = "$fingerprint"
"$bt/aapt2" dump badging dist/voxel-strike.apk > release.txt
grep -Fq "package: name='ch.voxelstrike.app'" release.txt
echo "OK  Reguläre APK nur mit dem erwarteten Zertifikat"
