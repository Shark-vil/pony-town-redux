# Build a removable Pony Town base

[Work order and status](README.md#next-work-in-order) · [Operator guide](../README.md#configuration) · [Author guide](../docs/README.md) · [Verification rules](../AGENTS.md#verification)

The target is a clean checkout in which two authenticated players can spawn, walk, see each other and reconnect with all optional feature sources absent. An author can then install a replacement feature, restore the original and reopen the same data. The steps below describe proposed changes. Profile names are working names until M02 documents the build input.

## What stays in the repository

Use `c72e5f2d` (package 1.3.0) as the Town compatibility baseline, including earlier features and saves. Use `83d27dc5` (branch `dev-2.0.0-rc.1`) for later behavior and assets. At `b68a0214` the previous plan tree moved to [archived](archived/README.md). The game sources match the release candidate. Continue from dev and keep later fixes.

| Area | Decision | Evidence to preserve |
| --- | --- | --- |
| Town through 1.3.0 | Keep the complete experience in the default build. Extract each feature behind a selectable boundary. | [Player history](../CHANGELOG.md), accounts, moderation, chat, groups, character editing, houses, islands, building, navigation, settings, sound and older saves |
| Rendering and lighting | Leave the current renderer, Classic and Enhanced lighting implementations and defaults untouched. | [Graphics reference](archived/graphics-guide.md), day and night, shadows, windows, carried lights and saved preferences |
| Expedition and Zombie Survival | Keep both as working optional templates, including their guides, assets and tests. | [Expedition](../src/ts/modes/expedition/README.md), [Survival](../src/ts/modes/survival/README.md), existing server IDs and reset rules |
| SDK, mode channels and shared gameplay | Keep working TypeScript APIs. Extract reusable capabilities when a real caller needs them. | [SDK exports](../src/ts/server/sdk.ts), typed messages, interactions, rewards, combat, weapons and Town admin preview |
| Map editor | Keep as an optional authoring tool. Preserve grants, drafts, playtest, publication, restore and rollback. | [Map workflow](../docs/README.md#edit-a-map) and saved layouts |
| Blueprint | Keep Use v1 and Logic editing in the full build. Separate execution from editing in M05. After M09, [simplify map authoring](blueprint.md) using the existing runtime. | [Saved bindings](../docs/README.md#bind-use-to-one-object), [Survival practice graph](../src/ts/modes/survival/server/practiceBlueprint.ts) and shared rewards |
| Studio, asset packs and rule reload | Keep existing workflows as optional tools with their current access rules. | [Studio](../docs/guide/studio.md), [asset selection](../README.md#select-an-asset-pack) and [development reload](../README.md#try-an-expedition-rule) |
| Build and maintenance | Keep the current launchers, packaging, generated metadata, API guides, compatibility tests and architecture checks. | [Build instructions](../README.md#prerequisites) and [developer history](../DEVCHANGELOG.md) |

**Remove from the host as each owner moves.** Eliminate direct imports of optional implementations, unconditional startup work, orphaned controls, inactive network traffic and hard-coded example listings. Retire a transitional adapter only after its last caller and old-record tests pass. Preserve reserved IDs, readers and user data. Physical deletion tests run in disposable checkouts.

**Archive and defer.** Leave the old task queue, audits and implementation prompts in the archive. Defer feature parity with upstream, full SDK coverage by graph nodes, expanded editor history and the visual UI builder. Keep all shipped feature sources available in the full checkout. Revisit an archived proposal only for a demonstrated author or compatibility need.

**Scope.** Work incrementally in the current TypeScript, Angular, MongoDB and build stack. Use reviewed local sources and static composition. Universal ECS, renderer replacement, a new language, marketplace, package manager, arbitrary plugin loading, script sandbox, framework or database migration and a rewrite are outside this plan.

## Build and runtime boundaries

| Selection | Expected result |
| --- | --- |
| Full | Preserve existing configuration behavior. An omitted mode selects Town. The configured example servers remain available through Play. |
| Town only | Keep the social world and its 1.3.0 features with both sample packages absent. |
| Minimal | Keep session and version checks, input, pony appearance and movement, camera, rendering, regions, collision, replication, cleanup and a bounded empty world. Omit authored maps, social features, media playback, standard lobby and editing tools. |
| Replacement test | Use the same host revision and a local alternative minimap. Change only the selected sources and build configuration. |

Build selection controls which implementations ship. Server configuration selects installed modes and enabled capabilities per world. Client preferences control presentation. A hidden button proves only the last of these. Rebuild and restart for a source change. Keep one coordinated client and server build for all configured worlds.

## M00 Record the baseline

1. Record the current revision, flags, build inputs and available fixtures. Compare `git diff --name-status c72e5f2d HEAD -- src assets-source tools docs` with both changelogs. List every existing feature, its owning files and a check in the full build. Include features predating 1.3.0. Mark unknown coverage explicitly.
2. Trace each extraction from Angular registration, template, shortcuts and touch controls to client state, packets, server permissions, world hooks, storage, assets, generators, docs and tests. Mark required and optional dependencies, mutable state, startup and cleanup owners. Start with [World](../src/ts/server/world.ts), [PonyTownGame](../src/ts/client/game.ts) and [the app template](../src/ts/components/app/app.pug).
3. Capture stable entity keys, socket order, save versions and representative map and character records. Use disposable copies of older characters, furnished slots, friends, settings and RC editor publications. Back up matching settings and builds separately. Keep private records outside Git.
4. Run the full build and two-client baseline. Record startup, join, reconnect, map travel, season change, editing and both templates. Capture lighting at fixed time, location, zoom and settings for later comparison.

**Pass when** the inventory maps every planned removal to its consumers, a baseline check and a recovery path. Record existing failures separately and demonstrate restoration of the disposable data.

## M01 Spawn two ponies

1. Add a minimal local mode through [ServerMode.install](../src/ts/modes/server.ts). Follow [createExpedition](../src/ts/modes/expedition/server/index.ts) only for the map and spawn setup. Give it a separate server ID.
2. Use [createServerMap](../src/ts/server/serverMap.ts) with a uniform walkable surface and safe spawn. Keep the first map for `World.getMainMap`, region subscription, collision and fallback placement. Load zero authored map files, scenery or gameplay controllers.
3. Enter through the existing authenticated Play path. Suppress optional world activity and HUD for this mode. Record dependencies still linked or initialized for later extraction. Keep the standard entry until M08.

**Pass when** two ordinary accounts see only ponies on an empty surface after joining. Verify keyboard, pointer and touch movement, region crossings, boundaries, disconnect, reconnect and cleanup. Rejoin Town and compare the original position and character. This milestone demonstrates behavior. M08 proves source removal.

## M02 Select features at build time

1. Start with the minimap and its replacement. Declare stable IDs, entry points by platform, required dependencies and owned assets in the existing build. Use a single selection for [server](../src/ts/modes/server.ts), [shared](../src/ts/modes/shared.ts) and [client](../src/ts/modes/client.ts) registrations. Generate literal imports in deterministic order where required. Preserve the default full build.
2. Reject missing requirements, duplicate providers, cycles and unavailable configured modes before replacing the previous build. Report the dependency path and corrective selection. Treat optional services as absent when disabled. Keep server authority over capabilities, including stale requests.
3. Limit extension points to actual callers. Register startup and disposal per world, map or connection. Keep UI contributions and owned listeners together. Extend [architecture checks](../tools/check-architecture.cjs) to reject core imports of feature implementations and undeclared dependencies in source and emitted code.
4. Keep numeric slots reserved across selections. Include the resolved selection in compatibility checks. Apply the same selection to sprite generation, TypeScript inputs, Angular, fixtures, documentation listings, release ZIP and Docker. Build cleanly after changing profiles to detect stale generated files.

**Pass when** the full build retains its public entry points, invalid inputs fail with actionable diagnostics and a failing build leaves the previous installation usable. Add negative import fixtures and check incompatible client rejection before joining.

## M03 Replace the minimap

1. Move ownership of [createMinimap](../src/ts/server/serverMap.ts), the main-map cache, invalidation, join and season sends out of mandatory World behavior. Keep shared scenery metadata needed by other tools. Reserve the [mapTest callback](../src/ts/common/clientContracts.ts).
2. Follow [ClientActions.mapTest](../src/ts/client/clientActions.ts) through travel cleanup, stored preferences, [MinimapBox](../src/ts/components/shared/minimap-box/minimap-box.ts), Angular declarations, HUD offsets, Help and the test modal. Limit controls and frame subscriptions to the installed provider.
3. Run full → absent → local replacement → full. Remove the original source and exclusive assets in a clean checkout. Use a small test provider that visibly distinguishes itself and consumes the same supported input. Document the author steps and inspect the host diff.

**Pass when** absence produces zero map buffers, minimap work, UI gaps or captured N/M keys. The alternative works without engine edits. Restoration recovers settings and correct terrain after edits, travel and season changes. Check hidden players, Escape, text focus, touch and disconnect with [client](../src/ts/tests/client/minimap.spec.ts) and [server](../src/ts/tests/server/world.spec.ts) regressions. Review the number and purpose of added hooks before proceeding.

## M04 Isolate the examples

1. Replace static example imports and re-exports in the three registries. Move the trader, sample rewards, city art, practice graph and demo-only audio to their owners. Trace weapon use in [Town](../src/ts/server/maps/town.ts) before separating shared combat, equipment and invisible walls. Keep shared content with its actual consumers.
2. Remove unconditional example paths from [the documentation build](../docs/build.mjs), TypeDoc inputs, asset lists and test setup. Keep the full guide reproducible. Report any unsupported SDK use in the examples and extract only the interfaces needed to remove host edits.
3. Build Town with neither example, each alone and both. Remove absent packages physically. Verify server selection, old IDs, object catalog slots, login, launches and asset loading in each case.

**Pass when** each template can be added back using its files and documented selection alone. Two players gather and share wood in Expedition. In Survival, run the practice interactions, buy supplies, defend, revive and return to the lobby. Verify a second party receives its own arena. Check removal leaves no stray input, audio, editor examples or menu entries.

## M05 Separate editing from play

1. Trace [editor permissions and layout mutations](../src/ts/server/mapEditor.ts), [stored revisions](../src/ts/server/editorRecords.ts), [runtime logic](../src/ts/server/logic.ts) and [SDK exports](../src/ts/server/sdk.ts). Separate published layout loading and registered interactions from draft editing and preview.
2. Extract Studio, the map editor and visual Blueprint controls separately. Keep Studio behind the current tools entry. Preserve admin, owner and per-instance Edit, Bind and Publish checks in [Map editor](../README.md#map-editor). Block editor requests server-side when excluded.
3. Test three selections in order. Run full authoring, then map editing without visual graph controls, then play with published content only. Preserve bindings during unrelated edits. Refuse edits that would discard unsupported data. Require runtime logic for consumers such as [the practice stands](../src/ts/modes/survival/server/practice.ts). Exclude it in Minimal.

**Pass when** old direct actions, Use v1 and Logic publications survive restart and tool removal. Two players racing for the final reward get a single winner. Restore the tools, reopen the original graphs, publish and roll back. Verify a missing required operation protects both saved revisions and reports the missing key.

## M06 Extract player features

Apply M03's removal and restoration cycle to **one row at a time**. Prove replacement through the documented entry point with a small local fixture. Record each result under M06 before moving to the next row.

| Order | Move together | Check with the provider absent and restored |
| --- | --- | --- |
| 1. Audio | Playback, user preferences, ambient and UI sounds, music, footsteps and optional asset inputs | Silent clients fetch no audio. Movement, building and combat still work. Restore surface sounds, volume, distance, room effects and audience privacy. |
| 2. Emotes | Picker, shortcuts, action dispatch and optional expression updates | Basic pony animation, saved appearance and movement survive. Preserve encoded fields and validate stale actions. Restore expressions for both viewers. |
| 3. Chat | Composer, bubbles, whispers, autocomplete and delivery | Route essential system feedback independently first. Preserve moderation, rate limits and visibility in a replacement. Test [queued updates](../src/ts/common/clientContracts.ts), keyboard focus and private recipients. |
| 4. Friends | Requests, roster, presence and related menus | Keep blocking, hiding and access checks effective. Preserve stored links. Ensure audio and party visibility never broaden when friend information is unavailable. |
| 5. Parties | Invitations, membership, leadership, group UI and grants | Recheck pending invitations and revoke live grants on departure. Keep personal saves separate. Declare a requirement for modes that depend on groups and reject invalid selections before launch. |

**Pass when** each row works independently with its specified dependencies, all five can be excluded together in the empty world, and restoring the full profile recovers settings and relationships. Compare each change with [server requests](../src/ts/common/serverContracts.ts) and [client callbacks](../src/ts/common/clientContracts.ts).

## M07 Extract private maps and Town

1. Move house and island creation, travel, save slots and access rules out of [World](../src/ts/server/world.ts). Trace the `privateMaps` capability, test destinations and delayed invites. Separate interactive construction from loading existing furniture and collision data.
2. Test houses and islands separately, then together with building disabled. Reject disabled travel and write paths on the server. Handle an unavailable saved destination with a safe temporary spawn while preserving its original record.
3. Move the [Town installer](../src/ts/server/maps/town.ts), main map, cave, development maps, seasonal world hooks and mode-specific controllers behind selection. Preserve omitted-mode behavior in full builds. Require an explicit installed mode in a build without Town. Keep the lighting implementation untouched.

**Pass when** old furnished maps reload after reinstallation, a second player cannot retain revoked access and earlier [slot tests](../src/ts/tests/server/mapSlots.spec.ts) pass. Build an empty world without Town sources or authored maps. Restore Town and compare seasonal terrain, lighting and saved locations.

## M08 Remove the standard lobby

1. Separate login and session validation from server selection, character editing and the default landing screen. Provide an explicit direct-entry selection for one installed world and an authorized existing character or a disposable default pony for a new account. Keep account ownership, bans, version checks and reconnect handling on the server.
2. Remove the standard lobby and character editor independently. Give ambiguous character choices, rejected joins and expired sessions a recoverable path. Preserve the normal Play flow in Full. Keep the Survival party lobby owned by Survival.
3. Rebuild Minimal from a fresh source selection containing only the required host, pony assets and empty-world implementation. Inspect emitted imports, packaged files, browser requests, active listeners and tick work. Remove remaining hidden dependencies found in M01.

**Pass when** two fresh sessions enter without the standard lobby, see movement and reconnect after a forced drop. Verify saved characters remain intact. Reject unauthorized character selection and mismatched clients. Restore Play, the editor and all optional modules using configuration and source selection alone.

## M09 Serve documentation over MCP

1. Use the [documentation generator](../docs/build.mjs), [SDK catalogue](../docs/guide/catalog.data.js), public TypeDoc entries and resolved build selection to produce a local index. Include revision, module ID, dependencies, execution side, signature, source location and a runnable example where available.
2. Expose read-only search, symbol lookup, example lookup, module listing and module details through a local stdio MCP server. Scope results to published documentation and selected modules. Keep private configuration, credentials, logs, database access and command execution outside the server.
3. Document starting the server from a checkout and connecting an MCP client. Return a clear diagnostic for missing or stale indexes. Rebuild and test the index for Full and Minimal.

**Pass when** a connected client discovers the tools, finds a minimap replacement example and identifies its platform and dependencies in Full. Verify an absent module, unknown symbol, stale revision and an attempted path outside the index. Game startup must work with MCP disconnected.

## M10 Verify the release

Include the [Blueprint event and removal checks](blueprint.md#bp03-run-a-small-event) in the final matrix. Repeat the author walkthrough from the published guide with a fresh account and explicit map grants.

1. Automate Full, Town only, Minimal and replacement builds in CI. Add the affected module's absence test to its change. Run the four example combinations when registry or catalogue code changes. Verify release ZIP and Docker from clean inputs.
2. Rehearse Full → reduced → Full with disposable data. Include an interrupted upgrade, missing module and mismatched client. Restore the last compatible build, selection, configuration, database and editor revisions together. Confirm the original records and IDs remain readable.
3. Follow the operator and author guides from a fresh checkout. Install a replacement without modifying host code, remove it and restore the original. Record build commands, observed results, source diff and remaining limitations in the [index](README.md).

**Pass when** the minimal two-player test, complete Town baseline, both templates, authoring workflows and MCP queries pass from documented entry points. Compare startup and multiplayer measurements with M00 under the same load. Investigate regressions before closing the plan.

## Checks for every extraction

- Use isolated checkouts and disposable accounts. Capture the revision, profile, generated inputs and data backup. Exercise enabled, disabled per world where supported, excluded from build, physically absent, replaced and restored states. Inspect output and traffic for leftovers.
- Preserve socket order, enum values, packet layouts, asset keys, operation versions and server IDs. Follow [protocol fixtures](../src/ts/tests/server/protocolCompatibility.spec.ts), [visibility tests](../src/ts/tests/common/encoders/updateEncoder.spec.ts), [catalogue tests](../src/ts/tests/server/entityCatalog.spec.ts) and [view tests](../src/ts/tests/client/entityViews.spec.ts). Reject unsupported writes without overwriting data.
- From the repository root, follow [setup](../README.md#prerequisites). Use `npm run build-sprites` for clean or changed asset inputs and `npm run build` for regular builds. Run `npm run check-architecture`, `node node_modules/typescript/bin/tsc --noEmit`, then `npm run check-architecture -- --compiled` and `npm test` after a full build. Run `node --test tools/*.test.cjs` for tooling and [build the guides](../docs/README.md#build-the-documentation) for affected selections.
- Use Browser MCP through Play or the documented direct entry. Check two clients, roles, keyboard, pointer, touch, focus, console, visibility, reconnect, restarts and disposal. Record device or runtime gaps. Compare affected controls and fixed lighting scenes against M00.
- Review the diff, update the affected guide and run `git diff --check`. Keep the prior build and data recoverable until the restored selection passes.
