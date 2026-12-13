#!/bin/bash
# Alle Prüfläufe in diesem Ordner. Erfolg = keine Zeile mit ERR und kein JS-Fehler.
D="$(cd "$(dirname "$0")" && pwd)"; rc=0
# Jedes Skript in diesem Ordner ausser szenen.js (Vorlage für Bildschirmfotos); optional Namen als Argumente
L="$*"; [ -n "$L" ] || L="$(cd "$D" && ls *.js | grep -v 'szenen' | sed 's/\.js$//')"
for t in $L; do
  # Für den gerenderten fünfminütigen Musiklauf muss der letzte Test erreicht sein.
  budget=40000
  if [ "$t" = musik ]; then budget=250000; fi
  if ! o="$("$D/run.sh" "$D/$t.js" dump x "$budget")"; then
    echo "FEHLER in $t: Testlauf abgebrochen"; echo "$o" | tail -12
    rc=1; continue
  fi
  bad="$(echo "$o" | grep -E '^ERR|KEIN OUTPUT' ; echo "$o" | sed -n '/^JS-FEHLER:/,$p' | sed 1d | grep -v '^$')"
  n="$(echo "$o" | grep -c '^OK\|^seed')"
  if [ "$n" -eq 0 ] || ! grep -q '^JS-FEHLER:' <<<"$o"; then
    echo "FEHLER in $t: unvollständiges Ergebnis"; echo "$o" | tail -12; rc=1
  elif [ -n "$bad" ]; then echo "FEHLER in $t:"; echo "$bad" | cut -c1-600; rc=1; else echo "ok  $t ($n Schritte)"; fi
done
exit $rc
