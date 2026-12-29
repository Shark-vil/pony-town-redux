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


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Usage: python fw03b-inventory.py <built game directory | source.zip | docker.tar>")
    sys.stdout.reconfigure(encoding="utf-8", newline="")
    writer = csv.writer(sys.stdout, lineterminator="\n")
    writer.writerow(("path", "logical_asset", "bytes", "sha256", "media_data_uris"))
    writer.writerows(inventory(Path(sys.argv[1])))
