# VOXEL STRIKE

Koop-Voxel-Shooter im Browser: Wellen überleben, bauen, plündern. Reines WebGL2 und WebAudio, keine Assets, keine Build-Schritte.

## Starten

| Modus | So geht es |
|---|---|
| **Einzelspieler** | `index.html` doppelklicken (Chrome, Edge oder Firefox). |
| **Mehrspieler im gleichen Netz** | Auf dem Host-PC `start-multiplayer.bat` doppelklicken. Braucht [Node.js](https://nodejs.org) (ab Version 18), sonst nichts. |

### Mehrspieler Schritt für Schritt

1. Host startet `start-multiplayer.bat`. Das Fenster zeigt zwei Adressen:
   `http://localhost:8080` (für den Host) und `http://192.168.x.x:8080` (für alle anderen).
2. Host: im Spiel **Mehrspieler → Neues Spiel hosten** (oder *Letzten Spielstand hosten*).
3. Mitspieler öffnen die `192.168.x.x`-Adresse im Browser und wählen **Mehrspieler → Beitreten**.
   Die Einladungsadresse steht beim Host auch im Pausenmenü (Esc).
4. Fragt die Windows-Firewall beim ersten Start nach: Zugriff für **private Netzwerke** erlauben.

Bis zu 8 Spieler. Der Host simuliert Gegner, Wellen, Beute und Welt; sein Browser-Tab muss offen bleiben
(er darf im Hintergrund liegen). Verlässt der Host das Spiel, endet die Runde für alle.
Anderer Port: `set PORT=9000` vor `node server.js`.

## Steuerung

| Taste | Aktion |
|---|---|
| W A S D | Laufen |
| Shift | Sprinten |
| Leertaste | Springen · in der Luft: Doppelsprung · an der Wand: Wandsprung |
| C | Ducken · im Sprint: Slide |
| Q | Dash (kurz unverwundbar) |
| F (halten) | Greifhaken |
| Linke Maustaste | Schiessen · mit der Spitzhacke abbauen · im Baumodus bauen |
| Rechte Maustaste | Zielen (Präzisionsgewehr) · im Baumodus abbauen |
| 1–7, Mausrad, X | Waffe wählen · X = letzte Waffe |
| R | Nachladen · im Baumodus: Form wechseln (Block, Wand, Boden, Treppe) |
| G | Granate |
| B | Baumodus |
| E | Kiste öffnen |
| T | Taschenlampe |
| Tab | Punktetafel |
| Enter | Pause zwischen Wellen überspringen |
| Esc / P | Pause, Speichern, Einstellungen |

Kanten bis zwei Blöcke Höhe zieht sich die Figur beim Dagegenlaufen im Sprung selbst hoch.
Raketen unter die eigenen Füsse geben einen Raketensprung (kostet Leben).

## Was drin ist

- **Waffen:** Spitzhacke, Pistole, Sturmgewehr, Schrotflinte, Präzisionsgewehr (Zoom, durchschlägt Gegner),
  Raketenwerfer, Plasmawerfer, Granaten. Vier Seltenheitsstufen und Zusätze (Vampir, Explosiv, Schnelllader, Grossmagazin).
- **Gegner:** Schlurfer, Hetzer (Sprungangriff), Spucker (Säure aus der Distanz), Sprengling, Schwärmer (fliegt),
  Brocken (reisst Mauern ein), Koloss (Boss jede 5. Welle). Ab Welle 4 Elite-Varianten.
- **Welt:** 256 × 256 Blöcke grosse Insel mit Wiesen, Wüste, Schnee, Fels, Höhlen, Ruinen, Bunkern, Türmen und Depots.
  Tag-Nacht-Wechsel, Wasser, Lampen. Alles ist zerstörbar.
- **Bauen:** 7 Materialien (Holz, Stein, Metall, Glas, Lampe, Sprungfeld, Sprengfass) in 4 Formen. Material gibt es durch Abbauen und aus Beute.
- **Beute:** Gegner, Kisten und die Versorgungskiste nach jeder Welle lassen Waffen, Munition, Heilung, Schild, Granaten und Baumaterial fallen.
- **Punkte:** Kombo-Multiplikator, Boni für Kopfschuss, Luftkill, Slide, Weitschuss und Mehrfachkills, Bonus für makellose Wellen, Bestenliste (Top 10).
- **Spielstände:** Autosave nach jeder Welle plus drei Speicherplätze, Export/Import als Datei.

## Gut zu wissen

- Spielstände, Einstellungen und Bestenliste liegen im Browser (localStorage) und gelten je Adresse:
  ein Stand aus der doppelgeklickten `index.html` ist unter `http://localhost:8080` nicht sichtbar. Dafür gibt es Export/Import.
- Im Mehrspieler speichert nur der Host. Gespeichert werden Welt, Welle und die Ausrüstung des Hosts.
- Der Server ist für das Heimnetz gedacht. Mitspielern wird vertraut (keine Cheat-Abwehr) – nicht ins Internet freigeben.
- Bei schwacher Grafikkarte: Einstellungen → Auflösung und Sichtweite senken, Bloom ausschalten.

## Aufbau

```
index.html            Menü, HUD, Ladereihenfolge der Skripte
css/game.css          Menü- und HUD-Gestaltung
vendor/daisyui.css    daisyUI 5 (MIT) für die Menü-Bausteine
js/00-config.js       Blöcke, Waffen, Gegner, Beute-Tabellen
js/01 … 09            Mathe, Zustand, Weltgenerator, Mesher, WebGL, Modelle, Physik, Effekte, Ton
js/10 … 15            Spieler, Waffen, Gegner-KI, Beute, Bauen, Spielregeln/Wellen/Punkte
js/16-net.js          Mehrspieler (Host-Authority, Schnappschüsse)
js/17 … 21            Spielstände, Oberfläche, Eingabe, Rendering, Hauptschleife
server.js             LAN-Server ohne Abhängigkeiten (HTTP + WebSocket-Relay)
start-multiplayer.bat Startet den Server und öffnet das Spiel
```

Die Skripte sind bewusst klassische `<script>`-Dateien ohne Module, damit `index.html` per Doppelklick läuft.
