# Original experimental graphics candidate

See the [revised implementation report](graphics-revision.md) for the current visuals, measurements and acceptance results. This record documents the earlier candidate and the defects corrected since then.

[Technical guide](../graphics-guide.md) · [Work plan](../experimental-graphics.md) · [Baseline and independent reviews](experimental-graphics.md)

## Candidate

Tested 27 December 2026 on `dev`, working tree based on `418a3cc`. Release client `bootstrap-affe66e4ab.js`. The only subsequent code addition was a main map regression test. No commit, deployment or new image was made. The isolated app and MongoDB used the existing local images and disposable data. Both test containers, the anonymous volumes and the isolated Docker network were removed.

Classic is the default. The new browser checkbox enables projected shadows, subtle directional surface shading, contact footprints, local light visibility and oriented window light on supported Medium and High devices. Both paths use the same time corrections and seasonal surfaces. The change includes the settings and help screens, render and palette batches, entity definitions, tile selection, map edits and main terrain restoration. It adds no network fields or saved terrain format.

## Capture log

[96 cases](graphics/visual-matrix.csv) · [Frame diagnostics](graphics/scene-counts.csv). Each sheet has spring, summer, autumn and winter from top to bottom. Columns show 08:00, 12:30, 18:48 and 00:00. The CSV identifies each cell. Edge 159 through Browser MCP on Windows, High WebGL 2, ANGLE D3D11, GeForce RTX 3060 Ti, i5-12600K. The viewport was 1389 × 666 CSS pixels at DPR 1.375 with a 1920 × 924 drawing buffer. Game zoom stayed at its default. Chat remained open for comparison with the baseline.

| Camera | Classic | Enhanced | Observation |
| --- | --- | --- | --- |
| Main lake 134, 68 | [V01–16](graphics/mainC.jpg) | [V17–32](graphics/mainE.jpg) | Cool water, summer greens, gold crowns, winter ice and authored snow patches. The tree projection reverses across the day. |
| Private island 28, 25 | [V33–48](graphics/isleC.jpg) | [V49–64](graphics/isleE.jpg) | The roof, branches and shoreline change without moving the doorway, boat or jetty. The path remains clear. Compare the [baseline](graphics/island.jpg) and [early winter roof](graphics/winter-day.jpg). |
| House 5, 14 | [I01–16](graphics/roomC.jpg) | [I17–32](graphics/roomE.jpg) | No snow on indoor floors. Daylight follows the top openings. Night shows separate warm light pools and darker partitions. Compare the [baseline](graphics/house.jpg). |

Eight additional cave checks passed. From main (76.5, 27.2) walk north into the mine and compare [Classic](graphics/caveC.jpg) with [Enhanced](graphics/caveE.jpg). Each sheet shows spring morning, summer day, autumn evening and winter night in reading order. Cave ambient light stayed fixed. No exterior snow or cast sunlight appeared. The Enhanced entrance held 25 fields and 949 spans with 25 builds across all four samples.

