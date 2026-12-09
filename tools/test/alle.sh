#!/bin/bash
# Alle Prüfläufe in diesem Ordner. Erfolg = keine Zeile mit ERR und kein JS-Fehler.
D="$(cd "$(dirname "$0")" && pwd)"; rc=0
# Jedes Skript in diesem Ordner ausser szenen.js (Vorlage für Bildschirmfotos); optional Namen als Argumente
L="$*"; [ -n "$L" ] || L="$(cd "$D" && ls *.js | grep -v '^szenen.js$' | sed 's/\.js$//')"
for t in $L; do
  o="$("$D/run.sh" "$D/$t.js" dump x 40000)"
  bad="$(echo "$o" | grep -E '^ERR|KEIN OUTPUT' ; echo "$o" | sed -n '/^JS-FEHLER:/,$p' | sed 1d | grep -v '^$')"
  n="$(echo "$o" | grep -c '^OK\|^seed')"
  if [ -n "$bad" ]; then echo "FEHLER in $t:"; echo "$bad" | cut -c1-600; rc=1; else echo "ok  $t ($n Schritte)"; fi
done
exit $rc
