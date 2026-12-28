# Experimental graphics release verification

[Graphics guide](../graphics-guide.md) · [Checklist](../experimental-graphics.md) · [Original candidate](graphics-report.md) · [Design and budgets](experimental-graphics.md)

The four player screenshots exposed detached light under lamps, abrupt wedges, a dark house and flat outdoor surfaces. This report supersedes the visual acceptance of `bootstrap-affe66e4ab.js`. The screenshots below come from the playable client. The concept boards guided the lighting and colors. The original level layout, sprite silhouettes, interface and the corrected autumn composition remain in use. Winter water freezes where the brief specifies ice.

**Release decision** · [G4 passed](#independent-review-history) on 27 December 2026. Keep Classic as the default. The [performance and device results](#performance-and-devices) cover desktop hardware and identify the two unavailable hardware checks.

## Delivered behavior

Classic stays selected on a new device. Settings → Graphics → **Enhanced lighting (experimental)** activates the new renderer on Medium or High. Click OK to save. Low or unavailable lighting targets use Classic. The setting stays local. Both modes share the authoritative environment, exposed seasonal materials and non-destructive island ice.

The [lighting pass](../../src/ts/client/lighting.ts) casts actual poses and sprite contours from their ground anchors. The [palette pass](../../src/ts/graphics/shaders/palette-layers.glsl) adds clusters and edge light to crowns, ridges on thatch, directional material shading, moving glints on liquid water and still facets on ice. The [composite](../../src/ts/graphics/shaders/merge.glsl) preserves highlight range and lifts cool shadow detail. Lamps illuminate the area around the wick. A supported mount casts a directional pool and lights the visible wall face. Window light follows the same sky direction as cast shadows. Moonlight crosses the floor in wider, softer blue strips. Each strip stops at a partition.

The [clock](../../src/ts/client/environmentClock.ts), [terrain selection](../../src/ts/client/tileUtils.ts), [main map restoration](../../src/ts/server/maps/mainMap.ts), settings, help, render batches and renderer recovery are covered in the guide. The work adds no wire or save fields and no replacement artwork. No commits or deployment were made.

## Build and regression checks

27 December 2026, Windows, branch `dev`, working tree based on `418a3cc`. The production client is `bootstrap-458713cae4.js`. The measured graphics code and capture matrix are from `bootstrap-1aa0351506.js`. The subsequent changes concern the release notes, dialog and access path only. Both shared-edit orders ran on `bootstrap-285b43976c.js`. The final build repeats the graphics matrix, access checks and the wall-first edit sequence. The test app and database used two disposable containers on an isolated network, separate from the local game. Existing Docker images were reused. Both test containers, their anonymous database volumes and the test network were removed. The existing Compose game and database stayed running. No dangling image remained.

| Check from the repository root | Outcome |
| --- | --- |
| `npm run build` | PASS in 1.50 minutes. Existing Sass deprecations remain. |
| `node node_modules/typescript/bin/tsc --noEmit` | PASS |
| Both [compiled Mocha groups](graphics-report.md#regression-results) | PASS, 80 renderer, environment, building and map tests plus [299 interaction and compatibility checks](graphics-report.md#settings-integration-and-performance-matrix). Five additional [release tests](../../src/ts/tests/common/changelogUtils.spec.ts) passed with `node node_modules/mocha/bin/mocha src/scripts/tests/common/changelogUtils.spec.js --exit`. |
| `npm test` | FAIL with 2,689 passing, 23 pending and 152 failing on an isolated repeat. The baseline had 2,657 passing, 23 pending and 154 failures. Every failing name and occurrence also failed in the baseline. See [group counts](graphics/revision/regression.csv) and [full test names](graphics/revision/failure-names.csv). |
| `npm run lint` | FAIL with 76,565 findings including 76,394 CRLF reports. Baseline had 84,281 including 84,105 CRLF reports. The other 171 findings matched the baseline by file and diagnostic after dropping line and column. Editing the dialog removed five whitespace warnings. |

The failures include existing canvas comparisons. The first run on this build had 2,688 passing and 153 failing with 23 pending. It reproduced the original intermittent minimap timeout while two Edge clients were active. With both clients closed that suite passed in the full repeat and all four cases passed separately in 83 ms (`node node_modules/mocha/bin/mocha src/scripts/tests/client/minimap.spec.js --exit`). The evidence tables compare the baseline with the isolated repeat. The intermittent timeout remains unresolved. Run both focused commands after compiling to separate graphics regressions from the existing failures. The new [lighting cases](../../src/ts/tests/client/lighting.spec.ts) exercise both horizons, perpendicular apertures, overlapping wall segments, mirrored poses, shadow travel, wick placement, short fences, carried radii, doorway clipping, Escape, cache disposal, allocation failure and rollback. The [environment cases](../../src/ts/tests/client/environment.spec.ts) cover the initial winter palette, time correction, pauses and mixed shores. The [server case](../../src/ts/tests/server/seasonalTerrain.spec.ts) checks temporary edits, thaw and the western channel.


### Reading the player instructions

In the first corrected build, open Help and click Changelog in the footer. Help listed the feature, but the API sent only the document title with no changes. The modal looked for `seasons` instead of `public` and raised a TypeError during rendering. This also affected earlier releases.

The [build step](../../gulpfile.js) now collects nested lists under each release. The [version parser](../../src/ts/common/changelogUtils.ts) recognizes the historical spelling “Path 5”. [Server access](../../src/ts/server/api/changelog.ts) loads the session for this endpoint alone, preserves the existing role check and keeps the generated notes out of shared client code. The [dialog](../../src/ts/components/shared/changelog-modal/changelog-modal.ts) and [About page](../../src/ts/components/app/about/about.pug) share the same [season view](../../src/ts/components/shared/changelog-view/changelog-view.ts) with a versioned preview asset.

The [access and grouping tests](../../src/ts/tests/common/changelogUtils.spec.ts) now check the response's separate arrays. The former expectation looked for a developer flag on individual entries. That field has never been part of the response type. This accounts for one resolved baseline failure. The independent package-version check still compares a numeric npm version to a seasonal heading.

[Help, dialog and About on the rebuilt client](graphics/revision/releases.jpg)

In Edge, Help displayed both graphics modes, quality requirements and island swimming guidance. The dialog showed the first two releases with a working season image. Show previous patch revealed the third and Show all revealed all five. The About link closed the dialog and reached the Changelog heading. Continue worked after reopening, with no captured errors. The anonymous request and two regular guest profiles received five public releases and no developer entries. The privileged test profile also received four developer entries. The response used `private, no-store`. A scan of the compiled player scripts found none of the longer developer entries.

## Visual comparison

[Before and after](graphics/revision/compare.jpg) · [Moonlight across the night](graphics/revision/moonlight.jpg) · [Completed capture matrix](graphics/revision/visual-matrix.csv) · [Per-frame scene counts](graphics/revision/scene-counts.csv)

Each sheet reads spring, summer, autumn and winter from top to bottom. Columns are morning at 08:00, day at 12:30, evening at 18:48 and night at 00:00. The matrix uses the case order in the supplied CSV. All 128 captures use the real game in Edge over Browser MCP, High graphics and default game zoom. The first 64 cover the two outdoor maps. The extra 64 exercise indoor exposure and the cave. The pony is a disposable test character.

| Camera in world tiles | Classic | Enhanced | What to compare |
| --- | --- | --- | --- |
| Main lake at 134,68 | [V01–16](graphics/revision/r5mainC.jpg) | [V17–32](graphics/revision/r5mainE.jpg) | Seasonal trees, exposed shores, water and ice around the lake and small islands |
| Private island at 28,25.5 | [V33–48](graphics/revision/r5isleC.jpg) | [V49–64](graphics/revision/r5isleE.jpg) | Thatch, tree crowns, post shadows, flowers, sand, grass, reflections and the bench lantern |
| House at 5.7,8.95 | [I01–16](graphics/revision/r5roomC.jpg) | [I17–32](graphics/revision/r5roomE.jpg) | Five north panes, window incidence, dry boards, table lanterns and two partitions |
| Mine at 27.5,51.5 | [K01–16](graphics/revision/r5caveC.jpg) | [K17–32](graphics/revision/r5caveE.jpg) | Seasonal neutrality, steady underground illumination, track legibility and the blue ore cart |

The first comparison column recreates the player's problem on the first candidate. The second shows the correction in the same test world. The image boards use a more tightly cropped room and fewer torches. We kept the game's existing emitters, door, positions, sprites and gameplay. Sunlight reverses direction as the sun moves, even where the board repeats the morning angle. Shafts end at solid partitions. The lamp on the upper left table illuminates the table itself. The darker spaces between pools remain readable at night. The roof and trees receive light from the same side as the terrain. Ground shadows change direction together. Spring retains flowers and lighter leaves, summer deepens the green, autumn uses the accepted layout with copper foliage and winter replaces exposed water highlights with stationary ice facets.

### Final build replay

[Final counts and image comparisons](graphics/revision/recheck.csv) · [Matched examples](graphics/revision/replay.jpg)

Reload the production client after the release dialog fixes. In the same Edge tab, revisit all four cameras in the table, select each mode in Settings and replay the four seasons and four times for each. Allow at least 1,450 ms after setting the server fixture, verify the requested hour and season on the client and take a screenshot. Query WebGL errors after every sheet of 16. Each sheet returned zero.

Compare corresponding JPEGs with FFmpeg's SSIM filter. Use the same crop on both, retaining the full 1,910 pixel width and omitting 64 rows at the top and 80 at the bottom to reduce interface effects. The scores help locate visual differences. They are sensitive to moving highlights, animation and JPEG compression. The [moving clouds](../../src/ts/server/controllers/cloudController.ts) also have random initial positions. For example the earlier V19 has an additional [cloud shadow](../../src/ts/client/entityViews.ts) near the upper shore. Camera alignment and emitter counts match at that view.

The left column shows the measured graphics build and the right the final release. Rows are V19, V57, I32 and K20. Across 128 pairs SSIM ranged from 0.8555 to 0.9999 with median 0.9816. Every pair matched season, time, quality, lights and emissive sprite counts. All 64 Enhanced pairs also matched projected count, admitted sources, masks, span count, sky direction and strength exactly. The total number of entities differed by at most one outdoors, zero inside the house and six in the [mine with randomized scenery and flying creatures](../../src/ts/server/maps/caveMap.ts).

### Night, window direction and editable walls

[Wall orientation by time](graphics/revision/incidence.jpg) · [Openings, movement and mounts](graphics/revision/openings.jpg) · [Map clock overrides](graphics/revision/map-time.csv)

In the house, choose a Window from Objects. Add it to the right face of the divider at x = 7 and compare 08:00, 17:00, 22:30 and 02:30. The new pane gives direct light only when the sky points into its room. The north windows keep their own direction. The opposite side still gets diffuse light. This game has one front-facing window image. Moving the base across the divider changes the aperture direction without rotating the artwork.

The first two rows of the openings comparison show the same passage open and closed under the sun and moon. Put a Wood segment across the opening from the Walls panel. At night the closing edit changed 83 span rectangles to 74 and rebuilt one of 13 masks. Undo restored 83 with one rebuild. The third row shows the pane moved across the divider at morning and evening. The last row shows two true wall mounts and a Rope fence with Tall walls enabled. The wick stays at the authored height, above a low fence. Its face receives light only on the short section and the pool stays on the supported side.

With a running 45× server clock, Pause time held at 1,172,115 ms for 1.29 seconds, then Auto advanced by 58,005 ms in 1.289 seconds. Day, Night, Sunrise and Sunset settled on 12:00, 00:00, 04:45 and 20:15. Winter season and Auto season changed the environment without covering the floor in snow.

## Carried lights and the cave

The cave exposed a second issue in the house lighting correction. Narrow fields made sense around furniture but left gaps in the mine tracks. The cave now uses each lamp’s authored field at a reduced peak, independent of the outdoor clock. Its fixed ambient color, crystal palette, collisions and rail layout remain unchanged.

Picking up a working lantern, crystal or jack-o’-lantern doubles the radius of that item in both lighting modes. A lantern field grows from 311.04 × 233.28 to 622.08 × 466.56 art pixels before clipping. Brightness, the glowing sprite and the 204 × 204 magic pulse stay independent. Low quality continues to omit the light buffer. The [hold handler](../../src/ts/client/pony.ts) expands culling only for the equipped item. [Enhanced clipping](../../src/ts/client/lighting.ts) traces from the feet to the transformed source. When a tilted head overlaps a wall, the light stays on the same side as its carrier. An open passage still admits it.

[The cave and carried light](graphics/revision/carried.jpg) · [Wall overlap and open doorway](graphics/revision/partitions.jpg) · [Winter floor preview](graphics/revision/preview.jpg)

Read the comparison in rows. The first shows the original narrow pools and the revised empty-handed view. Next come the empty and occupied track, then the crystal and the crystal lantern. The last row shows the warm carried field in Classic and Enhanced. On a short walk with a light, 26 masks remained live while the rebuild counter advanced by 57. The carried multiplier applies to the authored item field. Enhanced furniture and wall profiles still have their own smaller pools.

In the disposable cave, enter at the tracks north of main 76.5,27.2. Walk to the lantern box at 30.97,49.63. Compare the light at 27.5,47.5, walk north, turn and revisit the entrance. Take a crystal from the nearby cart before using the box to obtain its blue variant. Go inside and stand at 4,8.55 to reproduce the former leak. Move to 5.7,8.95 for the doorway.

An independent G3 recheck confirmed the twofold dimensions, off-camera visibility, unchanged magic, drop behavior, partition confinement and dry interior preview. In Edge at the same indoor wall, switching from unconditional recomputation to positional reuse removed 399 recalculations over a roughly 400-frame stationary interval. Four 90-frame submission samples changed from 0.8–0.9 ms medians to 0.5–0.6 ms. Measured on unminified iterations `f407bf78c2` and `ebd57f3d2c`, this comparison includes the wall correction. Final production figures follow separately.

[Carrying and dropping at the same junction on the final build](graphics/revision/cave-carry.jpg)

Walk north from 27.5,51.5, then right to 29.67,48.90. Press E beside the lantern box. Return left and walk north to 27.48,47.60. The top two rows show empty-handed and held views at High in Enhanced and Classic respectively. The bottom row compares the same held light at Low and Medium with the preference enabled. High gained one light, one emissive sprite and one mask. Medium selected 16 of 26 sources and retained the carried light. Distant lamps could lose their pools. Low omitted all 26 fields as designed. Return to High, enter `/drop` and compare. Both modes returned to 25 lights and 18 emissive sprites. Enhanced retained 25 masks.

## Clock and season transitions

[Whole-day traces](graphics/revision/cycles.csv) · [Season samples](graphics/revision/transitions.csv) · [First frame of the new season](graphics/revision/season-latency.csv)

Run a disposable server with a test-only time getter. Sample the requested season, hour and rate at 100 ms intervals. When a value changes, use `World.setSeason` or `World.updateWorldState` and set the world time to hour × 120,000 plus the elapsed milliseconds times the rate. Use a frozen hour for the grids. For stills let the existing torch controller converge with 72 sparse passes on a fixture change. Leave the controller running normally during moving-clock checks. This fixture lives outside the repository and does not add a privileged command to the game.

For each of main, island and house run both modes with a 240× server clock. From 02:00 allow 1.24 s for initial correction. Sample the drawing buffer near the lake and island at (350,620) and the house floor at (670,600). Each trace covers 13.33 real seconds, 2,201 callbacks, 88 samples, one wrap and zero GL errors. The longest callback interval was 9.2 ms. A 150 ms sample spans roughly 18 game minutes. The maximum difference from elapsed time between samples was 1,872 game ms, or 7.8 real ms at this rate, including sampling quantization. The enhanced house rebuild count stayed at 17, both outdoor counts at zero. At a separate 15× dusk change, switching Enhanced → Classic → Enhanced advanced the clock by 121,024.5 game ms over 8,068.3 ms of real time.

For the [closer twilight check](graphics/revision/horizon.csv) measure three indoor pixels on **every** frame at 40× around 04:45 and 20:15. Sample floor (551,490), light pool (670,600) and window (588,690). Over 3,931 frames the largest consecutive steps per RGB channel were 1, 1 and 1 in Classic and 2, 7 and 3 in Enhanced. Both horizon crossings kept all 13 masks, with no new rebuilds and no GL errors. Group the maxima by tenths of a game hour.

At 12:30 run spring → summer → autumn → winter → spring → autumn → summer → winter → autumn → spring → winter → summer → spring on each outdoor map in each mode. The CSV uses season codes 8, 1, 2 and 4 respectively. Read 55 points after each change. In every run (360,110) gave four distinct seasonal colors and exactly matched on return. Check (885,450) on main and (10,280) on the island for liquid versus ice. Liquid highlights vary with animation. Each winter returned the same ice sample.

Repeat all 48 changes with a requestAnimationFrame probe. Fixture write to first observed new client season took 20–116 ms including server polling, median 63 ms and p95 106 ms. Observed change frames took 6.0–7.1 ms, the next frames 4.8–6.4 ms. Sampled JS heap was 69–98 MiB. No GL errors or static light rebuilds occurred on these edits. These timings measure the scene change observed by the client. The settled grid separately checks the material outcome.

## Settings, recovery and client scope

[Graphics panel and recovery](graphics/revision/fallback.jpg) · [Live resource counters](graphics/revision/lifetime.csv) · [Restoration and fault probes](graphics/revision/recovery.csv)

Open Settings → Graphics at High in the house. Preview Enhanced, cancel, repeat using Escape, then save with OK. Preview Reset, cancel and switch the mode four more times. Each activation created three programs. Every completed disable balanced all program creates with deletes. At Low the counters were 21 creates, 21 deletes and zero lights or masks. Returning to High left three active variants, all 48 temporary shader objects released and four target texture replacements matched by four deletes. The last row follows a page reload. It starts a new context without the temporary counters. All sampled GL errors were zero.

Escape with a dropdown open closed only that menu. A second press dismissed the modal and reverted the preview. Intercepting the file save in memory produced `pony-town-settings.json` with the option in the browser section only. Importing a false value disabled the preview and importing the exported file restored it. Cancel left the saved choice intact.

For each recovery test lose and restore the game context with `WEBGL_lose_context`. In the first run fail the compile status of an Enhanced shader. In the second, return null for framebuffer creation. The first selected the Classic light pass with 13 lights, the second used the direct draw path with zero local lights. Each fault was encountered once and displayed the warning. Restore a third time with unmodified methods. The warning clears, Enhanced returns and all 13 masks rebuild. The saved flag stays true throughout.

For the [map lifetime trace](graphics/revision/maps.csv), start in Enhanced and repeat main → island → house → cave three times, then disable and re-enable. The same 13 masks returned in the house, 25 in the cave and zero on both outdoor views. No GL errors occurred. At the end the context was back at its original live object count after 45 program replacements, 24 textures, 24 framebuffers, 12 renderbuffers and 90 shader objects. Sampled heap varied from 39 to 71 MiB. These counts cover changes after instrumentation began, excluding resources that existed on entry.

## Editing, persistence and movement

[Water placement in all seasons](graphics/revision/water5.jpg) · [Seasonal fence](graphics/revision/prop5.jpg) · [Placement counts](graphics/revision/fences.csv) · [Fence rotation](graphics/revision/rotation.jpg) · [Paint area](graphics/revision/area5.jpg)

On the private island at 28,25.5, open Floors, choose Water and click the sand near the presents at CSS (1140,193). Move the preview away. Undo after each of spring, summer and autumn. Save the winter result through Settings → Save map on the disposable account. Undo, then Load map. Read the same drawing-buffer pixel (1568,587). The winter water gave RGB (140,183,211), Undo gave sand (218,195,161), and Load restored the first value. Spring brought back blue water, summer brought back turquoise water and winter restored the same ice. See the [save and reload sequence](graphics/revision/load5.jpg) and [pixel values](graphics/revision/thaw.csv).

Place a Wooden fence at (1010,209) in each season. In every case the projected caster count went from 76 to 77 and back on Undo. In winter use Rotate objects on the segment, undo rotation and undo placement. The vertical version kept its snow cap. In Floors use Paint area and drag from (851,214) to (1109,294) across the x = 32 region edge. One undo removed the whole pond. Redo restored the ice, which thawed together. No visibility mask was built for this open area.

[Movement across surfaces](graphics/revision/movement.jpg) shows the main lake near 128.5,68 in spring and winter, the custom pond near 32.2,22.5 in both seasons, then Classic island ice and the main map's open winter channel near 6.5,66.5. The main lake changed between swimming and walking under the existing server rules. The west remained swimmable. Both modes kept the private pond swimmable even when it looked frozen. Reset the disposable layout before measuring frame costs.

The main map has no equivalent private editor. In the same isolated server, use [setRegionTile](../../src/ts/server/serverRegion.ts) with restoration suppressed for this controlled stroke. Set the four tiles at x = 127–128, y = 66–67 to Dirt and place one barrel centered at (128,67) with the normal world entity path. Remove it and put back the current snapshot. Repeat in all four seasons. [The two regions meet under the barrel](graphics/revision/server-edits.jpg). The caster count changed from 51 to 52 and back. The replacement tiles returned to Water in the three warm seasons. In winter the snapshot restored three SnowOnIce tiles and one Ice tile. The timed restoration path is exercised separately in the server test.

## Paired clients

[Guest touch controls](graphics/revision/touch.jpg) · [Resize and dusk on Classic](graphics/revision/guest.jpg) · [Owner on Enhanced](graphics/revision/owner.jpg) · [Matched clock and ambient samples](graphics/revision/pair-phase.csv)

Join the main map on a second Edge profile in Classic at 57,25 with the Enhanced owner at 55,25. The new guest had no Enhanced preference. Use emulated touch to tap Zoom out and Zoom in at 844 × 390 CSS pixels and DPR 1.25. Resize to 1060 × 640 and hold Right for 320 ms. Enable Power saving on the guest. Both clients still saw the same characters.

Change the server from frozen winter midnight to 19:21 at 10×. On each page, count frames with actual WebGL clears. The guest drew about 41 FPS and the owner 164. Sample the guest's final `clearColor` per frame, which [clears the Classic light target](../../src/ts/client/game.ts) to the current ambient. Match wall time to the interpolated owner phase between adjacent samples. Evaluate the winter [color curve](../../src/ts/client/environmentClock.ts) at that phase. Exclude the first 900 ms because a large time correction blends the displayed colors independently of the shortest-arc phase for 750 ms. During that correction the guest moved from dark blue (37,63,118) to sunset (255,230,202). From 19:30 to 21:15 the maximum channel difference over 124 comparisons was one unit, median zero. The test reads the guest's rendered color without additional privileges.

### Shared house editing

[Simultaneous clicks](graphics/revision/shared.jpg) · [Reversed order](graphics/revision/reverse.jpg)

Use two isolated Edge contexts, each with a different throwaway account and character. The test server issues the party invitation using its regular party service and places both players in the leader’s house after the guest accepts. Stand at 5.7,8.95 and 6.7,8.95. Use the default zoom and the same 1389 × 618 CSS viewport. Select Enhanced for the leader at left and leave the guest on Classic at right. Confirm that the guest’s time selector is disabled. Keep the map at winter midnight.

Both clients started at 41 objects and 88 walls. Select a Wall lantern on the leader and Wood on the guest. Press at (609,143) and (745,192) together and release after 120 ms. Read the two counters 850 ms after each action. Both users saw 42 objects and 89 walls. Both requested Undo. The wall disappeared on both clients, leaving 42 objects and 88 walls. Redo restored 42 and 89. The first sheet shows the starting view, added pair, undo, redo and final layout with tools closed.

The [server](../../src/ts/server/serverActions.ts) invalidates a builder's undo history when another builder edits. Check the reverse order on a fresh map. Place the guest's wall first, then the owner's lantern. The stale guest Undo left both items intact. The owner's Undo removed the light from both views, with 41 objects and 89 walls. Redo restored it. The second sheet follows this sequence. Both clients reported zero sampled GL errors throughout.

## Cost and cache behavior

[Workload images on the original branch](graphics/revision/profilesB.jpg) · [Final Classic](graphics/revision/profilesC.jpg) · [Final Enhanced](graphics/revision/profilesE.jpg) · [Frame and draw measurements](graphics/revision/performance.csv) · [GPU queries](graphics/revision/gpu.csv)

These are native Edge 159 runs using High, default zoom except where specified, 1389 × 618 CSS pixels, DPR 1.375 and a 1920 × 852 drawing buffer. Windows, Core i5-12600K, RTX 3060 Ti, WebGL 2 over ANGLE D3D11. Use the existing server and a disposable account with local owner tools. Set the spring clock to 12:30. Add 48 fixture ponies in the [baseline arrangement](experimental-graphics.md#classic-baseline). This tests region transfer and 49 drawn characters with one connected user. The last two cases use winter at 22:30. On each stationary view settle the camera then use Zoom in and Zoom out to center it. For the island, center at 28,24 before moving to 28,25.5.

The B client was compiled from the original `418a3cc` sources with the same generated API version as the test server. Run `npm run webpack-main` in the original source tree after generating assets. This produced `bootstrap-14c1bee953.js`. The original client advances its clock after a server freeze. For these B measurements use the existing Pause time map environment with `pausedAt` in game hours. The release measurements C and E use the server freeze on Auto. Check the time visually before retaining a run. The baseline has no new diagnostics. The camera, source map and test characters match, with natural variation from autonomous entities.

In a pilot baseline run the first p99 immediately after a browser screenshot was 11.9–18.1 ms, followed by 6.2–6.3 ms on a repeat. To separate the capture cost from rendering, wait 1.75 s after every screenshot for all three configurations. [Pilot timings](graphics/revision/capture-delay.csv)

Instrument only the game WebGL context after warm-up. Collect two runs of 240 successive intervals with draws at each camera. Count the four draw methods including instanced variants and record elapsed wall time from first clear to last draw submission. Use nearest-rank percentiles. This CPU proxy includes waiting inside calls and excludes game updates and presentation. Separately wrap each draw in a WebGL 2 disjoint timer query. Discard five frames and sum 60 frames of per-draw durations individually. These measurements exclude clears, work between draws and the compositor. Timer queries can disturb scheduling. Restore all methods after each run. The GPU CSV records disjoint flags, unread queries and GL errors.

Each cell lists baseline, final Classic and final Enhanced in that order. CPU and interval columns use the higher percentile of the two runs. GPU columns use the median of 60 totals.

| Camera | CPU p95 ms | GPU p50 ms | Interval p99 ms | Draws |
| --- | ---: | ---: | ---: | ---: |
| Main 55,25 | 0.3 / 0.4 / 0.6 | 0.20 / 0.20 / 0.34 | 6.2 / 6.3 / 6.2 | 4 / 4 / 6 |
| Main one zoom step out | 0.6 / 0.8 / 1.4 | 0.47 / 0.47 / 0.54 | 6.2 / 6.2 / 6.3 | 4 / 4 / 6 |
| Main 55,25 ↔ 58,26 | 0.4 / 0.4 / 0.6 | 0.40 / 0.41 / 0.22 | 6.4 / 6.2 / 6.2 | 4 / 4 / 6 |
| 49 ponies at 79,46 | 0.4 / 0.4 / 1.1 | 0.48 / 0.47 / 0.55 | 6.2 / 6.2 / 6.2 | 4 / 4 / 6 |
| Island 28,25.5 | 0.3 / 0.3 / 0.5 | 0.42 / 0.42 / 0.48 | 6.4 / 6.2 / 6.2 | 4 / 4 / 6 |
| House 5.7,8.95 | 0.3 / 0.3 / 0.4 | 0.44 / 0.44 / 0.42 | 6.2 / 6.3 / 6.2 | 4 / 4 / 4 |
| House 22:30 | 0.3 / 0.3 / 0.7 | 0.44 / 0.43 / 0.43 | 6.2 / 6.2 / 6.2 | 4 / 4 / 4 |
| Island 22:30 | 0.3 / 0.3 / 0.5 | 0.50 / 0.50 / 0.52 | 6.2 / 6.2 / 6.2 | 4 / 4 / 6 |

For the moving camera, use the local owner's teleport between the indicated points about every 410 ms during each run. Reset to 55,25 between runs. Walking and input have separate gameplay checks.

All 11,520 measured intervals were under 25 ms. Each run had a 6.1 ms median and a 6.1–6.2 ms p95. At the 165 Hz display ceiling, B and E averaged 165 FPS per run and C 164–165 FPS. Comparing the higher percentile of the paired runs at each camera, Classic met the 5% frame interval budget and Enhanced met 15% with p99 below 60 ms. The single longest interval in Classic was 12.1 ms.

Submission cost still increased. Classic's largest p95 change was 0.2 ms at the wide view. Its median there was 0.4 ms in both builds with four calls. Classic performs shared season and clock work and submits no Enhanced draws. Enhanced at that camera reached 192 projected casters among 522 entities and 1.4 ms submission p95. The 49-character scene reached the same caster cap and 1.1 ms p95. The extra two outdoor calls separate depth-tested overlapping casts. The house kept 13 masks and 83 runs at both times. The 1 ms preparation budget concerns static recalculation, measured separately below.

Sampled JS heap ranged from 37–62 MiB in B, 37–53 in C and 38–70 in E. These observations include garbage collection. The 1,440 GPU samples had no disjoint flags, pending queries or GL errors. The highest per-frame GPU sum was 5.97 ms in the baseline. At this presentation limit, draw query timings can vary with GPU clocks and synchronization. The 0.22 ms moving-camera sample alone does not establish an Enhanced speedup.

### Change latency

[Matched sand and ice](graphics/revision/edit-timing.jpg) · [All 90 history samples](graphics/revision/latency.csv)

On the spring island at 12:30 select Ice, click (1010,209), put away the tool and undo. Leave the panel open. Measure six alternating Redo and Undo clicks in five sets with 450 ms of settling after each. From each click, read pixel (1382,534) each animation frame until its value changes. This includes the server round trip, frame scheduling and a synchronous pixel read. The probe can disturb pacing. The three pairs of images show the base tile and placed ice.

| Client | Count | Median ms | p95 ms | Maximum ms |
| --- | ---: | ---: | ---: | ---: |
| Baseline | 30 | 50 | 97 | 110 |
| Classic | 30 | 50 | 102 | 104 |
| Enhanced | 30 | 50 | 103 | 108 |

Each run returned to exactly the same two colors. Classic met its median target below 60 ms. Enhanced met its median and p95 targets below 75 and 150 ms respectively.

### Selective visibility

Run `node plans/audits/graphics/mask-benchmark.cjs` after compilation. The [fixture](graphics/mask-benchmark.cjs) starts with 13 emitters and a 20-edge wall. Warm up 30 frames and measure 100 with a no-op draw sink. [The samples](graphics/revision/masks.csv) include preparation, invalidation and clipping. The last three rows use the 48 added dividers and the larger carried field. Every simulated walking source changes its position by at least one pixel on every frame.

| Workload | Median ms | p95 ms | p99 ms | Most masks rebuilt |
| --- | ---: | ---: | ---: | ---: |
| Change clock only | 0.016 | 0.028 | 0.037 | 0 |
| Discard all masks each frame | 0.198 | 0.324 | 0.496 | 13 |
| Move one source | 0.019 | 0.041 | 0.056 | 1 |
| Move a wall at x = 1 | 0.081 | 0.120 | 0.189 | 5 |
| Move a wall at the region boundary x = 8 | 0.134 | 0.147 | 0.190 | 9 |
| Change 48 edges in one update | 0.363 | 0.466 | 0.624 | 13 |
| One stationary carrier | 0.008 | 0.009 | 0.018 | 0 |
| One moving carrier | 0.083 | 0.157 | 0.208 | 1 |
| 32 moving carriers | 2.526 | 3.034 | 3.095 | 32 |

Static work stayed within the G1 budget of 1 ms on this desktop. A changed edge discards only intersecting masks. More fields overlap the center than the edge. The bulk sample ended with 2,821 runs using 45,136 bytes. This improves on [the first cell masks](graphics-report.md#visibility-cost). All 32 simultaneous moving lights are dynamic work. They reached 14,577 runs or 233,232 bytes. In the independent G3 probe with vertex emission, moving p95 was 3.46 ms on High and 1.94 ms on Medium. More emitters than the tier allows can lose their pool, including spells competing with lamps. Their visible sprites remain.

Synchronous calculation keeps pending jobs and mask texture uploads at zero. Retained runs have a 4 MiB ceiling across two frames. The renderer uses existing targets, with no extra full-screen texture. The winter shoreline cache uses 128 bytes per loaded region on demand. These limits exclude JS object headers, temporary arrays, shader binaries and driver allocations.

On the final release build the same benchmark reported bulk p95 of 0.580 ms, one moving carried light at 0.173 ms and the 32-carrier stress test at 2.654 ms. The steady-state, single, boundary and bulk edit rebuild counts remained 0, 5, 9 and 13. The measured static workload stayed inside the 1 ms budget. The cap limits outstanding geometry, but a worst-case frame with many moving sources can cost more than 1 ms. Driver and program memory could not be queried per object. The retained geometry estimate and resource lifetime counters are the evidence for the memory budget.

A separate enclosure check called [lightMask](../../src/ts/client/lightMask.ts) with stride 20, a 314 × 240 field and all four sides present. Use rooms of 1 × 1, 2 × 2 and 4 × 3 tiles starting at (2,3), (0,0) and (6,7) respectively. Move the source through every integer art-pixel position strictly inside each room and assert that all emitted rectangles stay within the walls and sum to the room’s area. All 12,691 source positions emitted exactly the enclosed rectangle without a gap or spill, including the room crossing region boundaries.

### Additional renderer checks

[Adapter measurements](graphics/revision/adapters.csv) · [RTX 3060 Ti](graphics/revision/native4-cmp.jpg) · [Intel UHD 770](graphics/revision/intel4-cmp.jpg) · [SwiftShader](graphics/revision/software5-cmp.jpg)

For this cross-check, keep the Enhanced owner at 55,25. Launch a separate headless Edge 159 instance, join at 57,25 with a clean guest account and use High at 12:30 in spring. Serve B by substituting the original client bundle for that temporary page only. Navigate back to the release and run C, then use Graphics to switch to E. The three images in each strip follow that order. Sample 90 intervals twice on each physical adapter. Check the actual renderer string for every mode. The RTX and Intel runs used the same viewport and DPR as the main workload. For Intel select D3D11 with the adapter's current [Chromium adapter ID](https://chromium.googlesource.com/chromium/src/+/refs/heads/main/ui/gl/gl_display.cc#78) and verify ANGLE reports Intel UHD Graphics 770.

Both GPUs delivered 165 FPS on this short, quiet route. CPU submission p95 reached 0.5 / 0.8 / 0.7 ms on NVIDIA and 1.2 / 0.9 / 0.8 ms on Intel. All median intervals were 6.1 ms. Each GPU used four draw calls in B and C, six in E. These short runs are sensitive to clock rates and coarse browser timing. They cannot establish performance for a different integrated chip.

Use `--use-angle=swiftshader` separately at 920 × 525 CSS pixels, DPR 1 and High. ANGLE reported Vulkan SwiftShader. The first navigation back from B timed out, so C and E were measured after a fresh launch. All three produced three runs of 90 intervals. B and C both reached 40 FPS with 24.2–24.3 ms median, 30.3 ms p95 and three calls. E reached 30 FPS with 30.4–36.3 ms median, 36.4–36.5 ms p95 and five calls. No interval exceeded 50 ms. Software rendering exceeded the desktop Enhanced frame budget. Prefer Classic on this profile. Both paths remain selectable.

### Older contexts, interface and background tabs

[WebGL 1.0](graphics/revision/webgl1.jpg) · [Resize and overlays](graphics/revision/overlays.jpg) · [Visibility counters](graphics/revision/visibility.csv) · [View after return](graphics/revision/returned.jpg)

Run a second Edge guest with the WebGL 2 context request returning null. Leave actual WebGL 1 drawing enabled. At 844 × 390 CSS pixels and DPR 1.25, capture Classic, tap the Enhanced checkbox in Settings → Graphics and tap OK. The version string remained WebGL 1.0, the preference persisted, no fallback warning appeared and sampled GL errors stayed at zero through resize to 1060 × 640. The chat input retained focus for an unsent draft. Escape dismissed it and J opened character editing. The separate target failure check exercises the Classic warning and recovery.

For backgrounding, count animation callbacks, GL clears and GL draw calls in the game tab. Bring another tab to the front for six seconds and return. Each mode spent 6,036 ms hidden. All three counts stayed fixed until the page was visible again. In the following two seconds Classic drew another 1,328 calls and Enhanced 1,986. Both returned to the same location. These counters measure drawing only.

### Sustained desktop test

[Five-second samples](graphics/revision/sustained.csv) · [Three matched points](graphics/revision/sustained.jpg)

Use the RTX 3060 Ti in Edge with the same display size, DPR and adapter as the main benchmark. Close the other test client and use a fresh profile with normal browser background throttling. Join the winter main map at 57,25 at midnight on High. The server stays frozen. The original client can advance up to about 90 game minutes over three real minutes. Both endpoints use the night palette. Wait 12 seconds for the map and textures to settle before each recording. Measure 120 seconds stationary, then 60 seconds with alternating Left and Right for 460 ms every five seconds. The pictures show the initial view, first step and final return in rows, B, C and E across columns.

Record animation intervals in the browser. Count intervals with real draw submissions and sampled GL errors separately. At each five-second boundary read JS heap and query the entire board's temperature, power, utilization and memory with `nvidia-smi`. In the table, FPS and p99 show the range of five-second samples. Memory and temperature show minimum and maximum readings. Walking includes the short pauses between movements. The three runs cover nine minutes of rendering, with setup time excluded.

| Mode | Activity | FPS | p99 ms | Heap MiB | GPU °C | Mean W | GPU load | Used MiB |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Baseline | Idle | 164.8–165 | 6.2–6.3 | 38–62 | 46–47 | 13.7 | 27.4% | 1470–1508 |
| Baseline | Walking | 164.8–165 | 6.2–6.3 | 39–63 | 46–47 | 13.4 | 26.9% | 1470–1481 |
| Classic | Idle | 164.8–165 | 6.2–6.3 | 36–63 | 47–48 | 14.7 | 24.2% | 1463–1503 |
| Classic | Walking | 164.8–165 | 6.2 | 38–59 | 47 | 13.3 | 25.1% | 1464–1475 |
| Enhanced | Idle | 165 | 6.2–6.3 | 33–63 | 47 | 13.9 | 26.9% | 1464–1465 |
| Enhanced | Walking | 165 | 6.2 | 36–63 | 47 | 13.9 | 27.6% | 1466–1482 |

All 89,095 animation intervals were at most 50 ms. The two fresh contexts each submitted a first frame before the first interval was available. The 89,097 drawn frames used 415,792 draw calls in total and returned no sampled GL errors. Heap size oscillated with collection. Board memory included other apps and increased briefly around screenshots. In Classic the 80 s sample was 43.97 W with 3% reported utilization. It remains in the mean. No change in draw count or pacing accompanied that reading. This test found no progressive loss of frame rate. It cannot isolate the game's electrical load, determine battery life or establish an equilibrium temperature on a phone.

## Acceptance matrix

The [visual matrix](graphics/revision/visual-matrix.csv) records each exterior, house and cave checkpoint separately. The checks below refer to the release unless an earlier comparison is explicitly named. B, C and E mean the original client, release Classic and release Enhanced.

### Selection and shared time

| Case | Result | Evidence |
| --- | --- | --- |
| S01 | PASS | Fresh guest and existing settings without the option opened Classic. Enabling requires literal true. The [resource trace](graphics/revision/lifetime.csv) begins with no Enhanced programs or masks. |
| S02 | PASS | Preview, OK, Escape, dropdown dismissal, Cancel, Reset, export, import, four switches and a clean page reload. Program counts balance on every disable. |
| S03 | PASS | [Forced fallback](graphics/revision/recovery.csv), failed depth and shader lifetime tests, Medium and Low, context loss and clean restoration. |
| S04 | PASS | Two disposable clients kept their different settings while sharing the same season, clock, characters and changes. See [paired checks](#paired-clients). |
| S05 | PASS | [Graphics controls](graphics/revision/fallback.jpg), keyboard slider, modal focus, builder and [touch and resize checks](#paired-clients). Touch input was emulated. |
| T01 | PASS | [Six full cycles](graphics/revision/cycles.csv), each with a wrap. Daylight, surface colors and visible emitters changed with the same server phase. |
| T02 | PASS | [Every-frame dawn and dusk samples](graphics/revision/horizon.csv), celestial travel and cyclic color tests. |
| T03 | PASS | [Clock tests](../../src/ts/tests/client/environment.spec.ts) simulate delay, wrap correction, reentry and interrupted fades. Live join, reconnect, admin time changes and [private pause and resume](graphics/revision/map-time.csv) use the running server. |
| T04 | PASS | Two [switches at dusk](#clock-and-season-transitions) at 15× retained elapsed phase. |
| T05 | PASS | Shared-clock tests across update rates and the [two-client dusk trace](graphics/revision/pair-phase.csv). |

### Seasons and lighting

| Case | Result | Evidence |
| --- | --- | --- |
| M01 | PASS | [All 48 changes](graphics/revision/transitions.csv) with 55 color samples per step. No manual reload. |
| M02 | PASS | [Open western shore, frozen lake and island](graphics/revision/movement.jpg), mixed water, ice, walkable shores and boat tests. |
| M03 | PASS | [Live save, undo, load, thaw and refreeze](graphics/revision/load5.jpg) and [restoration of temporary edits](../../src/ts/tests/server/seasonalTerrain.spec.ts). |
| M04 | PASS | I01–32 and K01–32, [dry indoor preview](graphics/revision/preview.jpg), protected character palettes, seasonal overrides and upholstered variants in the building checks. |
| M05 | PASS | [Water](graphics/revision/water5.jpg), [rotatable seasonal fence](graphics/revision/prop5.jpg) and [server-driven main edits](graphics/revision/server-edits.jpg) in each season. |
| M06 | PASS | Existing main and island maps load. Saved layout tests in [building](../../src/ts/tests/server/building.spec.ts) and [map slots](../../src/ts/tests/server/mapSlots.spec.ts) cover stored variants. The builder offers internal saves and slots. There is no external editor map file exchange to test. |
| L01 | PASS | [Island](graphics/revision/r5isleE.jpg), [lake](graphics/revision/r5mainE.jpg) and day-long projection bounds tests show attached casts toward the unlit side. |
| L02 | PASS | [Perpendicular panes](graphics/revision/incidence.jpg) and movement across a divider switch the active side with incidence. The window has one sprite orientation. |
| L03 | PASS | [Passage open and shut](graphics/revision/openings.jpg), corner intersections, diffuse wash and reversed orientation. No hinged door state exists in this room. |
| L04 | PASS | Free lamp, table, directional mount, diffuse pane and [short support](graphics/revision/openings.jpg). Torches follow the server switch and ease their contribution. |
| L05 | PASS | Thirteen overlapping house sources, 25 cave sources, [carried light and item changes](graphics/revision/carried.jpg), culling, magic and [moving source costs](graphics/revision/masks.csv). |
| L06 | PASS | [Morning and night](graphics/revision/compare.jpg), [rotation](graphics/revision/rotation.jpg), mirrored and transparent layers, crown alignment and unmapped surface tests. |
| L07 | PASS | Liquid and ice at the lake and on the island, [camera zoom](graphics/revision/profilesE.jpg), mixed shore tests and moving reflections in the transition grid. |
| L08 | PASS | [Movement](graphics/revision/movement.jpg), cave walk, private house and island transitions and the 49-character camera. |
| L09 | PASS | Projected props omit their original blob. Character contact is attenuated. Compare the matching Classic and Enhanced morning frames in V33 and V49. |

### Changes and regression coverage

| Case | Result | Evidence |
| --- | --- | --- |
| E01 | PASS | Water placement, undo, mixed shore tests, fence removal and adjacent seasonal tiles. |
| E02 | PASS | [Moved aperture and changed partitions](graphics/revision/openings.jpg), [rotated fence](graphics/revision/rotation.jpg) and moving lamp tests. |
| E03 | PASS | [Pond across x = 32](graphics/revision/area5.jpg), [barrel across x = 128](graphics/revision/server-edits.jpg), rays and mask clipping across tile 8 and split crown projection. |
| E04 | PASS | Undo and redo of [area painting](graphics/revision/area5.jpg), 90 [timed history operations](graphics/revision/latency.csv) across three configurations and the bulk wall benchmark. |
| E05 | PASS | Pond thaw, 48 season transitions and continuous cycles. No deferred job exists that can overwrite a newer revision. |
| E06 | PASS | Map changes, zoom, repeated disables and loss during live rendering. Tests evict invisible masks and release failed programs. Upload races are inapplicable to the synchronous geometry path. |
| E07 | PASS | [Two builders](#paired-clients) in separate browser contexts on the same private map. The server also rejects stale and unauthorized edits in the building suite. |
| E08 | PASS | Local, boundary and bulk changes rebuilt 5, 9 and 13 masks. [Measured scope](#selective-visibility) |
| R01 | PASS | Keyboard movement, collision and swimming checks, lantern box, crystal, drop, animation, appearance, inventory and interaction suites. Baseline test failures remain listed separately. |
| R02 | PASS | Actual map save and load, paired permissions, map transition, server slot and building suites. |
| R03 | PASS | Zoom, resize, touch emulation, labels, chat focus, layer order and anchored placement on both clients. |
| R04 | PASS | Original client connected to the release server. Shared protocol tests passed. No new save fields, changed IDs or separate normal atlases. Untagged artwork retains the flat response. |
| R05 | PASS | [Build, tests and lint comparison](#build-and-regression-checks). The two full-project commands with pre-existing failures remain marked FAIL. |

### Performance and devices

| Case | Result | Evidence |
| --- | --- | --- |
| P01 | PASS | [Stationary and moving main](graphics/revision/performance.csv), including per-run CPU proxy and frame percentiles. |
| P02 | PASS | [House](graphics/revision/profilesE.jpg) with five panes and 13 overlapping lights at noon and night. |
| P03 | PASS | 49 rendered characters including 48 fixture entities. This stresses drawing and region transfer. It does not model 49 independent network connections. |
| P04 | PASS | [Cycles](graphics/revision/cycles.csv), [twilight](graphics/revision/horizon.csv) and zero time-driven static recalculations. |
| P05 | PASS | [First-frame measurements](graphics/revision/season-latency.csv), regional shore tests and [returning to maps](graphics/revision/maps.csv). |
| P06 | PASS | [Repeated edits](graphics/revision/latency.csv), [boundary and bulk mask costs](graphics/revision/masks.csv). No queued jobs. |
| P07 | PASS | [Three rounds through four maps](graphics/revision/maps.csv), [target lifetime](graphics/revision/lifetime.csv), resize, loss and recovery. |
| P08 | PASS | [Desktop sustained measurements](graphics/revision/sustained.csv). Physical mobile and battery testing are recorded separately below. |
| P09 | PASS | [Hidden and visible tab callbacks](graphics/revision/visibility.csv), focus and return checks. |
| P10 | PASS | Normal and zoomed-out main, including the caster limit, active lights, draw calls and [GPU queries](graphics/revision/gpu.csv). |
| Physical mobile | BLOCKED | No phone or tablet was connected. Intel GPU, software rendering, touch emulation and the small desktop window are proxies. |
| Battery | BLOCKED | This Windows desktop reported no battery. GPU board telemetry cannot establish battery drain or energy per session. |

### Release limitations

The original art limits the angles and detail of window frames. The beam follows the actual wall. A player-built enclosure outdoors has no roof metadata and remains exposed. Masks use hard pixel edges at solid boundaries. Under heavy overlap the renderer favors characters and nearby sources. More than the quality limit can leave a distant sprite illuminated without a surrounding field. Medium uses lighter multi-layer shadows when depth is unavailable. Integrated results cover one Intel part. Repeat on the target mobile devices before treating these settings as a mobile recommendation. Classic remains the default.

## Independent review history

| Gate | Result and correction |
| --- | --- |
| G1 | PASS. The independent design review required an unmodified baseline, explicit headroom in indoor lighting, no extra Classic allocations and checks for authoritative seasons. [Initial measurements and budgets](experimental-graphics.md) |
| G2 | REWORK then PASS. The first review identified repeated depth allocation after failure, one pixel of spill and excessive grazing travel. The fallback now persists until context recreation. The visual recheck found a raised lantern crossing a divider and a different projected slope on side panes. The corrected light stayed inside all 60 tested placements. Both axes now use the same sky vector. |
| G3 | REWORK then PASS. The first integration review found early palette uploads, carrier priority and repeated wall scans. The visual recheck required support-aware mount placement and correct Low counters. The independent follow-up on the cave verified the twofold carried fields, flight bounds, simultaneous magic, overlap clipping, short fence faces and dry winter previews. All 35 checks in that follow-up passed. |
| G4 | The [original acceptance](graphics-report.md#review-record-and-remaining-limits) covered the first candidate, including additional desktop load and background monitoring. The player's four captures reopened visual acceptance. PASS on `bootstrap-458713cae4.js`. A fresh independent reviewer recommended closing G4 with Classic as the default. See the checks below. |

The final reviewer independently ran TypeScript, 384 focused tests, link and whitespace checks, `git diff --check` and the visibility benchmark. They matched all 128 replay records and 48 directed transitions, compared the regression logs, inspected the recorded Edge screens against the concepts and traced the code paths for setup, recovery, time, terrain, shadows and carried lights. Their separate visibility calculation matched 151,627 sampled pixels excluding exact corner ties. They reproduced 0, 5, 9 and 13 mask rebuilds and measured 0.530 ms p95 for bulk changes and 2.786 ms p95 for 32 moving carriers. They found no release blocker and identified constrained hardware as the main remaining risk. The reviewer used the primary run’s build and Edge captures. Physical mobile and battery checks remain blocked.
