# VOXEL STRIKE

Koop-Voxel-Shooter im Browser: Wellen überleben, bauen, plündern, aufsteigen. Reines WebGL2 und WebAudio, keine Assets, keine Build-Schritte.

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
| Rechte Maustaste (halten) | Zielen durchs Visier (alle Schusswaffen) · im Baumodus abbauen |
| Mausrad im Zielfernrohr | Zoomstufe wechseln (Präzisionsgewehr) |
| 1–7, Mausrad, X | Waffe wählen · X = letzte Waffe |
| R | Nachladen · im Baumodus: Form wechseln (Block, Wand, Boden, Treppe) |
| G (halten, loslassen) | Wurfgegenstand werfen – beim Halten zeigt ein Bogen die Flugbahn |
| V | Wurfgegenstand wechseln (Splittergranate, Molotow-Cocktail, Frostgranate) |
| H · J | Medikit benutzen · Schildzelle benutzen |
| I | Inventar (Waffen, Rucksack, Fähigkeiten) |
| B | Baumodus |
| E | Kiste öffnen · Schrein aktivieren · Automat bedienen |
| T | Taschenlampe |
| Tab | Punktetafel |
| Enter | Pause zwischen Wellen überspringen |
| Esc / P | Pause, Speichern, Einstellungen |

Kanten bis zwei Blöcke Höhe zieht sich die Figur beim Dagegenlaufen im Sprung selbst hoch.
Raketen unter die eigenen Füsse geben einen Raketensprung (kostet Leben).

## Was drin ist

- **Waffen:** Spitzhacke, Pistole, Sturmgewehr, Schrotflinte, Präzisionsgewehr (durchschlägt Gegner), Raketenwerfer, Plasmawerfer.
  Vier Seltenheitsstufen und Zusätze (Vampir, Sprengsatz, Schnelllader, Grossmagazin).
- **Visiere:** Jede Schusswaffe zielt mit der rechten Maustaste: Kimme und Korn (Pistole, Schrotflinte), Leuchtpunkt (Sturmgewehr),
  Holo-Visier (Plasmawerfer), Entfernungsmarken (Raketenwerfer), Zielfernrohr mit zwei Zoomstufen (Präzisionsgewehr).
  Im Visier streut die Waffe weniger, dafür läuft man langsamer.
- **Wurfgegenstände:** Splittergranate (grosse Explosion, reisst Blöcke weg), Molotow-Cocktail (Feuerfläche für 7 Sekunden,
  zündet Gegner, Holz und Laub an – auch dich), Frostgranate (verlangsamt Gegner stark).
- **Inventar (Taste I):** Waffen vergleichen, ausrüsten, ablegen, zerlegen und verbessern · Rucksack mit Wurfgegenständen,
  Medikits, Schildzellen, Baumaterial und aktiven Segen · Fähigkeiten. Im Einzelspieler pausiert das Spiel dabei.
- **Stufen und Fähigkeiten:** Kills und überstandene Wellen geben Erfahrung, bis Stufe 40. Jede Stufe bringt einen Punkt für eine von
  neun Fähigkeiten (Vitalität, Panzerung, Regeneration, Waffenmeister, Scharfschütze, Schnelle Hände, Sprengmeister, Läufer, Plünderer).
- **Splitter und Upgrades:** Gegner und Kisten lassen Splitter (◆) fallen. Damit verbesserst du Waffen bis Stufe 5
  (je Stufe +10 % Schaden, +6 % Magazin) oder kaufst am **Automaten** ein: Munition, Medikit, Schildzelle, Wurfgegenstände,
  Baupaket, Geschütz, Waffenkiste. Überzählige Waffen lassen sich zu Splittern zerlegen.
- **Schreine:** schenken für 45 Sekunden einen Segen (Raserei, Windlauf, Lebensquell, Endlosmagazin, Steinhaut),
  brauchen danach Zeit – und wecken manchmal einen Wächter.
- **Gegner:** Schlurfer, Hetzer (Sprungangriff), Spucker (Säure aus der Distanz), Sprengling, Schwärmer (fliegt),
  Brocken (reisst Mauern ein), Kriecher (im Rudel), Schildträger (vorn gepanzert – umgehen oder sprengen),
  Phantom (teleportiert sich heran), Schamane (heilt andere Gegner). Ab Welle 4 Elite-Varianten.
