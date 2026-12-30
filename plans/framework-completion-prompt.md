# Complete the Redux framework

Work through the [open framework cards](README.md#redux-framework) on Pony Town Redux. Implement and verify each deliverable, including the guides a new author will follow. Start with [the priority queue](README.md#next-work-in-order). Reconcile it with the current code and [verification log](framework-log.md). Preserve completed behavior and historical evidence.

**End-to-end exercise.** A creator adds a typed interaction to a temporary mode, displays private and shared state, prepares a sprite and a reusable trader in Studio, then builds a locked reward chest visually. Two players join through Play. Exactly one can win the last reward. Reconnect, restart and roll back the published content. Compare the same rules in direct TypeScript. Keep the social town as default and Expedition as the only bundled example.

## Scope and working agreement

- Read [AGENTS.md](../AGENTS.md), [documentation](../SPEC_DOCS.md), [UI](../SPEC_UI.md), [game design](../SPEC_GAME_DESIGN.md), the [framework specification](framework.md), [developer guide](../docs/README.md), [Expedition guide](../src/ts/modes/expedition/README.md) and [architecture rules](client-server.md). Follow linked acceptance checks even when abbreviated below.
- Check `git status --short --branch`, `git worktree list` and branch tips. Read pending notes, isolate experiments and preserve unrelated work, servers, configurations and player data. Work on the latest `framework/foundation` containing this plan. Keep code, plans and [site sources](../docs/guide/index.md) in the same checkout. No separate documentation worktree is needed.
- Use the coordinated TypeScript build, direct imports, static registrations and [mode layout](framework.md#proposed-source-layout). Keep browser, shared and server dependencies separate. Use existing Play, Tools, map controls and the asset pipeline. Preserve the direct source workflow. Keep chat, island building, developer diagnostics, tools access and map permissions independent.
- Work in reviewable increments. Run the baseline first. Start the asset inventory early and continue independent tasks while replacements are missing. Prove the graph runtime before building its canvas. Keep blocked checks explicit and retry when their prerequisites arrive. Avoid bundling temporary modes, experiments or unapproved files. No push, merge, publication to external services or deployment.

## Delegation by risk

The primary agent owns architecture, integration, implementation decisions and the final evidence. Work alone for short, connected changes. Delegate only when an independent result, parallel investigation or specialist review materially improves the outcome.

| Priority | Assign when useful | Examples |
| --- | --- | --- |
| Terra or Luna | Small, easily checked, read-only tasks | Locate callers, inventory links, compare headings, list editor controls or summarize existing fixtures. Verify consequential conclusions yourself. |
| Sol | Routine engineering and verification | Reproduce a bug, run an isolated two-client scenario, add a focused fixture in an assigned file, check a guide from a clean checkout or review an ordinary change. |
| Astra | Only the hardest decisions or independent reviews with serious consequences | Cross-version wire compatibility, data exposure, graph confinement, atomic rewards, recovery after partial publication, competing writers or integration across these boundaries. |

1. Check available models before delegating. Choose the least costly suitable model for the task. Escalate a specific unresolved question with evidence. Do not create agents to fill a roster or repeat equivalent checks.
2. Give each agent one question, exact base and diff, allowed paths, read/write scope, acceptance cases, environment and return format. Keep one writer per file. Allocate separate databases, ports and browser sessions. Serialize access to a shared browser. Stop duplicate work and release finished agents.
3. For high-risk boundaries above, use a fresh independent read-only reviewer. Provide the full proposed changes including new files, docs and tests. Require **APPROVE** or **REQUEST CHANGES** with file, impact, reproduction and missing checks. Fix, retest and resubmit substantive changes. For routine edits use focused tests and self-review unless independent evidence is needed.
4. Record assignment, actual model, scope, findings, resolution and verdict. Report unavailable models or browser sessions. Keep critical review pending if no qualified independent reviewer is available. Continue unrelated work. A reviewer cannot waive a failed acceptance check.

## 1. Establish the comparison baseline

Follow [setup](../README.md#prerequisites) and [verification and recovery](framework.md#verification-and-recovery). Use disposable accounts and an isolated database. Capture revisions, flags, world IDs, pack, scene size, old character and furnished-map fixtures, catalog, packet bytes and release contents. Keep backups and binaries for replay.

Through BrowserMCP use two independent Play sessions. Repeat [town and Expedition](framework-log.md#town-and-expedition), gathering and chest races, rule reload and recovery, an editor grant and revocation, resize, publish, Use and rollback. Check chat, parties, character editing, island saves, cave return and reconnect. Compare ordinary, creator, admin and developer access in the appropriate builds. Record pre-existing failures separately. Measure cold build, join, warm rule reload, tick and network costs under a reproducible load.

## 2. Deliver the mode network API

Apply [FW04A](framework.md#fw04a-mode-network-api) in three increments. Study [Native messages](../docs/guide/network.md), Mirror [remote actions](https://mirror-networking.gitbook.io/docs/manual/guides/communications/remote-actions) and [state](https://mirror-networking.gitbook.io/docs/manual/guides/synchronization/syncvars), and [GMod messages](https://wiki.facepunch.com/gmod/Net_Library_Usage). Keep the existing API available to engine and fork authors.

1. **Contracts and events.** Trace Native method registration, encoding, rates, packet IDs, server identity and teardown. Compare designs with a single working event. Choose one backed by the current transport. Give a mode author a shared contract, typed send and receive functions and handler disposal. Exercise client → server and server → one, list, instance, nearby and world. No client-controlled sender or arbitrary method dispatch.
2. **RPC and replication.** Add a read-only capacity query, then an authoritative transfer and replicated bag and chest totals. Keep commands, transient effects and current state distinct. Test forged fields, unknown IDs, invalid sizes, version mismatch, replay, latency, reordering, timeouts, late results, travel and disposal. Repeat the last-item race. Compare an owner, another observer and an unrelated session. Inspect actual received data for privacy. Bound bytes, work, pending calls and subscriptions.
3. **Teach and compare.** In the existing Network API category publish copyable SDK and Native recipes for equivalent tasks. Include file locations, setup, expected results, errors, cleanup and when a rebuild is required. Check generated API links. Have a fresh author complete the SDK recipe without editing engine files. Preserve the admin socket, Native editor RPC, current region encoding and development-only reports. Remove the temporary mode and retest both shipped servers.

## 3. Prepare independent assets

Follow [FW03B](framework.md#fw03b-independent-release) and the [inventory](audits/fw03b-assets.md). Record provenance, modifications, attribution and permission for every shipped group. Validate selected pack previews in Studio. Use approved replacements only. Report exact missing files or permissions and leave the release gate open if inputs are unavailable.

Build without inherited files, caches or fallback assets. Compare the web output, Docker image and source ZIP. Rebuild the ZIP, upgrade a warm installation, check offline caches and observe requests during login, customization, movement, building and audio playback. Keep the original installation recoverable. A partial pack is enough for authoring trials only.

## 4. Sprite authoring and Studio

Implement [FW05](framework.md#fw05-redux-studio) and [FW05.3](framework.md#sprite-editor-integration). Preserve the shipped in-game editor and its permission model.

1. **Study the reference.** Download [zaxa651/pony-town-sprite-editor](https://github.com/zaxa651/pony-town-sprite-editor) into a disposable directory outside the checkout. Record the exact revision and compare it with `ac85517bad60b73a0bb5ea4bb0a0f28f9ab56aae`. Read the license, third-party notices, README, tests, `editor-core.js`, `editor.js`, `game_catalog.py`, preview builder and engine entry before running anything. Use a disposable compatible asset tree. Record what works, missing dependencies and observed limits. Keep external code, artwork and generated bundles out of Redux unless reuse is explicitly cleared.
2. **Decide where it lives.** Prefer a web Studio integration using existing Tools, the Redux renderer and selected pack metadata. Prototype the same object from import to export. Compare a separate local utility if folder scanning, offline workflows, build access, safety or distribution terms justify it. Measure startup, memory, preview fidelity, touch support and maintenance burden. Record the decision before expanding scope. Ship one workflow. Keep privileged filesystem and build operations away from public game clients.
3. **Match useful functionality.** Maintain a table of reference behavior, Redux control, test fixture, observed result and remaining gaps. Cover searchable sprite and object libraries, variants sharing a sprite, composite layers, invisible areas, origins, palettes, draw order, collision suggestions with manual editing, interaction zones, flight, triggers, terrain, walking and occlusion. Preview pony and bat grips, animated states, frame stepping, FPS, seasonal palettes, day/night, glow and light. Include keyboard shortcuts, touch, narrow layouts, localization, undo, redo, autosave and recovery.
4. **Round-trip safely.** Import supported version 3 project data with bounds, stable keys and provenance. Reject executable fields, paths outside the project, unsupported references and oversized input without losing the last draft. Never run imported code. Provide a validated project export and reviewable Redux source or pack output. The reference builder instruments `registerMix`. Use Redux's separate catalog and view registration. Compare exported geometry, palette, anchors, animation and collision in the clean build and Play.
5. **Finish the author workflow.** Save a versioned trader prefab with dialogue, stock, sprite and area. Place it twice, override one, recover a draft and stop isolated playtest. Publish and roll back under the correct grants. Check pack changes, bad imports, missing assets, invalid operations, previous saves, two instances and two clients. Document unsupported features explicitly. Leave substantive parity gaps open.

## 5. Deliver Blueprint

Use [FW06](framework.md#fw06-blueprint) and the [Use operation contract](framework.md#operation-contract-for-use). Keep one binding per event. Preserve old direct actions, decorative objects and stable IDs.

1. Specify a versioned JSON graph with separate execution and typed value edges. Generate node descriptions, ports, permissions and help from the same registered operations used by TypeScript. Validate references, types, ownership, limits and versions on import, publish and load. Preserve the last good revision on failure.
2. Implement the bounded server interpreter first. Resolve actor and target from the session and instance. Enforce step, size, timer, cascade and entity budgets. Reject unbounded cycles, arbitrary code and unavailable operations. Recheck after delays and release resources on failure, disconnect, replacement and teardown. Never expose a raw socket to a graph.
3. Compare a direct coin action with an equivalent graph using the disposable fixture. Then implement the locked chest as one atomic server operation. Check key, capacity, permission, range and unopened state before consuming the key and granting the reward. Emit effects only after commit. Compare TypeScript and graph outcomes for success, denial, cancellation, restart, stale state and simultaneous clicks. Keep the normal chest intact.
4. Build the visual editor with searchable nodes, typed connections, inspector validation, navigation, undo, redo, draft recovery and isolated preview. Support breakpoints, stepping, variable inspection, reset and node-specific errors without pausing the live world. Bind through the object inspector. Test removal, graph replacement, stale publication, revoked access and rollback with two players. Publish a complete author tutorial.

## 6. Validate movement, combat and vehicles

Follow [FW07](framework.md#fw07-physics-combat-and-vehicles). Use a disposable range and a two-seat cart. Preserve default movement and the server interval until measurements justify a change. Compare walking, flight, water, sliding, landing, terrain and shape queries. Add melee, line-of-sight and swept projectiles with authoritative eligibility, ammo, cooldown and obstacle checks. Test a thin wall, latency, prediction and reconciliation.

Resolve seat races, passenger visibility, storage access, dismount, travel and driver disconnect. Record tick and delivery percentiles, missed deadlines, CPU, memory, bandwidth and corrections under matched workloads. Bound catch-up. Evaluate rigid bodies only for a demonstrated need. Keep experimental gameplay out of town.

## 7. Decide distribution and isolation

Complete the [FW08 evaluation](framework.md#fw08-distribution-and-isolation). Reproduce a real installation and upgrade with direct imports and a normal build. Compare a shared package if two projects actually need it. Record the decision and rollback steps. Prototype a loader only when evidence justifies independent installation. Test incompatible versions, conflicts and failed upgrades. Keep untrusted execution, runtime downloads and a marketplace disabled. Require a separate threat model, resource tests and independent review before any untrusted runtime.

## Verification, commits and handoff

- Use Node 24.15+ within 24.x and `npm ci` for fresh installs. Run `npm run build-sprites` for clean generation or changed inputs, `npm run build`, `npm run check-architecture`, `npm run check-architecture -- --compiled`, `node node_modules/typescript/bin/tsc --noEmit`, `npm run lint`, `npm test`, `node --test tools/*.test.cjs` and `git diff --check`. Run focused checks at each step and the full matrix on the final revision. Inspect browser bundles, headless startup and release contents.
- Preserve packet order, catalog slots 0–712 and `expedition:branch_pine` at 713. Compare old and new saves, incompatible clients, malformed inputs and failed upgrades. Restore from a copy and retain the source. Measure repeated opens, reloads, reconnects and teardown for accumulating listeners, workers, timers and requests.
- Use BrowserMCP through Play for every player-visible milestone. Check UI, console, keyboard, mouse, touch, chat focus, production restrictions, non-recipients and reconnect. Record build, revision, flags, roles, steps, expected and observed outcomes, second client and errors. Socket tests supplement browser evidence. Leave unavailable checks open.
- Update the root instructions, SDK comments, developer and mode guides, plan, illustrated editions and log. Reproduce [docs CI](../.github/workflows/docs.yml) from the same game commit with both lockfiles, `npm ci --prefix docs`, `npm run docs:build` and `npm run docs:preview`. Verify production navigation, examples, references and source listings. Keep sample implementations outside the engine index.
- Commit verified increments on the agreed branch when authorized. Review the final combined boundaries for regressions across networking, Studio, graph execution and persistence. Remove temporary fixtures and rejoin town and Expedition with original saves. Report commits, supported APIs, migration and rollback, Studio decision, measured results, agent verdicts, remaining gaps and evidence links. Close each card only after its own acceptance checks pass.
