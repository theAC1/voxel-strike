#!/bin/bash
# Führt ein Testskript in Headless-Chromium gegen das Spiel in diesem Checkout aus.
# Aufruf: tools/test/run.sh <skript.js> [dump|shot] [ausgabe.png] [budget ms] [BxH]
#   dump (Vorgabe): gibt den Text aus, den das Skript in <pre id="__out"> schreibt
#   shot:           speichert ein Bildschirmfoto
# Das Skript wird ans Ende von index.html gehängt und hat Zugriff auf alle globalen Namen des Spiels.
# JS-Fehler der Seite stehen in window.__err.
set -eo pipefail
D="$(cd "$(dirname "$0")" && pwd)"; ROOT="$(cd "$D/../.." && pwd)"; OUTD="$D/.out"; mkdir -p "$OUTD"
CH="${CHROME:-$(ls -d ~/.cache/ms-playwright/chromium_headless_shell-*/chrome-headless-shell-*/chrome-headless-shell 2>/dev/null | tail -1)}"
[ -x "$CH" ] || { echo "Kein Headless-Chromium gefunden (Variable CHROME setzen)"; exit 2; }
T="$1"; [ -f "$T" ] || T="$D/$1"; [ -f "$T" ] || { echo "Skript nicht gefunden: $1"; exit 2; }
MODE="${2:-dump}"; OUT="${3:-$OUTD/out.png}"; BUD="${4:-8000}"; WH="${5:-1280,720}"
PG="$OUTD/page_$(basename "$T" .js)_$$.html"
trap 'rm -f "$PG"' EXIT
python3 - "$T" "$PG" "$ROOT" <<'PY'
import sys
t,s,root=sys.argv[1:4]
h=open(root+'/index.html',encoding='utf-8').read()
h=h.replace('<head>','<head><base href="file://'+root+'/"><script>window.__err=[];window.onerror=function(m,f,l,c){__err.push(m+" @"+String(f).split("/").pop()+":"+l+":"+c);};</script>',1)
h=h.replace('</body>','<pre id="__out"></pre><script>'+open(t,encoding='utf-8').read()+'</script></body>')
open(s,'w',encoding='utf-8').write(h)
PY
F="--no-sandbox --enable-unsafe-swiftshader --use-angle=swiftshader --ignore-gpu-blocklist --window-size=$WH --virtual-time-budget=$BUD"
if [ "$MODE" = shot ]; then
  timeout 150 "$CH" $F --screenshot="$OUT" "file://$PG" 2>/dev/null | tail -1
else
  timeout 150 "$CH" $F --dump-dom "file://$PG" 2>/dev/null | python3 -c "
import sys,re,html
d=sys.stdin.read()
m=re.search(r'<pre id=\"__out\">(.*?)</pre>',d,re.S)
print(html.unescape(m.group(1)) if m else 'KEIN OUTPUT (Seite nicht geladen oder Zeitlimit)\n'+d[-600:])"
fi