- **Biom-Varianten:** Gegner passen sich dem Biom an, in dem sie erscheinen: Frost (verlangsamt, frostfest),
  Dünen (zäh, schlägt härter), Glut (zündet an, feuerfest, hinterlässt Feuer), Gift (vergiftet).
  Ab Welle 4 bringt jede Welle zudem eine eigene Variante mit, auch in der Wiese – der Anteil wächst mit der Wellenzahl.
- **Bosse:** jede 5. Welle im Wechsel Koloss, Brutmutter (brütet Kriecher) und Sturmvogt (fliegt, Bolzensalven und Brandbomben).
- **Welt:** 256 × 256 Blöcke grosse Insel mit acht Biomen: Wiese, Wüste (Kakteen stechen, Pyramiden), Schneeland (Eis ist rutschig),
  Felsgebirge, Sumpf (Schlamm bremst, Pfahlhütten), Aschland (Lava brennt), Pilzwald (Pilzhüte federn, Kristalle leuchten)
  und Herbstwald. Jedes Biom hat eigenen Nebel und eigenes Wetter. Dazu Höhlen, Ruinen, Bunker, Türme, Depots und ein Startlager.
  Tag-Nacht-Wechsel, Wasser, Lampen. Fast alles ist zerstörbar.
- **Bauen:** 8 Materialien (Holz, Stein, Metall, Glas, Lampe, Sprungfeld, Sprengfass, Geschütz) in 4 Formen.
  Das Geschütz schiesst selbst auf Gegner. Material gibt es durch Abbauen, aus Beute und am Automaten.
- **Beute:** Gegner, Kisten und die Versorgungskiste nach jeder Welle lassen Waffen, Munition, Heilung, Schild, Wurfgegenstände,
  Splitter und Baumaterial fallen. Weiter draussen und in späteren Wellen ist die Beute besser.
- **Punkte:** Kombo-Multiplikator, Boni für Kopfschuss, Luftkill, Slide, Weitschuss und Mehrfachkills, Bonus für makellose Wellen, Bestenliste (Top 10).
- **Spielstände:** Autosave nach jeder Welle plus drei Speicherplätze, Export/Import als Datei.

## Gut zu wissen

- Spielstände, Einstellungen und Bestenliste liegen im Browser (localStorage) und gelten je Adresse:
  ein Stand aus der doppelgeklickten `index.html` ist unter `http://localhost:8080` nicht sichtbar. Dafür gibt es Export/Import.
- Im Mehrspieler speichert nur der Host. Gespeichert werden Welt, Welle sowie Ausrüstung, Stufe und Fähigkeiten des Hosts.
  Stufe, Splitter und Fähigkeiten gehören jedem Spieler einzeln; die der Mitspieler gelten nur für die laufende Runde.
- Spielstände aus Version 2 lassen sich laden: Ausrüstung und Welle bleiben, die Welt wird wegen der neuen Biome neu erzeugt.
- Der Server ist für das Heimnetz gedacht. Mitspielern wird vertraut (keine Cheat-Abwehr) – nicht ins Internet freigeben.
- Bei schwacher Grafikkarte: Einstellungen → Auflösung und Sichtweite senken, Bloom ausschalten.

## Aufbau

```
index.html            Menü, HUD, Ladereihenfolge der Skripte
css/game.css          Menü- und HUD-Gestaltung
css/inventory.css     Inventar und Automat
vendor/daisyui.css    daisyUI 5 (MIT) für die Menü-Bausteine
js/00-config.js       Blöcke, Biome, Waffen, Gegner, Fähigkeiten, Beute-Tabellen
js/01 … 09            Mathe, Zustand, Weltgenerator, Mesher, WebGL, Modelle, Physik, Effekte, Ton
js/10 … 15            Spieler, Waffen, Gegner-KI, Beute, Bauen, Spielregeln/Wellen/Punkte
js/16-net.js          Mehrspieler (Host-Authority, Schnappschüsse)
js/17 … 21            Spielstände, Oberfläche, Eingabe, Rendering, Hauptschleife
js/22-progress.js     Stufen, Fähigkeiten, Splitter, Waffen-Upgrades, Segen, Automat
js/23-inventory.js    Inventar-Bildschirm
server.js             LAN-Server ohne Abhängigkeiten (HTTP + WebSocket-Relay)
start-multiplayer.bat Startet den Server und öffnet das Spiel
```

Die Skripte sind bewusst klassische `<script>`-Dateien ohne Module, damit `index.html` per Doppelklick läuft.
