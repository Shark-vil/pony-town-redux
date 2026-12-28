# Experimental graphics measurements and review record

[Work plan](../experimental-graphics.md) · [Index](../README.md#next-work-in-order)

This log covers design measurements and decisions in chronological order. See the [release report](graphics-revision.md) for the current implementation, acceptance evidence and final review.

## Classic baseline

On 2026-12-27, `dev` at `418a3cc`, Node 24.22.1, `npm run build` passed in 1.62 min. Served that production build and compiled server from read-only mounts with the existing server image and disposable MongoDB 8.0. One local test account, [owner tools](../local-tools-guide.md), spring, advancing from noon, default game zoom, [High graphics](graphics/settings.jpg), chat pane open. Edge 159 through Browser MCP, WebGL 2 via ANGLE D3D11 on RTX 3060 Ti, i5-12600K, Windows. Viewport 1389 × 666 CSS pixels, DPR 1.375, drawing buffer 1920 × 924. Browser zoom was left at the session setting. Match these dimensions on repeat.

Use a separate loopback database and the default island and house. For the crowd workload, in an isolated test process only, on the first player spawn call `World.setTime(12)` and add 48 server pony entities with the disposable character's appearance at integer positions x = 76…83, y = 44…49. This exercises rendering and region transfer with 49 ponies but only one socket. Use `ptDebug.go` and `ptDebug.tp` to reach the positions below. Let the camera settle for at least one second. Keep Edge visible.

Count drawArrays, drawElements and their instanced variants on the game context between animation frame callbacks. Sample 240 successive intervals with draws twice per scene. Report nearest-rank median, p95 and p99 in ms, frames per second from elapsed time, intervals over 25 ms, median calls and approximate JS heap at the end in MiB. Restore draw methods between runs.

| Scene and camera | Run | Median | p95 | p99 | FPS | >25 ms | Calls | Heap |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [Main 55, 25](graphics/main.jpg) | 1 | 42.4 | 42.5 | 48.4 | 24 | 240 | 4 | 68 |
| Main | 2 | 42.4 | 42.5 | 48.5 | 31 | 162 | 4 | 69 |
| [Crowd 79, 46](graphics/crowd.jpg) | 1 | 42.4 | 42.5 | 48.5 | 24 | 239 | 4 | 68 |
| Crowd | 2 | 42.4 | 42.5 | 48.5 | 24 | 239 | 4 | 69 |
| [House 5.99, 14.05](graphics/house.jpg) | 1 | 42.4 | 42.5 | 48.5 | 24 | 195 | 4 | 70 |
| House | 2 | 42.4 | 42.6 | 48.5 | 24 | 240 | 4 | 72 |
| [Island 28, 25](graphics/island.jpg) | 1 | 42.4 | 42.5 | 48.5 | 27 | 188 | 5 | 68 |
| Island | 2 | 42.4 | 42.5 | 48.5 | 24 | 240 | 5 | 69 |

The [house fixture](../../src/ts/server/maps/houseMap.ts) includes five windows and 13 lanterns. The island panel showed 154 of 600 objects. For the island runs select Ice in Floors and paint at CSS (781, 301), then alternate Undo and Redo every 800 ms (11 and 12 commands). Separately put away the tool and check [ice](graphics/edited.jpg) and [undo](graphics/undone.jpg). The drawing-buffer pixel at (1093, 498) alternated between RGB (230, 241, 246) and (246, 219, 157). Six click-to-first-changed-frame samples took 43, 48, 46, 64, 134 and 53 ms. Pixel readback can stall rendering. Keep this probe out of timing runs and production.

## Proposed budgets

The common 42.4 ms interval even on the quiet scene suggests a pacing limit. Repeat paired baseline and candidate measurements under the same display conditions. Measure submission time separately before claiming headroom. Count actual visible entities and emitters in diagnostics. Investigate unexplained Classic increases even within these thresholds.

| Metric | Classic | Enhanced target on this desktop |
| --- | --- | --- |
| Median / p95 / p99 frame interval | Within 5% of paired baseline | Within 15% of paired baseline, p99 below 60 ms |
| Added draws and resources | Zero Enhanced draws, jobs, allocations or retained buffers | At most four extra batches and 16 MiB of additional resources, including up to 4 MiB of region data |
| Single edit | Median below 60 ms on this fixture | Median below 75 ms and p95 below 150 ms over at least 30 edits |
| Static work | No Enhanced work | At most 1 ms per frame, coalesce by loaded region, no rebuild on time change |

The resource cap allows one full-resolution RGBA8 mask (about 6.8 MiB here) plus smaller working data. Start with the existing buffers. Compare dynamic and cached costs before allocating an extra target. Test Low and failed framebuffer fallback separately. GPU execution time, exact GPU memory, sustained power, thermal and real mobile measurements remain unverified.

## Regression baseline

| Command on 418a3cc | Result |
| --- | --- |
| `node node_modules/typescript/bin/tsc --noEmit` | PASS |
| `npm test` | FAIL · 2,657 passed, 23 pending, 154 failed. Examples include a two-second minimap timeout, pony canvas differences and stub reset errors in service tests. |
| `npm run lint` | FAIL · 84,281 errors including 84,105 LF line-ending diagnostics in this Windows checkout. Compare by finding and file before attributing failures to the change. |

## Gate decisions

**G1 PASS** on the 418a3cc design and baseline. One independent reviewer examined the source, seven baseline captures and five concept boards. The decision allows a working slice. G2–G4 have not run.

| Finding | Response and remaining check |
| --- | --- |
| High · Additive daylight clips against a white light buffer. Windows lack facing metadata. | Compare interior headroom and terrain projection at noon, twilight and with Brighter darkness. Verify perpendicular walls and avoid double light. |
| High · Partial framebuffer initialization and resize can fail. | Guard both when adding the preset. Force failure and restoration before G2. |
| High · Main map template reset and mixed island shorelines | Keep the server path unchanged for now. Exercise temporary main map edits before changing it. Test mixed island water and ice on opposite sides of a region boundary. |
| Medium · Repeated time broadcasts rebuild palettes. | Skip season work on time-only updates and keep the map entry refresh. Leave torch authority on the server. |
| Medium · Uniform frame pacing obscures costs. | Collect submission timings and emitter counts on paired runs. Close the builder for visual comparisons. Two clients and device measurements remain open. |

## First implementation increment

[EnvironmentClock](../../src/ts/client/environmentClock.ts) uses the latest world sample and monotonic elapsed milliseconds. Private fixed time takes precedence. Map entry and reconnect apply immediately. Later changes blend the shortest cyclic error away over 750 ms, before the next stopped-time broadcast. Animation deadlines stay on elapsed time. [Client light curves](../../src/ts/client/environmentClock.ts) ease between ambient and shadow stops, with warm daylight shoulders around neutral noon. The server still decides when torches switch.

[visualTileIndices](../../src/ts/client/tileUtils.ts) builds a winter island view of each visible region on first use. The view joins water, walkable water, boat tiles and ice against the same shoreline. The original indices remain available for height and animation. Each cached copy uses 128 bytes of typed array data, at most 6,272 bytes for 49 island regions plus object overhead. A dirty tile and its neighbors invalidate affected copies during index updates. Region removal releases the copy with its owner. Other seasons bypass it, so no transition needs a global rebuild. There is no background queue or GPU resource for this view.

Run `npm test` to compile, then `node node_modules/mocha/bin/mocha src/scripts/tests/client/environment.spec.js src/scripts/tests/common/timeUtils.spec.js --exit` for the [focused tests](../../src/ts/tests/client/environment.spec.ts). All 13 passed. Type checking passed. After the fade fix the compiled suite reported 2,663 passing, 23 pending and the same 154 failing tests as the baseline. Lint reported the same 84,281 findings after normalizing line numbers.

### Edge checks

On the private island, teleport to (28, 25) at default zoom. Open Build → Settings and select Day. With the panel open, change Map season in the [recorded order](graphics/island-transitions.csv). The CSV records drawing-buffer RGB at (60, 700), (380, 775) and (790, 720) after 950 ms on Classic High, bundle `797b250489`. Each of the three winter entries showed ice at the water sample. All nine other transitions showed one of the animated blue water frames. The spring and summer tree samples still match. This checks only the Classic island subset of M01.

The initial build compressed a Day → Night jump into a brief twilight. At the first coordinate, red fell from 219 to 46 in 42 ms. The clock now blends displayed ambient and shadow colors independently of the short-arc phase correction. The focused test also interrupts an active fade.

The initial loopback registration returned 403 until the isolated server used the Compose loopback flag. Edge logged a service worker startup timeout on the baseline bundle `02084be477`. Verify the actual bootstrap filename after rebuilding.

The updated production build passed in 1.53 min. Edge loaded `bootstrap-4d4f91d5ba.js`. At the same position on Classic High, compare [spring day](graphics/spring-day.jpg), [winter day](graphics/winter-day.jpg), [winter night](graphics/winter-night.jpg) and [spring again](graphics/spring-return.jpg). The coast freezes and thaws without reconnecting. In Floors, paint Water on the path east of the house. The [winter preview and placed ice](graphics/paint-winter.jpg) revert to [liquid water in spring](graphics/paint-spring.jpg). These checks cover selected M02, M03 and M05 behavior. Save and reload, main map edits and a second client remain unverified.

For the [time change trace](graphics/day-night.csv), start in spring Day with the settings panel open. Select Night and read one pixel at (60, 700) each animation frame. On the fixed build the red channel fell gradually from 245 to 41 by 728 ms. A later local brightness step from 41 to 143 at 995 ms appeared in one run. It did not recur on the repeat. Check emitter timing against the server torch update before accepting T02. Sampling cadence varied between runs. The trace demonstrates the color change only.

**At this checkpoint.** The thatched roof stays yellow in winter. Spring and summer still share grass and foliage palettes. Enhanced lighting and its settings, fallback tests, full capture matrix and paired performance checks remain open. The screenshots here document development checkpoints only.

## G2 · PASS after rework

The independent reviewer found repeated depth allocation after a failed High request, one pixel of light across a partition and excessive diffuse travel at grazing incidence. The fallback now persists until context recreation. Aligned blocks and separate diffuse travel eliminated the 14 offending draws in the reviewer's probe and reduced the maximum Y from 211 to 119 for a side opening centered at 108. Restrict contact replacement to projected casters. All 16 focused checks passed. The corrected build was `d06dfe2e90`.

Compare the [control](graphics/g2-ui.jpg), [Classic island](graphics/g2-classic.jpg), [Enhanced island](graphics/g2-island.jpg), [Classic house](graphics/g2-classic-house.jpg), [Enhanced house](graphics/g2-house.jpg) and [forced fallback](graphics/g2-fallback.jpg). With the loopback game open, force the next createFramebuffer to return null during WEBGL_lose_context restoration. The UI reports Classic. A second restore resumes normal rendering.

## G3 · PASS after rework

The [lake](graphics/g3lake.jpg), [island](graphics/g3island.jpg) and [interior](graphics/g3house.jpg) guided adjustments to [roof and canopy shadows](graphics/g3shadow.jpg) and [night lanterns](graphics/g3night.jpg). The projection now follows the canopy's offset back to the ground. Trunks keep their contact art. Swimming characters skip projection. The house footprint tapers at the ridge. On build `1346faff5b`, High → Medium retained Enhanced, Low suspended it and High restored it. Returning null once from createShader on restoration produced [Classic](graphics/shader-fallback.jpg) and a subsequent restoration recovered Enhanced.

The independent reviewer identified a first-frame palette upload hazard, traversal-order starvation of held lights and repeated wall scans. Seasonal entities now prepare before palette upload, retain their creating manager and select indoor variants on creation. Above the light budget the client favors characters and ranks by projected area and distance. Edits increment a geometry revision. Repeated frames skip reconstruction. The reviewer accepted the changes and noted visible steps at cone edges. All 20 focused checks passed.

The original Edge tab started delivering native animation callbacks about 1,006 ms apart even while focused and visible. For a separate proxy on loopback only, replace the callback scheduler in that page with a 30 Hz timer, measure first WebGL clear through last draw submission and discard the tab afterward. For 90 house frames with four calls, G2 Classic median/p95 were 0.2/0.5 ms and Enhanced 0.4/0.8 ms. On G3 `e0185fdb30` at midnight, Classic measured 0.3/0.5 ms and Enhanced 0.6/1.0 ms. Thirteen initial masks served 2,795 subsequent hits with 323 spans. These timings exclude GPU completion.

## Corrective G4 review

The independent reviewer passed the [revised release](graphics-revision.md#independent-review-history) on 27 December 2026. The [acceptance matrix](graphics-revision.md#acceptance-matrix) and [technical guide](../graphics-guide.md) describe the implemented code paths, the tested device profiles and remaining limitations.
