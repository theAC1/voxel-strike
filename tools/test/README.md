# Voxel Strike prüfen

Führe die Befehle im Projektstamm aus. Die Spieltests laden den aktuellen Checkout direkt in Headless-Chromium. Sie brauchen Bash, Python 3, `timeout` und Chromium mit WebGL2. `run.sh` sucht die Headless-Shell von Playwright unter `~/.cache/ms-playwright`. Mit `CHROME` kannst du den Pfad zur ausführbaren Datei selbst setzen.

## Spiel und Darstellung

| Befehl | Umfang |
|---|---|
| `tools/test/alle.sh` | Alle 32 Testskripte. Unvollständige Ergebnisse, JavaScript-Fehler und fehlgeschlagene Schritte führen zu einem Fehlerstatus. |
| `tools/test/alle.sh frontier fundstuecke bauten wildnis` | Fundorte, Grubenlifte, neue Ausrüstung, Türen, Beleuchtung, ältere Welten und Streuner |
| `tools/test/alle.sh klang musik flugbahn` | Raumklang, Musik und Flugbahnen |
| `tools/test/alle.sh mobil komfort technik` | Querformat, Gesten, Pausen, Menüführung, Simulationstakt, Sichtfeld und Licht auf allen sechs Blockseiten |
| `tools/test/alle.sh atlas bestiarium inventar` | Echo-Route, Varianten, Fortschritt, Vergleich und Verbesserungen |
| `tools/test/alle.sh speicher profil tageslauf` | Spielstände, Einmal-Fortsetzung, ungültige Daten, Profil und Tagesaufgabe |
| `tools/test/alle.sh arena netz koop dediziert` | Simulation von Arena, Koop, Netzwerk und Serverbetrieb ohne eigene Figur |
| `tools/test/run.sh funktion.js dump x 40000` | Detaillierte Ausgabe für ein einzelnes Skript |
| `tools/test/shot.sh hud 1280,720` | Bildschirmfoto aus `szenen.js` unter `tools/test/.out/` |

Neue Spieltests können `funktion.js` als Vorlage nehmen. `run.sh` hängt sie an eine temporäre Kopie von `index.html` und liest das Element `__out`. Schreibe je Schritt eine Zeile mit `OK` oder `ERR`. Die Zeile `JS-FEHLER:` und der Inhalt von `__err` schliessen den Lauf ab. Vorlagen für Bildschirmfotos mit `szenen` im Dateinamen sind ausgenommen.

## Echte Eingabe- und Netzwerkereignisse

`node tools/test/lan.cjs` prüft mit Node.js ab Version 22 den HTTP- und WebSocket-Server auf einem freien Port unter `127.0.0.1`. Der Test startet und beendet seinen Server selbst. Er prüft unter anderem gleichnamige Gäste, einen vollen Raum und die Rückkehr nach einem Verbindungsabbruch.

Für die Gestentests und den erweiterten LAN-Test brauchst du zusätzlich `playwright-core` und ein kompatibles Chromium. Bei einer lokalen Playwright-Installation kannst du die Pfade mit folgendem Beispiel setzen.

```bash
export PLAYWRIGHT_CORE="$(node -p "require.resolve('playwright-core')")"
export CHROME="$(node -p "require('playwright-core').chromium.executablePath()")"
node tools/test/gesten.cjs
node tools/test/lan.cjs
```

- `updates.cjs` prüft die gebaute Einzeldatei mit simulierten GitHub-Releases, einem fehlgeschlagenen Abruf und einer manuellen Prüfung bei abgeschalteter Automatik.
- `gesten.cjs` sendet Touch-Ereignisse an Chromium. Der Lauf beginnt vor dem Drehen, wechselt ins Querformat und prüft unter anderem sieben Menüs auf 568 × 320 Pixeln, gleichzeitige Eingabe mit drei Fingern, den gespiegelten Stick, Leisten und den Unterschied zwischen Tippen und Halten am Reaktor. `SHOTS=1` speichert zusätzlich Bildschirmfotos.
- Mit gesetztem `PLAYWRIGHT_CORE` verbindet `lan.cjs` je zwei getrennte Spielinstanzen für Expedition, Hardcore und Arena. Der Test unterbricht die Verbindung und überprüft Ausrüstung, Weltänderungen, Spielstand, Team und Rundenwechsel.

