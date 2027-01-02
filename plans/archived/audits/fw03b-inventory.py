"""List regular files in a Redux build, release ZIP or exported /app. See fw03b-assets.md."""

import csv
from hashlib import sha256
import json
from pathlib import Path
import re
import sys
import tarfile
from zipfile import ZipFile


def files(source):
    if source.is_dir():
        # Do not traverse local configuration, accounts, logs or caches.
        for directory in ("build", "favicons", "public", "src/maps", "views"):
            for path in (source / directory).rglob("*"):
                if path.is_file() and not path.is_symlink():
                    yield path.relative_to(source).as_posix(), path.read_bytes()
        for name in ("terrain.bin", "sprites.ts", "gameplay.ts"):
            path = "src/ts/generated/" + name
            yield path, (source / path).read_bytes()
    elif source.suffix == ".zip":
        with ZipFile(source) as archive:
            for entry in archive.infolist():
                if not entry.is_dir():
                    yield entry.filename, archive.read(entry)
    elif source.suffix == ".tar":
        with tarfile.open(source, "r|") as archive:
            for entry in archive:
                if entry.isfile() and entry.name.startswith("app/"):
                    yield entry.name[4:], archive.extractfile(entry).read()
    else:
        raise SystemExit("Expected a built game directory, source .zip or Docker export .tar")


def unique_keys(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError(f"Duplicate asset key: {key}")
        result[key] = value
    return result


def inventory(source):
    rows = {}
    manifest = {}
    inline = re.compile(rb"data:(?:image|audio|video|font)/[\w.+-]+[,;]", re.I)
    for name, data in files(source):
        if name in rows:
            raise ValueError(f"Duplicate path: {name}")
        rows[name] = len(data), sha256(data).hexdigest(), len(inline.findall(data))
        if name == "build/rev-manifest.json":
            manifest = json.loads(data, object_pairs_hook=unique_keys)
            if not isinstance(manifest, dict) or any(not isinstance(v, str) or not v for v in manifest.values()):
                raise ValueError("Expected asset paths in build/rev-manifest.json")

    if source.suffix == ".zip" and source.is_file():
        required = {"package-lock.json", "gulpfile.js", "src/maps/main.json"}
    else:
        required = {"build/asset-pack.json", "build/rev-manifest.json", "src/ts/generated/terrain.bin",
                    "src/maps/main.json", "views/index.pug", "public/offline.html", "favicons/favicon.ico"}
        if not manifest or len(set(manifest.values())) != len(manifest):
            raise ValueError("Expected distinct assets in build/rev-manifest.json")
        required.update("build/assets/" + path for path in manifest.values())
    missing = required.difference(rows)
    if missing:
        raise ValueError("Missing files: " + ", ".join(sorted(missing)))
    logical = {"build/assets/" + path: key for key, path in manifest.items()}
    for name in sorted(rows):
        yield name, logical.get(name, ""), *rows[name]


def source_review(source):
    """Match the exact source list in this ZIP to the groups in fw03b-assets.md. No approvals are inferred."""
    if source.suffix != ".zip" or not source.is_file():
        raise ValueError("Source review requires a source ZIP")
    with ZipFile(source) as archive:
        credits = {}
        for notice in ("LINDEN_SPRITES", "UI_SFX"):
            path = "licenses/LICENSE_" + notice + ".txt"
            for entry in archive.read(path).decode("utf-8").splitlines():
                name = entry.strip()
                if name.startswith(("assets-source/", "assets/")):
                    credits[name] = path
    for name, _, size, digest, inline in inventory(source):
        if name in credits:
            group = credits[name]
        elif name.startswith("assets-source/packs/"):
            group = "pack overlay"
        elif name.startswith("assets-source/"):
            group = "base graphics"
        elif name.startswith("assets/music/"):
            group = "music"
        elif name.startswith("assets/sounds/hooves/") and name.endswith(".ogg"):
            group = "hoof root" if name.count("/") == 3 else "hoof materials"
        elif name.startswith(("assets/images/", "public/", "favicons/")):
            group = "web and branding"
        elif name.startswith("src/maps/"):
            group = "maps"
        elif name.startswith(("src/tests/", "src/ts/tests/")):
            group = "test material"
        elif inline:
            group = "embedded media"
        elif name.startswith("assets/") or name.lower().endswith((
                ".gif", ".ico", ".jpg", ".jpeg", ".mp3", ".ogg", ".png", ".psd", ".svg", ".wav",
                ".webm", ".webp", ".woff", ".woff2", ".ttf", ".otf")):
            group = "unclassified"
        else:
            continue
        yield name, group, size, digest, inline


if __name__ == "__main__":
    review = len(sys.argv) == 3 and sys.argv[1] == "--source-review"
    if not review and len(sys.argv) != 2:
        raise SystemExit("Usage: python fw03b-inventory.py <built game directory | [--source-review] source.zip | docker.tar>")
    sys.stdout.reconfigure(encoding="utf-8", newline="")
    writer = csv.writer(sys.stdout, lineterminator="\n")
    writer.writerow(("path", "source_group" if review else "logical_asset", "bytes", "sha256", "media_data_uris"))
    writer.writerows((source_review if review else inventory)(Path(sys.argv[-1])))
