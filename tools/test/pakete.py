#!/usr/bin/env python3
"""Prüft lokale Build-Ergebnisse gegen den Checkout. Verändert keine Pakete."""
import argparse
import json
from pathlib import Path
import re
import runpy
from xml.etree import ElementTree
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[2]
DIST = ROOT / "dist"


def verify_archive(path, prefix, expected, android=False, base=ROOT, extra=None):
    extra = extra or {}
    with ZipFile(path) as archive:
        bad = archive.testzip()
        if bad is not None:
            raise ValueError(f"{path.name} enthält einen Lesefehler bei {bad}")
        names = archive.namelist()
        if len(names) != len(set(names)):
            raise ValueError(f"{path.name} enthält doppelte Pfade")
        actual = {name for name in names if not android or name.startswith("assets/")}
        diff = actual ^ {prefix + name for name in expected | extra.keys()}
        if diff:
            raise ValueError(f"Abweichender Inhalt von {path.name} – {sorted(diff)}")
        for name in sorted(expected | extra.keys()):
            content = extra[name] if name in extra else (base / name).read_bytes()
            if archive.read(prefix + name) != content:
                raise ValueError(f"{name} in {path.name} ist nicht aktuell")
        if android:
            dex = archive.read("classes.dex")
            if b"setWebContentsDebuggingEnabled" in dex or b"ch.voxelstrike.lab" in dex:
                raise ValueError("Die APK enthält die WebView-Testkonfiguration")
    print(f"OK  {path.name} · {len(expected)} Spieldateien stimmen byteweise überein")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--android", action="store_true", help="auch die Vorschau-APK prüfen")
    parser.add_argument("--apk", type=Path, help="zusätzlich eine signierte APK mit dem Checkout vergleichen")
    args = parser.parse_args()
    manifest = ElementTree.parse(ROOT / "android/AndroidManifest.xml").getroot()
    version = manifest.get("{http://schemas.android.com/apk/res/android}versionName")
    config = (ROOT / "js/00-config.js").read_text(encoding="utf-8")
    if not version or f"const VERSION='{version}';" not in config:
        raise ValueError("Spielversion und Android-Version stimmen nicht überein")
    print(f"OK  Spiel und Android-Manifest · Version {version}")
    source = (ROOT / "index.html").read_text(encoding="utf-8")
    game = {"index.html", "icon.svg", "manifest.webmanifest"}
    game.update(re.findall(r'(?:href|src)="([\w./-]+\.(?:js|css))"', source))
    game.update(path.relative_to(ROOT).as_posix() for path in (ROOT / "assets").iterdir()
                if path.suffix in {".webp", ".svg", ".png", ".jpg"})
    offline = DIST / "voxel-strike.html"
    builder = runpy.run_path(str(ROOT / "tools/build-web.py"))
    html = offline.read_text(encoding="utf-8")
    if html != builder["offline_html"](source):
        raise ValueError("Die Offline-Datei ist nicht aktuell")
    if any(html.count(f'data-source="{path}"') != 1 for path in game if path.endswith((".css", ".js"))):
        raise ValueError("Fehlender oder mehrfach eingebundener Code in der Offline-Datei")
    print(f"OK  {offline.name} · aktuell und alle Skripte und Styles genau einmal eingebettet")
    verify_archive(DIST / "voxel-strike-lan.zip", "voxel-strike/",
                   game | {"server.js", "start-multiplayer.bat", "SPIELANLEITUNG.md"})
    online = ROOT / "online"
    if json.loads((online / "package.json").read_text())["version"] != version:
        raise ValueError("Spiel und Online-Server haben unterschiedliche Versionen")
    verify_archive(DIST / "voxel-strike-online.zip", "voxel-strike-online/",
                   {"package.json", "package-lock.json", "relay.cjs", "test.cjs",
                    "compose.yaml", "compose.local.yaml", ".env.example", "Dockerfile",
                    ".dockerignore", "Caddyfile", "README.md"}, base=online,
                   extra={"voxel-strike.html": offline.read_bytes()})
    if args.android:
        verify_archive(DIST / "voxel-strike-preview.apk", "assets/www/", game, android=True)
    if args.apk:
        verify_archive(args.apk, "assets/www/", game, android=True)


if __name__ == "__main__":
    main()
