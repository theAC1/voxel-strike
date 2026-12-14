<h1 align="center"><img src="docs/images/polarlicht.png" width="100%" alt="Voxel Strike · Polarlicht · Beta 0.5.0"></h1>

<p align="center"><strong>Ein Voxel-Shooter für Android und PC. Allein, zu sechst im Koop oder gegeneinander im WLAN und online.</strong></p>

<p align="center">
  <a href="https://github.com/theAC1/voxel-strike/releases/tag/v0.5.0"><strong>Beta 0.5.0</strong></a> ·
  <a href="SPIELANLEITUNG.md#steuerung">Steuerung</a> ·
  <a href="SPIELANLEITUNG.md#zusammen-spielen">Eine Partie hosten</a> ·
  <a href="https://github.com/theAC1/voxel-strike/issues">Feedback</a>
</p>

## Losspielen

| Download | So startest du |
| :-- | :-- |
| **[Android · APK](https://github.com/theAC1/voxel-strike/releases/download/v0.5.0/voxel-strike.apk)** | Installieren und das Handy quer halten. Du kannst direkt auf dem Handy eine Partie für dein WLAN eröffnen. |
| **[PC · Offline-HTML](https://github.com/theAC1/voxel-strike/releases/download/v0.5.0/voxel-strike.html)** | Herunterladen und im Browser öffnen. Alles steckt in einer Datei. Du brauchst WebGL2. |
| **[LAN-Server · ZIP](https://github.com/theAC1/voxel-strike/releases/download/v0.5.0/voxel-strike-lan.zip)** | Entpacken und mit [Node.js ab 18](https://nodejs.org/) starten. Unter Windows genügt ein Doppelklick auf `start-multiplayer.bat`. Auf Linux und macOS läuft `node server.js`. |
| **[Online-Server · ZIP](https://github.com/theAC1/voxel-strike/releases/download/v0.5.0/voxel-strike-online.zip)** | Für Freunde in verschiedenen Netzen. Mit Docker Compose und eigener Domain [selbst hosten](online/README.md). |

**Neu in 0.5.0** · Folge dem goldenen Stern auf der Karte. Vielleicht führt er dich auf einen Wachturm. Vielleicht musst du den Grubenlift nehmen. In jeder neuen Expedition warten elf besondere Fundstücke, vom Kristallfächer **Splitterchor** bis zum **Gezeitenhammer**.

![Am Ende des Holzstegs schwebt ein Fundstück zwischen leuchtenden Kristallen.](docs/images/stollen.png)

Auf dem Rückweg hörst du, ob die Schritte hinter dir über Holz oder Stein kommen. Türen dämpfen den Klang. Verlierst du deine Verfolger aus dem Blick, kannst du ihnen entkommen. Bei Nacht halten Laternen neue Streuner auf Abstand.

**Balancing-Update für 0.5.0** · In der Expedition begegnen dir mehr Streuner rund um das Lager und an Fundorten. Hardcore startet solo mit 18 Gegnern. Falls du die erste 0.5.0 schon hast, lade die HTML-Datei oder die APK oben erneut herunter. Die automatische Prüfung meldet nur höhere Versionsnummern.

**Spielupdates** · Ab Beta 0.4.8 melden die PC-Datei und die Android-App neue Versionen direkt im Hauptmenü. Unter **Einstellungen → Allgemein → Spielupdates** kannst du selbst prüfen oder die Automatik abschalten. [So funktioniert das Update](SPIELANLEITUNG.md#spielupdates-ab-048)

**Schon gespielt?** Lass die bisherige Android-App installiert und öffne die signierte APK als Update. Beim Wechsel zwischen Geräten oder von der Vorschau kannst du unter **Spielstände** dein Profil und deine Sammlung mitnehmen. [So geht der Umzug](SPIELANLEITUNG.md#losspielen)

![Vierte Welle auf der Wiese. Zwischen Schildträger und Frost-Hetzer rückt ein Brocken aus dem Wald vor.](docs/images/welle.png)

## Wer geht mit auf die Insel?

**Rekrut** und **Pionier** sind von Anfang an dabei. Als Pionier kannst du mitten im Ansturm eine Brustwehr mit geschützten Flanken und zwei Laternen errichten. Im Koop verschafft das eurem **Sanitäter** Zeit, einen Freund wieder auf die Beine zu bringen. Der **Scharfschütze** markiert Gegner für alle, der **Sturmsoldat** hat einen zweiten Dash.

![Die fünf Klassen in der Auswahl. Der Pionier startet mit Geschütz und Baupaket und kann eine Sofort-Barrikade setzen.](docs/images/klassen.png)

Tippe auf ein Porträt, um Startausrüstung und Fähigkeiten zu vergleichen. Das geht auch bei gesperrten Klassen. Die Marken zum Freischalten verdienst du unter anderem mit Aufträgen und überstandenen Wellen.

## Online-Crossplay

PC und Android können gemeinsam auf Expedition gehen oder in der Arena gegeneinander antreten. Unter **Mehrspieler → Online** könnt ihr eine private Partie per Code teilen oder eine öffentliche Runde auf eurem Server finden. Dafür braucht ihr einen [gemeinsamen Online-Server](online/README.md). Ein öffentlicher Dienst ist nicht eingerichtet. Im selben WLAN oder Hotspot könnt ihr wie bisher direkt losspielen.

## Dein erster Ausflug

Wähle **Neues Spiel → Expedition**. Am Lager hängt die Auftragstafel. Wenn du lieber gleich losziehst, tippe auf die Minikarte oder drücke `M`. Markiere eine Echo-Station und bleib drei Sekunden im leuchtenden Kreis. Für alle drei Stationen bekommst du die Lackierung **Polarlicht**.

| ![Pilzwald mit roten Riesenschirmen und leuchtenden Runen am Eingang zum Gewölbe](docs/images/pilzwald.png) | ![Ein Koloss und seine Begleiter unter dem Polarlicht](docs/images/koloss.png) |
| :-- | :-- |
| **Im Pilzwald** federn dich die Pilzhüte nach oben. Die Runen am Boden führen zum Sporenwächter. | **Im Überleben** kommt mit jeder fünften Welle ein Boss. Den Anfang macht der Koloss. |

Lieber eine feste Aufgabe? In der **Kernverteidigung** hältst du den Reaktor 20 Wellen lang am Laufen. In **Hardcore** hast du ein Leben und wählst nach jeder Welle ein Relikt. In der **Arena** kämpfst du auf drei gebauten Karten oder einer Zufallsinsel gegen Freunde und Bots. Jeden Tag gibt es ausserdem eine neue Herausforderung mit zwei Sonderregeln.

## Was passiert bei halbem Leben?

![Die Sammlung zeigt den Kristall-Koloss als drehbares Modell mit den Symbolen für alle sechs Biomvarianten.](docs/images/sammlung.png)

Öffne **Sammlung → Gegner**, dreh den Kristall-Koloss und schalte auf **50 % Leben**. Sein Panzer bricht. Beim Goldlaub-Sturmvogt richten sich stattdessen die Blätter auf und er wird schneller. In der Sammlung findest du alle 13 Arten. Besiege je einen Gegner aus allen sechs Biomvarianten, um die **Waldkrone** zu bekommen.

---

[Spielanleitung](SPIELANLEITUNG.md) · [Pakete selbst bauen](SPIELANLEITUNG.md#pakete-erstellen) · [Tests ausführen](tools/test/README.md) · [Fehler melden](https://github.com/theAC1/voxel-strike/issues/new)

Für einen Fehlerbericht helfen der Spielmodus, dein Gerät, die Version und die letzten Schritte vor dem Fehler.