## Gebaute Pakete

```bash
python3 tools/build-web.py
python3 tools/test/pakete.py
WEB_FILE=dist/voxel-strike.html node tools/test/gesten.cjs
node tools/test/updates.cjs
```

Mit `WEB_FILE` bleiben Netzwerkzugriffe während des Tests gesperrt. Zusätzlich prüft der Lauf den Export eines Spielstands samt Kartenmarkierung. Der Paketvergleich prüft, ob die HTML-Datei aktuell ist und ob alle erwarteten Dateien im LAN-Archiv mit dem Checkout übereinstimmen.

Nach `PREVIEW=1 bash android/build-apk.sh` prüft `python3 tools/test/pakete.py --android` zusätzlich die Spieldateien in der Vorschau-APK. Mit `--apk dist/voxel-strike.apk` vergleicht das Skript die Spieldateien einer signierten APK mit dem Checkout. Das Build-Skript selbst prüft die Signatur. Voraussetzungen stehen in der [Bauanleitung](../../SPIELANLEITUNG.md#pakete-erstellen).

Mit derselben Android-Umgebung und OpenSSL prüft `bash tools/test/signatur.sh` in einer temporären Kopie, ob fehlende Zugangsdaten und ein falsches Zertifikat die Ausgabe verhindern. Der Test baut die Vorschau zweimal und vergleicht die Signaturen. Er verwendet ausschliesslich temporäre Testschlüssel.

## Gerätetest vor einer Veröffentlichung

1. Installiere die Vorschau auf einem Testgerät. Aktualisiere sie später mit demselben Vorschau-Schlüssel und prüfe, ob der vorhandene Spielstand unter **Fortsetzen** geöffnet wird.
2. Starte die App in beiden Querformatrichtungen. Drehe das Gerät während einer Eingabe, öffne die Karte und drücke die Android-Zurück-Taste. Wechsle während einer Solopartie kurz zum Startbildschirm. Nach der Rückkehr sollte das Spiel pausiert sein.
3. Sichere eine Expedition mit Kartenmarkierung. Exportiere die Datei über die Android-Dateiauswahl und importiere sie in einen leeren Platz. Prüfe zusätzlich den separaten Profiltransfer.
4. Prüfe Haptik, Gyroskop, Kameraausschnitt und die Bildrate in einer längeren Partie auf echter Hardware.
5. Verbinde zwei Geräte im selben WLAN und danach über einen Hotspot. Teste Raumsuche, QR-Code, Rückkehr nach Netzunterbruch und das Beenden eines dedizierten Hosts. Die lokalen Netzwerktests decken Funknetz, Firewall und die Energiesparregeln des Geräteherstellers nicht ab.

## Online-Crossplay

Installiere im Projektstamm die Serverabhängigkeiten mit `npm ci --prefix online --ignore-scripts`. `npm test --prefix online` prüft private und öffentliche Räume, Kapazität, Ping, Rückkehr, Absender und Versionen. Node.js ab 22 wird benötigt.

Baue dann mit `python3 tools/build-web.py` die PC-Datei. Setze wie beim LAN-Test `CHROME` und `PLAYWRIGHT_CORE`. `node tools/test/crossplay.cjs` startet ein lokales Relay und spielt mit zwei Browserprofilen. `WEB_FILE` überschreibt den Pfad zur HTML-Datei, `APK_WEB` kann auf die aus der APK entpackte `assets/www/index.html` zeigen. Standardmässig lädt das Touch-Profil die lokale `index.html`. Die native LAN-Schnittstelle wird simuliert. Für einen bereits gestarteten Testserver setze `RELAY_TEST_URL` auf seine HTTPS-Adresse ohne abschliessenden Schrägstrich. Der Test eröffnet kurz eine öffentliche Arena. Verwende dafür eine eigene Testinstanz.
