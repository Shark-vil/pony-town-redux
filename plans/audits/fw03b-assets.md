# FW03B asset inventory

**Open.** The [current build](../framework-log.md#distribution-inventory) uses inherited artwork and music. An independent release needs replacements, permission records, a build without the old inputs and an upgrade test. This inventory describes the files in game revision `7b8ae39`. It grants no permissions.

## Trace a file

1. Find the browser path in `build/rev-manifest.json`. The key is the logical name, such as `sounds/click.wav`. The value names the file inside `build/assets/`.
2. Check `overrides` and `baseFiles` in `build/asset-pack.json`. The [pack reader](../../tools/asset-pack.cjs) lists the base directories, including source files the generator may skip. The fingerprint covers selected inputs. Use the per-file hashes below to compare entire inventories.
3. For the three generated images, follow the [sprite generator](../../src/ts/tools/create-sprites.ts). `pony.png` holds direct-color sprites. `pony2.png` and `pony2a.png` hold palette data and alpha. [Game data](../../src/ts/tools/game-data.ts) combines client views and sprite metadata for bounds and character color counts, and samples the first sheet for `terrain.bin`. Keep the source layers, palettes, resulting sheets and generated data together for review.

## Source groups and credits

Treat unknown, inherited and noncommercial inputs as blockers for the independent target. Keep the listed notices with any retained work and record changes and credit per file. The table summarizes repository records. It does not assign rights to files without evidence.

| Group in the source ZIP | Count | Source, changes and next check |
| --- | ---: | --- |
| `assets-source/` excluding Linden and `packs/` | 545 | Start with the [Pony Town artists and CC BY-NC 4.0 notice](../../licenses/LICENSE_ART.txt). No file-by-file exception established. Replace or document each origin, including unused files, palettes and shadows. |
| `assets-source/objects/linden_*.psd` | 16 | The [Linden notice](../../licenses/LICENSE_LINDEN_SPRITES.txt) names each source and rendered copy. Credit Pony Town Redux contributors, link CC BY 4.0 and describe modifications. Check mixed sheets separately. |
| `assets-source/packs/orchard/` | 3 | [Manifest and two overrides](../../assets-source/packs/orchard/pack.json). Original example tree drawn with Codex. A separate grant for the PNG is unrecorded. The renderer keeps the base shadow. The WAV is byte-identical to the Redux rotate effect. |
| `assets/music/` | 64 | 32 MP3 and 32 WebM files. [Wandering Artist, CC BY-NC 4.0](../../licenses/LICENSE_MUSIC.txt). Both encodings ship unchanged. Replace both and check the [audio references](../../src/ts/components/services/audio.ts). |
| `assets/sounds/*.wav` | 5 | [Synthesized by Pony Town Redux contributors](../../licenses/LICENSE_UI_SFX.txt). Credit the authors, link CC BY 4.0 and state changes. Orchard substitutes rotate for click. |
| `assets/sounds/hooves/*/*.ogg` | 250 | [Hoofstep credits](../../licenses/LICENSE_HOOFSTEPS.txt) trace the material sets via PPM/2 and Dynamic Surroundings to Hurricaaane, Presence Footsteps, WTFPL v2. Check each retained source against the notice. |
| `assets/sounds/hooves/*.ogg` | 4 | PPM/2, DBotThePony and contributors. Individual terms unrecorded for `falldown` and `hooves1` through `hooves3`. Replace or establish permission. Check [hoof audio](../../src/ts/components/services/hoofAudio.ts). |
| `assets/images/`, `public/`, `favicons/` | 11 + 12 + 13 | [Loading and social previews](../../src/ts/server/routes/index.ts), logos, avatar sheet, update preview, [offline page](../../public/offline.html), public images, scripts, styles, icons and manifests. The normal build optimizes images. Check each graphic against the art notice or obtain separate evidence. |
| `src/maps/` and `src/tests/` | 4 + 113 | Review [map layouts](../../src/maps) and embedded object references. The ZIP includes 106 test PNGs and seven JSON fixtures. Keep test and reference material out of an independent distribution. |

The 561 base graphics files span animation (58), buttons (2), emotes (10), bitmap fonts including emoji (5), icons (5), lights (18), objects (356 including Linden), pony (39), sprite animations (10), sprite palettes (3), sprites (8), tiles (27), trees (18) and walls (2). Changing the visible tree still reads `trees/tree/3.psd`.

## Embedded and cached material

The [admin styles](../../src/styles/partials/_admin.scss) include four inline SVG references to review. The built main and tools styles each contain 14 SVG data URLs. Admin contains 18. Each JavaScript entry contains two uses of Howler's short WAV for resetting audio. The client source map includes those strings too. Review Bootstrap, Howler and Font Awesome notices from the [locked packages](../../package-lock.json), including Fonticons' CC BY 4.0 icon credit. SVG path data in code and system fonts need a separate check. A data URL count alone misses them.

The [service worker](../../workbox-config.js) precaches the shell and selected scripts, styles and images. It keeps a separate `music-cache` for up to 30 days. Check an upgrade over a populated installation, requests and responses from both caches, offline reload, login, editing, movement, building, sound and both clients before declaring independence.

## Compared distributions

| Input | Regular files | Observation |
| --- | ---: | --- |
| [Release ZIP](../../.github/release-archive.py) | 1,886 | All 561 base graphics inputs, three unselected Orchard files, 334 static files and the full test tree are present. |
| Default build and clean rebuild from the ZIP | 381 each | 348 files in `build/` plus the 33 files listed below. All 337 logical assets, maps, public files, icons, templates, terrain, sprite definitions and gameplay metadata matched across builds. |
| Orchard | 381 | Only `images/pony2.png` and `sounds/click.wav` changed among the 337 logical assets. Generated sprite definitions also changed. Terrain and gameplay metadata matched. |
| Tree only and revert | 381 each | With only the tree replacement, the palette sheet changed and the click matched the original. Reverting matched all 337 logical assets. |
| [Docker runtime](../../Dockerfile) | 42,947 | Includes 41,425 installed package files, 115 test scripts and 115 matching source maps. Contains no source PSDs. The 14 image files differ from the optimized web output. All have matching dimensions, frame counts and decoded RGBA pixels. All 323 audio files match. |

Docker's fast build copies all 334 static inputs byte for byte. Its dependencies include 98 PNGs and ten SVGs across serve-index, passport, gulp-if, c8, ternary-stream, cli-table and webpack. Check these files and the dependency notices before shipping. Neither a filename match nor presence in an installed package proves a browser requested a file.

## Repeat the inventory

Start at the repository root after the [first build](../../README.md#your-first-build) with no pack override. Use Python 3 for [the inventory script](fw03b-inventory.py). Use a new sibling folder for the unpacked ZIP. The archive omits local settings, so copy the template in that folder before running Gulp. The template is for the build only. Leave these game servers stopped.

```sh
python .github/release-archive.py . ../source.zip
python plans/audits/fw03b-inventory.py ../source.zip > ../source.csv
python plans/audits/fw03b-inventory.py . > ../legacy.csv
python -m zipfile -e ../source.zip ../unpacked
(
  cd ../unpacked && npm ci &&
  cp config-template.json config.json &&
  npm run build-sprites
)
python plans/audits/fw03b-inventory.py ../unpacked > ../rebuilt.csv
docker build -t redux-inventory:local ../unpacked
docker create --network none --name redux-inventory-check redux-inventory:local
docker export --output ../runtime.tar redux-inventory-check
docker rm redux-inventory-check
python plans/audits/fw03b-inventory.py ../runtime.tar > ../docker.csv
```

In the original checkout, run `npm run build` after each change below. After each successful build, repeat the command for `legacy.csv` with the indicated output name. [Gulp](../../gulpfile.js) generates a fresh build ID, so script names and service worker hashes can vary between runs.

1. [Select Orchard](../../README.md#select-an-asset-pack). Save `orchard.csv`.
2. Copy `assets-source/packs/orchard` to a new `assets-source/packs/apple` folder. Set the copy's manifest ID to `apple`, keep only the `tree_3` entry in `overrides` and set `assetPack` to `assets-source/packs/apple/pack.json`. Save `partial.csv`.
3. Remove `assetPack` from the build config. Save `revert.csv`.

The CSV lists relative paths, logical names from the revision manifest, byte counts, SHA-256 and media data URL occurrences. Compare static files by logical name and digest. Compare map data, templates, public files and generated metadata by path. The directory scan covers `build/`, `public/`, `favicons/`, `views/`, maps and three generated files. The ZIP scan covers all files. The Docker scan covers regular files under `/app` including installed packages. It excludes links, OS files and earlier image layers. Inspect those separately before release.
