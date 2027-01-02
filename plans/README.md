# Pony Town Redux development plan

The review at commit `3ede9b3` (2026-12-27) identified 39 feature gaps. The [live comparison](audits/A07-browser-comparison.md) added M06 and M07. The [social and party reference review](audits/A13-social-references.md) added S01–S05 and P04–P06. **23 features and 3 original investigations remain open.** The [original base](../README.md#publish-a-release) was v0.55.2. The supplied `pony.town.changelog` ends at v0.131.1. Its 302 later releases include fixes, events and art updates. This backlog covers selected features.

The [December 28 verification report](audits/priority-work-report.html) records A01, A05, PERF01, PERF02 and C02. See the [social features report](audits/social-implementation.md) for S01–S05 and P04–P06.

The [Redux framework specification](framework.md) tracks a separate platform roadmap. Read the illustrated editions in [English](framework.en.html) or [Russian](framework.ru.html). Open either HTML file locally for the diagrams and interactive example.

## Next work in order

Start the [mode authoring roadmap](framework/README.md) with the Town-only build and the SDK inventory. Use the [framework checkpoint](framework-checkpoint.md) for the earlier verification and review.

The [two-player exercise](../docs/guide/index.md#two-players-and-one-reward) connects the [mode walkthrough](framework-log.md#fw02b3-author-walkthrough), [network comparison](framework-log.md#preserve-callback-order-and-character-lifetimes), [sprite and trader exercise](../docs/guide/studio.md), [locked chest](../docs/guide/blueprint.md) and [recovery cases](framework-log.md#publication-and-pending-actions) in the same game checkout. See the [framework cards](#redux-framework) for acceptance evidence.

1. **FW09–FW11 · Make both examples removable and reproducible.** Follow the [implementation order](framework/README.md#implementation-order) and prove each example can be restored using public interfaces.
2. **FW12–FW15 · Extend authoring and verification.** Track [the individual cards](#mode-authoring-and-verification) separately from the original framework milestones.

Existing work can continue alongside the new cards.

1. **FW03B · Collect independent assets.** Obtain the [missing replacements and permissions](audits/fw03b-assets.md#source-groups-and-credits). Repeat the [clean distribution and upgrade checks](audits/fw03b-assets.md#authoring-builds-on-30-december) with a complete pack. Existing artwork is available for local authoring trials.
2. **FW05 · Finish the [Studio comparison](audits/fw053-reference.md#studio-results).** Check physical touch and the remaining artwork and lighting cases. Keep the [existing editor and grants](framework.md#fw05-redux-studio). New catalog entries still need source review and a build.
3. **Map and Blueprint authoring.** Check [the supported families](../docs/guide/editor.md#remove-base-scenery) before extending a map. Add a dedicated adapter for each remaining owner. Keep [SDK and node coverage](../docs/guide/sdk-and-blueprint.md#what-has-a-counterpart), the generated reference and acceptance tests in step. Verify the [workspace](framework-log.md#one-window-for-map-and-blueprint) on a physical touch device.

For the existing game's chat backlog, follow the [verified whisper conversations](tasks/C02-whisper-tabs.md#local-verification) and [unread tab title](tasks/C01-unread-title.md) with [C03](tasks/C03-chat-channels.md).

For a public password-auth rollout, verify the [sign-in and cookie changes](password-sign-in-and-cookies.md) with the actual deployment configuration before release. Check the selected CAPTCHA provider if enabled, proxy handling and any configured OAuth flow.

### Dependency migration

The [final report](audits/dependency-migration.md#final-review) compares the verified dependency graph with the [Node 24 baseline](audits/build-dependencies.md) and records the remaining deployment checks. See the [review of `9fba467`](audits/9fba467-review.md) for the initial Docker and release ZIP fixes.

- [x] **P1** [DEP00 · Reproduce the build and make the first compatible upgrades](audits/build-dependencies.md#verification)
- [x] **P1** [DEP01 · Update HTTP middleware and verify authentication](dependency-migration.md#dep01-http-and-authentication) · [Verification](audits/dependency-migration.md#dep01)
- [x] **P1** [DEP02 · Update Mongoose, MongoDB driver and session store](dependency-migration.md#dep02-mongo-and-sessions) · [Verification](audits/dependency-migration.md#dep02)
- [x] **P1** [DEP03 · Retire request and request-promise](dependency-migration.md#dep03-internal-http) · [Verification](audits/dependency-migration.md#dep03)
- [x] **P1** [DEP04 · Migrate Angular, TypeScript and webpack](dependency-migration.md#dep04-angular-build-stack) · [Verification](audits/dependency-migration.md#dep04) · [Decisions](audits/dependency-exceptions.md#dep04)
- [x] **P2** [DEP05 · Migrate Sass, Bootstrap and PostCSS](dependency-migration.md#dep05-stylesheets) · [Verification](audits/dependency-migration.md#dep05)
- [x] **P2** [DEP06 · Update Workbox and browser metadata](dependency-migration.md#dep06-browser-delivery) · [Verification](audits/dependency-migration.md#dep06) · [Decisions](audits/dependency-exceptions.md#dep06)
- [x] **P2** [DEP07 · Update test and coverage tooling](dependency-migration.md#dep07-tests-and-coverage) · [Verification](audits/dependency-migration.md#dep07) · [Decisions](audits/dependency-exceptions.md#dep07)
- [x] **P3** [DEP08 · Review remaining install deprecations](dependency-migration.md#dep08-install-deprecations) · [Decisions](audits/dependency-exceptions.md#dep08) · [Verification](audits/dependency-migration.md#dep08)
	- [x] DEP08a · Runtime, peer resolution and WebSocket compatibility · [Verification](audits/dependency-migration.md#dep08a)
	- [x] DEP08b · Authentication strategies · [Verification](audits/dependency-migration.md#dep08b)
	- [x] DEP08c · Build tools, sprite extraction and image optimizers · [Verification](audits/dependency-migration.md#dep08c)
	- [x] DEP08d · Remaining advisories and clean installation checks · [Verification](audits/dependency-migration.md#dep08d)

### Sound effects

- [x] **P1** [SFX02–SFX09 · Hoofsteps and player sound settings](hoofsteps.md) · [Implementation report](hoofsteps.md#implementation-report)

### Local tools and island

Local work is tracked separately from the upstream feature count. See the [debug and island plan](local-debug-and-island.md) for D01–D04 and A10–A11.

- [x] **P1** [D01 · Verify local ownership and map the existing permissions](local-debug-and-island.md#d01-local-ownership) · [Role setup](../README.md#addingremoving-roles) · [Registration](../src/ts/server/accountUtils.ts) · Owner used /map and admin. Second account received HTTP 403.
- [x] **P1** [D02 · Add fast navigation and a server-enforced player view](local-debug-and-island.md#d02-actions-and-player-view) · [Server actions](../src/ts/server/localDebug.ts) · [Tests](../src/ts/tests/server/localDebug.spec.ts)
- [x] **P1** [D03 · Expose the same actions in the game and JavaScript console](local-debug-and-island.md#d03-controls-and-console) · [Settings panel](../src/ts/components/shared/settings-box/settings-box.pug) · [Console](../src/ts/client/ownerTools.ts)
- [x] **P1** [D04 · Test both modes and publish the operator and automation guide](local-debug-and-island.md#d04-verification-and-handoff) · [Guide](local-tools-guide.md) · [Verification and timeout observation](audits/D04-local-verification.md)
- [ ] **P2** [A10 · Walk the complete island menu tree after D04](local-debug-and-island.md#a10-island-interaction-audit) · **In progress** · Prioritize unresolved local risks around saves, guest access and touch. · [Interaction matrix](audits/A10-island-interactions.md) · [Builder verification](audits/island-builder-verification.md) · [Independent review](audits/island-independent-review.md)
- [ ] **P3** [A11 · Reconcile the full item inventory and prioritize gaps](local-debug-and-island.md#a11-inventory-and-gap-map) · **In progress** · Finish the catalog comparison when planning the next building content batch. · [Gap map](audits/A11-island-gaps.md) · [PT inventory](audits/A11-island-items.csv) · [Original local inventory](audits/A11-local-items.csv) · [Current coverage](audits/island-builder-verification.md)

- [x] **P1** [Experimental graphics and shared environment](experimental-graphics.md) · **G4 passed 2026-12-27** · [Measurements and review decisions](audits/experimental-graphics.md) · [Graphics guide](graphics-guide.md) · [Acceptance report](audits/graphics-revision.md)
- [ ] **P1** [Password sign-in protection and cookie preferences](password-sign-in-and-cookies.md) · **In progress** · Applies to public password-auth rollout. Deployment verification pending.

### Client and server architecture

ARCH01–ARCH03 separated browser and server code through `src/ts/common/`. The site and server still use one coordinated build. See the [dependency counts](audits/client-server-refactor-report.md#before-and-after) and [verification rules](client-server.md#verification-for-implementation-changes). Schedule ARCH04 separately. Use measured hotspots to rank PERF03 and PERF04. Keep DB01 separate until a persistence requirement or measured bottleneck justifies the migration.

- [x] **P1** [PERF01 · Profile the game loop and network delivery](client-server.md#perf01-profile-the-game-loop) · [Measured baseline](audits/PERF01-PERF02-baseline.md)
- [x] **P1** [PERF02 · Build reproducible multiplayer workloads](client-server.md#perf02-reproduce-multiplayer-load) · [Commands](client-server.md#run-the-local-baseline) · [Scenario results](audits/PERF01-PERF02-baseline.md#live-sockets)
- [x] **P2** [ARCH01 · Define and enforce client, server and shared imports](client-server.md#arch01-enforce-module-boundaries) · [Implementation report](audits/client-server-refactor-report.md#arch01)
- [x] **P2** [ARCH02.1 · Share text and character rules](client-server.md#arch02-isolate-shared-rules-and-game-data) · [Comparison results](audits/client-server-refactor-report.md#arch021)
- [x] **P2** [ARCH02.2 · Separate movement, collision and map queries from drawing](client-server.md#arch02-isolate-shared-rules-and-game-data) · [Terrain and multiplayer checks](audits/client-server-refactor-report.md#arch022)
- [x] **P2** [ARCH02.3a · Stop loading browser callbacks at server startup](client-server.md#arch03-preserve-the-network-contract) · [Packet replay](audits/client-server-refactor-report.md#arch023a)
- [x] **P2** [ARCH02.3b · Generate terrain heights and character metadata](client-server.md#arch02-isolate-shared-rules-and-game-data) · [Save and terrain replay](audits/client-server-refactor-report.md#arch023b)
- [x] **P2** [ARCH02.3 · Separate entity construction and verify the game without graphics](client-server.md#arch02-isolate-shared-rules-and-game-data) · [Catalog and renderer checks](audits/client-server-refactor-report.md#arch023)
- [x] **P2** [ARCH03.1 · Separate socket contracts, handlers and codecs](client-server.md#arch03-preserve-the-network-contract) · [Recipient and packet checks](audits/client-server-refactor-report.md#arch031)
- [x] **P2** [ARCH03.2 · Verify protocol, save and gameplay compatibility](client-server.md#arch03-preserve-the-network-contract) · [Version and persistence checks](audits/client-server-refactor-report.md#arch032)
- [x] **P2** [Closure.1 · Separate browser state, drawing and input from shared declarations](client-server.md#implementation-checkpoints) · [Ownership and rendering checks](audits/client-server-refactor-report.md#closure1)
- [x] **P2** [Closure.2 · Enforce source, platform and compiled boundaries without exceptions](client-server.md#arch01-enforce-module-boundaries) · [CI and runtime checks](audits/client-server-refactor-report.md#closure2)
- [x] **P2** [Closure.3 · Separate admin and presentation responsibilities](client-server.md#implementation-checkpoints) · [Account, release and color checks](audits/client-server-refactor-report.md#closure3)
- [x] **P2** [Closure.4 · Keep local map and character state out of common data](client-server.md#implementation-checkpoints) · [Winter terrain, triggers and character checks](audits/client-server-refactor-report.md#closure4)
- [x] **P2** [Close the architecture refactor and repeat the baseline](client-server.md#implementation-checkpoints) · [Final report](audits/client-server-refactor-report.md#closure) · [Paired measurements](audits/client-server-refactor-report.md#paired-load-comparison)
- [ ] **P2** [ARCH04 · Build and deploy compatible artifacts independently](client-server.md#arch04-build-and-deploy-independently)
- [ ] **P2** [PERF03 · Optimize region subscriptions and network updates](client-server.md#perf03-optimize-region-updates)
- [ ] **P2** [PERF04 · Reduce allocations and verify memory recovery](client-server.md#perf04-reduce-memory-pressure)
- [ ] **P3** [DB01 · Migrate persistence from MongoDB to PostgreSQL](postgresql-migration.md) · [Current models](../src/ts/server/db.ts) · [Character saves](audits/A01-character-saves.md) · [House saves](audits/A02-house-saves.md)

### Redux framework

Keep the social game as the default. [Expedition](framework.md#expedition) and [Zombie Survival](zombie-survival-prompt.md) are opt-in examples. The [architecture](framework.md#architecture) supports both SDK recipes and direct engine changes in a fork. [Asset selection](framework.md#asset-packs) applies to the whole build. Town maps stay behind [their default entry](../src/ts/server/maps/town.ts). Full town extraction remains future work. Framework cards do not count toward the upstream gaps. Card IDs stay stable when priorities change.

[FW02B implementation and verification instructions](https://github.com/Shark-vil/pony-town-redux/blob/7ac5e9a0adcf8c39bdb1032aed9cff1d85e4e81d/plans/framework-mode-isolation-prompt.md)

[Remaining framework implementation and verification instructions](framework-completion-prompt.md) · [Final integration checks](framework-log.md#final-integration)

- [x] **P1** [FW01 · Document the engine and expose the first SDK operations](framework.md#fw01-engine-and-sdk) · [Sign and source checks](framework-log.md#enter-expedition) · [Independent first run](framework-log.md#first-sign-walkthrough)
- [x] **P1** [FW02 · Opt into Expedition on a separate game server](framework.md#fw02-modes-and-lifecycle) · [Session fixes](framework-log.md#travel-and-reconnect) · [Travel, restart and saves in Chrome](framework-log.md#town-and-expedition)
- [x] **P1** [FW04 · Compose gathering, inventory and a shared chest](framework.md#fw04-gameplay-modules) · [Two sessions, transfers and teardown](framework-log.md#gather-and-share)
- [x] **P1** [FW03A · Select assets at build time and validate a small replacement](framework.md#fw03a-pack-selection) · [Orchard builds, two clients and revert](framework-log.md#select-an-asset-pack)
- [x] **P1** [FW03 · Add new object types without changing existing IDs](framework.md#fw03-content-and-compatibility) · [Branch pine and catalog](framework-log.md#branch-pine) · [Two browsers, guide edits and save recovery](framework-log.md#guide-edits-and-recovery)
- [x] **P1** [FW02B · Isolate modes by folder](framework.md#fw02b-mode-isolation) · [Comparison baseline](framework-log.md#baseline-checks)
	- [x] [FW02B.1 · Select a mode and run its server rules](framework.md#fw02b1-server-and-lifecycle) · [Two servers and the town upgrade](framework-log.md#fw02b1-server-selection)
	- [x] [FW02B.2 · Move shared content and client views without changing IDs](framework.md#fw02b2-content-and-views) · [Catalog, save recovery and artwork](framework-log.md#fw02b2-content-and-views)
	- [x] [FW02B.3 · Add and remove a second mode without engine edits](framework.md#fw02b3-author-walkthrough) · [Temporary mode and teardown](framework-log.md#fw02b3-author-walkthrough)
- [x] **P1** [FW04A · Mode network API](framework.md#fw04a-mode-network-api) · [Combined author session](framework-log.md#studio-motion-and-combined-author-session) · [Cost comparison](framework-log.md#matched-channel-costs)
	- [x] [FW04A.1 · Portable contracts, events and recipients](framework.md#fw04a1-contracts-and-events) · [Contracts and reviewers](framework-log.md#network-candidate-and-independent-review) · [Delivery](framework-log.md#development-comparison-with-the-new-contracts)
	- [x] [FW04A.2 · Typed RPC and replicated values](framework.md#fw04a2-requests-and-state) · [Travel, late replies and version checks](framework-log.md#travel-stale-calls-and-two-servers)
	- [x] [FW04A.3 · Verify SDK and Native tutorials in Play](framework.md#fw04a3-author-walkthrough-and-acceptance) · [SDK and Native replays](framework-log.md#copy-seasonal-artwork) · [Two walkthroughs](framework-log.md#preserve-callback-order-and-character-lifetimes)
- [ ] **P2** [FW03B · Verify a complete release without Pony Town assets](framework.md#fw03b-independent-release) · **In progress** · [Inventory and comparisons](audits/fw03b-assets.md) · [Open replacement and upgrade checks](audits/fw03b-assets.md#authoring-builds-on-30-december)
- [x] **P2** [FW02C · Hot reload mode scripts with in-game notifications and browser diagnostics](framework.md#fw02c-script-hot-reload-in-development) · Development only · [Play and restart baseline](framework-log.md#before-script-reload-and-map-editing) · [Compiler and lifecycle](framework-log.md#fw02c-compiler-and-lifecycle) · [Developer feedback](framework-log.md#fw02c-developer-feedback) · [Import resolution and recovery](framework-log.md#fw02c-import-resolution-and-recovery) · [Standalone shutdown](framework-log.md#fw02c-standalone-shutdown)
- [ ] **P2** [FW05 · Extend the existing tools into Studio](framework.md#fw05-redux-studio) · **In progress** · [Prepare a reusable trader](../docs/guide/studio.md#use-a-trader-twice) · [Two instances and access](framework-log.md#studio-trader-and-grant-replay) · [Registered scene coverage](framework.md#edit-existing-scenes)
	- [x] [FW05.1 · Edit and resize maps in game with server-checked permissions](framework.md#fw051-in-game-map-editor) · [Drafts and access](framework-log.md#fw051-drafts-and-access) · [Resize and publication](framework-log.md#fw051-resize-and-publication) · [Rejoin and queued updates](framework-log.md#fw051-rejoin-and-queued-updates) · [Binding rights](framework-log.md#fw052-object-actions)
	- [x] [FW05.2 · Bind events to typed actions on individual objects](framework.md#fw052-object-actions) · [Walkthrough](framework-log.md#fw052-object-actions) · [Operation contract for FW06](framework.md#operation-contract-for-use)
	- [ ] [FW05.3 · Integrate sprite authoring, preview and export](framework.md#sprite-editor-integration) · **In progress** · [Comparison and gaps](audits/fw053-reference.md#studio-results) · [Clean author build](framework-log.md#studio-author-walkthrough-and-composite-replay) · [Invisible gate](framework-log.md#gate-through-play)
- [x] **P2** [FW06 · Execute and edit typed Blueprint graphs](framework.md#fw06-blueprint) · [Two traders, direct and visual claims, restart and rollback](framework-log.md#two-traders-and-two-claims) · [Interpreter first](framework-log.md#blueprint-and-reward-trials) · [Editor and two-player races](framework-log.md#blueprint-and-direct-use-in-play) · [Recovery](framework-log.md#publication-and-pending-actions)
	- [ ] **P2** Extend [Logic and SDK coverage](framework.md#logic-and-sdk-coverage) · **In progress** · [Inventory](../docs/guide/sdk-and-blueprint.md) · [Review and reproductions](audits/verify-later-logic.md) · [Four reward paths](framework-log.md#race-with-the-same-registered-reward)
- [x] **P2** [FW07 · Extend movement, combat and transport](framework.md#fw07-physics-combat-and-vehicles) · [Disposable range and cart](audits/fw07-range.md#moving-obstacle-and-map-transfer) · [Matched timing runs](audits/fw07-range.md#matched-replay-with-separated-seats)
- [x] **P2** [Zombie Survival demo](zombie-survival-prompt.md) · [Play and SDK setup](../docs/guide/survival.md) · [Implementation log and checks](zombie-survival-log.md)
- [x] **P3** [FW08 · Assess independent add-ons and script isolation](framework.md#fw08-distribution-and-isolation) · [Install, update and restore a reviewed mode](../docs/guide/distribution.md#evaluation) with direct imports

#### Mode authoring and verification

The [roadmap and acceptance matrix](framework/README.md) extend FW02B, FW05, FW06 and FW08. The completed checks above still describe their original scope.

- [ ] **P0** [FW09 · Build Town without either example and preserve content IDs](framework/modes/FW09-removable-modes.md)
- [ ] **P0** [FW10 · Port Expedition and Survival to public SDK contracts](framework/sdk/FW10-public-contracts.md)
- [ ] **P0** [FW11 · Build HUDs and interactive windows with SDK and Blueprint](framework/studio/FW11-ui-editor.md)
- [ ] **P1** [FW12 · Define object removal, temporary absence and respawn](framework/sdk/FW12-object-lifecycle.md)
- [ ] **P1** [FW13 · Preview map history and restore named revisions](framework/studio/FW13-map-history.md)
- [ ] **P1** [FW14 · Verify falling and resting poses across manes and tails](framework/verification/FW14-pony-poses.md)
- [ ] **P2** [FW15 · Manage installed modes, dependencies and recovery](framework/modes/FW15-mode-manager.md)

## Using the index

- **P0** covers the prerequisites for independently authoring and removing the example modes. **P1** is the active queue or a release gate. **P2** follows the active work or a linked prerequisite. **P3** waits for a concrete roadmap, content or operational need.
- An empty checkbox means open. Add **In progress** next to a link when work starts. Check it after the acceptance checks pass and link the change. Keep status and priority in this index only.
- Each card cites the local code and, where applicable, the release and line in the supplied changelog. The changelog is an untracked local file. Each card describes the relevant behavior so it can be read without that file.
- Only add a feature after checking the player entry point and the underlying implementation. For a partial implementation, track just the missing behavior. Recheck the evidence against the current branch before starting work.

Run [A02](audits/A02-house-saves.md) before changing map persistence and [A01](audits/A01-character-saves.md) before extending the character format.

## Confirmed missing features

Each card describes the behavior at the baseline commit. Checked entries link to the implementation verified in this fork.

### Building

- [x] **P1** [Fix furniture access, placement by the house, scenery removal and empty islands](audits/island-builder-verification.md#private-island-placement-and-empty-layouts)
- [x] **P2** [B09 · Switch to a shorter building catalog](tasks/B09-compact-catalog.md) · [Catalog layout](../src/ts/components/shared/build-box/build-box.scss)
- [x] **P1** [Drag wall sections, reveal the player behind tall walls and preview floor tiles](audits/island-builder-verification.md#wall-floor-and-furniture-checks) · [Placement and reload checks](../src/ts/tests/server/building.spec.ts)
- [x] **P1** [Rotate freestanding fence beams and set seasons for fences and plants](audits/A11-island-gaps.md#first-catalog-update) · [Building tests](../src/ts/tests/server/building.spec.ts) · [Shortcuts](../src/ts/tests/client/buttonActions.spec.ts)
- [x] **P1** [Show object and wall use across the whole map](audits/A10-island-interactions.md#follow-up-on-map-usage) · [Panel](../src/ts/components/shared/build-box/build-box.pug)
- [x] **P1** [B01 · Open the building catalog from the hammer or Tab](tasks/B01-building-menu.md) · [`73b3d59`](https://github.com/Shark-vil/pony-town-redux/commit/73b3d59e707cad4a380f7011b4b4a2ed2caefc50)
- [x] **P1** [B03 · Undo and redo player building edits](tasks/B03-building-history.md) · [History](../src/ts/server/serverActions.ts) · [Two clients](audits/D04-local-verification.md#shared-editing)
- [x] **P2** [B02 · Select house tools directly with the keyboard](tasks/B02-tool-keys.md) · [`2427685`](https://github.com/Shark-vil/pony-town-redux/commit/2427685b5e3a4378b463c38b7c6531724321cfa2)
- [x] **P2** [B04 · Move furniture with the crowbar](tasks/B04-move-furniture.md) · [Movement](../src/ts/client/game.ts) · [Two clients](audits/D04-local-verification.md#shared-editing)
- [x] **P2** [B05 · Clone furniture with the wand](tasks/B05-clone-furniture.md) · [`2427685`](https://github.com/Shark-vil/pony-town-redux/commit/2427685b5e3a4378b463c38b7c6531724321cfa2)
- [x] **P2** [B06 · Recolor placed furniture with a brush](tasks/B06-paint-furniture.md) · [Color changes](../src/ts/server/serverActions.ts) · [Two clients](audits/D04-local-verification.md#shared-editing)
- [x] **P2** [B07 · Preview and paint a floor area by dragging](tasks/B07-floor-area.md) · [`7f206e4`](https://github.com/Shark-vil/pony-town-redux/commit/7f206e484b47e512625b7436df747651ba52bf67)
- [x] **P2** [B08 · Build on the party island](tasks/B08-island-building.md) · [Four browsers](audits/island-builder-verification.md#two-parties) · [Two parties in memory](audits/D04-local-verification.md#shared-editing) · [Public map protection](tasks/F02-public-house.md) verified

### Maps and navigation

- [x] **P1** [M06 · Expand the minimap and add landmark navigation](tasks/M06-map-controls.md) · [`d19437f`](https://github.com/Shark-vil/pony-town-redux/commit/d19437f378e82ac1def307453bf9c62f85820695)
- [x] **P1** [M01 · Load a saved house when its instance is created](tasks/M01-house-autoload.md) · [Tests](../src/ts/tests/server/building.spec.ts)
- [x] **P1** [M02 · Manage multiple named map saves](tasks/M02-map-slots.md) · [Server](../src/ts/server/mapSlots.ts) · [Tests](../src/ts/tests/server/mapSlots.spec.ts)
- [x] **P1** [M05 · Make the main-map minimap available to players](tasks/M05-minimap.md) · [`7c17b1f`](https://github.com/Shark-vil/pony-town-redux/commit/7c17b1f0ab7731a06c3fa3d338ea75e075e2b50b)
- [x] **P2** [M07 · Add world zoom buttons to the HUD](tasks/M07-world-zoom.md) · [`13acd9a`](https://github.com/Shark-vil/pony-town-redux/commit/13acd9a7acdec0887a2b547d1f7934c8f23a856a)
- [x] **P2** [M03 · Visit a personal map while in a party](tasks/M03-personal-map.md) · [Two parties](audits/island-builder-verification.md#two-parties) · [Travel tests](../src/ts/tests/server/building.spec.ts)
- [x] **P2** [M04 · Set the season of a private house or island](tasks/M04-map-seasons.md) · [Two parties](audits/island-builder-verification.md#two-parties) · [Settings and tests](../src/ts/tests/server/building.spec.ts)

### Chat

- [x] **P1** [C02 · Split whispers into conversations by player](tasks/C02-whisper-tabs.md#local-verification)
- [x] **P2** [C01 · Show unread whispers in the browser tab](tasks/C01-unread-title.md)
- [ ] **P2** [C03 · Choose which channels appear in each chat tab](tasks/C03-chat-channels.md)
- [ ] **P3** [C04 · Make permitted chat links clickable and configurable](tasks/C04-chat-links.md)

### Players and friends

- [x] **P2** [S01 · Set a player status and highlight players looking for chat or roleplay](tasks/S01-player-status.md)
- [x] **P2** [S02 · Show friends' map, presence and last known server](tasks/S02-friend-presence.md) · Use S01 for status labels
- [x] **P2** [S03 · Offer a 15-minute hide and a confirmed block action](tasks/S03-hide-and-block.md)
- [x] **P2** [S04 · Show note and party badges in the friend menu](tasks/S04-friend-menu.md)
- [x] **P2** [S05 · Group requests under a notification bell and confirm acceptance](tasks/S05-request-notifications.md)

### Parties

- [ ] **P2** [P01 · Create and keep a one-person party](tasks/P01-solo-party.md) · After A03
- [ ] **P2** [P02 · Manage party invite codes and join by code](tasks/P02-party-codes.md) · **In progress** · Code entry, rotation and expiry implemented in P05. Verify solo parties after P01.
- [ ] **P3** [P03 · Open a party invitation from a shared link](tasks/P03-party-links.md) · After P02
- [x] **P2** [P04 · Name a party and identify it in invitations](tasks/P04-party-name.md)
- [x] **P2** [P05 · Manage individual party and map permissions](tasks/P05-party-permissions.md) · [Permission tests](../src/ts/tests/server/services/party.spec.ts)
- [x] **P2** [P06 · Transfer the party and live island from the member card](tasks/P06-party-transfer.md) · [Transfer and slot checks](../src/ts/tests/server/mapSlots.spec.ts)

### Held items

- [ ] **P2** [I01 · Lock the item currently held](tasks/I01-held-item-lock.md)
- [ ] **P2** [I02 · Give a held item to another player](tasks/I02-give-item.md) · After I01
- [ ] **P2** [I03 · Exchange two held items by mutual agreement](tasks/I03-exchange-items.md) · After I02
- [ ] **P3** [I04 · Wrap a held item as a gift](tasks/I04-wrap-gifts.md)
- [ ] **P3** [I05 · Place held items on tables and save island placements](tasks/I05-table-items.md)
- [ ] **P3** [I06 · Cook held food and boil water](tasks/I06-cooking.md)

### Characters

- [x] **P2** [E01 · Open the in-game character editor with J](tasks/E01-editor-key.md) · [`b5c39c2`](https://github.com/Shark-vil/pony-town-redux/commit/b5c39c2a221e3b4468001d8409c45cf21f601468)
- [ ] **P2** [E02 · Restore the live expression and head turn on rejoin](tasks/E02-rejoin-state.md) · After A01
- [ ] **P2** [E03 · Export an animated GIF from the character editor](tasks/E03-gif-export.md)
- [ ] **P3** [E04 · Select a ponytail independently of the back mane](tasks/E04-ponytails.md)
- [ ] **P3** [E05 · Choose upper and lower side manes](tasks/E05-side-manes.md)

### Toys

- [x] **P2** [T01 · Search the toy picker](tasks/T01-toy-search.md) · [`efef5ab`](https://github.com/Shark-vil/pony-town-redux/commit/efef5ab641af2e1270908278f2401e0231c9113f)
- [ ] **P2** [T02 · Open the toy picker from a stash or action](tasks/T02-toy-stashes.md)
- [ ] **P3** [T03 · Customize and save plush toys separately](tasks/T03-plush-editor.md)

### Controls

- [ ] **P2** [K01 · Let players remap game controls](tasks/K01-keybindings.md)

### World locations

- [ ] **P3** [W01 · Add a bakery with portable plates](tasks/W01-bakery.md)
- [ ] **P3** [W02 · Add a marketplace with food stalls](tasks/W02-marketplace.md)
- [ ] **P3** [W03 · Add a library with reading and lecture rooms](tasks/W03-library.md)
- [ ] **P3** [W04 · Add a dance club with a stage and dance floor](tasks/W04-dance-club.md)

## Unconfirmed issues and audits

These investigations are separate from the implementation backlog. Priority indicates the order of investigation. A checked audit means its outcome and evidence have been recorded, even if no defect was found.

Record the tested commit, environment, minimal steps, expected result and actual result in the audit file. Close it as **reproduced**, **not reproduced** or **not applicable**. If the evidence is inconclusive, keep it open. Create a linked fix task only for a reproduced local defect. Keep tests with outdated expectations separate from gameplay regressions.

- [x] **P1** [A01 · Check character save and reload compatibility](audits/A01-character-saves.md#result-on-b342f26) · Not reproduced for the tested records
- [x] **P1** [A05 · Check duplicate messages in Personal](audits/A05-personal-messages.md#result-on-f68cf3c) · Reproduced
- [x] **P1** [A02 · Check manual house saves and reloads](audits/A02-house-saves.md) · Not reproduced
- [ ] **P2** [A03 · Check party routing during map changes](audits/A03-party-routing.md) · [Personal routes already work](tasks/M03-personal-map.md). Recheck leader transfer and reconnect before changing party lifetime.
- [ ] **P3** [A04 · Check friend search against local data](audits/A04-friend-search.md) · Revisit with a reproducible report or when changing the friends list.
- [ ] **P3** [A06 · Check toy collection capacity and selection](audits/A06-toy-collection.md) · Revisit before expanding the catalog or when a selection issue reproduces.
- [x] **P1** [A08 · Reproduce the flickering harbor boat](audits/A08-harbor-boat.md) · Reproduced
- [x] **P1** [A12 · Check public test house editing](audits/A12-public-house.md) · Reproduced
- [x] **P1** [A14 · Investigate intermittent Undo failures after closing HUD menus](audits/A14-builder-focus.md) · Reproduced
- [x] **P1** [A16 · Check queued frames during map publication](audits/queued-map-updates.md) · Reproduced
- [x] **P1** [A17 · Review VERIFY-LATER authoring and object logic changes](audits/verify-later-logic.md) · Wiring and compatibility defects reproduced and fixed; reported Use-creation exit not reproduced

## Confirmed defects

- [x] **P1** [F18 · Preserve queued map updates for each player](tasks/F18-queued-map-updates.md) · [Reproduction](audits/queued-map-updates.md) · [Verification](framework-log.md#fw051-rejoin-and-queued-updates)

- [x] **P2** [F17 · Request admin notifications from the Events button](tasks/F17-admin-notifications.md) · [Reproduction](audits/dependency-migration.md#f16) · [Verification](audits/dependency-migration.md#f17)

- [x] **P2** [F16 · Restore WebKit sprite shader startup](tasks/F16-webkit-sprite-shader.md) · [Verification](audits/dependency-migration.md#f16)

- [x] **P2** [F15 · Create the log directory before the first write](tasks/F15-first-log-write.md) · [Verification](audits/dependency-migration.md#f15)

- [x] **P2** [F14 · Ignore disconnects from a previous game](tasks/F14-stale-game-disconnect.md) · [Reproduction](audits/dependency-migration.md#f13) · [Verification](audits/dependency-migration.md#f14)

- [x] **P2** [F13 · Set chat tab width before the first view check](tasks/F13-chat-log-width.md) · [Reproduction](audits/dependency-migration.md#dep08c) · [Verification](audits/dependency-migration.md#f13)

- [x] **P2** [F12 · Serve the current development build](tasks/F12-dev-generation.md) · [Verification](audits/dependency-migration.md#dep08c)

- [x] **P2** [F11 · Request the first account page after admin sign-in](tasks/F11-admin-account-page.md) · [Verification](audits/dependency-migration.md#dep08a)

- [x] **P2** [F10 · Move players between maps with teleport commands](tasks/F10-cross-map-teleport.md) · [Reproduction](audits/A15-island-teleport.md)

- [x] **P2** [F09 · Drop out-of-range region updates after a same-map teleport](tasks/F09-region-unsubscribe.md) · [Reproduction](audits/client-server-refactor-report.md#movement-after-a-same-map-teleport)

- [x] **P2** [F08 · Close a pending socket before version negotiation finishes](tasks/F08-pending-socket.md) · [Reproduction](audits/client-server-refactor-report.md#cancelling-before-the-version-frame)

- [x] **P2** [F07 · Load development updates from the Webpack server](tasks/F07-dev-updates.md) · [Reproduction](audits/client-server-refactor-report.md#development-module-update) · [Verification](audits/dependency-migration.md#dep04)

- [ ] **P2** [F05 · Open the first available map in Tools](tasks/F05-tools-map.md) · [Reproduction](audits/client-server-refactor-report.md#tools-map-on-first-open)

- [ ] **P2** [F06 · Release active drag listeners when a control closes](tasks/F06-drag-disposal.md) · [Reproduction](audits/client-server-refactor-report.md#disposing-an-active-drag)

- [x] **P1** [F04 · Restore building shortcuts after closing a HUD menu](tasks/F04-builder-shortcuts.md#local-retest) · [A14](audits/A14-builder-focus.md)

- [x] **P1** [F03 · Show a friend's message once in Personal](tasks/F03-personal-chat-duplicates.md#local-retest)

- [x] **P1** [F02 · Protect the public test house from player edits](tasks/F02-public-house.md)

- [x] **P1** [F01 · Keep the harbor boat visible throughout its animation](tasks/F01-boat-animation.md) · [`02690fe`](https://github.com/Shark-vil/pony-town-redux/commit/02690fe4594fc8e3340da8b37078ba878e1e91c4)

## Browser comparisons

- [x] [A13 · Compare 25 supplied screenshots with local player, friend and party actions](audits/A13-social-references.md) · Source review at `bd5a14b`
- [x] [A09 · Compare island building tools and furniture](audits/A09-island-builder.md)
- [x] [A07 · Compare Pony Town 0.131.1-alpha with the local client](audits/A07-browser-comparison.md) · Home, editor, Help, [live minimap controls](audits/A07-browser-comparison.md#live-minimap-controls), map slots and action menus.

## Already present in this fork

- [Double-click gaze](../src/ts/client/game.ts#L1062) already changes the iris direction.
- [Personal chat](../src/ts/components/shared/chat-log/chat-log.ts#L767) receives messages from friends. [F03](tasks/F03-personal-chat-duplicates.md) covers the duplicate insertion.
- [Edit Character](../src/ts/components/shared/settings-box/settings-box.pug#L76) and [Select toys](../src/ts/components/shared/settings-box/settings-box.pug#L85) already open from settings. The tasks cover missing shortcuts, search and stash behavior.
- [Friend search](../src/ts/components/shared/friends-box/friends-box.ts#L205), [pinning](../src/ts/components/shared/friends-box/friends-box.ts#L151) and [notes](../src/ts/components/shared/friends-box/friends-box.ts#L323) already have implementations. Pins and notes use browser storage.
