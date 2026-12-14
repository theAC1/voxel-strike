# Voxel Strike · Spielanleitung zur Beta 0.5.0

Erkunde eine Voxelinsel, verteidige den Reaktor oder tritt in der Arena an. Du kannst alleine spielen, Bots hinzufügen oder im eigenen WLAN eine Partie eröffnen. Auf Smartphones läuft das Spiel im **Querformat**. Alle Modelle, Grafiken und Klänge sind lokal verfügbar.

## Losspielen

Die veröffentlichten Pakete findest du unter [GitHub Releases](https://github.com/theAC1/voxel-strike/releases).

| Gerät | Einstieg |
|---|---|
| Android | Installiere `voxel-strike.apk` und drehe das Gerät ins Querformat. Du brauchst Android ab 7.0, OpenGL ES 3.0 und ein aktuelles Android System WebView. |
| PC oder Laptop | Öffne `voxel-strike.html` direkt in einem aktuellen Browser mit WebGL2. Im Checkout funktioniert auch `index.html` ohne Build. |
| PC als LAN-Server | Entpacke `voxel-strike-lan.zip`. Starte im Ordner `voxel-strike` die Datei `start-multiplayer.bat` unter Windows oder `node server.js` unter Linux und macOS. Du brauchst [Node.js](https://nodejs.org) ab Version 18. |
| Handy im Browser | Scanne den QR-Code beim Host oder öffne die angezeigte lokale Adresse im Browser. Drehe das Gerät ins Querformat. |

### Spielupdates ab 0.4.8

**Balancing-Update der Beta 0.5.0** · Wer bereits 0.5.0 spielt, lädt die [aktualisierten Dateien](https://github.com/theAC1/voxel-strike/releases/tag/v0.5.0) einmal manuell herunter. Unter Android kannst du Build 501 direkt über Build 500 installieren. Am PC sichere deinen Spielstand und ersetze die HTML-Datei am bisherigen Speicherort.

Die HTML-Einzeldatei und die Android-App prüfen beim Start online die GitHub-Releases. Eine erfolgreiche Prüfung gilt sechs Stunden. Nur bei einer neueren Version erscheint im Hauptmenü der grüne Updatehinweis. Über **Einstellungen → Allgemein → Spielupdates** kannst du jederzeit selbst prüfen oder die Automatik ausschalten. Die Anfrage an GitHub enthält keine Spielstände. Zum Spielen brauchst du keine Internetverbindung.

- **PC** · Sichere wichtige Spielstände samt Profil und Sammlung vor dem Wechsel. Wähle **HTML laden**, schliesse die alte Version und ersetze die bisherige Datei am gleichen Speicherort unter demselben Namen. Öffne sie im selben Browserprofil. Eine Kopie mit „(1)“ im Namen kann einen eigenen Speicher verwenden.
- **Android** · Wähle **APK laden** und nach der Prüfung **Installieren**. Falls Android eine Freigabe verlangt, erlaube die Installation für Voxel Strike, kehre zurück und tippe erneut auf **Installieren**. Bestätige den Android-Dialog. Lass die reguläre App installiert, damit ihre Daten erhalten bleiben.
- **Vorschau** · Die lokale Vorschau nutzt einen eigenen Speicher. Ein Update aus GitHub installiert oder aktualisiert die reguläre App separat. Übertrage deine Spielstände bei Bedarf per Export und Import.
- **LAN** · Der Host aktualisiert das entpackte LAN-Paket zwischen zwei Partien. Browser-Gäste laden beim erneuten Verbinden die Version des Hosts.

Mit 0.4.7 oder älter musst du die erste Version mit Updateprüfung noch einmal von GitHub herunterladen.

Im Quellcode-Checkout kannst du die Pakete unter `dist/` [selbst bauen](#pakete-erstellen).

**Deine erste Expedition**

1. Öffne **Neues Spiel → Expedition** und wähle Rekrut oder Pionier. Vor dem Lager liegt deine erste Ausrüstung.
2. Geh zur Tafel am Lager und nimm einen Auftrag an. Das Inventar zeigt die benötigten Rohstoffe. An der Werkbank kannst du sie verarbeiten.
3. Tippe auf die Minikarte oder drücke `M`. Wähle eine der drei Echo-Stationen. Bleib im leuchtenden Kreis drei Sekunden stehen. Nach dem Scan weist die Markierung zur nächsten offenen Station.
4. Die ersten beiden Echos geben je 25 EP und 10 Splitter, das letzte 80 EP und 30 Splitter vor Boni. Eine vollständige Route schaltet die Lackierung «Polarlicht» frei. Routen gibt es in Expedition und Überleben ausserhalb der Tagesaufgabe.

**Sammlung** zeigt drehbare 3D-Modelle. Unter **Gegner** findest du 13 Arten mit Grundform und sechs Biom-Varianten. Bei Kristall und Goldlaub zeigt der Schalter «50 % Leben» die zweite Phase. Wer alle sechs Varianten selbst besiegt, schaltet den Helm «Waldkrone» frei.

## Zusammen spielen

### Online-Crossplay ab Beta 0.5.0

- Öffne **Mehrspieler → Online** und trage die gemeinsame HTTPS-Adresse ein. PC und Android brauchen dieselbe Spielversion. Im Paket ist noch kein öffentlicher Dienst voreingestellt. Den Server kannst du mit dem Online-Archiv betreiben.
- Wähle **Koop hosten**, **Arena hosten** oder **Spielstand hosten**. Standardmässig ist der Raum privat. Über **Öffentlich auflisten** sehen andere auf demselben Server deinen Spielnamen, den Modus und die Belegung.
- Im Pausenmenü stehen Einladungscode und Link. Wer den Code kennt, kann beitreten. Öffne den Link im Browser oder füge ihn auf dem Handy unter **Online** ein. Alternativ kannst du die sechs Zeichen eingeben und **Beitreten** wählen.
- **Räume suchen** lädt die aktuelle öffentliche Liste. Die Millisekunden im Spiel messen die Hin- und Rücklaufzeit zum Vermittlungsserver. Bei einem Verbindungsabbruch versucht ein Gast automatisch zurückzukehren. Verlässt der Host die Partie, endet der Raum.
- Der Vermittlungsserver leitet Spieldaten weiter. Die Welt läuft auf dem Host, bei **Nur Server** ohne eigene Figur. Für die Beta empfehlen wir einen vertrauten Spielerkreis.

### LAN und Hotspot

1. Verbindet alle Geräte mit demselben WLAN oder Handy-Hotspot. Die Android-App kann das Spiel und die Webseite direkt bereitstellen. Auf dem PC öffnet der Host nach dem Serverstart `http://localhost:8080`.
2. Wähle **Mehrspieler → Koop hosten**, **Arena hosten** oder **Spielstand hosten**. Die Spielstand-Option nimmt den neuesten geeigneten Stand. Tagesläufe bleiben Einzelspielerpartien.
3. Gäste wählen in der App einen gefundenen Raum. Im Browser öffnen sie die Adresse aus dem Pausenmenü des Hosts und wählen **Mehrspieler → Beitreten**. Wenn die automatische Suche ausbleibt, kannst du die Adresse auch direkt eintragen.
4. Lass den Host geöffnet. Nach einer kurzen Unterbrechung versucht der Gast automatisch, mit derselben Spieler-ID zurückzukehren. Ein Rückkehrplatz ist bis zu 60 Sekunden gültig und setzt freie Kapazität voraus. Spiel und Tab müssen dafür geöffnet bleiben.

Koop bietet bis zu sechs Plätze. In der Arena stellst du unter **Servereinstellungen** das Limit zwischen acht und 16 Plätzen ein. Wer hostet und mitspielt, zählt mit. **Nur Server** nutzt das Gerät für die Simulation ohne eigene Figur. Die Welt wartet, solange niemand verbunden ist. Die Spielerliste scrollt unabhängig vom QR-Code.

Der LAN-Server ist für ein vertrautes lokales Netzwerk gedacht. Nutze bei einer Firewall-Freigabe das private Netzwerkprofil. Ein anderes Port-Beispiel für Linux und macOS ist `PORT=9000 node server.js`. Mit `VOXEL_BIND=127.0.0.1` bindet der Server nur lokal. `Strg+C` beendet ihn.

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
- Öffne die Karte mit `M` oder tippe auf die Minikarte. **✦** markiert einen noch verfügbaren Fund, **↓** den Zugang zu einer Mine. Richte den Blick auf den blauen Schalter am Lift und drücke `E` oder tippe auf die eingeblendete Aktion. Am Ende des Holzstegs wartet ein Fund. Derselbe Lift bringt dich wieder nach oben.
- Die übrigen Funde liegen in Bunkern und auf Türmen. Öffne Türen und bediene Lichtschalter mit `E` oder der Touch-Aktion. Im Turm trägt dich das Sprungfeld auf die Plattform. Ein Fund gehört im Koop dem ersten Spieler, der ihn vom Sockel nimmt. Über das Inventar kannst du ihn für andere ablegen.
- Beim Start sind schon Streuner auf der Insel. Sie ruhen, patrouillieren und reagieren je nach Art auf unterschiedliche Distanzen. In der Sammlung unter **Gegner** kannst du ihre Rufe anhören.
- **Flucht** gelingt hinter einer Ecke oder über Distanz. Nach zwei bis vier Sekunden ohne Sichtkontakt geben Streuner die Suche auf. Auch am Rand ihres Reviers drehen sie um. Das Lager ist ein Rückzugsort.
- Neue Expeditionen starten auf Rang 1 mit bis zu 40 Streunern. Nachts steigt die Obergrenze auf 50. Mit jedem Rang kommen zwei Plätze hinzu. Auf älteren, kleineren Karten sind es entsprechend weniger. Rund um das Lager und in der Nähe von Fundorten triffst du häufiger auf Patrouillen.
- Solange Platz ist, kann tagsüber alle 26 Sekunden eine Gruppe von höchstens zwei Streunern hinzukommen, nachts alle 16 Sekunden. Sie erscheinen mindestens 48 Meter von lebenden Spielern entfernt. Nachts bringen Kills 50 % mehr Splitter. Wilde Phantome erscheinen nur nachts und brennen bei Tag unter freiem Himmel.
- **Laternen** findest du im Baumodus (`B`). Du startest mit sechs Stück. Im Rucksack kannst du zwei weitere aus zwei Holz und einem Stein bauen. In zehn Metern Umkreis verhindern sie neue Streuner, sofern keine Wand das Licht abschirmt. Vorhandene Gegner können den Lichtkreis betreten.
- Sechs Rohstoffe aus den Biomen (Kristallstaub, Glutstein, Frostkern, Giftdrüse, Kaktusfaser, Harz) werden an der Werkbank zu
  Brand-, Frost- und Giftmunition, Heiltrank, Feuer- und Kälteschutz, Molotow-Cocktail und Frostgranate.
- Ab Rang 2 bringt jeder dritte Auftrag einen Bauplan statt Splittern: Gleiter, Drohne, Flammenwerfer, Armbrust, Tesla-Kanone, Kettensäge.
- Wer stirbt, steigt im Lager wieder ein, verliert ein Viertel der Splitter und lässt die Rohstoffe als Beutel am Todesort zurück.

**Hardcore im Detail**
- Solo beginnt die erste reguläre Welle mit 18 Gegnern. Bis zu neun davon können gleichzeitig angreifen. Gewöhnliche Wellengegner haben 12 % mehr Leben und 15 % mehr Grundschaden als in Überleben. Bosse und Gewölbewachen behalten ihre eigenen Werte.
- Nach jeder Welle stehen drei Reliktkarten zur Wahl, jede dritte Welle ist eine Fluchkarte dabei (stark, aber mit Preis),
  nach Boss-Wellen sind die Karten mindestens selten. 24 Relikte, weitere 12 über das Profil.
- Leben erholen sich von selbst nur bis 30. Eine laufende Runde lässt sich unterbrechen und fortsetzen, aber nicht zurückladen.

**Tägliche Herausforderung** (Hauptmenü, nur Einzelspieler)
- Jeden Tag eine Runde, die für alle gleich ist: dieselbe Welt, derselbe Modus, dieselbe Startausrüstung, dieselben Wellen
  und zwei Sonderregeln (zum Beispiel «Leichte Schwerkraft», «Doppelte Bosse», «Kein Automat», «Ewige Nacht»).
- Der erste Versuch des Tages zählt, weitere laufen als Training. Der Tag wechselt um Mitternacht UTC.
- Am Ende steht ein kurzer Ergebnis-Code. Freunde fügen ihn bei sich ein und erscheinen in der eigenen Tagesliste.

## Steuerung

Auf dem Handy kannst du unter **Steuerung → Touch** den Stick ausprobieren und die Tasten antippen. Unter **Layout anpassen** verschiebst du die Tasten und die untere Leiste. Du kannst Grösse und Deckkraft einzeln ändern und das Layout für die rechte Hand spiegeln. **Speichern** übernimmt die Anordnung, **Abbrechen** stellt die vorige wieder her.

- Ziehe den Stick zum Laufen und ganz nach vorn zum Sprinten. Wische auf der anderen Seite für den Blick. Bewegung, Blick und Aktion funktionieren gleichzeitig.
- Tippe auf **INV** für Ausrüstung, Wertevergleich und die Vorschau der nächsten Verbesserung. Auf der unteren Leiste kannst du horizontal wischen und durch Antippen auswählen.
- Schau auf das Ziel und tippe die grüne Taste an. Am Reaktor öffnet ein Tipp das Terminal. Halte die Taste in der Bauphase gedrückt, um den Reaktor zu reparieren. Zum Aufheben eines Mitspielers oder zum Reparieren eines Geräts genügt ein Tipp. Ein zweiter bricht die Aktion ab.
- Im Baumodus wechselst du mit **Form** zwischen Block, Wand, Boden und Treppe. Dash und Nachladen zeigen ihren Fortschritt als Ring, der Haken als Balken.
- Im Browser gibt es beim Aufrichten einen Drehhinweis. Die Android-App unterstützt beide Querformatrichtungen. Im Einzelspiel pausieren Karte und Inventar die Welt. Im LAN läuft sie für alle weiter.
- Die Android-Zurück-Taste schliesst zuerst das aktive Menü. Im laufenden Spiel öffnet sie die Pause.

### Tastatur und Maus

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
| M | Feldkarte öffnen oder schliessen. Pfeiltasten bewegen das Ziel, Umschalt vergrössert den Schritt, Eingabe setzt die Markierung. |
| U | Funk im Mehrspieler öffnen. Die Tasten 1 bis 4 wählen den Ruf. |
| Mittlere Maustaste | Koop: Ziel für alle markieren · zweimal schnell: «Hilfe!» |
| N | Notimpuls des Reaktors (Kernverteidigung, einmal je Welle) |
| T | Taschenlampe |
| Tab | Punktetafel |
| Enter | Pause zwischen Wellen überspringen |
| Esc / P | Pause, Speichern, Einstellungen |

Kanten bis zwei Blöcke Höhe zieht sich die Figur beim Dagegenlaufen im Sprung selbst hoch.
Raketen unter die eigenen Füsse geben einen Raketensprung (kostet Leben).

**Laptop / Touchpad:** In den Einstellungen lässt sich «Zielen umschalten» aktivieren; kurze Touchpad-Tipper und Zwei-Finger-Scrollen sind abgefedert. Falls das Betriebssystem das Touchpad beim Halten von WASD blockiert (Handballenerkennung), hilft unter Windows *Einstellungen → Bluetooth und Geräte → Touchpad → Empfindlichkeit → Höchste Empfindlichkeit* (Linux: *Touchpad beim Tippen deaktivieren* ausschalten) – oder direktes Spielen mit `WASD`, Pfeiltasten, `K` und `L`.

Halte den Stick gedrückt und tippe mit dem anderen Daumen auf die Waffen- oder Materialleiste. Wischen scrollt die Leiste und behält die Auswahl bei. Unter **Einstellungen → Steuerung** kannst du Touch und Maus getrennt einstellen. Beide starten bei 2,00.

Unter **Einstellungen** findest du auch Empfindlichkeit, Zielhilfe, Gyroskop, Vibration, Auflösung und Bildratenlimit. Verfügbare Sensorfunktionen hängen von Gerät und Browser ab.

## Was drin ist

- **Waffen:** Spitzhacke, Pistole, Sturmgewehr, Schrotflinte, Präzisionsgewehr (durchschlägt Gegner), Raketenwerfer, Plasmawerfer.
  Dazu Flammenwerfer (zündet Gegner, Holz und Fässer an), Armbrust (nagelt fest, Bolzen lassen sich wieder einsammeln),
  Tesla-Kanone (Blitz springt auf bis zu fünf Gegner, im Wasser stärker) und Kettensäge (fällt Bäume fünfmal so schnell).
  Vier Seltenheitsstufen und Zusätze (Vampir, Sprengsatz, Schnelllader, Grossmagazin).
- **Elf Kartenfunde** haben eigene Modelle und Symbole. Schalte per Mausrad, Inventar oder Touch-Leiste um. Splitterchor baut Resonanz auf, Irrlicht sucht Ziele und Orbitalbogen springt ab. Erzstrom macht dich in der Hand langsamer. Glutkern und Sonnenfächer erzeugen Plasma, Klettstern haftet am Einschlagort. Der Gezeitenhammer erzeugt eine Schockwelle, Dreiklang sendet drei Impulse und Störfunke verlangsamt Gegner. Prismenecho reagiert verzögert am Treffpunkt.
- **Flugbahnen** sind direkt vor dir unmittelbar. In der Ferne siehst du die Leuchtspur auf ihrem Bogen bis zum Treffer. Die Spielwerte hängen vom gewählten Gegenstand ab.
- **Klang** verändert sich je nach Entfernung, Untergrund und Hindernissen. Die Musik reagiert auf den Spielverlauf.
- **Visiere** funktionieren per rechter Maustaste oder Zieltaste. Es gibt unter anderem Kimme und Korn (Pistole, Schrotflinte), Leuchtpunkt (Sturmgewehr),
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
  Kristallgegner im Felsgebirge nehmen oberhalb der halben Lebensleiste 25 % weniger Schaden. Goldlaubgegner im Herbstwald werden bei 50 % Leben um 25 % schneller.
  Ab Welle 4 kann auch auf der Wiese die Variante der jeweiligen Welle erscheinen.
- **Bosse:** jede 5. Welle im Wechsel Koloss, Brutmutter (brütet Kriecher) und Sturmvogt (fliegt, Bolzensalven und Brandbomben).
- **Welt:** Neue Expeditionen haben 416 × 416 × 96 Blöcke. Bestehende Welten behalten ihre Abmessungen von 256 × 256 × 64 oder 352 × 352 × 64. Die Insel hat acht Biome. Wiese, Wüste (Kakteen stechen, Pyramiden), Schneeland (Eis ist rutschig),
  Felsgebirge, Sumpf (Schlamm bremst, Pfahlhütten), Aschland (Lava brennt), Pilzwald (Pilzhüte federn, Kristalle leuchten)
  und Herbstwald. Jedes Biom hat eigenen Nebel und eigenes Wetter. Dazu Höhlen, Gewölbe, Ruinen, Bunker, Türme, Depots und ein Startlager.
  Ein voller Tag mit Nacht dauert 20 Minuten. Fast alles ist zerstörbar.
- **Gewölbe:** Jede Welt hat vier unterirdische Anlagen unter den Sonderbiomen. Den Eingang erkennst du am Torbau mit Runensteinen;
  einmal gesehen, steht er auf der Minikarte. Unten warten fünf bis sieben Räume: Kampfräume mit einem Trupp von bis zu drei Gegnern im Solospiel,
  Fallenräume, dunkle Gänge (Taschenlampe!), eine Vorratskammer, der Wächter und dahinter die Schatzkammer.
  Die Truhe gibt jedem eine epische oder legendäre Waffe, Splitter und die Belohnung des Modus: einen Fähigkeitspunkt,
  im Hardcore ein legendäres Relikt, in der Expedition Ruf und einen Bauplan. Wände und Türen sind unzerstörbar.
  Goldene Markierungen führen zurück zum Eingang. Der Rückweg bleibt im Kampf offen. Beim Rückzug bleiben die Überlebenden im Raum. Innerhalb derselben Runde kommt bei der Rückkehr kein zweiter Trupp.
  Solange alle unter Tage sind, hält die Pause zwischen den Wellen an. Bereits aktive Wellengegner können dir folgen.
- **Bauen:** 8 Materialien (Holz, Stein, Metall, Glas, Laterne, Sprungfeld, Sprengfass, Geschütz) in 4 Formen.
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
- Der LAN-Server ist für das Heimnetz gedacht. Mitspielern wird vertraut (keine Cheat-Abwehr) – nicht ins Internet freigeben.
  Auch Profil und Tagesliste lassen sich im Browser verändern; der Ergebnis-Code schützt vor Tippfehlern, nicht vor Fälschung.
- Bei schwacher Grafikkarte: Einstellungen → Auflösung und Sichtweite senken, Bloom ausschalten.

## Pakete erstellen

- `python3 tools/build-web.py` erzeugt die eigenständige HTML-Datei, das LAN-Archiv und das Online-Archiv. Dafür reicht Python ab 3.9.
- `PREVIEW=1 bash android/build-apk.sh` erzeugt und prüft die Vorschau. Voraussetzung sind ein JDK, die Android-SDK-Plattform ab 34, die Build-Tools mit `aapt2`, `d8`, `zipalign` und `apksigner` sowie `zip`. Setze `ANDROID_HOME` auf das SDK-Verzeichnis.
- Beim ersten Vorschau-Build erzeugt OpenSSL ein zufälliges Passwort. Der Schlüssel `local.p12` und die zugehörige Datei `local.pass` bleiben im ignorierten Ordner `android/.preview/`. Bewahre beide zusammen auf, damit du die Vorschau später aktualisieren kannst. Für eine bestehende Vorschau ohne Passwortdatei hinterlegst du einmalig das bisherige Vorschaupasswort als einzige Zeile in `local.pass` mit Dateirechten `600`. Verwende dafür ausschliesslich das Passwort der Vorschau.
- Für eine reguläre APK benötigt `bash android/build-apk.sh` den vorhandenen Signaturschlüssel. Setze `KEYSTORE` auf den Dateipfad und übergib `KEYSTORE_PASS` und `KEY_ALIAS` über die Umgebung. Fehlt eine Angabe, bricht der Build ab. Mit `EXPECTED_CERT_SHA256` lässt sich der erwartete Zertifikatsfingerabdruck prüfen. Der GitHub-Build prüft ihn vor der Ausgabe von `dist/voxel-strike.apk` gegen die signierte Beta 0.4.7.
- Für einen Wechsel zwischen Installationen kannst du unter **Spielstände** einen Stand mit der Option «Profil und Sammlung» exportieren. Importiere ihn im Ziel in einen freien Platz. Zum Übernehmen des Profils aktiviere die Option auch beim Import. Sichere vorher das dortige Profil, wenn du es behalten willst.

Für die Updateprüfung muss ein veröffentlichter GitHub-Release einen Tag wie `v0.5.0` tragen. Auch als Vorabversion markierte Releases zählen. Verwende `voxel-strike.html` und `voxel-strike.apk` als Dateinamen. Erhöhe für jede Version `VERSION`, `versionName` und den Android-`versionCode`. Die App prüft den SHA-256-Wert aus den Release-Daten, den Paketnamen, die Version und das Signaturzertifikat.

Die [Prüfanleitung](https://github.com/theAC1/voxel-strike/blob/main/tools/test/README.md) beschreibt die automatisierten Tests.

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
js/38-mobile.js       Touch, Querformat, Gyroskop und Layout-Editor
js/39 … 42            Arena, Android-LAN, Karten, Kosmetik und Funk
js/43-atlas.js        Feldkarte, Echo-Stationen und Wegpunkte
js/44 … 46            3D-Sammlung, interaktive Steuerungshilfe und Bestiarium
js/47-updates.js      Versionsprüfung
js/48-wildlife.js     Streuner, Reviere, Licht und Verfolgung
js/49-online.js       Crossplay, Raumliste und Einladungen
js/50-soundscape.js   Schritte, Interaktionen und Umgebung
js/51-flight.js       Flugbahnen und Leuchtspuren
js/52-art.js          Voxelmodelle und Symbole der Fundstücke
js/52-discoveries.js  Spielmechaniken der Fundstücke
js/53-architecture.js Türen, Lichtschalter und Einrichtung
js/54-frontier.js     Tiefenhöhlen, Grubenlifte und Fundorte
online/               Online-Vermittlungsserver und Betrieb mit Docker Compose
android/              Android-WebView, Dateiaustausch und eingebetteter LAN-Server
tools/build-web.py    Offline-Datei und LAN-Archiv
server.js             LAN-Server ohne Abhängigkeiten (HTTP + WebSocket-Relay)
start-multiplayer.bat Startet den Server und öffnet das Spiel
tools/test/           Prüfläufe in Headless-Chromium (siehe tools/test/README.md)
```

Die Skripte sind bewusst klassische `<script>`-Dateien ohne Module, damit `index.html` per Doppelklick läuft.
Module ab `js/25` hängen sich über Erweiterungspunkte ein (`on`, `addMod`, Tabellen); die Liste steht im Kopf von `js/24-modes.js`.
