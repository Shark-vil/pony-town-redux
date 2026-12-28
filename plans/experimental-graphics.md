# Experimental graphics and shared environment

[Plan and status](README.md#next-work-in-order) · [Measurements and reviews](audits/experimental-graphics.md) · [Private map settings](tasks/M04-map-seasons.md)

Keep Classic as the default on every device. Both modes must show the same world time, weather-independent seasonal materials and player edits. Use the supplied graphics brief, including its acceptance matrix and corrected autumn composition. Keep the island and house geometry. Winter ice takes precedence over the concept boards.

## Visual correction after candidate review

The four player captures exposed gaps the first acceptance pass missed. Keep the original measurements for comparison. Compare the [playable views](audits/graphics/revision/compare.jpg) with `05-interior-four-times.png` and `01-spring-four-times.png` in the supplied brief’s local `references/concepts` directory. Leave the alternate layout out.

- [x] G2 recheck with flame-centered pools, legible nights, angled window light and a matching outdoor sample
- [x] Replace generic ground shapes with attached shadows and contacts, including props and furniture
- [x] Improve material response on foliage, thatch, wood, water, ice and characters
- [x] Check cool moonbeams at night, side windows, partitions and both horizons
- [x] Review four seasons and time checkpoints in Edge and compare both modes
- [x] G3 recheck of integration, fallback, costs, invalidation and visual quality
- [x] Double the effective radius of carried lights in both modes and verify walking through the cave, walls and item changes
- [x] Restore cave lantern reach and match winter building previews to indoor surfaces
- [x] G3 follow-up on the carried-light and preview changes
- [x] G4 recheck with new captures, regression results, guide and implementation report
  - [x] Dismiss the topmost menu or the graphics preview with Escape and verify rollback
  - [x] Confirm short fence handling, run release build, type check, lint and regression tests
  - [x] Record main, island, house and cave captures in both modes and retest every seasonal transition and the clock
  - [x] Test live settings, repeated preview and rollback, simulated WebGL failures and context recovery
  - [x] Exercise map edits, save and load, rotation, area painting, walking, swimming and map changes
  - [x] Check independent clients, touch, WebGL 1, chat, integrated graphics, software rendering and background resume
  - [x] Check live edits from two builders on a shared private map
  - [x] Fix the empty release notes and modal exception seen while checking player instructions. Retest Help and both release views.
  - [x] Match eight desktop workloads and time 30 edits on each renderer including the baseline
  - [x] Compare sustained idle and walking loads on original, Classic and Enhanced
  - [x] Repeat the 128 views after rebuilding the release dialog and compare with the measured captures
  - [x] Record the [release evidence and limitations](audits/graphics-revision.md) in the repository
  - [x] Obtain the independent G4 decision and close any findings

## Original candidate checklist

- [x] G1 discovery, baseline and independent design review
- [x] Shared clock, island freeze and thaw, boundary tests
- [x] G2 settings, fallback, outdoor and indoor prototype, independent review
- [x] G3 materials, lights, walls, edits, performance and independent review
- [x] Regression checks for first-frame winter palettes, wall invalidation and light priority
- [x] Matched exterior and interior captures, directed transitions and clock traces
- [x] Paired profiling, device checks and player interactions
- [x] Technical documentation and implementation report
- [x] G4 acceptance matrix, technical guide, report and independent review
- [x] P09 native hidden-tab suspension and resume in both modes
- [x] P08 sustained desktop telemetry and final evidence review

## G1 · Baseline and design

Build the unchanged branch. On a disposable loopback server measure the main map, a dense group of ponies, the default house and an editable private island. Record scene, camera, hardware, percentiles, draw calls and limitations. Repeat on the same fixtures for each mode. Have one independent reviewer assess compatibility, budgets and risk before broad changes.

### Current paths and proposed changes

1. [World.getState](../src/ts/server/world.ts) → [ClientActions.worldState, mapState and mapUpdate](../src/ts/client/clientActions.ts) → [PonyTownGame](../src/ts/client/game.ts) → [mapTime](../src/ts/common/timeUtils.ts) and [light curves](../src/ts/client/environmentClock.ts). Use one server sample with elapsed time and the existing rate and freeze fields. Apply map time last. Smooth corrections along the short arc for rendering only. Keep animation, input deadlines and server simulation independent of visual corrections. Preserve cave lighting and beta overrides. The current [admin command](../src/ts/server/commands.ts) repeatedly sets the hour for stopped time. Test that path separately from private Pause time.
2. [Private scenery](../src/ts/server/maps/islandMap.ts) already refreshes seasonal groups. [Main map](../src/ts/server/maps/mainMap.ts) converts some tiles on the server, with a non-freezing western strip. Preserve its gameplay rules. Audit the template reset on edits. Resolve private outdoor ice at [tile drawing](../src/ts/client/tileUtils.ts), using the existing ice atlas and matching shoreline indices. Verify mixed water and ice adjacency and previews. Keep height, collision, IDs and saves intact. Split the shared spring and summer palette only for relevant grass, foliage and water. Respect fixed build seasons, indoor exposure and custom colors.
3. [Graphics tab](../src/ts/components/shared/settings-modal/settings-modal.pug) → [browser settings](../src/ts/components/services/settingsService.ts) → game draw. Add one experimental checkbox beside Brighter darkness with a cost warning. Unset means Classic. Keep Low, Medium and High independent. Show a fallback reason on Low or failed framebuffer or shader setup. Verify Cancel, Escape, Reset, OK, reload and context restoration. Allocate lazily and release on disable, disconnect or context loss. Suppress repeated retries on the same failed context.
4. [drawMap](../src/ts/client/draw.ts) draws tiles then sorted entities. Low draws directly. Medium and High use color and light buffers and [merge](../src/ts/graphics/shaders/merge.glsl) before UI. Prefer pixel-aligned shadow proxies between terrain and entities and oriented light contributions in the existing light pass. Compare with a separate mask only if occlusion or measured cost requires it. Keep the Classic shader and batches independent. Check the placement preview drawn inside the color pass separately.

## G2 · Playable slice

The existing normalized light target clears to white at noon. Additive sunlight there would be invisible. Test an Enhanced-only interior ambient reduction before local contributions, including Brighter darkness, and a terrain-only projection between tiles and entities. Replace any redundant glow so closed rooms stay dark. Measure both approaches at Medium and High.

Land clock tests first. Add private winter water and verify reversion. Wire the opt-in control to a visible outdoor caster and a real house window. Use world coordinates with positive Y down and 32 × 24 art pixels per tile. Fade bounded sun and moon shadows at the horizon. Match the existing sprite contact shadow or suppress its redundant component in Enhanced. The [house](../src/ts/server/maps/houseMap.ts) places five copies of one north-wall window. Derive facing from supported wall placement or explicit metadata. Test a perpendicular wall in an editable fixture and clip rays at walls and doors. Capture both modes, profile and review before expanding.

## G3 · Coverage and cost

Extend to all exposed materials, height or normal metadata with flat fallback, mirrored and animated sprites, water, ice, contact shading and local point, cone and diffuse light. Bound visible emitters by projected influence. Keep player colors, labels and tools readable.

Compare dynamic evaluation against cached static obstruction masks on the existing [8 × 8 regions](../src/ts/common/region.ts). Never cache final light by time. Use [world map edits](../src/ts/client/worldMap.ts), region subscription and entity add, move and removal to invalidate old and new footprints plus affected neighbors. Track map generation and geometry or material revision. Coalesce dirty work, prioritize visible regions, discard stale results and use live geometry while pending. Evict offscreen data first. Instrument counts, bytes, latency and uploads only in diagnostics. Review measured benefit, fallback, device coverage and initial captures.

## G4 · Release checks

Run the supplied 64 exterior cases and 48 directed seasonal changes, plus summer and winter interiors at four times in both modes. Retain matched before and after frames. Exercise full cycles, corrections, two clients, building, reload, boundaries, bulk edits, context loss, fallback, keyboard, mouse, touch, zoom and background resume. Report S01–S05, T01–T05, M01–M06, L01–L09, E01–E08, R01–R05 and P01–P10 separately. Mark missing hardware and tests explicitly.

Run focused specs, TypeScript, the compiled suite, lint, production build and diff checks. Link technical documentation, player instructions and the implementation report with measurements and remaining risks. At each gate record PASS, REWORK or BLOCKED, resolve blocking findings and repeat affected checks before moving on.

The [first candidate](audits/graphics-report.md) passed its original G4. The player captures reopened visual acceptance. The 27 December 2026 [final review](audits/graphics-revision.md#independent-review-history) passed after the corrections, including moonlight and the doubled carried-light radius. All desktop cases are complete. Physical mobile and battery measurements remain [blocked by unavailable hardware](audits/graphics-revision.md#performance-and-devices).
