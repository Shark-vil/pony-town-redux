# Client and server separation and game server performance

[Plan and status](README.md#client-and-server-architecture) · [Contributor guide](../AGENTS.md) · Planning baseline `51ffb1a` on `dev`

Keep the TypeScript monorepo, Node.js 24, Angular, WebGL and the existing binary WebSocket protocol. Make both sides independently buildable, preserve the shared rules that keep players in sync and improve the game server where measurements show a bottleneck. Keep the existing [combined and separate processes](../README.md#starting-as-multiple-processes). No language migration, native modules, new transport or change to the movement model is in scope.

## Execution order

1. Run PERF01 and PERF02 against the original game logic. ARCH01 can inventory dependencies during this work. Save the baseline before moving code.
2. Apply ARCH01, then ARCH02 and ARCH03 in focused changes. Finish ARCH04 once the dependency checks pass for both sides. Keep the existing full build usable throughout.
3. Use PERF02 to rank PERF03 and PERF04. Compare each optimization with its immediate parent under identical conditions. Rerun the baseline after the refactor to separate its effects from subsequent changes. Keep [DB01](postgresql-migration.md) separate. Reuse the scenarios for database comparisons and change only one variable per run.

For each task, record the tested revision, exact commands, environment, results and limits. Link evidence from the [index](README.md#client-and-server-architecture). Recheck referenced paths against the working branch and update links as code moves. Use synthetic accounts and disposable local data. Keep configuration, raw traces, dumps and player information private.

### Verification for implementation changes

- Follow [setup and asset generation](../README.md#your-first-build). Run focused tests, `npm run build`, `node node_modules/typescript/bin/tsc --noEmit`, `npm test` and `git diff --check`. Check the affected production, development, beta, tools and standalone admin paths. Preserve flags, roles, server validation, save formats and wire IDs.
- Use BrowserMCP through the normal UI for affected browser behavior. Verify the second client's view of shared state, reconnect and inspect console errors. Apply the [game design](../SPEC_GAME_DESIGN.md) and [interface](../SPEC_UI.md) specifications where relevant. Record unverified cases explicitly.
- Keep performance evidence reproducible. Report run-to-run spread, regressions and failed runs. Retain an optimization only when its benefit exceeds measurement noise without a material regression in the other scenarios. If no hotspot is confirmed, document the evidence and defer the change.

## PERF01 Profile the game loop

[start](../src/ts/server/start.ts) schedules ticks at [SERVER_FPS](../src/ts/common/constants.ts), currently 10 Hz with a 100 ms interval. [World.update](../src/ts/server/world.ts) records statistics before the separate periodic `sparseUpdate`. [worldPerfStats.ts](../src/ts/server/worldPerfStats.ts) keeps 25 update durations. [timing.ts](../src/ts/server/timing.ts) resets detailed entries every frame. Polling [AdminReportsPerf](../src/ts/components/admin/admin-reports/admin-reports-perf/admin-reports-perf.ts) can miss frames.

1. Trace existing counters through [internal API](../src/ts/server/api/internal.ts) and [admin actions](../src/ts/server/adminServerActions.ts). Verify units, reset behavior and sampling cost. Reuse these counters and timing sections. Add bounded, opt-in recording for complete runs with a monotonic clock.
2. Separate callback duration including sparse work, scheduled versus actual start, time between starts, event loop delay and ticks over budget. Break down movement, collisions, controllers, subscriptions, encoding, send queues, joins and cleanup. Measure p50, p95, p99, maximum and sample count. Derive the budget from the configured rate.
3. Correlate CPU, RSS, heap used, external buffer memory and GC pauses with active players, entities, maps, region density, join backlog, bytes and packets per direction. Distinguish queued data from delivery observed by a client. Keep instrumentation bounded and off by default. Avoid new public endpoints.

**Acceptance.** Test percentile and deadline calculations with known timings, including a late start with a short callback and a slow sparse update. Compare recording enabled and disabled under the same workload. Confirm admin sampling, disable and idle timeout still work. Produce a machine-readable summary with units and a documented reproduction command.

## PERF02 Reproduce multiplayer load

[PerfController](../src/ts/server/controllers/perfController.ts) creates moving entities. [FakeClientsController](../src/ts/server/controllers/fakeClientController.ts) simulates clients in process. Both registrations are commented out in [start.ts](../src/ts/server/start.ts). The controllers and [CLI](../cli.js) assume specific database records. In-process clients cannot establish actual socket throughput.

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

The [server entry point](../src/ts/server/server.ts) imports browser action classes. [api-tools.ts](../src/ts/server/routes/api-tools.ts) imports a component type. [common/worldMap.ts](../src/ts/common/worldMap.ts) imports client rendering and effects. [updateEncoder.ts](../src/ts/common/encoders/updateEncoder.ts) imports server state. Directory names alone cannot enforce separation.

1. Use the installed TypeScript compiler to inventory resolved imports, re-exports, runtime loads and cycles from game, login, admin, browser and tools entry points. Separate type dependencies from runtime dependencies. Include generated modules and inspect emitted output where decorators affect runtime imports.
2. Document ownership. Browser code owns Angular, input, rendering, audio and local prediction. Server code owns world mutation, validation, persistence, permissions and credentials. Shared TypeScript owns portable contracts, codecs, deterministic rules and data. Both sides may import shared modules. Shared modules must run without either application, DOM globals, database connections or filesystem access.
3. Keep existing directories where practical. Move misplaced types and simple helpers to their natural owner. Add a CI dependency check with a temporary explicit list of remaining violations assigned to ARCH02 or ARCH03. Reject new violations and remove entries as each import disappears. Keep cross-side integration tests and build tools separate from runtime entry points.

**Acceptance.** Publish the dependency map and run the check in CI. Include a passing fixture and a failing indirect import through a re-export. Account for every existing exception. ARCH04 requires an empty exception list for application code.

## ARCH02 Isolate shared rules and game data

1. Separate [movement](../src/ts/common/movementUtils.ts), [collision](../src/ts/common/collision.ts), map queries and character capabilities from drawing, animation, effects and browser state in [worldMap](../src/ts/common/worldMap.ts) and [pony](../src/ts/common/pony.ts). Keep one implementation of shared calculations. Preserve [server movement checks](../src/ts/server/move.ts), bounds, collision corrections and client prediction.
2. Trace [character validation](../src/ts/server/characterUtils.ts), [chat cleanup](../src/ts/server/chat.ts), [emoji handling](../src/ts/client/emoji.ts) and [name validation](../src/ts/client/clientUtils.ts). Share pure transformations only where both sides need them. Keep HTML formatting and canvas rendering outside the server simulation. Retain independent server validation for untrusted input.
3. [start](../src/ts/server/start.ts) reads the full generated `pony.bin` sheet for [initializeTileHeightmaps](../src/ts/client/tileUtils.ts). Trace other consumers before removing the dependency. Extend the [sprite generator](../src/ts/tools/create-sprites.ts) to produce the minimal gameplay data needed for tile indices, terrain heights and collisions. Keep one source of truth for entity and tile IDs. Validate missing, damaged and incompatible inputs before accepting players.

**Acceptance.** Compare old and extracted logic on the same inputs, including region seams, water, ice, cave transitions, edited floors and character capabilities. Verify stable numeric IDs, old saves and new round trips. Extend [collision](../src/ts/tests/common/collision.spec.ts), [movement](../src/ts/tests/server/move.spec.ts), [map](../src/ts/tests/server/mapUtils.spec.ts) and [building](../src/ts/tests/server/building.spec.ts) tests. Start a game process with generated gameplay data and no browser renderer or full sprite sheet. Check positions and edits from two clients.

## ARCH03 Preserve the network contract

1. Capture the current game and admin method tables before moving decorators. Trace [socket registration](../src/ts/server/server.ts), [ServerActions](../src/ts/server/serverActions.ts), [ClientActions](../src/ts/client/clientActions.ts), [admin callbacks](../src/ts/client/clientAdminActions.ts) and [client bootstrap](../src/ts/client/data.ts). Give both endpoints one typed source for method order, IDs, argument widths, request and response conventions, errors and limits. Keep `ag-sockets` and existing server checks.
2. Separate client handlers from metadata required by `host.socket` and `createClientOptions`. Move server-specific projection, visibility filtering and logging out of shared [update encoding](../src/ts/common/encoders/updateEncoder.ts). Pair portable binary primitives with the [decoder](../src/ts/common/encoders/updateDecoder.ts). Preserve flags, field order, numeric precision and recipient-specific data.
3. Document session and join token flow, reconnect, version mismatches and changes that require coordinated releases. [Gulp](../gulpfile.js) generates random `HASH` and `STAMP` values. [HTTP requests](../src/ts/components/services/model.ts) send `api-version` to the [server check](../src/ts/server/requestUtils.ts). Socket setup uses `STAMP`. Make compatible independent builds consume the same compatibility metadata. Keep asset cache invalidation separate and preserve rejection of incompatible peers.

**Acceptance.** Compare captured bytes and decoded results for movement, subscription, updates, removals, chat, a request with a response and an admin action. Extend [codec tests](../src/ts/tests/common/encoders/updateEncoder.spec.ts), [server actions](../src/ts/tests/server/serverActions.spec.ts) and [client actions](../src/ts/tests/client/clientActions.spec.ts). Exercise both directions with compatible old and new artifacts, malformed messages and intentional version mismatches. Verify clean rejection before world mutation and no privileged action from an ordinary account.

## ARCH04 Build and deploy independently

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
