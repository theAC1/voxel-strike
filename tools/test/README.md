# Prüfläufe

Das Spiel hat keinen Build und keine Testbibliothek. Geprüft wird in Headless-Chromium: ein Skript wird an `index.html`
gehängt, ruft die globalen Funktionen des Spiels auf und schreibt sein Ergebnis in `<pre id="__out">`.

| Aufruf | Zweck |
|---|---|
| `tools/test/alle.sh` | alle Prüfläufe; Rückgabewert 0 = in Ordnung |
| `tools/test/run.sh funktion.js` | Einzelspieler: Waffen, Würfe, Inventar, Wellen, Speichern |
| `tools/test/run.sh netz.js` | Mehrspieler als Schleife: Host-Nachrichten aufzeichnen, als Gast einspielen |
| `tools/test/run.sh seeds.js dump x 30000` | acht Welten erzeugen und je eine Welle spielen |
| `tools/test/run.sh <name>.js dump x 120000` | ein Modul allein: `relikte`, `koop`, `musik`, `wetter`, `arsenal`, `gleiter`, `drohne`, `kern`, `expedition`, `profil`, `tageslauf`, `gewoelbe`, `mobil`, `vs`, `abc` |
| `tools/test/shot.sh hud` | Bildschirmfoto einer Szene aus `szenen.js` nach `tools/test/.out/` |
| `*-szenen.js` | Vorlagen für Bildschirmfotos je Modul; der Aufruf steht im Kopf der Datei. `alle.sh` überspringt sie |

Eigene Prüfungen: Skript nach dem Muster von `funktion.js` schreiben (`T('name',()=>…)`), Zeit über `step(n)` vorantreiben.
Chromium wird unter `~/.cache/ms-playwright` gesucht; anderer Ort über die Variable `CHROME`.
