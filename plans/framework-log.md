# Framework verification

[Priority and scope](README.md#redux-framework) · [Design](framework.md) · [Guide sources](https://github.com/Shark-vil/pony-town-redux/tree/docs)

## Enter Expedition

FW01 + FW02, 29 December 2026. Game base `7182c2a`, guides base `b04fcc5`. Windows, Node 24.22.1, npm 12.2.1, MongoDB 8.0 in a disposable loopback container, Chrome via BrowserMCP at 1389 × 666 CSS pixels. All builds used the original art. Used the production client, a combined login/admin/town process and a separate demo process with `--local`. For multiplayer, a second loopback login origin used an independent session and the same game servers.

The game server selects its maps before the shared world loop. The demo uses the existing minimap and position key. A missing map previously reached the private map factory and could throw or load a house. Resolution now checks the mode before creating an instance. Only town applies its seasonal layout. The first [SDK export](../src/ts/server/sdk.ts) reuses the sign helper and its private message. No protocol or save format changes.

### Browser results

| Exercise | Expected and observed |
| --- | --- |
| Baseline without mode | Play opened town. Local chat showed the test message. The sign at (70.5, 70.5) showed its construction bubble. The boat opened the island and `/savemap` reported Saved. No console errors. |
| Upgrade and Play | The same character returned to the island and `/loadmap` reported Loaded. The selector listed the demo and its reset notice. Expedition opened on the dirt path at (16, 17). Trailhead showed Welcome to Expedition! only on the clicking client. |
| Reconnect and fallback | Left the demo at (19, 18), restarted and rejoined there. The town position still referenced the island. With the demo stopped, changed only the disposable demo destination to house at (5, 5). Rejoining landed at Trailhead. |
| Seasons and guide | Restarted both game processes with `--beta` to enable the admin command `/season winter`. Snow appeared and the demo remained playable. Added the guide's two Orchard lines for a separate build. Clicking the new sign at (13, 17) showed Welcome to the orchard! Removed the lines afterward. |
| Town regression | Returned by boat, entered the mine at (76.5, 25.88) and exited at (27.5, 55.4). The winter town and named locations returned. Accepted a party invite from the player menu and saw the other player's party message. Settings opened Edit Character. Removed the demo entry and restarted without beta. Only town appeared and the same character resumed beside the mine in spring. |
| Docs preview | Followed Start here → Place a sign → createSignWithText → source and back to the recipe, then opened sayTo. Fixed a generated source path and a VitePress router 404 by using explicit browser navigation for TypeDoc. Clean preview and final town tabs reported no console errors. |

Old tabs logged refused status polls while stopped, an old-build HTTP 400 and a service worker startup timeout. Reloading on the current build restored Play. Desktop mouse events used the canvas input handlers, with moderator teleport for travel setup. Browser-dispatched touchstart and touchend also showed each sign bubble in town and Expedition. No physical touch run or independent newcomer trial. FW01 remains open for the latter.

### Checks

- `npm ci`, Gulp sprites then `npm run build` for baseline, `npm run build` for the mode and Orchard builds. Recompiled the server after undoing Orchard. Starting with `expediton` exited 1 and named the server and both allowed modes.
- `npm test` passed 3,265 with 25 pending. `npm run lint`, `node node_modules/typescript/bin/tsc --noEmit` and `npm run check-architecture -- --compiled` passed with zero boundary violations. `node --test tools/*.test.cjs` passed 32, skipped MongoDB, then all seven MongoDB checks passed with `PONY_TEST_MONGO` set.
- Docs checkout ran `npm ci`, `npm run build` and the VitePress production preview with the local game checkout. The [workflow](../.github/workflows/docs.yml) uses the master push SHA and docs branch. No hosted Actions run or upload.

Review requested changes to prevent a dotted Expedition ID from writing into a town's MongoDB state path. Restricted demo IDs, rejected reserved names and conflicting state keys, and added [startup validation tests](../src/ts/tests/server/config.spec.ts). A compiled launch with `test.map` exited 1 before admission. A second review found numeric and leading-hyphen IDs can be parsed as other argument types. Required a leading letter or underscore and added CLI regression cases. Independent re-review **APPROVE**. No deferred findings.

## Gather and share

FW04, game base `5da47e2`, docs base `ca6e16f`. Same environment and independent Chrome sessions as above, production with no beta flags. Built using `npm run build`. Used `npm run ts` and restarted only the demo for the server-only exercises. Start separate login processes sequentially for this test setup. Starting both simultaneously raced their existing build-copy refresh and produced missing bootstrap files. Sequential startup fixed it. Use a single login process for normal operation.

[createInteractions](../src/ts/server/sdk.ts) makes named objects clickable using the existing world feature flags and client picking path. Only Expedition opts in. Rules receive a character ID and return the player's private reply. Synchronous changes stay inside [gathering](../src/ts/server/modes/expedition/gathering.ts), [inventory](../src/ts/server/modes/expedition/inventory.ts) and [chest](../src/ts/server/modes/expedition/chest.ts). Map controllers own delays. No external timer, persistent fields, town inventory or new packet layout.

| BrowserMCP scenario | Expected and observed |
| --- | --- |
| Harvest and visibility | Mouse and synthetic touch both worked. The collector gained 2 wood, the observer got no private count. Both saw the tree vanish and one return after the eight-second delay. Standing on its spot held off the collider until the player moved. |
| Transfer and race | One character deposited twice. The other took one. Both dispatched canvas clicks in the same millisecond for the last wood. The first bag stayed at 1, the second rose from 0 to 1 and both reported chest 0. Total remained 2. |
| Range and reconnect | Clicking the tree from eight tiles left it standing. A box click from six tiles gave no reply or transfer. The winning character left, rejoined and deposited the saved unit. A second harvest and deposit by the other player balanced the chest at 2. |
| Reset and reward | Changed only `woodPerHarvest` to 3. Restarting cleared chest and bags. The first harvest reported 3. Restored 2. Also restarted during a pending return and confirmed zero counts and a single harvestable tree. Public maps close with their process. [World tests](../src/ts/tests/server/world.spec.ts) separately exercised in-process instance disposal, a stale handler, another map, limits and collision cleanup. |
| Composition | Removed chest import and call, added a pine in gathering.ts. No chest appeared. The two resources gave 2 then 4 total and each returned. Moved the guide's Orchard placement to (16, 20) to avoid the tree. Its click still showed the documented text. Restored the chest and single tree. |
| Documentation | Built the docs and followed Gather and share → createInteractions → Gather wood → Place. Verified the four literal object choices, parameter descriptions and source link on the production preview. No errors in the clean observer or preview console. |

Checks passed for `npm test` (3,270 passed, 25 pending), lint, no-emit TypeScript, compiled architecture (452 modules, zero boundary violations), tool tests (32 passed, MongoDB skipped) and docs build. FW03A fixture keys are `tree3-0` using [tree/3.psd](../assets-source/trees/tree/3.psd) under the [art terms](../licenses/LICENSE_ART.txt) and `sounds/click.wav` under the [UI effects license](../licenses/LICENSE_UI_SFX.txt). The latter plays on UI buttons with effects enabled.

Review requested changes for delayed boxes and a reused test entity ID. The original half-tile check let a box reappear over a pony 0.75 tiles north. Switched to the collider bounds expanded by the pony footprint, added a failing-then-passing regression and let the world assign mock pony IDs. A further review found the region query excludes its exact upper and left edges. Padded those edges by a pixel and verified the failing tree case at (12.53125, 17) now passes. Seven focused tests passed. Independent re-review **APPROVE**. No deferred findings.

## Select an asset pack

FW03A, 29 December 2026. Game base `7cc6489`, docs base `12e62ac`. Same Windows, Node, MongoDB and BrowserMCP setup as above. Used the same two characters on separate loopback origins, town and Expedition with all three gameplay modules. Rebuilt in the same game checkout without clearing caches by hand.

[Orchard](../assets-source/packs/orchard/pack.json) is an explicit overlay on the repository assets. The [resolver](../tools/asset-pack.cjs) checks local paths, schema, supported keys, credits and file formats. [Gulp](../gulpfile.js) validates the selection and regenerates stale sheets before cleaning the site. It replaces the click bytes before hashing the static files. Two fingerprints distinguish generated sprites from a finished site. This matters after a sprites-only run. The [manager](../tools/dev-server.cjs) checks both on start.

- `tree_3` uses [original pixel art](../assets-source/packs/orchard/tree.png) created for this example with Codex. The [generator](../src/ts/tools/create-sprites.ts) checks the visible bounds against the original, retains the shadow of [3.psd](../assets-source/trees/tree/3.psd) and uses the replacement palette for all five seasonal slots. The frame is 39 × 64 with origin (21, 59). The replacement affects this tree throughout the shared client.
- `sounds/click.wav` uses an [unchanged copy](../assets-source/packs/orchard/click.wav) of rotate.wav by Pony Town Redux contributors under [CC BY 4.0](../licenses/LICENSE_UI_SFX.txt). The button click is separate from the harvest action.
- `build/asset-pack.json` lists the overrides, their hashes, credits and inherited files. Orchard keeps 561 graphics sources including the shadow, other trees, characters, fonts and terrain. It inherits 333 static files including images, music, hoofsteps and the four other UI effects. Default builds use 334 static files. The [existing terms](../README.md#licensing) apply. No independent distribution claim.

### Browser and build comparison

| Scenario | Expected and observed |
| --- | --- |
| Default | `npm run build-sprites` produced a green tree. Both browsers entered through Play, enabled Sound effects and UI and other sounds, and clicked Settings. Howler reported a play event on a running audio context for `click-29879d8fbb.wav` (71 ms). |
| Invalid selections | `npm run build -- --fast` failed separately on a missing file, parent traversal, invalid PNG and blank 39 × 64 PNG. Each failed before clean. The service worker, revision manifest, sprite module and gameplay files retained their hashes. The working town still loaded the island save. |
| Selected | Changed only `assetPack` and ran `node tools/dev-server.cjs build` with the game configuration. It regenerated sheets without `--sprites`. Both clients saw orange foliage and red fruit and played `click-adcfd1945c.wav` (175 ms). Also verified a regular `npm run build` with the optimized sheets. With `--beta` for the admin command, both clients saw the tree after `/season winter`. A synthetic touch harvest worked in snow. |
| Revert | Removed the selection and ran `node tools/dev-server.cjs start --db=local`. It rebuilt automatically before serving town. Both clients saw the green tree and the 71 ms button click again. The manager skips image optimization. All three decoded sheets and generated sprites.ts matched the original. |
| Tree only | Copied the pack to a different directory and ID, omitted the sound entry and rebuilt. Both clients rendered the orange tree and played the base 71 ms click. A harvest removed and returned the tree for both. Only the collector got 2 wood. |
| Default, Orchard and revert | From (16, 17) held Left for 1.1 s. The pony moved slightly south around the trunk. After clicking the tree the same walk went straight across its spot. Only the collector saw **Gathered 2 wood. Bag: 2.** The observer saw removal and one return. Switched back to town, took the boat and ran `/loadmap`. The existing character and saved island loaded on all three builds. No console errors in the fresh test tabs. |

Verified `tree3-0` type 563, sprite indices 7005 and 7006, bounds (−21, −59, 39, 64) and collider (−3, −2, 6, 4). SHA-256 prefixes for gameplay.ts (`6949a6ab7e6aacab`) and terrain.bin (`887b96f059cdf9a1`) stayed identical throughout. Decoded pony2.png changed from `94399370ce85` to `e33e51eb38f0` and back. The other sheets remained identical.

### Documentation and checks

Verified the [docs workflow](../.github/workflows/docs.yml) commands in clean sibling game and site checkouts from the proposed files, including both lockfile installs and the CI game config. Checked the [source ZIP](../.github/release-archive.py) for integrity, both media files, the manifest and the resolver. No hosted upload, deployment or independent Docker build.

The docs install reported five advisories. The VitePress override selects [Vite 6.4.6](https://github.com/advisories/GHSA-p4f5-76q4-ffq7). Two moderate npm audit findings remain in the TypeDoc and minimatch chain. See [glob handling](https://github.com/advisories/GHSA-g3hv-75wg-m249) and [escaping](https://github.com/advisories/GHSA-c859-jr93-m5j4). Tried minimatch 11.0.8 and 11.0.30 in isolation. Both broke TypeDoc's `matchOne` call, so the final build keeps its supported version. The local production preview opened Start here → Place a sign → createSignWithText → source, then Gather wood → Replace a tree and sound. Opened the manifest, generator and pack checks. No console errors. All 195 local href targets resolved.

The optimized default rebuild restored the original rev-manifest.json (SHA-256 prefix `f5cac8b60bf8a4fc`). Passed `npm run build-sprites`, `npm run build`, `npm run check-architecture` and its compiled check, lint, no-emit TypeScript, `npm test` (3,270 passed, 25 pending), and `node --test tools/*.test.cjs` (41 passed with isolated MongoDB). The compiled suite and architecture check also passed with Orchard selected. The [pack tests](../tools/asset-pack.test.cjs) cover invalid paths and keys, formats, base dependencies, in-place edits, mismatched or truncated cache markers and reversion. Both staged diffs passed `git diff --check`.

Independent review **REQUEST CHANGES**. With cached sheets the build overlooked missing seasonal inputs. A missing hover sound could break [Audio.prepareEffects](../src/ts/components/services/audio.ts) before the click loaded. The resolver also accepted a pack under a clean target or in the inherited inventory. All three cases failed regression tests before the fixes. The resolver now checks six tree stages, four seasonal input files and five UI effect paths before cache reuse. It fingerprints the inputs used, restricts packs to subdirectories of `assets-source/packs/` and rejects symbolic links.

Rebuilt Orchard in the isolated checkout. With both caches current, temporarily removed `palette_4_6.psd` and then `hover.wav`, restoring each before the next case. Also selected a copy under `build/orchard`. All three Gulp builds exited 1 before clean. Seven hashes stayed unchanged, including the sprite marker, and the misplaced pack survived. Rejoining from two browsers confirmed the 175 ms sound, movement, private reward, shared return and old island save. Repeated invalid file and bounds checks under the new pack root and rejected a malformed WAV. A failed sprite generation invalidates its cache marker so a corrected selection regenerates safely. The finished build stays intact. The guide's `apple` copy with the sound entry removed gave both players the original click. Checked the updated preview, source links and source ZIP again.

After the fixes the default `npm run build` regenerated the original asset revision manifest. The original town-only configuration reused the build through the manager. A browser whose last selection was Expedition showed **select server to play**. Only town appeared. Selected it, joined at the harbor, restarted and rejoined through the remembered Play button. The old tab logged one refused status poll during the stop. The fresh entry had no console errors. Documented this existing selector behavior. Final checks passed for `npm test` (3,270 passed, 25 pending), lint, no-emit TypeScript, compiled architecture (zero violations) and all 43 tool tests including MongoDB.

Independent re-review **APPROVE**. Five focused tests passed, and the reviewer confirmed the resolver rejected all 15 simulated missing inputs. No deferred review findings. The two moderate docs dependency advisories above remain documented.

## First sign walkthrough

FW01, 29 December 2026. Game base `bee0e9f` (the same runtime as `c1a654e`), docs base `5c0c103`. Windows, Node 24.22.1, npm 12.2.1, MongoDB 8.0 on loopback, Chrome via BrowserMCP. Production build with `--local`, default art, disposable data.

An independent agent with no project history started at the production guide with a working town and the installation prerequisites in place. It received no instructions on the solution. It added the demo, joined through Play, clicked Trailhead, placed the two lines from **Place a sign**, rebuilt with `npm run build`, restarted both processes and rejoined. The first click on Orchard three tiles south of spawn produced **Welcome to the orchard!** above the sign. From opening the guide to the reply took about 4 minutes 40 seconds, including a 1.9 minute build. Removing the lines and rebuilding removed the sign. The reader reported no missing step and returned **APPROVE** for the walkthrough.

Two accounts saw the reply in turn. The browser shared the login across tabs, so the independent reader also checked private queues with two connected test clients. The bystander received nothing. At five tiles neither client received another message. The [isolated tutorial test](../src/ts/tests/server/playerUtils.spec.ts) exercises the SDK export, the sign ID, the exact message at spawn and the five-tile cutoff. [World tests](../src/ts/tests/server/world.spec.ts) cover the installed map. Old tabs logged connection failures during deliberate shutdowns.

The reader found that Chrome decoded source listings without a declared charset as Windows-1251. Added a UTF-8 signature to the published copies. In the revised preview, followed Start here → Place a sign → TypeDoc → [createSignWithText](../src/ts/server/controllerUtils.ts) → recipe → [sayTo](../src/ts/server/chat.ts) and the Orchard test. Chrome reported UTF-8 for both the map entry point and chat. The bullets rendered correctly. **Trace movement** led to [createMove](../src/ts/server/move.ts) and named the movement, collision and world tests. No console errors. The browser disconnected during a separate attempt to repeat the test with simultaneous players.

Clean sibling checkouts ran `npm ci` with both lockfiles, `npm run build-sprites` with a disposable game configuration and `npm run build` in the site. An initial PowerShell wrapper passed a log redirect to Gulp as a task. Running npm.cmd directly resolved it. Verified 107 distinct local page links including fragments and compared all 12 listings to source. Passed lint, no-emit TypeScript, both architecture checks (452 modules, zero violations), six focused interaction tests, `npm test` (3,271 passed, 25 pending), all 43 tooling tests with isolated MongoDB and both diff checks. No hosted workflow run.

Independent pre-commit review **APPROVE**. The reviewer checked seven focused tests, interactions just below, at and above the five-tile boundary, the 107 linked targets, all 12 listings and both diffs. No deferred findings.

## Travel and reconnect

FW02 follow-up, 29 December 2026. Game base `14a099d`, guides base `d131775`. Windows, Node 24.22.1, npm 12.2.1, isolated MongoDB 8.0, production builds with base assets on loopback. The [initial Play checks](#browser-results) cover the earlier implementation. This follow-up reopens the browser check.

| Reproduction | Before | Fix and regression check |
| --- | --- | --- |
| Move between two private maps with identical IDs and coordinates, then click the first map's object again. | The old handler ran a second time. | [Dispatch](../src/ts/server/serverActions.ts) checks the active connection, loading and the exact target region. [Tests](../src/ts/tests/server/serverActions.spec.ts) count only the original click and reject a superseded connection. |
| Leave, rejoin, swap characters and leave again. Rejoin the first character. | A reservation removed by account alone survived under its full key. Both characters could reclaim the same pony ID. | [World](../src/ts/server/world.ts) consumes the account and character key together. [Tests](../src/ts/tests/server/world.spec.ts) verify that only the second character can reuse the last ID. |
| Kick a client, rejoin, then finish closing the previous connection. | The second cleanup removed the returning pony from the world index. | Only a joined client can leave the world once. Cancelling a queued join also preserves the live session. |

With the mode omitted, the [workload driver](../src/ts/tools/perf-workload.ts) ran two clients for six seconds with seed 52 on the baseline (`q298nXadpW`) and again beside the demo on the revised build (`TJOG_wj_qm`). Both runs admitted all four connections without unexpected disconnects. A temporary copy of that driver selected the demo, sent regular interaction requests and decoded updates on two sockets. Both saw the same Trailhead. Only the clicker got its reply. Concurrent clicks gave one two-wood reward and one shared regrowth. Two withdrawals of the last stored item left two wood total.

Restarted the demo in winter with both disposable demo saves pointing to an unavailable island at (6, 8). Both rejoined at (16, 17), the interaction checks passed again and both town state objects matched their originals. Startup rejected `expediton` and a dotted ID with field-specific diagnostics and exit code 1. After removing the demo entry, only town appeared in the status response. The island workload first required owner access and then hit the login rate limit. With two disposable local owners on a fresh process it formed a party, made ten edits and completed eleven trips with no crossovers. Removed the test roles.

Independent pre-commit review **REQUEST CHANGES**. Cancelling before the first world tick wrote the temporary main map over a saved island at (5, 6). A pony without a live ID now leaves the queue without updating the cache, database, friends or party. A delayed join ignores an offline client. Repeatedly swapping to a character with a previous reservation leaked its old numeric IDs. Replacing the reservation now releases the old ID first. Both regression tests failed on the earlier patch. They now check zero writes on cancellation, one reservation across repeated swaps and none after six minutes.

Rebuilt as `hFQWPV5dtF`. Repeated both startup rejections, four town admissions, both two-player interactions, winter fallback, town state comparison and the town-only island workload with the same results. Passed lint, no-emit TypeScript, both architecture checks (zero violations), the focused suites (273 passed, two pending), `npm test` (3,277 passed, 25 pending), all 43 tooling tests and both diff checks.

The guides build followed the same two-checkout layout as CI. Verified 108 local links and all 13 source listings including the new interaction trace. The old preview returned 404 for the added listing until restarted. All 48 pages, source listings, scripts and style sheets returned HTTP 200 after following the documented restart step.

**Open browser check.** BrowserMCP lost its Chrome connection during the fresh baseline. The desktop browser provider was also unavailable. Repeat Play, town chat, party, editor, island save/load, cave return, seasons, switching servers, reconnect and removal of the demo. Check console errors and the updated sign guide in the production preview. Socket checks alone do not verify these UI paths.

Independent re-review **APPROVE** for this partial FW02 change. The reviewer reran 33 focused tests and checked 12 swaps, expiry, cancellation with zero writes, delayed requeue and one save on a normal kick. No deferred code findings. The browser check remains open.

## Distribution inventory

FW03B first step, 29 December 2026. Game `7b8ae39`, guides `f2776a5`. Windows, Node 24.22.1, npm 12.2.1, Docker 29.8.2 with Linux amd64 and Node 24.24.0 in the image. [Inventory, group notices, comparison and reproduction](audits/fw03b-assets.md). The [scanner](audits/fw03b-inventory.py) uses Python's standard library. No changes to the game, pack selection or release packaging.

| Input and build | Expected and observed |
| --- | --- |
| Base `hFQWPV5dtF` and release ZIP rebuild `dN_qnNkH6r` | Created the real 1,886-file ZIP, checked its integrity and extracted it to a new folder. Copied the template config, ran `npm ci` and `npm run build-sprites`. All 337 logical assets matched by SHA-256. The 561 graphics and 334 static inputs matched the base directory listing. |
| Docker `xEBTtl4QM5` | Built locally from the extracted ZIP. Exported a new container with no network. The [Dockerfile](../Dockerfile) skips image optimization. Compared all 14 images by decoding each frame, including the 16-frame loading pony. Pixel values matched. All 323 audio files matched by digest. Terrain, maps and public files matched too. No registry push. |
| Orchard `tdj-CH5bWI`, tree only `SOqZY_Z-jv`, revert `d63-2ohx1E` | Rebuilt in the same checkout. Orchard changed the palette sheet and the click. Removing the sound entry restored the original click. Removing the selection restored every logical asset. The guide printed `orchard 561 333` and `legacy 561 334`. |

The seven local CSV inventories are in `tools/output/fw03b-7b8ae39.zip` on the verification machine, outside Git. The archive holds only relative file metadata. Each CSV can be regenerated with the documented commands. Checked duplicate paths, missing references, duplicate or empty revision mappings, embedded data URLs and exclusion of account data in synthetic fixtures. Repeated the ZIP, Docker and clean rebuild scans byte for byte.

The docs production build passed with 109 linked targets and 13 matching source listings. All 48 preview pages and resources returned HTTP 200. After revert, lint, no-emit TypeScript, both architecture checks, `npm test` (3,277 passed, 25 pending), 43 tooling tests and diff checks passed.

**Still open.** The original source archive ships unselected media and test fixtures. The runtime image retains compiled tests and package media. The [inventory](audits/fw03b-assets.md#source-groups-and-credits) identifies inherited art, music and unconfirmed sources. An independently sourced pack, clean release build, permission review, offline and warm-cache upgrade checks remain outstanding. BrowserMCP still had no connected Chrome for the revised guide. The earlier [Orchard browser results](#select-an-asset-pack) cover the existing partial pack only.

Independent pre-commit review **REQUEST CHANGES**. The repeat steps omitted copying the template configuration in the unpacked ZIP and the commands for the three pack changes. They now cover all seven scans and explain changing build IDs. A duplicate logical key in the revision manifest also passed through the default JSON parser. The scanner now rejects it before validating output paths. The synthetic duplicate-key fixture failed on the previous scanner and passed after the fix. Repeated ZIP, Docker, rebuilt directory and revert scans matched the previous CSV files exactly.

Repeated the documented extraction in a new folder with Python's zipfile module, installed from the lockfile, copied the template and ran the full sprite build. The fresh build `LjJKF67xJh` matched all 337 logical assets and the sidecar files from `dN_qnNkH6r`. The three JavaScript entry bundles, client source map and service worker varied with the build ID.

Independent re-review **APPROVE** for the inventory. The reviewer checked six invalid manifests, both diffs, the rebuilt assets and the saved CSV files. The main working build had different image encodings with matching pixels. Rescanning the isolated revert still reproduced its CSV exactly. No deferred code findings. FW03B remains open for the release and browser requirements above.
