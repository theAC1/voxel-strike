#!/bin/bash
# Alle Prüfläufe: Funktion, Mehrspieler-Schleife, Welt-Seeds. Erfolg = keine Zeile mit ERR und kein JS-Fehler.
D="$(cd "$(dirname "$0")" && pwd)"; rc=0
for t in funktion netz seeds; do
  o="$("$D/run.sh" "$D/$t.js" dump x 30000)"
  bad="$(echo "$o" | grep -E '^ERR|KEIN OUTPUT' ; echo "$o" | sed -n '/^JS-FEHLER:/,$p' | sed 1d | grep -v '^$')"
  n="$(echo "$o" | grep -c '^OK\|^seed')"
  if [ -n "$bad" ]; then echo "FEHLER in $t:"; echo "$bad" | cut -c1-600; rc=1; else echo "ok  $t ($n Schritte)"; fi
done
exit $rc