Use the [baseline fixture](experimental-graphics.md#classic-baseline). In an isolated test server only, before the first player enters, arrange for `World.time` to read the selected hour times 120,000 plus elapsed milliseconds times the test rate. Set `timeFrozen` and `frozenHour` for checkpoints, otherwise use `timeSpeed`. On change invoke `setSeason` or `updateWorldState`. Keep the private map on Auto. No test control was shipped. Wait for the game phase and season to match after at least 1.15 seconds. Keep the same camera through the four seasons. These stills establish appearance, independently of timing measurements.

## Regression results

| Command | Result |
| --- | --- |
| `npm run build` | PASS in 1.52 min. Sass deprecation warnings remain. |
| `node node_modules/typescript/bin/tsc --noEmit` | PASS |
| Focused compiled Mocha group below | PASS, 65 tests |
| `npm test` | FAIL, 2,672 passing, 23 pending, 153 failures. Baseline 2,657 passing, 23 pending, 154 failures. No newly failing test name. The earlier minimap failure did not repeat. [Failure counts](graphics/regression.csv) include existing character, rendering, server and service tests. |
| `npm run lint` | FAIL, 77,306 findings against 84,281 originally. Of these, 77,130 and 84,105 respectively are CRLF reports. The same 176 other findings remain after normalizing line numbers. |

```powershell
node node_modules/mocha/bin/mocha src/scripts/tests/client/environment.spec.js src/scripts/tests/client/worldZoom.spec.js src/scripts/tests/client/lighting.spec.js src/scripts/tests/common/timeUtils.spec.js src/scripts/tests/server/localDebug.spec.js src/scripts/tests/server/mapSlots.spec.js src/scripts/tests/server/building.spec.js src/scripts/tests/server/serverMap.spec.js src/scripts/tests/server/seasonalTerrain.spec.js --exit
```

## Visibility cost

Run `node plans/audits/graphics/mask-benchmark.cjs` after compilation. The [probe](graphics/mask-benchmark.cjs) uses 13 sources, a 20-edge backdrop and a no-op draw sink. It warms 30 frames and measures 100 per case. [Results in milliseconds](graphics/masks.csv) isolate CPU work from GPU and presentation.

| Work | Median | p95 | p99 | Max masks rebuilt |
| --- | ---: | ---: | ---: | ---: |
| Reuse while changing time | 0.003 | 0.026 | 0.040 | 0 |
| Rebuild all every frame | 3.053 | 3.296 | 3.964 | 13 |
| Move one light | 0.220 | 0.243 | 0.326 | 1 |
| Move an edge at x = 1 | 1.168 | 1.331 | 1.631 | 5 |
| Move an edge at x = 8 | 2.113 | 2.263 | 2.392 | 9 |
| Move 48 edges together | 2.547 | 2.968 | 4.593 | 13 |

The one-millisecond static work target holds for reuse and one moving source. It is exceeded for these edit bursts. The edge at x = 8 intersects more light fields because it is central. Crossing a region boundary does not itself force a global rebuild. Work completes synchronously, avoiding stale light behind newly placed walls. The largest measured case had 767 runs, about 18 KiB of numeric values before array overhead. There is no visibility texture upload or pending job queue. In the actual Enhanced house 13 masks produced 323 runs and 31,200 hits by I32. The per-frame budget remains a tuning risk for dense edits on slower devices.

## Time and material checks

[Cycle trace](graphics/cycles.csv) · [48 directed transitions](graphics/transitions.csv). C denotes Classic and E denotes Enhanced. The main and island coordinates match the capture log. For cycles, run at 288 times server speed for 11.1 seconds, longer than one 10-second day. Read one RGB pixel at (350, 680), phase and sky X every 205 ms or more. The 49 observations in each series include one wrap. This probe samples appearance and can stall rendering. The finer-grained [clock tests](../../src/ts/tests/client/environment.spec.ts) and [lighting tests](../../src/ts/tests/client/lighting.spec.ts) cover the intervening curve, interruptions, geometry and saturation bounds.

At noon follow spring → summer → autumn → winter → spring → autumn → summer → winter → autumn → spring → winter → summer → spring. Numeric values are 8, 1, 2 and 4 respectively. Read 55 pixels on a grid from (10, 110) in steps of (175, 190) after the season matches and the transition settles. Ground at (185, 110) returned RGB 124/202/146, 104/182/126, 221/207/113 and 228/238/251 in all four runs. The water samples at (885, 490) on main and (1760, 870) on the island returned 193/220/236 only in winter. At least 51 of 55 samples matched every repeat of a season. Animated and changing scenery can differ. Observed milliseconds include launching the fixture command and polling, so they do not measure redraw latency.

| ID | Result | Evidence and limits |
| --- | --- | --- |
| T01 | PASS | Four complete cycles in the trace. No rebakes during sky motion. |
| T02 | PASS | Cyclic colors, horizons, morning and evening direction, ambient interruption and bounded strength in the two focused suites. See the [day to night trace](graphics/day-night.csv). |
| T03 | PASS | Deterministic delayed corrections, resume, map pause and immediate resynchronization tests. Live map changes and reconnects under the fixture. |
| M01 | PASS | All 12 directed changes in each of four combinations, with distinct palettes at the same coordinates. |
| M02 | PASS | Mixed shores across a region boundary in the client tests. [Server terrain test](../../src/ts/tests/server/seasonalTerrain.spec.ts) checks the unfrozen western channel. |
| M03 | PASS | Original island indices remain unchanged. The server test verifies temporary edits, ice restoration and spring water. Map slots and building tests cover save/load. |
| M04 | PASS | I01–32, dry roof variant test, preserved upholstery and direction through save/load. |
| M06 | PASS | [Building](../../src/ts/tests/server/building.spec.ts) and [map slots](../../src/ts/tests/server/mapSlots.spec.ts) exercise current and saved layouts, grouped scenery and all catalog entries. No new external import format. |

## Light and edit checks

| ID | Result | Evidence and limits |
| --- | --- | --- |
| L01 | PASS | Cycle directions, noon shortening and horizon fades. Compare V17, V18 and V19. |
| L02 | PASS | Five real north-wall openings in I17–32. The perpendicular fixture uses the same renderer with a side edge and reverses incidence. The catalog has a single front-facing pane, no independent rotation control. |
| L03 | PASS | The emitted-bounds probe verifies a solid wall, removing the barrier and grazing incidence. Fixed exit triggers have no toggleable door state. |
| L04 | PASS | Radial fields, directional wall lanterns and local diffuse window light in the house. Controlled closed-partition and cone assertions. The cone has visible cell steps. |
| L05 | PASS | Stationary overlapping sources in the house. The moving-source probe rebuilds one mask. Held-light priority is tested above the Medium limit. |
| L06 | PASS | Crown, trunk, roof, flooring, furniture, walls and character captures. Mirrored RGB test preserves UV, depth and alpha. Existing atlas frames and no-metadata path remain in use. |
| L09 | PASS | Compare the [initial projection](graphics/g3island.jpg) with the [corrected canopy](graphics/g3shadow.jpg) and V49–64. |
| E01 | PASS | Water placement and undo, shoreline test and catalog placement/removal. |
| E02 | PASS | Light movement and wall removal in the mask test, direction and grouped object changes through building tests. No separate server command rotates a pane. |
| E03 | PASS | Mixed water and ice on a shared edge. Light at 7.5 tiles blocked at tile 8, then released on wall relocation. |
| E04 | PASS | One history entry for atomic area painting, 32 coincident test edges and the 48-edge benchmark. |
| E05 | PASS | Cycles and season sweeps. Dynamic light is never baked. There are no pending jobs to race with season changes. |
| E06 | PASS | Map and mode changes during repeated measurements. Synchronous preparation leaves no deferred GPU upload. |
| E07 | PASS | Server tests for simultaneous parties, stale moves, guest access and undo across builders. Separate clients share the server environment. |
| E08 | PASS | Local, boundary and bulk edits rebuilt 5, 9 and 13 masks respectively. The cost target exception is recorded above. |


## Frame measurements

The [original two 240-frame runs per scene](experimental-graphics.md#classic-baseline) typically measured 42.4 ms between frames. During G2 the focused Edge tab slowed to one animation callback a second. That affected Classic too. To isolate submission work in the same tab, run a local callback pump at 30 Hz on the disposable page only. Use the real production renderer, without replacing simulation, clock or draw functions. Start after the camera settles, repeat 90 drawn intervals twice and restore the instrumented GL methods between runs. The [24-run log](graphics/performance.csv) contains interval median, p95 and p99, FPS, stalls over 50 ms, draw counts, visible counts, masks and approximate JS heap. CPU here means wall time from first clear to last draw submission. It excludes GPU completion, game updates and presentation. Classic counts light candidates and Enhanced also reports admitted fields.

| Spring noon workload | Classic CPU median / higher p95 ms | Enhanced CPU median / higher p95 ms | Calls Classic / Enhanced |
| --- | ---: | ---: | ---: |
| Main 55, 25 | 0.3–0.4 / 1.0 | 0.5 / 1.3 | 4 / 4 |
| Camera 55, 25 → 58, 26 → 55, 25 | 0.4 / 1.5 | 0.7 / 2.0 | 4 / 4 |
| House 5.99, 14.05 | 0.2–0.3 / 0.5 | 0.5 / 1.0 | 4 / 4 |
| 49 ponies at 79, 46 | 0.4 / 0.9 | 0.7 / 1.4 | 4 / 4 |
| Island 28, 25 | 0.3 / 0.8 | 0.4 / 0.9 | 4 / 4 |
| Main one zoom step out | 1.2 / 2.7 | 2.0 / 3.3 | 4 / 5 |

All controlled runs averaged 30 FPS, with 31.0–31.1 ms medians and p99 below 60 ms. The timer and OS scheduling dominate this distribution. A wide view increased the Enhanced caster count to 192. Approximate heap varied from 34 to 49 MiB. The scene and camera change between workloads. The observed heap range is not an allocation bound. The wider camera was restored via the on-screen zoom button before the movement runs.


### Matched native comparison

[Native and software samples](graphics/native.csv) use pre for the baseline, post for final Classic and on for Enhanced.

A separate headless Edge session on the same GPU and at the same viewport, DPR, default zoom and quality retained native frame scheduling. A second client stood in view on main at spring noon throughout. Compile the `418a3cc` sources with `npm run webpack-main` and the same generated assets. Serve that bootstrap only for the isolated comparison page. Rejoin on the release bootstrap with the same character and then enable Enhanced. Wait at least 2.2 seconds after loading and repeat two 90-interval runs with draws, as above. This controls for display scheduling in a quiet scene. It does not establish a sustained rate on mobile or in a crowd.

| Client | Frame median / p95 / p99 ms | CPU median / p95 ms | FPS | Calls | Heap MiB |
| --- | --- | --- | ---: | ---: | --- |
| [Baseline ce18b55d3c](graphics/bench-pre.jpg) | 6.1 / 6.2 / 6.3 and 6.1 / 6.2 / 6.2 | 0.3 / 0.4 both | 165 | 4 | 47, 55 |
| [Final Classic](graphics/bench-post.jpg) | 6.1 / 6.2 / 6.2 and 6.1 / 6.2 / 7.3 | 0.3 / 0.5 both | 165 | 4 | 54, 62 |
| [Final Enhanced](graphics/bench-on.jpg) | 6.1 / 6.2 / 6.2 and 6.1 / 6.2 / 6.3 | 0.4 / 0.6 and 0.5 / 0.7 | 165 | 4 | 65, 62 |

No interval exceeded 25 ms in these six runs. Classic held median and p95. One Classic run exceeded the proposed 5% p99 threshold with a single 7.3 ms interval. At 90 intervals, nearest-rank p99 equals the maximum. The higher tail did not repeat across both runs. Heap figures span a reload and garbage collection. These short runs did not measure GPU execution time, video memory, battery or thermals. See the separate sustained measurements below.

### Lower-performance proxy and sustained play

On a separate Edge process with ANGLE SwiftShader Vulkan, High, 920 × 525 CSS pixels, DPR 1 and touch emulation, Classic delivered 40 FPS, median 24.3 ms and p95 30.3 ms twice. Leave Enhanced at spawn and sample 90 drawn intervals, rest 7.7 seconds and repeat ten times for about 100 seconds. Median 24.2–24.3 ms, p95 30.3–30.4 ms, p99 at most 30.4 ms, 39–40 FPS, three calls, zero intervals over 50 ms. Heap ended the first sample at 55 MiB and the last at 37 MiB. This short CPU-rendered exercise cannot establish hardware energy, real mobile or thermal performance.

### Edit latency

At default zoom in spring daytime, open Floors and place Ice at CSS (781, 301) on the island. Undo, then alternate redo and undo for 30 changes in each mode. Check for the first changed pixel at drawing-buffer (1093, 498). The [trace](graphics/edit-latency.csv) contains all 60 changes including the editor preview. Classic median 40 ms, p95 94 ms and maximum 126 ms. Enhanced median 38 ms, p95 109 ms and maximum 127 ms. Both meet the latency targets. The [six original measurements](experimental-graphics.md#classic-baseline) had a median of 50.5 ms under different scheduling. Readback adds synchronization overhead.

### Sustained desktop measurements

Use the native Edge configuration above. Hold the main spawn at winter midnight, with the same zoom and chat panel and a fixed camera during each measurement. Use a fresh profile on the release build, measure Classic and enable Enhanced in Settings. Run the original bootstrap in a separate clean profile last. After at least 12 seconds of warm-up per mode, collect 24 consecutive five-second windows. At each boundary read the approximate JS heap and query `nvidia-smi --query-gpu=temperature.gpu,power.draw,utilization.gpu --format=csv,noheader,nounits`. Keep browser focus emulation off. See [all windows](graphics/sustained.csv).

These intervals measure the browser animation callback cadence, independently of the short draw measurements above. FPS is the count of callback intervals divided by their combined time. The [Classic](graphics/sustained-Classic.jpg) and [Enhanced](graphics/sustained-Enhanced.jpg) runs share a camera and five torches. The [original client](graphics/sustained-Baseline.jpg) spawned slightly southwest, with more torches in view. Use that run for context only and the matched spring comparison above for regression checks. Power is a snapshot for the entire graphics card. Applications sharing the desktop, incidental spikes and heat carried over from previous runs can all affect these readings. The two-minute samples characterize a quiet, lit outdoor scene. They do not establish long-session thermal equilibrium, battery drain, game-only energy consumption or mobile performance.

| Client | Callbacks/s | Median / worst p95 / worst p99 in ms | JS heap MiB | GPU °C | Median board W |
| --- | ---: | ---: | ---: | ---: | ---: |
| Classic | 164.4–165 | 6.1 / 6.2 / 6.3 | 38–63 | 44–46 | 13.89 |
| Enhanced | 164.8–165 | 6.1 / 6.2 / 6.3 | 37–67 | 45–48 | 14.06 |
| Original | 164.8–165 | 6.1 / 6.2 / 6.4 | 37–63 | 47–49 | 14.16 |

No interval exceeded 50 ms in 59,397 observations. The small differences in median board power are well within the variation of the readings. Physical mobile GPU, integrated GPU and battery checks remain **BLOCKED** because those devices were unavailable.

### Background tabs

Early Edge probes kept reporting a visible page, including when requesting a lifecycle freeze. A controlled callback pause advanced 34,866 game ms in 2,324.4 ms at 15×. For the actual background test, use a separate headless Edge profile with browser background throttling enabled and the automation driver's focus emulation disabled. Use 844 × 390 CSS pixels at DPR 1.25 and start at the winter spawn. Count animation callbacks, WebGL clears and draw calls. Record the counters on each document visibility change. Bring a blank tab in the same window to the front for six seconds and return to the game for two seconds. Repeat after switching on Enhanced in Settings.

The [counter trace](graphics/visibility.csv) shows no callback, clear or draw while hidden for 6,030 ms in Classic and 6,033 ms in Enhanced. Both resumed. [Classic](graphics/returned-Classic.jpg) issued 1,320 draws over the next 2,005 ms and [Enhanced](graphics/returned-Enhanced.jpg) issued 1,328 over 2,014 ms. These counters cover game rendering only. They do not measure background browser power.

## Settings, integration and performance matrix

[Enhanced host](graphics/twochat.jpg) and [Classic visitor](graphics/pair4.jpg) show the same two clients, chat and winter evening from different positions. The host used Edge via Browser MCP. A separate isolated Edge session used a fresh account and browser storage, touch emulation and native scheduling. The low-power run used software rasterization. No hardware power or battery claim follows from these checks.

| ID | Result | Evidence and limits |
| --- | --- | --- |
| S01 | PASS | Baseline profile without the option and [new client](graphics/second.jpg) both opened Classic. Only explicit true enables lighting. |
| S02 | PASS | Repeated switches over six workloads, map changes and restart. Classic reported no Enhanced object. |
| S03 | PASS | [Forced framebuffer failure](graphics/g2-fallback.jpg), [shader failure](graphics/shader-fallback.jpg), depth allocation test, High → Medium → Low → High and recovery. On the release bundle, forcing one null framebuffer and one null shader on separate restorations selected Classic each time. An unmodified restoration brought back 40 projected casters on the island. |
| S04 | PASS | Same live server, two distinct accounts, same chat and snow. Visitor storage had no Enhanced key. |
| S05 | PASS | [Settings](graphics/g2-ui.jpg), [touch zoom](graphics/touch.jpg), [resize](graphics/resize.jpg), keyboard slider and chat. Touch was emulated. |
| T04 | PASS | At 15× dusk, Enhanced to Classic advanced 92,989.5 game ms over 6,199.3 real ms, exactly the expected rate. |
| T05 | PASS | [Frame-rate-independent clock test](../../src/ts/tests/client/environment.spec.ts) and the two-client capture above. No precise phase readout is exposed to a non-owner. |
| M05 | PASS | Place and undo [Water](graphics/paint.jpg) and a [barrel](graphics/props.jpg) at (781, 301) under all four seasons. Save winter water, undo, load and change to spring. [The water returns](graphics/thawed.jpg). The main world has server edits, no equivalent private builder. |
| L07 | PASS | V01–64, zoom and ice editor checks. Water animates and ice stays fixed. |
| L08 | PASS | Camera runs, second client walking, house entry/exit, crowd and [chat](graphics/twochat.jpg). |
| R01 | PASS | Movement, collision, camera, appearance, actions and chat group below. Server building checks cover equipment and interaction. Older unrelated character tests still fail. |
| R02 | PASS | Real save/load, owner and guest checks, slots and building suite. |
| R03 | PASS | Two clients, zoom, resize, chat and [Classic](graphics/ice0.jpg) and [Enhanced](graphics/ice1.jpg) floor placement. |
| R04 | PASS | Update encoder checks, no changed wire fields and old sprite fallback. Original client joined the candidate server. |
| R05 | PASS | Build and types pass. Full suite and lint remain red with baseline comparison above. |
| P01 | PASS | Quiet spawn and moving camera. Compare the native run and controlled timing log separately. |
| P02 | PASS | 219 drawable entities and 13 visible house lights. Four calls in both modes. |
| P03 | PASS | 48 server fixture ponies plus player. This measures drawing load, not 49 active network users. |
| P04 | PASS | Four accelerated cycles and a 13-source moving-clock mask probe. |
| P05 | PASS | Matched transitions, 128-byte winter views and first-draw palette test. Polling latency includes test overhead. |
| P06 | PASS | 60 edits meet latency targets. Mask bursts exceeded the proposed static work target as detailed above. |
| P07 | PASS | Joins, leaves, switches, resize and recovery. No extra GL target allocation. Heap sampling only. |
| P08 | PASS | [Desktop telemetry](#sustained-desktop-measurements) and sustained software rendering. Physical mobile, integrated GPU and battery checks remain blocked. |
| P09 | PASS | [Real visibility transitions](#background-tabs) suspended drawing in both modes and restored it on return. |
| P10 | PASS | One zoom step out raised the visible count from 120 to about 570. Five Enhanced draws and 192 projected casters at most. |

The following additional group passed 299 checks.

```powershell
node node_modules/mocha/bin/mocha src/scripts/tests/client/buttonActions.spec.js src/scripts/tests/client/clientActions.spec.js src/scripts/tests/common/camera.spec.js src/scripts/tests/common/collision.spec.js src/scripts/tests/common/movementUtils.spec.js src/scripts/tests/common/ponyInfo.spec.js src/scripts/tests/common/encoders/updateEncoder.spec.js src/scripts/tests/server/chat.spec.js --exit
```

## Review record and remaining limits

G1 accepted the baseline and two-target design subject to interior headroom, failure handling and shared-season checks. G2 and G3 required changes. Both passed re-review after the [documented fixes](experimental-graphics.md).

G4 independently passed the opt-in candidate. The reviewer verified 96 distinct cases, 48 directed transitions, four cycle traces, 364 tests and both cave sheets. In a simultaneous two-window probe, west reach fell from 70 art pixels at 08:00 to 18 at 17:00 while north retained 50. The reviewer reproduced selective rebuild counts and flagged the dense edit cost for follow-up. The first verdict left P08 and P09 unverified. The reviewer then passed P08 and P09 for desktop after reconciling all 72 five-second windows, both visibility traces and the additional screenshots. The checks used the same release client.

Physical mobile, integrated GPU and battery behavior remain unmeasured. The directional gradient is a four-corner approximation. Local shadows use coarse aligned cells, which leave visible steps at cone edges. The original loopback service worker registration timed out again in Edge. The release bootstrap filename and active settings were verified directly. No new gameplay or renderer exception appeared in the browser console. No service worker behavior was changed.
