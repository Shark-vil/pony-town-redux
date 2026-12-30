# Client and server separation and game server performance

[Plan and status](README.md#client-and-server-architecture) · [Implementation report](audits/client-server-refactor-report.md) · [Contributor guide](../AGENTS.md) · Planning baseline `51ffb1a` on `dev`

Separate browser and server code within the existing TypeScript project. Use `src/ts/common/` as the shared layer. Keep Node.js 24, Angular, WebGL, the binary WebSocket protocol, the current build, coordinated releases and [existing process modes](../README.md#starting-as-multiple-processes). ARCH01–ARCH03 cover this refactor. Independent builds and deployment are a separate proposal in ARCH04.

## Execution order

1. Run PERF01 and PERF02 against the original game logic. ARCH01 can inventory dependencies during this work. Save the baseline before moving code.
2. Apply ARCH01, then ARCH02 and ARCH03 in focused changes. Finish when application code passes the boundary check without exceptions and the behavior checks below pass.
3. Use PERF02 to rank PERF03 and PERF04. Compare each optimization with its immediate parent under identical conditions. Rerun the baseline after the refactor to separate its effects from subsequent changes. Keep [DB01](postgresql-migration.md) separate. Reuse the scenarios for database comparisons and change only one variable per run.

For each task, record the tested revision, exact commands, environment, results and limits. Link evidence from the [index](README.md#client-and-server-architecture). Recheck referenced paths against the working branch and update links as code moves. Use synthetic accounts and disposable local data. Keep configuration, raw traces, dumps and player information private.

### Implementation checkpoints

The enforced dependency direction is `client → common ← server`. The browser owns rendering, input and prediction. The server owns admission, permissions, world changes and saves. Both use the same portable types, calculations and codecs. Move code used by only one side to that side. Keep the existing directories and avoid a second shared tree.

**Starting point.** A preliminary scan of `dev` at `7d7ced4` used TypeScript 3.5.3 with the root [compiler settings](../tsconfig.json). It counted distinct source and target file pairs for relative imports, re-exports and literal loads, then repeated the count on JavaScript emitted in memory. Browser files here include `client/`, `components/` and `graphics/` under `src/ts/`.

| Dependency direction | TypeScript | Emitted JavaScript |
| --- | ---: | ---: |
| Server to browser | 19 | 15 |
| Common to browser | 31 | 27 |
| Common to server | 5 | 4 |
| Browser to server | 0 | 0 |

At that revision the emitted graph from [server.ts](../src/ts/server/server.ts) reached 34 browser files transitively. This is a static estimate across process modes. It does not show which paths execute in each mode. The table excludes generated files, tools, tests, external packages and computed paths. The [full inventory](audits/client-server-refactor-report.md#before-and-after) includes generated sprites and platform dependencies. It found 63 forbidden source pairs and 53 emitted pairs before the refactor. The final source and compiled checks found zero forbidden pairs and no browser files reachable from the server.

1. **ARCH01 · Establish the check.** The [checker](../tools/check-architecture.cjs) runs after generation in the [pull request workflow](../.github/workflows/push.yml). The [tools component](../src/ts/components/tools/tools-map/tools-map.ts) and [route](../src/ts/server/routes/api-tools.ts) now use `ToolsMapInfo` in [common interfaces](../src/ts/common/interfaces.ts). See the [graph and fixtures](audits/client-server-refactor-report.md#arch01).
2. **ARCH02.1 · Extract rules first.** The [text filters](../src/ts/common/text.ts), [emoji table](../src/ts/common/emoji.ts) and [character rules](../src/ts/common/characterRules.ts) now serve both applications. See the [comparison results](audits/client-server-refactor-report.md#arch021).
3. **ARCH02.2 · Separate map and pony state from drawing.** The [browser map](../src/ts/client/worldMap.ts) owns prediction and rendering updates. Both sides use [region lookup](../src/ts/common/region.ts), [colliders](../src/ts/common/colliders.ts) and [terrain](../src/ts/common/terrain.ts). See the [terrain replay and shared edits](audits/client-server-refactor-report.md#arch022).
4. **ARCH02.3 · Remove renderer dependencies.** ARCH02.3a moved [callback registration](../src/ts/common/clientContracts.ts) out of the browser handlers. See the [packet checks](audits/client-server-refactor-report.md#arch023a). ARCH02.3b separated [character compression](../src/ts/common/compressPony.ts) from [palette conversion](../src/ts/client/ponyPalette.ts). The [terrain loader](../src/ts/server/terrain.ts) reads compact height data. The beta owner command `/collider` uses [Node canvas](../src/ts/server/serverMap.ts) on demand. See the [save and terrain checks](audits/client-server-refactor-report.md#arch023b). [Entity registration](../src/ts/common/entities.ts) now supplies gameplay geometry. The [browser](../src/ts/client/entities.ts) adds drawing and animation. See the [catalog, startup and multiplayer checks](audits/client-server-refactor-report.md#arch023).
5. **ARCH03.1 · Extract the socket contract.** The [request contracts](../src/ts/common/serverContracts.ts) and [callback contracts](../src/ts/common/clientContracts.ts) preserve the [captured method tables](../src/tests/compatibility/socket-methods.json). The server [projects updates](../src/ts/server/updates.ts) for each recipient before [encoding](../src/ts/common/encoders/updateEncoder.ts). See the [packet fixtures](../src/ts/tests/server/protocolCompatibility.spec.ts) and [replay results](audits/client-server-refactor-report.md#arch031).
6. **ARCH03.2 · Verify compatibility.** The [login and socket checks](#session-and-version-checks) reject an outdated Play request before saving or replacing a session. The [workload driver](../src/ts/tools/perf-workload.ts) sends the same contract. See [saved data, multiplayer and update tests](audits/client-server-refactor-report.md#arch032).
7. **Closure.1 · Move the remaining browser state.** [Client state](../src/ts/client/interfaces.ts) extends the portable entity. [Graphics types](../src/ts/graphics/interfaces.ts) describe drawing. The [environment clock](../src/ts/client/environmentClock.ts) interpolates light and shadow using the shared hour. See [ownership, input and rendering checks](audits/client-server-refactor-report.md#closure1).
8. **Closure.2 · Make the boundary permanent.** [CI](../.github/workflows/push.yml) rejects platform-specific globals in shared code and checks actual Node resolution after compilation. See the [fixtures and independent review](audits/client-server-refactor-report.md#closure2).
9. **Closure.3 · Assign remaining responsibilities.** [Admin response types](../src/ts/common/adminInterfaces.ts) describe the shared fields. [AdminService](../src/ts/server/services/adminService.ts) owns live lists and projects updates for subscribers. [AdminServerActions](../src/ts/server/adminServerActions.ts) releases subscriptions on disconnect. The browser owns [labels](../src/ts/components/admin/adminSettings.ts), [colors](../src/ts/client/colors.ts) and [release grouping](../src/ts/client/changelogUtils.ts). See the [filter and presentation checks](audits/client-server-refactor-report.md#closure3).
10. **Closure.4 · Separate per-client state.** The [browser map](../src/ts/client/worldMap.ts) invalidates the winter display cache. [Entity views](../src/ts/client/entities.ts) own render depth and trigger entry state. [Character edits](../src/ts/components/services/model.ts) keep the decoded preview in the browser. See the [regression checks](audits/client-server-refactor-report.md#closure4).
11. **Close the refactor.** The [clean builds](audits/client-server-refactor-report.md#clean-build-and-regression-checks), [compatibility replays](audits/client-server-refactor-report.md#arch032) and [browser checks](audits/client-server-refactor-report.md#browser-and-multiplayer-checks) covered saves, multiplayer edits, reconnect and admin actions. The [paired baseline](audits/client-server-refactor-report.md#paired-load-comparison) reproduced a pre-existing [region subscription issue](tasks/F09-region-unsubscribe.md) on both revisions. The follow-up fix passed the same two-client check with fixed and random starting positions.

### Verification for implementation changes

- Follow [setup and asset generation](../README.md#your-first-build). Run focused tests, `npm run build`, `npm run ts -- --noEmit`, `npm test` and `git diff --check`. Check the affected production, development, beta, tools and standalone admin paths. Preserve flags, roles, server validation, save formats and wire IDs.
- Use BrowserMCP through the normal UI for affected browser behavior. Verify the second client's view of shared state, reconnect and inspect console errors. Apply the [game design](../SPEC_GAME_DESIGN.md) and [interface](../SPEC_UI.md) specifications where relevant. Record unverified cases explicitly.
- Keep performance evidence reproducible. Report run-to-run spread, regressions and failed runs. Retain an optimization only when its benefit exceeds measurement noise without a material regression in the other scenarios. If no hotspot is confirmed, document the evidence and defer the change.

## PERF01 Profile the game loop

[start](../src/ts/server/start.ts) schedules ticks at [SERVER_FPS](../src/ts/common/constants.ts), currently 10 Hz with a 100 ms interval. [World.update](../src/ts/server/world.ts) records statistics before the separate periodic `sparseUpdate`. [worldPerfStats.ts](../src/ts/server/worldPerfStats.ts) keeps 25 update durations. [timing.ts](../src/ts/server/timing.ts) resets detailed entries every frame. Polling [AdminReportsPerf](../src/ts/components/admin/admin-reports/admin-reports-perf/admin-reports-perf.ts) can miss frames.

1. Trace existing counters through [internal API](../src/ts/server/api/internal.ts) and [admin actions](../src/ts/server/adminServerActions.ts). Verify units, reset behavior and sampling cost. Reuse these counters and timing sections. Add bounded, opt-in recording for complete runs with a monotonic clock.
2. Separate callback duration including sparse work, scheduled versus actual start, time between starts, event loop delay and ticks over budget. Break down movement, collisions, controllers, subscriptions, encoding, send queues, joins and cleanup. Measure p50, p95, p99, maximum and sample count. Derive the budget from the configured rate.
3. Correlate CPU, RSS, heap used, external buffer memory and GC pauses with active players, entities, maps, region density, join backlog, bytes and packets per direction. Distinguish queued data from delivery observed by a client. Keep instrumentation bounded and off by default. Avoid new public endpoints.

**Acceptance.** Test percentile and deadline calculations with known timings, including a late start with a short callback and a slow sparse update. Compare recording enabled and disabled under the same workload. Confirm admin sampling, disable and idle timeout still work. Produce a machine-readable summary with units and a documented reproduction command.

## PERF02 Reproduce multiplayer load

[PerfController](../src/ts/server/controllers/perfController.ts) creates moving entities. [FakeClientsController](../src/ts/server/controllers/fakeClientController.ts) simulates clients in process. The [town entry](../src/ts/server/maps/town.ts) starts neither controller. The controllers and [CLI](../cli.js) assume specific database records. In-process clients cannot establish actual socket throughput.

1. Provide a local test command that needs no edits to startup code. Reuse useful controller logic with seeded traffic, synthetic character fixtures and configurable counts. Remove dependence on specific account IDs for the harness. Keep the harness out of production startup. Bound duration and concurrency, stop on overload and clean up clients, timers and fixtures on interruption.
2. Run a simulation workload and a separate end-to-end workload through [game join](../src/ts/server/routes/api-game.ts) and [GameService](../src/ts/components/services/gameService.ts) socket semantics. Respect authentication, rate limits and normal admission. Report requested, admitted, queued, failed and disconnected clients separately. Check that the load generator has headroom.
3. Record hardware, process layout, Node version, build flags, database snapshot, map, camera size, seed, warm-up, duration and concurrency. Repeat each measured scenario at least three times with the same inputs. Start small and increase counts only within local capacity.

| Scenario | What to compare |
| --- | --- |
| Empty server and idle players | Baseline tick cost and memory per connection |
| Identical counts spread across regions and gathered in one area | Recipients, payload size, encoding cost and movement delivery latency |
| Continuous movement across region edges with chat | Subscription churn, duplicate or missing entities, order and latency |
| Party islands with simultaneous building and travel | Map isolation, tile edits, collision refresh and map disposal |
| Join bursts, disconnects and reconnects | Queue wait, failed joins and time to recover after clients leave |

**Acceptance.** A second developer can reproduce the scenarios from a clean checkout using documented commands. Include a short deterministic smoke check for CI and a longer local run with PERF01 summaries. Verify representative state with two real clients. Publish the measured range, bottlenecks and variability. Do not infer server capacity from simulated entities.

### Run the local baseline

Use a loopback Test server with password sign-in and a disposable database. Build once with the server's configuration. Reuse the same fixture file for repeated runs. It stores synthetic credentials and belongs in an ignored local directory. Use a fresh output path for each capture.

```powershell
$env:PONY_DEV_CONFIG = '.pony-dev/config.json'
$env:PONY_PERF_FILE = Join-Path (Get-Location) '.pony-dev/motion-server.json'
$env:PONY_PERF_WARMUP_MS = '6000'
$env:PONY_PERF_DURATION_MS = '6500'
.\server.cmd restart --db=docker
node src/scripts/tools/perf-workload.js http://localhost:8092/ .pony-dev/perf-fixtures.json motion 2 13 52
```

The workstation driver uses password sign-in, the normal join API and the binary game socket. It waits for the player's first position, counts admissions and periodic queue notices, and closes its sockets on completion or interruption. Start with `empty`, `idle`, `motion` and `reconnect`. Stationary clients still send chat probes. Movement alternates direction around spawn. Connect time runs from the join request to the initial player position. Observed chat time runs from the send to receipt by another socket in the driver. A zero sample count means delivery could not be measured. Socket byte totals count application payloads and include admission traffic in the driver. Server totals cover the recording window. Closed sockets, stalled traffic and HTTP rate-limit errors stop the run. Keep the fixture file and database together when repeating runs and retire both after the test.

To add the map scenarios, provision four accounts with a short `idle` run. Enable `localDebug` on the disposable Test server and grant `owner` to those fixture accounts only, following the [local tools guide](local-tools-guide.md#start-a-session). Reuse the same fixture file. With two clients, `spread` stages one at spawn and one at the harbor, switches both to Player mode and verifies that their local traffic stays separate. With four clients, `islands` forms two parties through normal invites. Guests paint tiles in Player mode while leaders use local navigation to travel between their party houses and islands. The driver checks observed tile updates and rejects a tile update crossing between the two party instances.

The server records one window per process. With `PONY_PERF_SECTIONS=0`, it still measures ticks, process resources and socket counters. Unset `PONY_PERF_FILE` to run the same workload with the recorder off. The tick budget comes from the configured rate. Start delay compares consecutive starts to that budget. A missed deadline means a callback finished more than two tick intervals after the previous callback started. The section timings include their nested work. Report network and timing units with each result.

Run the separate simulation against a flat in-memory map. It drives the world with a seeded layout and moving entities without a database connection, player sockets or a live game server.

```powershell
$env:NODE_ENV = 'production'
$env:PONY_PERF_FILE = '.pony-dev/simulation.json'
$env:PONY_PERF_WARMUP_MS = '0'
$env:PONY_PERF_DURATION_MS = '1000'
node src/scripts/tools/perf-simulation.js clustered 32 52
node -e "require('node:assert/strict')(require('./.pony-dev/simulation.json').callbackMs.count > 0)"
```

Repeat with `spread` and the same entity count and seed. The two layouts isolate simulation work by region density. For real browser evidence, join Test server in two isolated Chrome sessions and use the movement, chat and reconnect controls. Keep the game, MongoDB and browser process layouts fixed between comparable measurements.

## ARCH01 Enforce module boundaries

At the baseline the [server entry point](../src/ts/server/server.ts) imported browser action classes, [common/worldMap.ts](../src/ts/common/worldMap.ts) imported client rendering and effects and [updateEncoder.ts](../src/ts/common/encoders/updateEncoder.ts) imported server state. Directory names alone cannot enforce separation.

1. Use the installed TypeScript compiler to inventory resolved imports, re-exports, runtime loads and cycles from game, login, admin, browser and tools entry points. Separate type dependencies from runtime dependencies. Include generated modules and inspect emitted output where decorators affect runtime imports.
2. Document ownership. Browser code owns Angular, input, rendering, audio and local prediction. Server code owns world mutation, validation, persistence, permissions and credentials. Shared TypeScript owns portable contracts, codecs, deterministic rules and data. Both sides may import shared modules. Shared modules must run without either application, DOM globals, database connections or filesystem access.
3. Keep existing directories where practical. Move misplaced types and simple helpers to their natural owner. The temporary list used during ARCH02 and ARCH03 has been removed. Run `npm run check-architecture -- --compiled` after building. The check covers erased type imports, direct runtime loads and re-exports through generated files. Keep load targets literal so the checker can resolve them. Keep cross-side integration tests and build tools separate from runtime entry points.

**Acceptance.** Inspect `node tools/check-architecture.cjs --compiled --map` and run the check in CI. Include a passing fixture and a failing indirect import through a re-export. Account for every existing exception. Remove all application exceptions by the end of ARCH03.

## ARCH02 Isolate shared rules and game data

1. Separate [movement](../src/ts/common/movementUtils.ts), [collision](../src/ts/common/collision.ts), map queries and character capabilities from drawing, animation, effects and browser state in [worldMap](../src/ts/common/worldMap.ts) and [pony](../src/ts/client/pony.ts). Keep one implementation of shared calculations. Preserve [server movement checks](../src/ts/server/move.ts), bounds, collision corrections and client prediction.
2. Trace [character validation](../src/ts/server/characterUtils.ts), [chat cleanup](../src/ts/server/chat.ts), [emoji handling](../src/ts/common/emoji.ts) and [name validation](../src/ts/common/text.ts). Share pure transformations only where both sides need them. Keep HTML formatting and canvas rendering outside the server simulation. Retain independent server validation for untrusted input.
3. [Sprite generation](../src/ts/tools/create-sprites.ts) now produces [gameplay metadata](../src/ts/tools/game-data.ts) and `terrain.bin`. [Game startup](../src/ts/server/start.ts) validates the file before creating the maps. The [browser](../src/ts/client/terrainData.ts) extracts the same values for [height queries](../src/ts/common/terrain.ts). Keep one source of truth for entity and tile IDs. The [entity views](../src/ts/client/entityViews.ts) supply default bounds at generation time. The [shared rules](../src/ts/common/furniture.ts) compute placement changes without importing sprites.

**Acceptance.** Compare old and extracted logic on the same inputs, including region seams, water, ice, cave transitions, edited floors and character capabilities. Verify stable numeric IDs, old saves and new round trips. Extend [collision](../src/ts/tests/common/collision.spec.ts), [movement](../src/ts/tests/server/move.spec.ts), [map](../src/ts/tests/server/mapUtils.spec.ts) and [building](../src/ts/tests/server/building.spec.ts) tests. Start a game process with generated gameplay data and no browser renderer or full sprite sheet. Check positions and edits from two clients.

## ARCH03 Preserve the network contract

Support one contract version at a time. Keep the existing version identifiers and release the browser and server together.

1. Capture the current game and admin method tables before moving decorators. Trace [socket registration](../src/ts/server/server.ts), [ServerActions](../src/ts/server/serverActions.ts), [ClientActions](../src/ts/client/clientActions.ts), [admin callbacks](../src/ts/client/clientAdminActions.ts) and [client bootstrap](../src/ts/client/data.ts). Give both endpoints one typed source for method order, IDs, argument widths, request and response conventions, errors and limits. Keep `ag-sockets` and existing server checks.
2. Keep browser handlers separate from the [metadata](../src/ts/common/clientContracts.ts) used by `host.socket` and `createClientOptions`. Keep [visibility filtering](../src/ts/server/playerVisibility.ts) and logging on the server and [update encoding](../src/ts/common/encoders/updateEncoder.ts) portable. Pair portable binary primitives with the [decoder](../src/ts/common/encoders/updateDecoder.ts). Preserve flags, field order, numeric precision and recipient-specific data.
3. Document session and join token flow, reconnect and version mismatches. Keep the existing [Gulp](../gulpfile.js) generation of `HASH` and `STAMP`. Check that moving the socket metadata preserves rejection of incompatible peers.

**Acceptance.** Compare captured bytes and decoded results for movement, subscription, updates, removals, chat, a request with a response and an admin action. Extend [codec tests](../src/ts/tests/common/encoders/updateEncoder.spec.ts), [server actions](../src/ts/tests/server/serverActions.spec.ts) and [client actions](../src/ts/tests/client/clientActions.spec.ts). Replay pre-refactor fixtures in both directions. Test malformed messages and intentional version mismatches. Verify clean rejection before world mutation and no privileged action from an ordinary account.

On a contract mismatch during account loading, join or reconnect, offer a clear update message and an explicit reload action. Reuse the [Play panel prompt](../src/ts/components/shared/play-box/play-box.pug). Test [account initialization](../src/ts/components/services/model.ts) separately because it can fail before Play is available. Verify that a reload restores access with compatible assets and that a persistent mismatch causes no automatic reload loop.

### Session and version checks

1. [Gulp](../gulpfile.js) writes `HASH` and `STAMP` together for one build. The server uses the package version on the page. [Account loading](../src/ts/components/services/model.ts) and authenticated requests send `HASH` as `api-version`. [Status](../src/ts/server/routes/api2.ts) also checks this header when present. The public status endpoint remains available without it.
2. [Play](../src/ts/components/services/gameService.ts) sends the server ID, page version and socket stamp with the [character save](../src/ts/server/routes/api-pony.ts) and [join request](../src/ts/server/routes/api-game.ts). Both require a valid account session. [getJoinServer](../src/ts/server/api/game.ts) verifies the page and checks the live target. Editor saves still work independently of game availability.
3. Login checks server access and character ownership. The [internal join](../src/ts/server/api/internal.ts) rechecks the stamp, loads the account and character, checks eligibility, saves and issues the game token. The [admin page](../src/ts/server/routes/index.ts) receives a separate token after the session and role checks. These tokens belong to the running processes.
4. The [socket options](../src/ts/common/binaryUtils.ts) echo the page's stamp at connection and reconnect. The [server](../src/ts/server/server.ts) rejects a stale stamp before constructing handlers. The client also checks the server's version frame. The stamp is public. Account, token, permission and gameplay checks still apply.
5. An outdated client offers **Reload to update**. On the home page this fetches a fresh app shell through `/reload`. A game server running a different build from login shows **update required** in Play until its reported build matches. Other compatible servers stay available. If the player cancels or no version arrives within ten seconds, the game closes the socket, releases local state, stops retries and resumes status checks. See [F08](tasks/F08-pending-socket.md). The admin page offers **Reload to reconnect**. A reload requires an explicit action. See the [operator procedure](../README.md#recommended-production-server-update-procedure).

## ARCH04 Build and deploy independently

This proposal is outside the code separation work. If scheduled later, give compatible builds common compatibility metadata independent of asset cache keys. Check fresh HTML with cached scripts. Production login and admin processes copy assets into `build-copy/` at startup, so verify which process must reload to serve new files.

1. Split the [Gulp pipeline](../gulpfile.js), [TypeScript compilation](../tsconfig.json) and [webpack targets](../webpack.prod.js) into documented server and browser commands. Reuse shared generation inputs. Keep `npm run build`, `npm run build-sprites`, local watch mode and existing [package scripts](../package.json) usable. Neither command may clean or silently rebuild the other output.
2. Make the server build independent of Angular, WebGL and browser bundles. Make the browser build independent of server implementation, private configuration and database credentials. Keep [page rendering](../src/ts/server/routes/index.ts), asset lookup, service worker, CSP, tools and admin routes working with prebuilt assets. Preserve local hosting and document how to serve static files separately without exposing authenticated HTML or tokens to shared caches.
3. Update [Docker](../Dockerfile), [Compose](../compose.yaml), [local manager](../tools/dev-server.cjs) and [CI](../.github/workflows/docker.yml). Document artifact contents, compatibility checks, restart order and rollback to a known compatible pair in the [README](../README.md). Preserve local configuration and volumes.

**Acceptance.** Build each target in a clean job without the other implementation. Run a game-only process without browser assets. Launch combined and separate processes with prebuilt web assets. Replace one compatible artifact at a time and exercise login, joining, movement, reconnect, admin and a cached browser reload. Verify incompatible builds give a recoverable error. Confirm no browser bundle contains server code or private configuration.

## PERF03 Optimize region updates

[commitRegionUpdates](../src/ts/server/regionUtils.ts) already encodes a changed region once for its subscribers. [pushUpdateEntityToRegion](../src/ts/server/serverRegion.ts) already combines updates and `getRegionTiles` caches compressed tiles. Initial region snapshots can depend on the recipient.

1. Measure camera range scans, subscription changes, per-entity lookup and merging, tile invalidation, snapshot creation and [per-client delivery](../src/ts/server/world.ts). Compare sparse and crowded areas. Separate encoding time, bytes per recipient, queue growth and transport delays.
2. Optimize the largest measured cost first. Test avoiding redundant work for unchanged views, reducing repeated searches or reusing identical buffers only where valid. Preserve visibility, hides, shadow state, order, immediate tile changes and delivery to newly joined clients. Verify slow recipients cannot corrupt another client's data or cause unbounded queues.

**Acceptance.** Extend [region tests](../src/ts/tests/server/regionUtils.spec.ts) and [update merging tests](../src/ts/tests/server/serverRegion.spec.ts). Compare decoded state for overlapping cameras, boundary crossings, teleports, map switches, hidden players and a delayed receiver. Report before and after tick percentiles, CPU, bytes, queue sizes and delivery latency using PERF02.

## PERF04 Reduce memory pressure

1. Profile transient allocation and retained objects separately. Follow the shared writer and resizing in [regionUtils](../src/ts/server/regionUtils.ts), client queues in [World.update](../src/ts/server/world.ts), offline cleanup, map disposal, timers, listeners and subscriptions. Account for intentional retention during reconnect and map discard intervals.
2. Repeat join, movement, island creation, building, departure and idle cycles past the configured cleanup intervals. Compare heap, RSS, external memory, GC duration and counts of live clients, maps, regions and pending writes at equivalent points. Identify retained references before diagnosing a leak.
3. Fix confirmed ownership or cleanup problems at their source. Reduce measured hot allocations while respecting buffer lifetimes through asynchronous sends. Avoid speculative pools. Add a regression for each fix, including failure or disconnect during pending work.

**Acceptance.** Repeat the same cycles before and after the change. Show that expired objects are released and retained state stabilizes within measured variation. Check slow sends for stale data and cross-client contamination. Report peak and steady memory, GC pauses and tick latency alongside throughput. Preserve reconnect behavior and legitimate offline or party state.
