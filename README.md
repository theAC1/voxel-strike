# VOXEL STRIKE

Koop-Voxel-Shooter im Browser mit vier Spielmodi: Wellen überleben, einen Reaktor verteidigen, auf Expedition gehen oder mit einem einzigen Leben antreten. Reines WebGL2 und WebAudio, keine Assets, keine Build-Schritte.

## Starten

| Modus | So geht es |
|---|---|
| **Einzelspieler** | `index.html` doppelklicken (Chrome, Edge oder Firefox). |
| **Android-Smartphone (APK)** | Die fertige `voxel-strike.apk` aufs Handy kopieren und installieren (läuft komplett offline im Vollbild). **Ohne PC/Server:** Im eigenen WLAN-Hotspot einfach ein Koop- oder *Klassisch VS*-Spiel hosten – andere Handys (Android-APK, iPhone, Browser, Laptops) treten per 1-Tipp-Suche oder QR-Code bei. |
| **Android im Browser (WLAN)** | Alternativ ohne APK: auf dem PC `start-multiplayer.bat` starten und `http://192.168.x.x:8080` im Android-Browser öffnen (*«Zum Startbildschirm hinzufügen»* für Vollbild). |
| **Mehrspieler im gleichen Netz** | Auf dem Host-PC `start-multiplayer.bat` doppelklicken. Braucht [Node.js](https://nodejs.org) (ab Version 18), sonst nichts. |

### Mehrspieler Schritt für Schritt

1. Host startet `start-multiplayer.bat`. Das Fenster zeigt zwei Adressen:
   `http://localhost:8080` (für den Host) und `http://192.168.x.x:8080` (für alle anderen).
2. Host: im Spiel **Mehrspieler → Neues Spiel hosten** (oder *Letzten Spielstand hosten*), dann Modus und Klasse wählen.
3. Mitspieler öffnen die `192.168.x.x`-Adresse im Browser und wählen **Mehrspieler → Beitreten**.
   Die Einladungsadresse steht beim Host auch im Pausenmenü (Esc).
4. Fragt die Windows-Firewall beim ersten Start nach: Zugriff für **private Netzwerke** erlauben.

Bis zu 8 Spieler. Der Host simuliert Gegner, Wellen, Beute und Welt; sein Browser-Tab muss offen bleiben
(er darf im Hintergrund liegen). Verlässt der Host das Spiel, endet die Runde für alle.
Anderer Port: `set PORT=9000` vor `node server.js`.

## Spielmodi

Nach «Neues Spiel» wählst du zuerst den Modus, dann die Klasse. Jeder Modus hat eine eigene Bestenliste.

| Modus | Worum es geht | Wie es endet |
|---|---|---|
| **Überleben** | Welle um Welle überleben, plündern, bauen, aufsteigen. Jede 5. Welle ein Boss. | Allein mit dem Tod; im Koop, wenn alle ausgeschieden sind. |
| **Kernverteidigung** | Im Lager steht ein Reaktor. In der Bauphase setzt du Mauern, Fallen und Türme, in der Angriffsphase hältst du die Gegner fern. | Niederlage, wenn der Reaktor fällt. Sieg nach Welle 20, danach «Endlos weiterspielen». |
| **Expedition** | Keine Wellen. Aufträge an der Tafel im Lager annehmen, in die Biome ziehen, Rohstoffe sammeln, an der Werkbank herstellen. | Kein Game Over. Mit Rang 5 kommt der Abschlussauftrag gegen einen Boss. |
| **Hardcore** | Ein Leben, härtere Wellen, teurere Preise. Dafür wählst du nach jeder Welle ein Relikt. | Mit dem Tod. Punkte zählen anderthalbfach. |
| **Klassisch VS (PvP)** | Spieler gegen Spieler im WLAN / Android-Hotspot oder Solo gegen Bots – auf 3 gebauten Voxel-Arenen (*Container-Hof*, *Zwillings-Festung*, *Himmelsbrücke*) oder Zufallswelt als FFA, Team-Deathmatch (Rot vs. Blau) oder Hügelkönig. | 15 Kills (FFA), 25 Team-Kills (TDM) oder 100 Zonen-Punkte (Hügelkönig), sofortige Revanche oder Map-Wechsel. |

**Kernverteidigung im Detail**
- Bauphase 75 s vor der ersten Welle, danach 45 s, vor Boss-Wellen 60 s. Rote Lichtsäulen und Pfeile auf der Minikarte zeigen,
  woher die nächste Welle kommt. `Enter` startet früher und gibt dafür Splitter.
- **Energie ⚡** gehört dem Team und begrenzt, wie viele Geräte gleichzeitig stehen (Start 10, +2 je Welle, mehr über Kern-Upgrades).
- Geräte aus der Bauleiste (`B`): Stachelfeld, Mine, Flammenfalle, Frost-Turm, Geschütz, Tesla-Turm. Sie wirken im Umkreis von 40 m
  um den Reaktor, lassen sich mit Metall reparieren und geben beim Abbau die Hälfte zurück.
- `E` am Reaktor öffnet den Reiter «Kern»: Panzerung, Kapazität, Schutzschild, Notimpuls (Taste `N`). Alle zahlen in dieselben Stufen ein.
- Wer stirbt, steigt nach 10 s am Reaktor wieder ein.

**Expedition im Detail**
- Die Tafel bietet jeden Morgen drei neue Aufträge: Nest ausräuchern, Kopfgeld, Kristall bergen, Abwurfzone halten, Funkmasten.
  Erfüllte Aufträge geben Ruf; der Ruf bestimmt den Rang (1 bis 5) und damit, was freigeschaltet ist.
- Nachts streifen doppelt so viele Gegner umher, dafür gibt es mehr Splitter. Im Umkreis des Lagers erscheinen keine Gegner.
- Sechs Rohstoffe aus den Biomen (Kristallstaub, Glutstein, Frostkern, Giftdrüse, Kaktusfaser, Harz) werden an der Werkbank zu
  Brand-, Frost- und Giftmunition, Heiltrank, Feuer- und Kälteschutz, Molotow-Cocktail und Frostgranate.
- Ab Rang 2 bringt jeder dritte Auftrag einen Bauplan statt Splittern: Gleiter, Drohne, Flammenwerfer, Armbrust, Tesla-Kanone, Kettensäge.
- Wer stirbt, steigt im Lager wieder ein, verliert ein Viertel der Splitter und lässt die Rohstoffe als Beutel am Todesort zurück.

**Hardcore im Detail**
- Nach jeder Welle stehen drei Reliktkarten zur Wahl, jede dritte Welle ist eine Fluchkarte dabei (stark, aber mit Preis),
  nach Boss-Wellen sind die Karten mindestens selten. 24 Relikte, weitere 12 über das Profil.
- Leben erholen sich von selbst nur bis 30. Eine laufende Runde lässt sich unterbrechen und fortsetzen, aber nicht zurückladen.

**Tägliche Herausforderung** (Hauptmenü, nur Einzelspieler)
- Jeden Tag eine Runde, die für alle gleich ist: dieselbe Welt, derselbe Modus, dieselbe Startausrüstung, dieselben Wellen
  und zwei Sonderregeln (zum Beispiel «Leichte Schwerkraft», «Doppelte Bosse», «Kein Automat», «Ewige Nacht»).
- Der erste Versuch des Tages zählt, weitere laufen als Training. Der Tag wechselt um Mitternacht UTC.
- Am Ende steht ein kurzer Ergebnis-Code. Freunde fügen ihn bei sich ein und erscheinen in der eigenen Tagesliste.

## Steuerung

| Taste | Aktion |
|---|---|
| W A S D | Laufen |
| Maus / Pfeiltasten | Umsehen (Pfeiltasten funktionieren gleichzeitig mit WASD, auch wenn das Laptop-Touchpad beim Tippen sperrt) |
| Shift | Sprinten |
| Leertaste | Springen · in der Luft: Doppelsprung · an der Wand: Wandsprung |
| Leertaste (halten, nach dem Doppelsprung) | Gleiter: der Blick steuert, tief = Sturzflug, hoch = Tempo in Höhe umsetzen |
| C | Ducken · im Sprint: Slide |
| Q | Dash (kurz unverwundbar) |
| F (halten) | Greifhaken |
| Linke Maustaste / K | Schiessen · mit der Spitzhacke abbauen · im Baumodus bauen · halten: Flammenwerfer, Kettensäge, Tesla-Kanone aufladen |
| Rechte Maustaste / L | Zielen durchs Visier (alle Schusswaffen; in den Einstellungen auf «Zielen umschalten» umstellbar) · im Baumodus abbauen |
| Mausrad im Zielfernrohr | Zoomstufe wechseln (Präzisionsgewehr) |
| 1–7, Mausrad, X | Waffe wählen · X = letzte Waffe |
| 8 · 9 · 0 | Flammenwerfer · Armbrust · Tesla-Kanone |
| 1 (nochmals) | zwischen Spitzhacke und Kettensäge wechseln |
| R | Nachladen · im Baumodus: Form wechseln (Block, Wand, Boden, Treppe) |
| G (halten, loslassen) | Wurfgegenstand werfen – beim Halten zeigt ein Bogen die Flugbahn |
| V | Wurfgegenstand wechseln (Splittergranate, Molotow-Cocktail, Frostgranate) |
| H · J | Medikit benutzen · Schildzelle benutzen |
| Y (Taste links unten neben X) | Sonderfähigkeit der Klasse |
| I | Inventar (Waffen, Rucksack, Fähigkeiten, Automat, Geräte, Drohne und die Reiter des Modus) |
| B | Baumodus |
| E | Kiste öffnen · Schrein aktivieren · Automat bedienen · Reaktor, Auftragstafel, Werkbank |
| E (halten) | Koop: gefallenen Mitspieler in 3 s aufheben · Kernverteidigung: Reaktor oder Gerät reparieren |
| Mittlere Maustaste | Koop: Ziel für alle markieren · zweimal schnell: «Hilfe!» |
| N | Notimpuls des Reaktors (Kernverteidigung, einmal je Welle) |
| T | Taschenlampe |
| Tab | Punktetafel |
| Enter | Pause zwischen Wellen überspringen |
| Esc / P | Pause, Speichern, Einstellungen |

Kanten bis zwei Blöcke Höhe zieht sich die Figur beim Dagegenlaufen im Sprung selbst hoch.
Raketen unter die eigenen Füsse geben einen Raketensprung (kostet Leben).

**Laptop / Touchpad:** In den Einstellungen lässt sich «Zielen umschalten» aktivieren; kurze Touchpad-Tipper und Zwei-Finger-Scrollen sind abgefedert. Falls das Betriebssystem das Touchpad beim Halten von WASD blockiert (Handballenerkennung), hilft unter Windows *Einstellungen → Bluetooth und Geräte → Touchpad → Empfindlichkeit → Höchste Empfindlichkeit* (Linux: *Touchpad beim Tippen deaktivieren* ausschalten) – oder direktes Spielen mit `WASD`, Pfeiltasten, `K` und `L`.

**Android / Smartphone:** Das Standard-Touch-Layout orientiert sich an *Call of Duty: Mobile* (eingerückter Daumenbogen rechts, freies Sichtfeld, optionaler linker Feuer-Button, 1-Tipp *Zielen + Feuern*, sanfte Zielhilfe, Gyroskop-Feinzielen, Haptik und FPS-Begrenzung). Unter **Einstellungen → Steuerung → Touch-Layout anpassen** lässt sich jede Schaltfläche frei verschieben sowie in Grösse und Deckkraft anpassen – jederzeit mit *Standard wiederherstellen*.

## Was drin ist

- **Waffen:** Spitzhacke, Pistole, Sturmgewehr, Schrotflinte, Präzisionsgewehr (durchschlägt Gegner), Raketenwerfer, Plasmawerfer.
  Dazu Flammenwerfer (zündet Gegner, Holz und Fässer an), Armbrust (nagelt fest, Bolzen lassen sich wieder einsammeln),
  Tesla-Kanone (Blitz springt auf bis zu fünf Gegner, im Wasser stärker) und Kettensäge (fällt Bäume fünfmal so schnell).
  Vier Seltenheitsstufen und Zusätze (Vampir, Sprengsatz, Schnelllader, Grossmagazin).
- **Visiere:** Jede Schusswaffe zielt mit der rechten Maustaste: Kimme und Korn (Pistole, Schrotflinte), Leuchtpunkt (Sturmgewehr),
  Holo-Visier (Plasmawerfer, Tesla-Kanone), Entfernungsmarken (Raketenwerfer, Armbrust), Zielfernrohr mit zwei Zoomstufen (Präzisionsgewehr).
  Im Visier streut die Waffe weniger, dafür läuft man langsamer.
- **Wurfgegenstände:** Splittergranate (grosse Explosion, reisst Blöcke weg), Molotow-Cocktail (Feuerfläche für 7 Sekunden,
  zündet Gegner, Holz und Laub an – auch dich), Frostgranate (verlangsamt Gegner stark).
- **Gleiter:** am Automaten oder als Bauplan. Er übernimmt den Schwung aus Greifhaken und Sprungfeld, steigt über Lava und Feuer
  und schliesst beim Schiessen. Werfen geht im Flug.
- **Begleit-Drohne:** am Automaten oder als Bauplan. Sie sammelt Beute ein und lässt sich in vier Linien ausbauen
  (Sammler, Wächter, Späher, Träger), höchstens sechs Stufen insgesamt. Nach einem Ausfall ist sie in 40 s zurück.
- **Inventar (Taste I):** Waffen vergleichen, ausrüsten, ablegen, zerlegen und verbessern · Rucksack mit Wurfgegenständen,
  Medikits, Schildzellen, Baumaterial und aktiven Segen · Fähigkeiten. Im Einzelspieler pausiert das Spiel dabei.
- **Stufen und Fähigkeiten:** Kills und überstandene Wellen geben Erfahrung, bis Stufe 40. Jede Stufe bringt einen Punkt für eine von
  neun Fähigkeiten (Vitalität, Panzerung, Regeneration, Waffenmeister, Scharfschütze, Schnelle Hände, Sprengmeister, Läufer, Plünderer).
- **Splitter und Upgrades:** Gegner und Kisten lassen Splitter (◆) fallen. Damit verbesserst du Waffen bis Stufe 5
  (je Stufe +10 % Schaden, +6 % Magazin) oder kaufst am **Automaten** ein: Munition, Medikit, Schildzelle, Wurfgegenstände,
  Baupaket, Geschütz, Waffenkiste, Gleiter, Drohne. Überzählige Waffen lassen sich zu Splittern zerlegen.
- **Profil und Klassen:** Jede Runde bringt Marken für ein dauerhaftes Profil (Hauptmenü → Profil). Vor der Runde wählst du eine Klasse:
  Rekrut (wie bisher, ohne Sonderfähigkeit), Pionier (Sofort-Barrikade, Geräte günstiger), Scharfschütze (Gegner markieren),
  Sanitäter (Heilfeld, hebt schneller auf) oder Sturmsoldat (Adrenalin, zwei Dash-Ladungen). Mit Marken schaltest du Klassen, Ränge,
  Relikt-Pakete und Farben frei. Freischaltungen bringen Auswahl, keinen dauerhaften Bonus auf Schaden oder Leben. Dazu 39 Erfolge.
- **Koop:** Wer fällt, liegt 25 s am Boden und kann aufgehoben werden (`E` halten). Mit der mittleren Maustaste markierst du Ziele für alle.
- **Wetter-Ereignisse:** Ab Welle 3 bringt etwa jede dritte Welle ein Ereignis mit eigener Regel und mehr Erfahrung:
  Blutmond, Sandsturm, Blizzard, Aschregen, Gewitter, Nebel, Sporenregen, Laubsturm. Die letzten 10 s der Pause kündigen es an.
- **Musik:** entsteht im Browser und folgt der Lage: ruhig in der Pause, dichter im Kampf, eigene Färbung je Biom und in der Nacht.
  Lautstärke für Effekte und Musik getrennt einstellbar.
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
  und Herbstwald. Jedes Biom hat eigenen Nebel und eigenes Wetter. Dazu Höhlen, Gewölbe, Ruinen, Bunker, Türme, Depots und ein Startlager.
  Tag-Nacht-Wechsel, Wasser, Lampen. Fast alles ist zerstörbar.
- **Gewölbe:** Jede Welt hat vier unterirdische Anlagen unter den Sonderbiomen. Den Eingang erkennst du am Torbau mit Runensteinen;
  einmal gesehen, steht er auf der Minikarte. Unten warten fünf bis sieben Räume: Kampfräume (Türen zu, bis alle Gegner tot sind),
  Fallenräume, dunkle Gänge (Taschenlampe!), eine Vorratskammer, der Wächter und dahinter die Schatzkammer.
  Die Truhe gibt jedem eine epische oder legendäre Waffe, Splitter und die Belohnung des Modus: einen Fähigkeitspunkt,
  im Hardcore ein legendäres Relikt, in der Expedition Ruf und einen Bauplan. Wände und Türen sind unzerstörbar.
  Solange alle unter Tage sind, hält die Pause zwischen den Wellen an; eine laufende Welle folgt nach unten.
- **Bauen:** 8 Materialien (Holz, Stein, Metall, Glas, Lampe, Sprungfeld, Sprengfass, Geschütz) in 4 Formen.
  Das Geschütz schiesst selbst auf Gegner. Material gibt es durch Abbauen, aus Beute und am Automaten.
  In der Kernverteidigung kommen Fallen und Türme dazu.
- **Beute:** Gegner, Kisten und die Versorgungskiste nach jeder Welle lassen Waffen, Munition, Heilung, Schild, Wurfgegenstände,
  Splitter und Baumaterial fallen. Weiter draussen und in späteren Wellen ist die Beute besser.
- **Punkte:** Kombo-Multiplikator, Boni für Kopfschuss, Luftkill, Slide, Weitschuss und Mehrfachkills, Bonus für makellose Wellen,
  Bestenliste (Top 10) je Modus.
- **Spielstände:** Autosave nach jeder Welle plus drei Speicherplätze, Export/Import als Datei (auf Wunsch mit Profil).

## Gut zu wissen

- Spielstände, Einstellungen, Bestenliste, Profil und Tagesliste liegen im Browser (localStorage) und gelten je Adresse:
  ein Stand aus der doppelgeklickten `index.html` ist unter `http://localhost:8080` nicht sichtbar. Dafür gibt es Export/Import.
- Im Mehrspieler speichert nur der Host. Gespeichert werden Welt, Welle sowie Ausrüstung, Stufe und Fähigkeiten des Hosts.
  Stufe, Splitter und Fähigkeiten gehören jedem Spieler einzeln; die der Mitspieler gelten nur für die laufende Runde.
  Marken verdient jeder in seinem eigenen Browser, auch als Gast.
- Spielstände aus Version 2 und 3 lassen sich laden: Ausrüstung und Welle bleiben, die Welt wird neu erzeugt.
- Der Server ist für das Heimnetz gedacht. Mitspielern wird vertraut (keine Cheat-Abwehr) – nicht ins Internet freigeben.
  Auch Profil und Tagesliste lassen sich im Browser verändern; der Ergebnis-Code schützt vor Tippfehlern, nicht vor Fälschung.
- Bei schwacher Grafikkarte: Einstellungen → Auflösung und Sichtweite senken, Bloom ausschalten.

## Aufbau

```
index.html            Menü, HUD, Ladereihenfolge der Skripte
css/game.css          Menü- und HUD-Gestaltung
css/inventory.css     Inventar und Automat
css/*.css             je ein Blatt pro Modul (modes, relics, coop, weather, arsenal, glider, drone, core, expedition, …)
vendor/daisyui.css    daisyUI 5 (MIT) für die Menü-Bausteine
js/00-config.js       Blöcke, Biome, Waffen, Gegner, Fähigkeiten, Beute-Tabellen, Regeln je Modus (MODES)
js/01 … 09            Mathe, Zustand und Erweiterungspunkte, Weltgenerator, Mesher, WebGL, Modelle, Physik, Effekte, Ton
js/10 … 15            Spieler, Waffen, Gegner-KI, Beute, Bauen, Spielregeln/Wellen/Punkte
js/16-net.js          Mehrspieler (Host-Authority, Schnappschüsse)
js/17 … 21            Spielstände, Oberfläche, Eingabe, Rendering, Hauptschleife
js/22-progress.js     Stufen, Fähigkeiten, Splitter, Waffen-Upgrades, Segen, Automat
js/23-inventory.js    Inventar-Bildschirm
js/24-modes.js        Modusauswahl, Marken in der Welt, Liste aller Erweiterungspunkte
js/25-relics.js       Hardcore: Relikte
js/26-music.js        Musik
js/27-coop.js         Koop: am Boden, Aufheben, Ping
js/28-weather.js      Wetter-Ereignisse
js/29-arsenal.js      Flammenwerfer, Armbrust, Tesla-Kanone, Kettensäge
js/30-glider.js       Gleiter
js/31-drone.js        Begleit-Drohne
js/32-devices.js      Fallen und Türme
js/33-core.js         Modus Kernverteidigung
js/34-expedition.js   Modus Expedition
js/35-vaults.js       Gewölbe
js/36-profile.js      Profil, Klassen, Freischaltungen, Erfolge
js/37-daily.js        Tägliche Herausforderung
server.js             LAN-Server ohne Abhängigkeiten (HTTP + WebSocket-Relay)
start-multiplayer.bat Startet den Server und öffnet das Spiel
tools/test/           Prüfläufe in Headless-Chromium (siehe tools/test/README.md)
```

Die Skripte sind bewusst klassische `<script>`-Dateien ohne Module, damit `index.html` per Doppelklick läuft.
Module ab `js/25` hängen sich über Erweiterungspunkte ein (`on`, `addMod`, Tabellen); die Liste steht im Kopf von `js/24-modes.js`.
