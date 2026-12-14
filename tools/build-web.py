#!/usr/bin/env python3
"""Baut die einzelne Offline-Datei sowie LAN- und Online-Paket ohne externe Module."""
import base64
from pathlib import Path
import re
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "dist" / "voxel-strike.html"
ASSET = re.compile(r"(?:\.\./)?(assets/[\w.-]+\.(?:webp|svg|png|jpg)|icon\.svg)\b")
MIME = {".svg": "image/svg+xml", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg"}


def data_uri(match):
    path = ROOT / match[1]
    encoded = base64.b64encode(path.read_bytes()).decode("ascii")
    return f"data:{MIME[path.suffix]};base64,{encoded}"


def inline(match):
    path = ROOT / match[1]
    content = path.read_text(encoding="utf-8")
    tag = "script" if path.suffix == ".js" else "style"
    content = re.sub(f"</{tag}", lambda m: "<" + chr(92) + m[0][1:], content, flags=re.I)
    return f'<{tag} data-source="{match[1]}">\n{content}\n</{tag}>'


def build_lan(source):
    # Die Ressourcen aus index.html übernehmen, keine Entwicklerdateien oder Schlüssel.
    paths = {"index.html", "server.js", "start-multiplayer.bat", "SPIELANLEITUNG.md", "icon.svg", "manifest.webmanifest"}
    paths.update(re.findall(r'(?:href|src)="([\w./-]+\.(?:js|css))"', source))
    paths.update(path.relative_to(ROOT).as_posix() for path in (ROOT / "assets").iterdir()
                 if path.is_file() and path.suffix in MIME)
    archive = OUT.with_name("voxel-strike-lan.zip")
    with ZipFile(archive, "w") as package:
        for name in sorted(paths):
            path = ROOT / name
            if not path.is_file() or not path.resolve().is_relative_to(ROOT):
                raise ValueError(f"Ungültige Ressource {name}")
            entry = ZipInfo(f"voxel-strike/{name}")
            entry.external_attr = 0o100644 << 16
            package.writestr(entry, path.read_bytes(), compress_type=ZIP_DEFLATED, compresslevel=9)
    print(f"{archive} ({archive.stat().st_size:,} Bytes, {len(paths)} Dateien)")


def offline_html(source):
    html = source
    html = re.sub(r'<link rel="manifest" href="[^"]+">\s*', "", html)
    html = re.sub(r'<link rel="stylesheet" href="([\w./-]+\.css)">', inline, html)
    html = re.sub(r'<script src="([\w./-]+\.js)"></script>', inline, html)
    html = ASSET.sub(data_uri, html)
    if re.search(r'<(?:link|img|script)\b[^>]*\s(?:href|src)="(?!data:)', html):
        raise ValueError("Nicht eingebundene lokale Ressource")
    return html


def build_online(html):
    directory = ROOT / "online"
    archive = OUT.with_name("voxel-strike-online.zip")
    names = ("package.json", "package-lock.json", "relay.cjs", "compose.yaml",
             "Dockerfile", ".dockerignore", "Caddyfile", "README.md",
             ".env.example", "compose.local.yaml", "test.cjs")
    with ZipFile(archive, "w", compression=ZIP_DEFLATED) as package:
        for name in names:
            package.write(directory / name, "voxel-strike-online/" + name)
        package.writestr("voxel-strike-online/voxel-strike.html", html)
    print(f"{archive} ({archive.stat().st_size:,} Bytes)")


def build():
    source = (ROOT / "index.html").read_text(encoding="utf-8")
    html = offline_html(source)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(html, encoding="utf-8")
    print(f"{OUT} ({OUT.stat().st_size:,} Bytes)")
    build_lan(source)
    build_online(html)


if __name__ == "__main__":
    build()
