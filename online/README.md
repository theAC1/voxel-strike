# Voxel Strike Online · Beta 0.5.0

Der Vermittlungsserver verbindet PC, Android und Browser über das Internet. Eine Instanz bedient mehrere Räume. Das Spiel auf dem Gerät des Hosts berechnet die Welt. Die Option **Nur Server** widmet ein Gerät dieser Aufgabe. Der Host muss während der Partie verbunden bleiben.

## Sofort ausprobieren, ohne Domain

Entpacke das ZIP und öffne ein Terminal im Ordner `voxel-strike-online`. Mit Docker Compose genügt dieser Befehl.

```sh
docker compose -f compose.local.yaml up --build
```

Öffne [das Spiel](http://127.0.0.1:8787) in zwei Browserfenstern auf diesem Rechner. Trage in beiden unter **Mehrspieler → Online** die Adresse `http://127.0.0.1:8787` ein. Erstelle im ersten Fenster eine Koop-Partie. Drücke Esc und gib den angezeigten Code im zweiten Fenster ein. Dieser Test ist auf denselben Rechner beschränkt. Beende ihn mit Strg+C und `docker compose -f compose.local.yaml down`.

## Betrieb auf einem eigenen Server

Du brauchst einen Rechner mit Docker Compose, eine eigene Domain oder Subdomain und einen DNS-Eintrag auf diesen Rechner. Für die beiliegende Konfiguration müssen TCP-Port 80 und 443 erreichbar und frei sein. Auf einem Server mit bestehendem Webserver musst du den Proxy in dessen Konfiguration integrieren.

1. Entpacke das Online-Archiv und wechsle in den Ordner `voxel-strike-online`. Beim Bauen aus dem Git-Checkout erzeugt `python3 tools/build-web.py` das Archiv in `dist`.
2. Kopiere `.env.example` nach `.env` und ergänze die leere Zeile zu `DOMAIN=spiel.example.org`. Ersetze die Beispieldomain durch deine eigene Domain ohne Pfad oder Protokoll.
3. Starte `docker compose up -d --build` und prüfe den Status mit `docker compose ps`. Bei Problemen zeigt `docker compose logs --tail 60` die letzten Meldungen.
4. Öffne `https://spiel.example.org/health` unter deiner Domain. Die Antwort enthält die Spielversion. Unter der Hauptadresse startet das Spiel direkt mit voreingestellter Serveradresse.
5. Für ein Update ersetze zwischen zwei Partien die Dateien durch das neue Paket, behalte die eigene `.env` und führe erneut `docker compose up -d --build` aus. Mit `docker compose down` beendest du den Dienst. Bei einem Neustart enden alle Räume.

Caddy übernimmt HTTPS und leitet die WebSocket-Verbindungen auf `/relay` zum internen Node-Dienst. Der LAN-Server bleibt unabhängig. Bei eigenem Proxy muss der ursprüngliche Host-Header erhalten bleiben. Aktiviere `TRUST_CADDY=1` ausschliesslich hinter einem Proxy, der `X-Real-IP` selbst setzt und den internen Port abschirmt.

## Erste Partie

Öffne in der HTML-Datei oder APK **Mehrspieler → Online** und trage die HTTPS-Adresse ein. Wähle **Koop hosten** oder **Arena hosten**. Im Pausenmenü findest du den Code und den Einladungslink. Gäste können den Link im Browser öffnen oder in der App in eines der beiden Eingabefelder einfügen. Bei manueller Eingabe brauchen alle dieselbe Serveradresse und Spielversion.

Die Raumliste zeigt nur ausdrücklich freigegebene Partien mit Spielname, Modus und Belegung. Jeder mit dem Einladungscode kann einem privaten Raum beitreten. Der Betreiber kann die weitergeleiteten Nachrichten lesen. Es gibt keine Konten, Moderation oder serverseitige Cheat-Abwehr. Für die Beta empfehlen wir einen vertrauten Spielerkreis. Der Relay hält die Räume im Arbeitsspeicher, Spielstände bleiben auf den Geräten.

## Alternative ohne Docker

Mit Node.js ab 22 im entpackten Ordner unter Linux oder macOS ausführen.

```sh
npm ci --omit=dev --ignore-scripts
npm test
GAME_FILE=voxel-strike.html npm start
```

Öffne zwei Browserfenster und nutze unter **Mehrspieler → Online** jeweils `http://127.0.0.1:8787`. Diese Testadresse gilt nur auf demselben Rechner. Für externe Verbindungen erwartet das Spiel HTTPS.
