import os
from pathlib import Path
import subprocess
import sys
from zipfile import ZIP_DEFLATED, ZipFile


source = Path(sys.argv[1])
archive = Path(sys.argv[2])
build_paths = (
    ".dockerignore", ".npmrc", "Dockerfile", "compose.yaml", "compose.ghcr.yaml",
    "docker/init-config.cjs", "docker/init-mongo.js", "config-template.json",
    "tools/patch-ag-sockets.cjs", "tools/angular-resource.cjs", "tools/styles.cjs",
    "tools/build-assets.cjs", "tools/asset-pack.cjs", "eslint.config.mjs", "eslint-suppressions.json",
    "package.json", "package-lock.json", "gulpfile.js", "tsconfig*.json",
    "webpack*.js", "workbox-config.js", "pony-town.js", "cli.js",
    "LICENSE", "licenses", "CHANGELOG.md", "DEVCHANGELOG.md",
    "assets", "assets-source", "favicons", "public", "src", "views",
)
tracked = subprocess.check_output(
    ["git", "ls-files", "-z", "--", *build_paths, ":(exclude,glob)**/.gitignore",
     ":(exclude)src/tests", ":(exclude)src/ts/tests"],
    cwd=source,
)

with ZipFile(archive, "w", ZIP_DEFLATED) as bundle:
    for name in filter(None, os.fsdecode(tracked).split("\0")):
        path = source / name
        if path.suffix.lower() == ".md" and name not in ("CHANGELOG.md", "DEVCHANGELOG.md"):
            continue
        if path.is_symlink():
            raise SystemExit(f"Cannot archive a symbolic link: {name}")
        with path.open("rb") as file:
            if file.readline(64).rstrip(b"\r\n") == b"version https://git-lfs.github.com/spec/v1":
                raise SystemExit(f"Git LFS asset is missing: {name}")
        bundle.write(path, name)
