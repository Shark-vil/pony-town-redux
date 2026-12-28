# Client and server refactor

[Plan](../client-server.md#implementation-checkpoints) · [Status](../README.md#client-and-server-architecture)

## Executive summary

IN_PROGRESS. The baseline is `dev` at `7d7ced4`. Browser classes and sprite data reach the server. The shared layer imports rendering code, Angular types and server state. The goal is to keep the current build, release and multiplayer behavior while removing those dependencies. ARCH04, database migration and performance optimization remain separate.

## Milestone history and commit record

| Work | Status | Acceptance | Audit | Commit |
| --- | --- | --- | --- | --- |
| ARCH01 | COMPLETED | Source and emitted graphs, CI, positive and negative fixtures | APPROVED | `e8fa2d8` |
| ARCH02.1 | COMPLETED | Shared text and character processing, equivalent validation | APPROVED | `5f32fe8` |
| ARCH02.2 | COMPLETED | Map, movement, collision and prediction parity | APPROVED | `f578b58` |
| ARCH02.3a | COMPLETED | Remove browser callback loads at server registration | APPROVED | `95f656f` |
| ARCH02.3b | COMPLETED | Replace the full sheet and separate palette handling | APPROVED | `ecb4e58` |
| ARCH02.3 | COMPLETED | Finish entity separation and start without any browser runtime | APPROVED | `e73e91f` |
| ARCH03.1 | COMPLETED | Shared socket contracts, unchanged packets and server authority | APPROVED | Recorded in the next update |
| ARCH03.2 | PENDING | Network, persistence, gameplay and mismatch recovery | Pending | Pending |
| Closure | PENDING | No exceptions, complete regression checks and cumulative audit | Pending | Pending |

## Dependency analysis

The provisional scan in the plan counted local application imports. The first full scan also classifies seven imports of generated sprites as browser dependencies and one erased Angular HTTP type import. Each pair counts once per graph. Emitted imports are a subset of the TypeScript pairs at baseline. The application entry point for game, login and admin is `server/server.ts`. Reachability counts the distinct files under `client/`, `components/` and `graphics/` from that entry across all modes. Graphs describe possible loads, including conditional paths.

| Revision | Direct source | Direct emitted | Browser files reachable from server, source / emitted |
| --- | ---: | ---: | ---: |
| `7d7ced4` | 63 | 53 | 65 / 34 |
| ARCH01 | 62 | 53 | 64 / 34 |
| ARCH02.1 | 49 | 41 | 68 / 35 |
| ARCH02.2 | 25 | 20 | 72 / 39 |
| ARCH02.3a | 20 | 18 | 9 / 9 |
| ARCH02.3b | 8 | 7 | 4 / 3 |
| ARCH02.3 | 5 | 4 | 0 / 0 |
| ARCH03.1 | 0 | 0 | 0 / 0 |

### Entry points at ARCH01

Run `node tools/check-architecture.cjs --map` for the complete adjacency lists, reachable files, cycle paths and the route from each applicable entry to every exception. Counts include the entry itself. The checker treats the shared hash as portable, the changelog as server data and sprite metadata as browser data. The fixtures and build tools may exercise both applications. Application code cannot import those tools or tests.

| Entry under src/ts | Source files | Emitted files |
| --- | ---: | ---: |
| server/server.ts | 220 | 186 |
| bootstrap.ts and bootstrap-es.ts, each | 206 | 205 |
| bootstrap-admin.ts | 244 | 242 |
| bootstrap-tools.ts | 222 | 220 |
| tools/create-sprites.ts | 114 | 18 |
| tools/perf-simulation.ts | 167 | 130 |
| tools/perf-workload.ts | 108 | 14 |

At ARCH01 the temporary list assigns 16 edges to ARCH02.1, 22 to ARCH02.2, 14 to ARCH02.3 and 10 to ARCH03.1. A type-only exception cannot cover a new runtime dependency. New and stale entries fail the check.

## Testing and compatibility evidence

Use Node.js 24.22.1 and TypeScript 3.5.3 on Windows. Run commands from the repository root with `PONY_DEV_CONFIG` set to an ignored disposable loopback configuration. The standard checks are `npm run build`, `node node_modules/typescript/bin/tsc --noEmit`, `npm test` and `npm run lint`. Test totals refer to the compiled Mocha suite.

- Baseline `7d7ced4` passed all four checks with 3,124 passing and 25 pending. Existing Sass deprecation warnings appeared during the build.

## Implementation and independent review

### ARCH01

Moved `ToolsMapInfo` and `ToolsMapOtherInfo` to [common interfaces](../../src/ts/common/interfaces.ts). The emitted modules for the interfaces, tools map and API route matched the baseline byte for byte. Added a TypeScript [dependency checker](../../tools/check-architecture.cjs) and a CI step after sprite generation.

All standard checks passed with 3,124 passing and 25 pending. `npm run check-architecture` passed six tests, including an indirect re-export and decorator metadata, and accounted for 62 temporary exceptions. `node tools/check-architecture.cjs --map` reported 414 modules and 286 source and 84 emitted cycle paths. Paths are depth-first back edges, not a count of all possible cycles.

The first audit returned CHANGES_REQUIRED. It reproduced missing edges for Node `module.require` and for `fs-extra` and `canvas`. The checker now handles direct and bracketed loads, rejects computed targets, and treats unclassified packages as server only. A new regression covers both browser and shared modules. Repeating the architecture command and map export passed. The auditor reproduced the new failures with the original inputs and approved the implementation.

### ARCH02.1

[Text filters](../../src/ts/common/text.ts), [emoji aliases](../../src/ts/common/emoji.ts) and [capability and tag checks](../../src/ts/common/characterRules.ts) now serve both sides. Chat, account and character APIs still validate requests. Moved HTML, icons and DOM transforms to the client and HTTP error conversion to Angular services. The added browser files in the graph are the newly split tags, transforms, HTTP and admin formatting modules, reachable through the existing socket handlers. Only the source graph reaches the transform and admin formatting modules. The emitted graph gained tags and HTTP and lost HTML utilities. Three remaining client pony utility edges concern animation constants and sprite tables. They follow the map and asset work.

- Before moving the code, the four new character rules cases passed against the original functions. A first type check caught a relative error import in the new HTTP helper. Correcting it restored the focused run. With `TS_NODE_FILES=true`, run `node node_modules/mocha/bin/mocha -r ts-node/register src/ts/tests/{common/characterRules,client/clientUtils,client/emoji,server/characterUtils,server/chat,server/api/pony,server/api/account}.spec.ts --exit -R dot` with the paths expanded. All 375 passed. Adding `client/inputManager` and `client/htmlUtils` to the same command gave 393 passing. The standard checks passed with 3,128 passing and 25 pending. All six architecture fixtures passed.
- A local comparison against the original compiled functions covered all 1,114,112 code points, blocks of 32 code points for both cleaners and name validation, 99 emoji records and their aliases, capability types 0–63 and tag permissions. No values differed.
- BrowserMCP used the combined production server on loopback, a disposable MongoDB 8 container and a synthetic account. At 1389 × 666 CSS pixels, the character saved before the move rejoined. On both builds a Cyrillic message with a full-width A and the apple and slight smile aliases showed ASCII A and two emoji images of width 16 and 20. The admin Events page loaded, with no console errors there. `node src/scripts/tools/perf-workload.js http://localhost:18092/ <private-fixture-file> motion 2 5 52` admitted both test clients with 40 and 38 remote moves in two runs, no duplicate or out-of-order probes and no unexpected disconnects. Both the original bundle and the first refactored bundle reported a service worker startup timeout. Worker activation is unverified.
- An initial independent approval noted an optional improvement. The touch input module reached 78 runtime modules through the HTML helpers. Moving `setTransform` into [its own browser module](../../src/ts/client/transform.ts) reduced that count to two. A Node VM check covered standard and WebKit properties and a missing element. All checks and the chat smoke test were repeated for the revised implementation. The auditor repeated the focused tests, comparison and CSS checks and approved the revision.

### ARCH02.2

[Terrain](../../src/ts/common/terrain.ts), [collider definitions](../../src/ts/common/colliders.ts), region lookup and [map queries](../../src/ts/common/worldMap.ts) now supply the same calculations to prediction and authoritative movement. Landing checks live with collision. Browser map updates, pony effects, resource release, animation and chat rendering moved to the browser. The server owns its profiling clock. The source-only WebGL texture type and full sheet at startup remain for ARCH02.3. Four more browser modules are visible through the existing callback registrations in `server/server.ts`, including three relocated files. The emitted terrain, collision and movement graphs themselves reach no browser modules.

- Before moving the code, 75 tests passed in `common/collision`, `server/move`, `server/mapUtils` and `server/building`. New cases exercise a cross-region collider, a late move during a map change, dirty tiles and colliders across four corners, and independent local coordinates delivered to two subscribers. The fixing-position case previously repeated the loading flag. It now exercises `fixingPosition`.
- After the move the focused Mocha command above passed 240 tests using the `.spec.ts` files under `src/ts/tests/` for `common/collision`, `common/characterRules`, `common/camera`, `common/entityUtils`, `common/movementUtils`, `client/worldMap`, `client/environment`, `server/move`, `server/mapUtils`, `server/building`, `server/seasonalTerrain`, `server/world`, `server/serverMap`, `server/serverRegion`, `server/regionUtils`, `server/entityUtils`. A first type check found two omitted imports and an unused constant. After correction, all standard checks passed with 3,132 passing and 25 pending. The architecture check passed six fixtures across 424 modules with 161 source and 69 emitted cycle paths.
- A local Node replay compared 304,128 samples against `7d7ced4` using all 66 tile variants and 32 × 24 pixel centers for water, ice, cave grass, walkable ice and water, and ordinary grass. All heights and submersion flags matched. For water, ice, grass and carpet the 256 neighbor masks matched inside a region and at both sides of a four-region seam with zero variant noise.
- BrowserMCP and a fresh headless Chrome profile driven by Playwright joined the combined production server with disposable accounts and local owner tools. Both saw the same movement and chat, formed a party and traveled to the same private island. At (33, 22) and (32, 22), both saw the wooden floor appear and disappear on Undo. The region and collision overlays toggled. The fresh profile activated its service worker and logged no errors. The primary profile retained the worker timeout.
- The loopback workload command above with `motion 2 5 52`, `reconnect 2 7 52` and `islands 2 5 52` reported 40 remote moves, four admissions in the reconnect case and four shared edits over five trips. There were no unexpected disconnects or duplicate or out-of-order probes.
- The independent auditor compared the moved declarations, reran the focused tests, replay, type check and architecture fixtures, and loaded the shared calculations without either application. No new cycles or blocking findings remained.

### ARCH02.3a

The server imported both browser callback classes solely for socket registration and typing. This first part of ARCH02.3 brings forward the client half of ARCH03.1 because it loaded the renderer transitively. [GameClient and AdminClient](../../src/ts/common/clientContracts.ts) declare typed callbacks in wire order. The server registers the metadata and the browser implements the callbacks. Connection lifecycle hooks and Angular state remain in the browser. The server action classes and update encoder remain for ARCH03.1.

- Five [protocol tests](../../src/ts/tests/server/protocolCompatibility.spec.ts) passed before the move using [method tables](../../src/tests/compatibility/socket-methods.json) and synthetic packets captured from `7d7ced4`. They cover all 31 game requests, 22 callbacks, 85 admin requests and one admin callback, handler existence, production limits, the development tile limit, binary round trips, JSON responses, filtered updates and malformed frames.
- The first type check flagged a cast from the concrete browser class in `mockClient`. Mocks now use the registered callback list. The focused Mocha command with `client/clientActions`, `server/serverActions`, `server/protocolCompatibility` and `services/liveCollection` passed 189 with two pending. With `NODE_ENV=production`, `node node_modules/mocha/bin/mocha src/scripts/tests/server/protocolCompatibility.spec.js --exit -R dot` passed all five. All standard checks passed with 3,137 passing and 25 pending. Six architecture fixtures passed across 425 modules.
- The combined production process ran from a copy without either compiled client handler or the compiled components directory. BrowserMCP and the isolated Chrome client joined the same map and exchanged a local chat update after travel. The admin title changed from `1 | 1` to `0 | 1` after the remaining character left. The workload with `reconnect 2 6 52` admitted four of four connections with no unexpected disconnects.
- Independent review verified that all 139 registered methods and the emitted client options match the original captures in both modes. All four focused suites passed independently in production and development. No blocking findings.

### ARCH02.3b

[Game data generation](../../src/ts/tools/game-data.ts) emits a one-byte format version and 152,064 ordered terrain samples. [Server startup](../../src/ts/server/terrain.ts) checks the generated digest and the shared decoder checks size and version. [Character compression](../../src/ts/common/compressPony.ts) uses the same generated color counts in both applications. [Palette conversion](../../src/ts/client/ponyPalette.ts), [sheet descriptions](../../src/ts/client/sheets.ts) and WebGL types moved out of the shared layer. Production entity creation for building and loading no longer needs a palette argument. The remaining graphics paths go through entity definitions and mixins.

- Before extraction, 61 passed with one pending in `common/compressPony` and [saved data replay](../../src/ts/tests/server/persistenceCompatibility.spec.ts), including a furnished house, v7 and v8 characters, 713 registered entity IDs and 20 tile IDs. An initial type check required an explicit `ColorExtraSet[]` annotation for the generator's heterogeneous sprite groups.
- Two `npm run build-sprites` runs generated identical `sprites.ts`, `gameplay.ts` and `terrain.bin`. The second started with none of these files or the old 4,194,304-byte `pony.bin`. The included `npm run build`, both project and tools type checks (`--project tsconfig.tools.json --noEmit`), lint and compiled tests passed with 3,145 passing and 25 pending. All six architecture fixtures passed across 429 modules with eight remaining exceptions.
- The focused Mocha run with `server/terrain`, `server/persistenceCompatibility`, `common/compressPony`, `common/ponyInfo`, `client/ponyDraw`, `client/environment`, `graphics/spriteSheetUtils`, `server/building`, `server/mapUtils`, `server/serverMap`, `server/seasonalTerrain`, `server/cmUtils` passed 268 with one pending. Compiled production tests for the two new server suites, character compression and client environment passed 74 with one pending. The [terrain tests](../../src/ts/tests/server/terrain.spec.ts) replay 304,128 height and water samples and every neighbor mask from ARCH02.2. Browser pixels and server data agree.
- A separate local comparison against `7d7ced4` matched 49,896 compressed strings per mode across 42 fields, types −1 through 64 and patterns −1 through 16. Both modes matched 33,043 entity instances and 418 placement checks. Four production `node pony-town.js --game` processes with missing, truncated, wrong-version or changed samples exited 1 with the rebuild command. The valid file opened the loopback listener.
- The combined production server ran with `--beta --tools` and without the compiled client or components directories. In BrowserMCP, changing the mane, saving and reopening the editor retained the choice. A second Chrome profile saw the new mane and the first pony enter the water. The beta owner's `/collider` produced a 256 × 192 PNG. Both consoles were clear during the check. The workload with `islands 2 6 52` and `reconnect 2 6 52` completed five trips, four edits and all four reconnect admissions with no unexpected disconnects.
- The first review returned CHANGES_REQUIRED. The local manager test simulated a built tree without the new generated files. Its start path attempted an unnecessary build with no npm on the fixture PATH. Reproduced with `node --test tools/dev-server.test.cjs`. The fixture now provides all six build outputs. All original assertions remain. `node --test tools/*.test.cjs` passed seven tests. The standard checks, focused run and architecture check passed again with the same totals. The reviewer reran the manager and production regressions and independently matched all 42 field references and the 152,065 generated bytes against the original sheet. The revised implementation was approved.

### ARCH02.3

The [shared catalog](../../src/ts/common/entities.ts) alone assigns type IDs. It applies interactions, flags, colliders and [placement](../../src/ts/common/furniture.ts). The sprite generator reads the default bounds of [browser views](../../src/ts/client/entityViews.ts) without a canvas context for entity construction. The [client factory](../../src/ts/client/entities.ts) resolves the visual parts by key once, then attaches them by ID. Palettes, lighting, animation and construction previews stay in the browser.

- The [catalog replay](../../src/ts/tests/server/entityCatalog.spec.ts) covered the original 712 valid default types and 13,137 builder variants before extraction. The focused pre-change run passed 124. The first full comparison caught a doubled collider in 18 trunk variants. The tall stump now owns it, as before. A focused test covers the failure. An early build caught a stray reference in the moved cliff drawing code. The lighting fixture now attaches a view to its lamp. The [view checks](../../src/ts/tests/client/entityViews.spec.ts) cover 672 visual types, including two lights with no ordinary draw function, and 659 generated rectangles.
- Against the compiled baseline, the development and production comparisons each matched 713 registrations, 407 aliases, 190 catalog entries, 33,043 gameplay cases and 418 placement checks. The server no longer sets visual metadata in 21,029 cases. Each browser replay matched 6,381 snapshots, 164 palette values and 225,518 drawing commands in nine groups. These local comparisons used the same synthetic inputs on both revisions.
- Removed the three generated inputs from the build directory for a cold `npm run build-sprites` including `npm run build`. The rebuilt `gameplay.ts`, `terrain.bin` and `sprites.ts` matched the previous generation byte for byte. Both TypeScript checks, lint and seven tool tests passed. Mocha passed 3,150 with 25 pending. The focused run passed 452 across `server/entityCatalog`, `server/building`, `server/commands`, `server/characterUtils`, `server/persistenceCompatibility`, `server/entityUtils`, `server/mapUtils`, `server/serverMap`, `server/mapSlots`, `server/terrain`, `client/buttonActions`, `client/ponyDraw`, `client/worldMap`, `client/lighting`, `client/environment`, `common/entityUtils`, `common/collision`, `client/entityViews`, `server/move`, `server/playerUtils`.
- The architecture check covered 434 modules. The server reaches no browser modules or generated sprites in either graph. Only five update encoder exceptions remain. Source and emitted cycle path counts stayed at 158 and 69.
- Started `--game` in both production and development and `--login --admin --game --beta --tools` in production with no compiled client, components, graphics, tools, tests, sprite module or full sheet. A missing, truncated, incompatible or corrupted terrain file stopped startup with regeneration instructions in all four cases.
- BrowserMCP and a second Chrome profile saw both characters, the shore, water movement, lighting and a chat message. The second player invited the first, moved to the island, rotated a small sofa and placed it. The first saw the same orientation and removal on Undo. Counts went from 154 to 155 and back. Owner `/collider` wrote a PNG. Both consoles were clear. The isolated server had no workload tool, so the driver ran from the compiled checkout. With two players for six seconds and seed 52, islands recorded five trips, four edits and zero crossovers. Reconnect admitted four of four attempts. Neither run had an unexpected disconnect.
- Independent review approved the implementation. The auditor repeated both replays, verified palette release and matched the IDs and order of all 414 editor entries. The review also passed both type checks, lint, six architecture fixtures and 85 compiled production tests.

### ARCH03.1

The [request contracts](../../src/ts/common/serverContracts.ts) define method order, types, encodings, response conventions, limits and socket options. [Registration](../../src/ts/server/server.ts) uses those contracts and the callback classes from ARCH02.3a. The original [game](../../src/ts/server/serverActions.ts) and [admin](../../src/ts/server/adminServerActions.ts) handlers implement the contracts. The browser uses the types and receives the public options at startup. The [encoder](../../src/ts/common/encoders/updateEncoder.ts) and [decoder](../../src/ts/common/encoders/updateDecoder.ts) depend on the packet primitives alone. [Projection](../../src/ts/server/updates.ts), [visibility](../../src/ts/server/playerVisibility.ts) and diagnostic logging run on the server.

- Before moving code, captured six recipient variants from `7d7ced4`. [Codec tests](../../src/ts/tests/common/encoders/updateEncoder.spec.ts) cover friend, ignore, hide, private presence, shadowing and self visibility. [Client tests](../../src/ts/tests/client/clientActions.spec.ts) check truncated data and dispatch order. [Server tests](../../src/ts/tests/server/serverActions.spec.ts) check non-finite movement and denied teleports. The initial fixture assumed a blank region and missed the second byte of a null tile array. Rechecked the dirt default and captured 38 bytes from the original encoder. The pre-change run then passed 657 with two pending.
- Removed two unused type imports after the first type check. Two source cycle paths initially reached the new server modules through database models, the logger and character utilities. The database now imports [console logging](../../src/ts/server/consoleLogger.ts) and [name masking](../../src/ts/common/security.ts) directly. No cycle path includes a new module. Seven checker fixtures pass, including a negative socket transport fixture. Across 438 modules, the checker reports 76 source and 43 runtime cycle paths and no boundary exceptions.
- Standard checks passed with 3,154 passing and 25 pending. The tools type check and eight tool tests passed. The focused run in both development and compiled production passed 736 with two pending each. It covered `server/protocolCompatibility`, `common/encoders/updateEncoder`, `client/clientActions`, `server/serverActions`, `server/entityUtils`, `server/playerUtils`, `server/regionUtils`, `server/services/friends`, `server/services/party`, `server/localDebug`, `server/chat`, `server/building`, `server/move`, `services/liveCollection`, `server/characterUtils`, `server/persistenceCompatibility`, `server/api/pony`. Separate replay matched all 139 method entries and serialized client options exactly in each mode. The [packet checks](../../src/ts/tests/server/protocolCompatibility.spec.ts) verify metadata on the contracts and call targets on the handlers.
- BrowserMCP and a second isolated profile on the combined release server exchanged messages with emoji at the shore. The admin State count went from 1 to 0 on page reload, to 1 on rejoin and to 0 on leave. No new errors in those sessions. The direct `--admin --standaloneadmin --nocleanup` page loaded Events and Accounts but reported HTTP 404 for `/api1/account` without a login route. Repeated on `7d7ced4` with the same result. With `--login` added, the standalone socket, Events and Accounts worked without new errors. No change to routing.
- Ran `motion`, `reconnect` and `islands` with two clients, six seconds and seed 52. Recorded 46 remote moves, four admitted reconnect attempts including one queued, five trips, four edits, no island crossovers, no duplicate or out-of-order probes and no unexpected disconnects.
- Independent review APPROVED. Compared 116 request signatures, 136 handler bodies and the options in both modes. The reviewer replayed 4,095 flag combinations and 2,048 recipient snapshots against `7d7ced4`, checked the 40 changed TypeScript modules against their JavaScript and reran the focused suites, compiler and graph checks. All matched. Version rejection remains in ARCH03.2.

## Documentation and limitations

The plan and index describe the current scope. ARCH01 updated the [contributor guide](../../AGENTS.md). The [developer changelog](../../DEVCHANGELOG.md) records the check, rule extraction, world split, callback contracts, terrain data, entity views and request contracts. The [build instructions](../../README.md#your-first-build) and contributor guide cover regeneration and the manager fixture. The internal move has no player-facing release note. The graphics guide, game design specification, MODLOG catalog link and island references point to the current owners. Production deployment, real accounts and private player data are excluded. Browser, persistence, multiplayer and final cumulative verification are pending.
