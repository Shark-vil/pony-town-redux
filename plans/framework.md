# Redux framework specification

Keep Pony Town Redux as an interactive social space. Use Expedition and Zombie Survival as optional examples of composing game rules. Support both a TypeScript SDK for common tasks and direct changes to the game source.

The [mode authoring roadmap](framework/README.md) adds FW09–FW15. Its acceptance test removes each example from a clean build and restores both through public interfaces. The earlier milestones below document the scope of the original coordinated build.

[Plan and priorities](README.md#redux-framework) · [Illustrated English edition](framework.en.html) · [Русская версия](framework.ru.html)

The original baseline used `dev` at `665c22c`. The [mode isolation proposal](#fw02b-mode-isolation) follows `framework/foundation` at `3101651`. Start with the [developer guide](../docs/README.md) for code you can change today. See the [implementation log](framework-log.md) for working features and verification gaps. Priority and status live in the index.

**First release test.** An existing operator updates without editing configuration and sees the same game. A beginner changes a harvest reward in one place. A mode author adds a resource using only the documented SDK. A maintainer traces an unusual movement rule into the engine, changes it in a fork and finds the tests that protect other players.

## Baseline

The project already separates browser, server and shared code. [ARCH01–ARCH03](client-server.md#implementation-checkpoints) established these boundaries. Client and server still ship together. Keep this delivery model for the prototype. Independent deployment belongs to [ARCH04](client-server.md#arch04-build-and-deploy-independently).

| Area | Current contract | Constraint for extensions |
| --- | --- | --- |
| World | [`start`](../src/ts/server/start.ts) installs town and the cave by default or Expedition on request. The sample [`createCustomMap`](../src/ts/server/maps/customMap.ts) is gated by `DEVELOPMENT`. | [`World.getMainMap`](../src/ts/server/world.ts) uses the first map. Private instances have special house and island paths. |
| Game logic | [`createMainMap`](../src/ts/server/maps/mainMap.ts) attaches handlers. [`interactWith` and `useHeldItem`](../src/ts/server/playerUtils.ts) know about specific items. | A held item and gift counters do not provide a general inventory, economy or crafting API. |
| Entities | [`register`](../src/ts/common/entities.ts) assigns types by order. [`attachEntityView`](../src/ts/client/entities.ts) uses the matching view table. | Adding a registration on just one side can change what the same number means. |
| Simulation | [`World.update`](../src/ts/server/world.ts) moves entities, updates subscriptions and runs controllers. [`SERVER_FPS`](../src/ts/common/constants.ts) is 10. | [`createMove`](../src/ts/server/move.ts) checks client positions. [`updatePosition`](../src/ts/common/collision.ts) assumes pony geometry for collision. |
| Saves | [`saveMap` and `parseSavedMap`](../src/ts/server/serverMap.ts) use type names for placed objects. [`manageMapSlot`](../src/ts/server/mapSlots.ts) checks permissions and revisions. | Unknown types can invalidate a layout. [Account slots](../src/ts/server/db.ts) use MongoDB. Keep [DB01](postgresql-migration.md) separate. |
| Tools | [Tools routes](../src/ts/components/tools/tools.module.ts) include entity, collision, map, palette, animation and sheet views. [Access rules](../README.md#additional-tools) restrict this area. | [Map editor](../docs/README.md#edit-a-map) checks admin roles and per-instance grants independently of tools access. |

### How an interaction travels today

```mermaid
flowchart LR
    Click["Click or trigger"] --> ID["interact(entityId)"] --> Lookup["Resolve target"]
    Lookup --> Action["Handler, trigger or built-in action"]
    Action --> Region["Region update"] --> Client["Client view"]
```

A click in [`game.ts`](../src/ts/client/game.ts), [`interact`](../src/ts/client/playerActions.ts) or a [client trigger](../src/ts/client/worldMap.ts) sends a target ID. [`ServerActions.interact`](../src/ts/server/serverActions.ts) resolves that ID through the world. `interactWith` chooses a handler, trigger or built-in action. Changes that affect other players travel through region updates and [`writeOneUpdate`](../src/ts/common/encoders/updateEncoder.ts). Each client renders the resulting state.

**Snapshot of the investigation.** The architecture check covered 447 modules, with 77 source and 43 runtime cycle paths and zero boundary violations. The catalog had 713 entries including the reserved slot, 190 building choices and 672 client views. Some triggers are invisible. Use these observations to compare the same revision. Type checking and 122 selected tests passed. No gameplay or integration with the external editor was tested in that review.

### What changes the design

- [PlayBox](../src/ts/components/shared/play-box/play-box.pug) already selects a server. [Configuration](../src/ts/server/config.ts) selects a server entry and [`createServerActionsFactory`](../src/ts/server/serverActionsManager.ts) constructs its world. One optional mode setting per game server fits this path. Reuse the existing Play menu.
- [`getCharacterState`](../src/ts/server/characterUtils.ts) reads the saved position by server ID. [`createCharacterState`](../src/ts/server/playerUtils.ts) records map ID and held type name. House and island slots live on the account. A separate game server ID helps with positions but does not isolate every piece of data.
- [`World.setSeason`](../src/ts/server/world.ts) skips [town tile edits](../src/ts/server/maps/mainMap.ts) for Expedition. The [cave](../src/ts/server/maps/caveMap.ts) and [island](../src/ts/server/maps/islandMap.ts) return to named town spawns. A new mode needs to opt into these town rules explicitly.

## Architecture

**Decision.** Keep the existing TypeScript project and coordinated build. Ship the current game unchanged by default. Offer a single opt-in mode composed in source. A mode is a choice of maps and rules for one game server. A map is a location. An instance is a running copy of a map. “Place” may be a player-facing name for a destination. It needs no separate runtime object.

```mermaid
flowchart TD
    Play["Play · server selection"] --> Town["Pony Town · default"]
    Play --> Demo["Expedition · optional server"]
    Demo --> Files["Gathering · Inventory · Chest"]
    Files --> SDK["Documented functions for common operations"]
    SDK --> Core["Shared engine source"]
    Town --> Core
    Fork["Developer fork"] --> Core
```

### Modes, modules and add-ons

| Choice | What it buys | Decision |
| --- | --- | --- |
| One self-contained mode file | Easy to copy, but inventory rules would be duplicated across examples and tests. | Keep the entry file short. It selects the map, rules and settings. |
| Mode with ordinary TypeScript modules | Direct imports, type checking and navigation to definitions. A creator can change one rule or combine several. | Use this for Expedition. A module is a function or file owned by the mode until a second real caller needs it. |
| Independently distributed add-on | An operator can install and update someone else's feature without editing a mode. Requires discovery, compatibility, permissions and rollback. | Defer the loader. Test demand and simpler alternatives at [FW08](#fw08-distribution-and-isolation). |

A server with only Pony Town needs no extra configuration, mode picker, SDK initialization, graph interpreter or new UI. Interactive chat, parties, character editing, building, islands, existing events and moderation remain part of the base game. Leave working code in place. Extract a shared function when a concrete second use appears.

### Proposed source layout

[Expedition](../src/ts/modes/expedition/README.md) groups [server rules](../src/ts/modes/expedition/server/index.ts), [object definitions](../src/ts/modes/expedition/shared/entities.ts) and [appearance](../src/ts/modes/expedition/client/entities.ts) in one folder. [FW02B](#fw02b-mode-isolation) keeps the three registrations separate.

Use `src/ts/modes/<id>/` for each mode. Keeping it under the [TypeScript root](../tsconfig.json) preserves the existing `src/scripts/server/server.js` entry point. A separate `src/modes/` root would also require changes to compilation and [dependency resolution](../tools/check-architecture.cjs).

```text
src/ts/
├── server/maps/                # existing town implementation stays here
└── modes/
    ├── server.ts               # explicit server registrations
    ├── shared.ts               # ordered content registrations
    ├── client.ts               # matching view registrations
    └── expedition/
        ├── README.md           # where to start, test and reset
        ├── server/
        │   ├── index.ts        # settings, map, spawn and sign
        │   ├── ruleWorker.ts   # development process entry
        │   ├── rules/          # reward and delay
        │   ├── gathering.ts
        │   ├── inventory.ts
        │   └── chest.ts
        ├── shared/entities.ts  # permanent key and collider
        └── client/entities.ts  # appearance and sprite requirements
```

A server-only mode can start with one file and one static registration. Split out settings or maps when needed. Keep private settings on the server. Use existing asset keys and the [pack pipeline](#asset-packs) for artwork. Register only the sides a mode supplies. A shared import must never pull in the other two entry points.

### Delivery order

```mermaid
flowchart LR
    FW01["FW01 · Source guide and SDK"] --> FW02["FW02 · Optional mode"] --> FW04["FW04 · Playable example"]
    FW04 --> FW03["FW03 · New entity type"]
    A["FW03A · Asset selection"] --> FW03
    A --> B["FW03B · Independent release"]
    FW03 --> Isolation["FW02B · One folder per mode"]
    Isolation --> FW02C["FW02C · Script hot reload in development"]
    Isolation --> Network["FW04A · Mode messages, RPC and state"]
    Network --> FW07
    Isolation --> FW05["FW05 · Authoring tools"] --> FW06["FW06 · Blueprint"]
    FW04 --> FW07["FW07 · Physics"]
    FW04 -.-> FW08["FW08 · Evaluate distribution on demand"]
```

Compare the [two-player baseline](framework-log.md#two-player-baseline-before-fw02b) with the [server](framework-log.md#fw02b1-server-selection), [content](framework-log.md#fw02b2-content-and-views) and [author](framework-log.md#fw02b3-author-walkthrough) checks. See the [plan index](README.md#redux-framework) for the remaining work on networking, independent assets, Studio and later stages. See the [rule walkthrough](../docs/README.md#reload-a-rule) for development reloads.

## Asset packs

**Choose the rules and the assets separately.** The same Pony Town or Expedition rules should work with the current art or a compatible replacement. Start with one pack per coordinated website, client and game server build. All game servers sharing that client use the same pack. Different simultaneous packs require separate deployments at first. Player-selected cosmetics and live switching remain later options.

```mermaid
flowchart TD
    Choice["Build configuration"] --> Legacy["Existing assets"]
    Choice --> Overlay["Explicit base with overrides"]
    Choice --> Independent["Standalone, no fallback"]
    Legacy --> Inputs["Resolved files and origins"]
    Overlay --> Inputs
    Independent --> Inputs
    Inputs --> Check["Validate keys, gameplay data and licenses"]
    Check --> Build["Client and server build"]
    Build --> Release["Audit web, image and source ZIP"]
```

### FW03A Pack selection

The current [`assetsPath`](../config-template.json) supplies inputs to [`create-sprites.ts`](../src/ts/tools/create-sprites.ts). [Gulp](../gulpfile.js) puts generated sheets into `assets/images` and copies `assets/**/*`, including music and sounds. Changing only the graphics input cannot isolate a release.

**Orchard configuration fragment.** FW03A supports the existing configuration and partial replacement. Standalone packs remain future work. The operator selects a local data file before building. Changing a running container’s configuration alone cannot replace files already bundled with the client.

```json
{
  "assetPack": "assets-source/packs/orchard/pack.json"
}
```

| Selection | Resolution | Expected outcome |
| --- | --- | --- |
| Existing configuration | With `assetPack` absent, keep `assetsPath` and current static sources. | An update preserves the original look, sound and behavior. |
| Partial replacement | The pack explicitly names one base. Override only listed keys and record inherited sources. | A beginner can replace a tree and one sound. A pack inheriting Pony Town assets still depends on them. |
| Standalone replacement | No base. Use only declared files. Missing required content stops the build. Optional music can be explicitly disabled. | A missing icon produces a diagnostic with the key and source. Disabled audio produces no requests. |

**Pack contract.** A selected manifest takes precedence over legacy paths. Never silently fall back if it is invalid. Record a schema version, pack ID and version, optional base, logical keys, local files and credits. Reject duplicate keys, files outside the pack, unsupported versions and missing references. Resolve once before building. Feed the same resolved list to Studio, generators, static copying and packaging. Packs contain data only and require no add-on loader.

**Keep appearance separate from gameplay.** Replace a tree under its existing key. Preserve object IDs, placement, hit areas, tile scale, animation slots and character option order. Adapt source frames, origins and palettes to the existing [sheet layout](../src/ts/client/sheets.ts). [`generateGameData`](../src/ts/tools/game-data.ts) derives bounds, [terrain samples](../src/ts/client/terrainData.ts) and [character color counts](../src/ts/common/compressPony.ts) from graphics. Validate gameplay-relevant values against the same ruleset. A change to movement or save interpretation needs a separate versioned change.

**Acceptance.** Document a first replacement with an original fixture. Build the default, change only the selected pack, rebuild and revert in the same workspace. Verify that the [local manager](../tools/dev-server.cjs) invalidates stale generated files. Test both clients, old characters and map saves. Fail on a broken selection before replacing a working build.

### FW03B Independent release

1. **Inventory the full distribution.** Include characters, terrain, objects, UI, fonts, effects, [music and interface sounds](../src/ts/components/services/audio.ts), [hoofsteps](../src/ts/components/services/hoofAudio.ts), [loading images](../src/ts/server/routes/index.ts), logos, favicons, previews and offline pages. Check embedded assets, map data and generated files for inherited material. Keep references and test fixtures outside the shipped set.
2. **Track provenance.** Keep author, source, license or permission, modifications and attribution for each file or documented group. Trace outputs to their inputs, including atlases and terrain. A standalone build may still include noncommercial material. For a release intended to exclude Pony Town and noncommercial assets, block unknown, excluded and inherited inputs, then review permissions and required notices. See the [project terms](../README.md#licensing) and [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). A build report cannot grant usage rights.
3. **Prove independence.** Build from clean inputs with original Pony Town media, derived files and caches absent. Stage only approved files. Inspect the web build, [Docker image](../Dockerfile) and [source ZIP](../.github/release-archive.py) separately. The ZIP currently includes whole source asset directories. Rebuild from the independent ZIP, then test an upgrade over an existing installation with a warm [service worker and music cache](../workbox-config.js).

**Acceptance.** Attach file inventories, provenance and comparison results. Verify login, character editing, movement, building, sound and offline reload with no excluded files served or requested. Missing approved replacements block this milestone. A partial pack or a muted soundtrack cannot establish independence.

## FW01 Engine and SDK

**Deliverable.** Make common tasks easy and engine changes discoverable. The SDK begins as documented, typed exports in this repository. Reuse a working helper directly when its contract is suitable. Add a narrow adapter where the caller would otherwise depend on internal state. No separately published package, custom loader, universal event bus or new directory hierarchy is required.

### Three ways to change the game

| Reader | First task | What must be clear |
| --- | --- | --- |
| Beginner | Follow the [sign tutorial](../docs/README.md#first-change) today. In Expedition change `woodPerHarvest` from 2 to 3, restart and pick up wood. | Where to edit, how to run, which result to expect and how to undo it. No package or network knowledge required. |
| Mode author | Add a resource, handle its interaction, grant an item, notify the player and schedule its return. | Documented SDK calls, types, examples, scope and failure behavior. No engine edits for these tasks. |
| Engine developer | Follow [the source map](../docs/README.md#find-the-right-edit) to change movement, rendering, networking or saves in a fork. | Source owner, callers, invariants, tests and migration costs. Internal APIs can change on upgrade. |

### Documentation is part of the feature

Start with searchable, linked Markdown in `docs/` and TypeScript help in the editor. Use [Facepunch’s learning index](https://wiki.facepunch.com/gmod/), [execution contexts](https://wiki.facepunch.com/gmod/States) and [function pages](https://wiki.facepunch.com/gmod/hook.Add) as documentation examples. Keep Redux terminology and runtime rules. A dedicated wiki service can wait.

1. Link each recipe from a task index with the file, symbol, prerequisites, smallest working edit, command, expected result, likely mistakes and recovery. Keep tutorials for first steps separate from reference entries and engine walkthroughs.
2. Public operations need a short TSDoc summary, execution side, signature, parameters with units and defaults, return value, permissions, errors, lifetime, version and a tested example. Link the implementation, tests, related events and matching Blueprint node when available. Mark proposals clearly until executable.
3. For source changes, document the call path and who owns mutable state. Prefer named functions and explicit imports. Comment why a constraint matters, such as numeric ID order, coordinate units or rechecking a target after a delay. Update the recipe and tests in the same change.

### SDK coverage

Begin with map placement, interaction, a private message and a map-owned delay. Inventory rules live in Expedition. Expose typed inputs and results without exposing accounts, sockets or database handles. Measure coverage by running common recipes. Record each one that still requires internal imports and why. Promote recurring, stable operations only. Keep source modification a supported route for exceptional needs.

| Potential operations as demand grows | Owner and limits |
| --- | --- |
| `events`, `commands`, `timers` | Register names and typed payloads. Return a disposer, bind it to the owning scope and check permissions at execution. |
| `players`, `entities`, `maps`, `world` | Resolve current handles on the server. Scope queries to visible regions and authorized instances. Reject stale references. |
| `physics`, `input` | Register movement queries and named actions. The client maps keys, mouse, touch and gamepad to intents. |
| `ui`, `audio`, `assets` | Present approved local views, effects and resources. Client effects never grant rewards. |
| `network`, `storage` | Validate [mode message schemas](#fw04a-mode-network-api), rate and size. Restrict writes to the module namespace. Keep sockets, credentials and database records private. |

**Acceptance.** A newcomer completes the sign tutorial without private guidance. Trace its implementation to [`createSignWithText`](../src/ts/server/controllerUtils.ts) and [`sayTo`](../src/ts/server/chat.ts). Verify the first SDK example with the real engine and an isolated test. A maintainer can find the movement path and its checks from the same index. Publish migration notes when changing a supported signature.

## FW02 Modes and lifecycle

**Current contract.** The optional `mode` field in [`ServerConfig`](../src/ts/server/adminInterfaces.ts) selects the game. Omitted or `town` selects the existing startup path. Only `expedition` opts in. Reject other explicit values before admission. This fragment belongs to a second entry in [`servers[]`](../config-template.json). Supply the normal host, port, path and other deployment fields separately.

```json
{
  "id": "demo",
  "name": "Expedition",
  "mode": "expedition"
}
```

1. Keep the existing server entry and ID. Run the demo separately using the current [multiple-process model](../README.md#starting-as-multiple-processes). The operator selects the mode. Players use Play to pick a server. A single town installation has no demo entry.
2. Select the mode from [static imports](../src/ts/modes/server.ts) and call its map setup in [`start`](../src/ts/server/start.ts). Share terrain loading, initialization, timing and the update loop. Preserve the original town order, flags and sample development maps. Only create the Expedition map and its controllers in the demo. Avoid import-time registration or timers.
3. Give Expedition its own public map, spawn and minimap. Keep town seasonal tile edits and town-only travel destinations confined to town. Check [`joinClientToWorld`](../src/ts/server/world.ts) before resolving saved map IDs. Unavailable maps need a safe demo spawn. Never load or rewrite account house and island slots through demo actions.
4. Reuse the [controller lifecycle](../src/ts/server/serverInterfaces.ts). Keep timers and handlers with their map, remove them on teardown and invalidate stale references after travel. Check the actual map instance, target, player, permissions, range and limits before each mutation and again after a delay.

**Acceptance.** Boot an unchanged config in a normal build. Verify chat, parties, editor access, island saves, cave return, season change and reconnect. Add the demo with its own ID. Visit both servers with the same character, restart and rejoin. Verify independent spawns and untouched town saves. Reject a misspelled mode. Remove the demo entry and confirm the original server still works.

## FW02B Mode isolation

An author can add a server with a map, spawn and clickable sign by editing one mode folder, one static registration and a local server entry. Editing a reward or adding a resource with existing art stays inside the folder. A new object type also needs explicit shared and client registration under `modes/`. The engine supplies the operations. It has no list of Expedition rules or objects.

Use the [proposed layout](#proposed-source-layout) and [original implementation prompt](https://github.com/Shark-vil/pony-town-redux/blob/7ac5e9a0adcf8c39bdb1032aed9cff1d85e4e81d/plans/framework-mode-isolation-prompt.md). Keep direct TypeScript imports, the current Play selector and one coordinated build. Reviewed mode code runs with the privileges of its host. Folder boundaries provide organization and build checks. Runtime discovery, sandboxing and independent installation belong to [FW08](#fw08-distribution-and-isolation).

### FW02B.1 Server and lifecycle

1. Give [`validateServerModes`](../src/ts/modes/server.ts), [`ServerConfig`](../src/ts/server/adminInterfaces.ts) and [`start`](../src/ts/server/start.ts) one source for valid mode IDs. Reject duplicate registrations and unknown modes before admission. Multiple servers may select the same mode. Preserve existing town IDs and the extra checks on optional server IDs. Selecting a mode must never change the server ID used for saves.
2. Keep [`installTown`](../src/ts/server/maps/town.ts) as the default entry with its current map order and development, beta and test gates. Leave town maps in place. Move Expedition's server files together. Give the selected mode responsibility for map setup, named interactions, seasonal tile edits and access to private destinations. Keep common season updates, admission, authorization, timing and teardown in the engine. New modes start without town travel privileges.
3. Resolve the mode once at startup. Never create maps, bags, handlers or timers on import. Scope state to the live map and revalidate interactions after travel or reconnect. Expose the operations for the walkthrough through documented server SDK exports. Start with creating a map, setting its spawn and placing a sign. Reuse existing helpers where their contracts fit.
4. Extend [architecture checks](../tools/check-architecture.cjs) and their tests as each new path appears. Check source and emitted imports, including transitive dependencies and the actual server and browser entry points.

**Acceptance.** Repeat [FW02](#fw02-modes-and-lifecycle) and [FW04](#fw04-gameplay-modules). Two instances keep separate resources, bags and timers. Disposing one cancels its pending returns. Town gains no demo interactions. No Expedition ID checks remain in generic startup, configuration or [`World`](../src/ts/server/world.ts).

### FW02B.2 Content and views

1. Move the pine definition out of the [base catalog](../src/ts/common/entities.ts), its binding out of the [base views](../src/ts/client/entityViews.ts) and its specific requirements out of [`generateGameData`](../src/ts/tools/game-data.ts). Pass mode definitions through the existing registration and validation paths. Keep [`Place`](../src/ts/server/sdk.ts) typed without maintaining a second list of mode objects in the SDK. Preserve working recipes and document any import changes.
2. Build one deterministic catalog for **all** servers, including town with the demo disabled. Preserve slots 0–712 and `expedition:branch_pine` at 713. Only a live Expedition placement grants wood. A saved pine remains decorative. Keep packet layouts, version checks, names and slot bytes compatible. Removing a server entry must never remove a saved type.
3. Cover moved files in sprite cache invalidation, clean generation, incremental builds, watches and packaging. Keep server code out of the client, browser dependencies out of the server and both platforms out of shared definitions. Add failing import fixtures. Check bootstrap order on a clean checkout without generated gameplay data.

**Acceptance.** Repeat [FW03](#fw03-content-and-compatibility) and the [Orchard comparison](framework-log.md#select-an-asset-pack). Prove identical IDs, collision, rewards, seasonal views and save recovery before and after the move. Duplicate keys, overflow, missing views and invalid sprite data must still fail before replacing a valid build.

### FW02B.3 Author walkthrough

Follow [Add a server-only mode](../docs/guide/mode.md) from the [local production preview](../docs/README.md#build-the-documentation) in a disposable checkout. Use documented SDK exports to add a temporary server-only mode with a spawn and sign. Register it, rebuild and enter it through Play. Verify a private reply, reconnect and isolation from both existing servers. Then remove the test mode, registration and server entry, rebuild and rejoin town and Expedition.

**Acceptance.** Record the exact files touched. The new mode needs no engine, SDK, generator, build configuration or client edits. Change the Expedition reward and pine delay independently inside its folder and undo both. Verify the [guide, API and source links](#documentation-is-part-of-the-feature) in the production preview. Keep the recipe and regression coverage. Ship only town and Expedition.

## FW02C Script hot reload in development

**Deliverable.** In a [development session](../README.md#running-in-development-compiles-faster-and-has-extra-tools), save a trusted server script in a registered mode and try the new behavior immediately in Play. Keep the server, map and browser running. Start with [Expedition's reward and regrowth examples](../src/ts/modes/expedition/README.md). Keep static registration and the coordinated production build. Leave third-party scripts to [FW08](#fw08-distribution-and-isolation).

1. **Watch the source.** The [development manager](../tools/dev-server.cjs) waits for [Gulp](../gulpfile.js) to generate sources before starting both compilers. The [host watch project](../tsconfig.dev.json) uses `noEmitOnError` and excludes the worker and its rules. The [separate checker](../src/ts/server/scripts/compiler.ts) owns those edits. The [clean build](../tsconfig.json) still includes everything. Include imported helpers, renames and deletions. Combine rapid saves and let only the newest revision take effect. Explain when a registry, protocol, asset or incompatible state change requires a rebuild or restart.
2. **Check before applying.** Follow the [developer walkthrough](../docs/README.md#reload-a-rule). Compile affected files off the game loop. Check syntax, types, imports and mode initialization against a disposable map. Run reloadable code in a separate process with time limits, including handlers invoked later. Keep live state on the server. Validate proposed changes before committing them so a throw, timeout or process exit cannot leave a partial reward or stop the game.
3. **Switch between ticks.** Replace handlers together. Preserve connections, positions, private inventories, chest contents and outstanding respawn deadlines. Retire old listeners and ignore late results. If validation fails, keep the current version. If a new handler fails during play, discard that operation and restore the last working version. Report which version is active and retry on the next save.
4. **Notify the developer.** Update one [in-game notification](../src/ts/components/shared/notification/notification-list.pug) per revision without stealing focus. Show **Compiling**, **Success**, **Warning** or **Error** and whether the edit took effect. Preserve warnings on success. Use `console.info`, `console.warn` and `console.error` in the browser. Include the mode, revision, relative source file, line, column, message and mapped stack when available. Render diagnostics as plain text. [Deliver reports](../src/ts/modes/expedition/server/gathering.ts) only to connected players with the `dev` role in the affected map outside player view. Omit secrets. Disable the watcher and diagnostic channel in production.

**Acceptance.** Extend the [development manager](../tools/dev-server.test.cjs) and [world tests](../src/ts/tests/server/world.spec.ts). Use two Play sessions in BrowserMCP. Change the leafy reward from 2 to 3 and the pine delay from 8 to 5 seconds separately, then restore both. Measure save-to-apply time against a restart. Check the popup and console for a warning, syntax and type errors, a missing import, an exception on Use and a timeout. Save a fix while a previous check is running. Confirm only the latest revision can be applied, both clients stay connected, one pine returns and each reward pays once. Verify ordinary players receive no diagnostics and repeat the access check in production.

## FW03 Content and compatibility

**Deliverable.** Add a new kind of tree with distinct gameplay using the existing shared catalog and client views. A reskin alone belongs to [asset selection](#asset-packs). Reuse standard types for the first Expedition prototype. A normal change to the number of items harvested must not require a new entity ID, protocol field, art build or dependency resolver.

### One object, three identities

```mermaid
flowchart LR
    Packs["Source definitions"] --> Check["Build together"]
    Check --> Map["Deterministic type table"]
    Map --> Server["Server rules"]
    Map --> Views["Client views"]
    Server --> Match{"Compatible?"}
    Views --> Match
    Match -->|Yes| Join["Join"]
    Match -->|No| Stop["Report mismatch"]
```

| Identity | Example | Lifetime |
| --- | --- | --- |
| Content key | `expedition:branch_pine` | Persistent across saves and builds. Preserve existing unqualified base names and document aliases when renaming content. |
| Wire type | `713` | Compact agreed value for this catalog. Preserve the base prefix, append new types deterministically and reject overflow. |
| Live entity | `entityId` | Server-assigned reference to one tree in one live world. Re-resolve the target before each mutation. |

**Build.** Compose gameplay definitions with [mixins](../src/ts/common/mixins.ts) and [colliders](../src/ts/common/colliders.ts). Bind [client views](../src/ts/client/entityViews.ts) by the same key. Feed source art through [`generateGameData`](../src/ts/tools/game-data.ts) and the [sprite pipeline](../gulpfile.js). Check atlas references, origins, bounds, palettes, generated `gameplay.ts` and `terrain.bin` together. The server must run without loading graphics.

**Network.** A server mapping 714 to a cart and a client mapping it to a tree would disagree about the same packet. Keep client and server on the same verified build for joins and reconnects. Check the catalog and asset references during that build. Reject incompatible builds with a recovery message. Keep [request](../src/ts/common/serverContracts.ts) and [callback](../src/ts/common/clientContracts.ts) order, enum values and existing bit layouts. Append any required methods. Update [`writeOneUpdate`](../src/ts/common/encoders/updateEncoder.ts) and [`readOneUpdate`](../src/ts/common/encoders/updateDecoder.ts) together if a new field is necessary.

**Persistence.** Reuse existing names in map and character saves. Keep new permanent keys stable. Audit nested references before any format change. Validate and migrate a copy. On unknown content, retain the original slot and current layout, report the missing key and offer retry after restoring the matching build.

**Acceptance.** Round-trip an old map and a new object in a disposable fixture. Compare base IDs and two client views. Exercise missing content, duplicate keys and mismatched builds. Preserve original bytes on failure. Keep catalog agreement in the coordinated build and existing version checks until independent distribution justifies a new negotiation protocol.

## FW04 Gameplay modules

**Deliverable.** Assemble [Expedition](#expedition) from three ordinary TypeScript modules. Use existing map, pickup and interaction helpers where appropriate. Keep the first test in memory and document when it resets. See [the implementation](../src/ts/modes/expedition/server/index.ts). The original sketch below illustrates composition. The shipped SDK binds placements through `createInteractions`.

```typescript
import { createInventory } from './inventory';
import { placeGatheringSpots } from './gathering';
import { placeChest } from './chest';

const woodPerHarvest = 2;

export function setupExpedition(map: ModeMap) {
	const inventory = createInventory();
	placeGatheringSpots(map, inventory, { woodPerHarvest });
	placeChest(map, inventory);
}
```

**How the parts fit.** The host supplies a map-scoped SDK context (`ModeMap` in the sketch). Gathering owns the availability and respawn of each resource. Inventory owns counts, capacity and validated transfers. The chest owns shared state and uses inventory for the transfer. A private message reports the result. Only visible changes go to observers. Neither feature reaches into a live account.

**Exercise.** Change one constant and verify the new count. Remove the `placeChest` call and its unused import. Gathering and inventory must still work, and no chest should appear. Reconnect the call. Demonstrate why composition is useful before adding any plugin mechanism.

### Possible extensions to the same example

The following capabilities are candidates for later iterations. Keep the first playable loop small. Further features should reuse the same example or be left to downstream authors.

| Module | Responsibilities | Required check |
| --- | --- | --- |
| Inventory and equipment | Item stacks, capacity, transfers, held item, tool slots and persistent ownership. | A full bag or repeated transfer cannot lose or duplicate an item. |
| Resources and crafting | Harvest tools, cooldowns, recipes and respawn per map instance. | Consume materials and deliver the result together. Restore the resource once. |
| Economy and traders | Balances, prices, stock, offers and receipts. | Revalidate the quote, distance and balance at confirmation. Cancel safely on disconnect. |
| NPC, quests and professions | Dialogue branches, quest state, skill progress and rewards. | Rejoining restores progress. Replaying a completed step cannot issue another reward. |
| Attributes, health and combat | Server-owned stats, equipment effects and damage rules per mode. | Pony Town players take no damage with combat disabled. Test movement and weapons in FW07. |

**Acceptance.** Two players gather, deposit and withdraw a known quantity. Race for the last item. The total must balance with one successful withdrawal. A player on a different map cannot trigger the chest. Disconnect, dispose the map and verify cleanup. Confirm that the base game gained no inventory, combat controls or new persistent fields.

## FW04A Mode network API

**Goal.** Let a mode author add a typed exchange entirely in the mode folder after normal registration. Keep [Native networking](../docs/guide/network.md) supported. Existing gameplay, editor, admin and region code can continue using their contracts. No mandatory migration or second connection.

**Today.** [GameServer](../src/ts/common/serverContracts.ts) declares client requests and [GameClient](../src/ts/common/clientContracts.ts) declares callbacks. [ServerActions](../src/ts/server/serverActions.ts) resolves the sender. [ClientActions](../src/ts/client/clientActions.ts) applies replies and updates. Native already supports promises, binary fields and per-method limits. The [mode channel](../docs/guide/network-sdk.md) carries commands, requests, events and current values through two fixed requests and one fixed callback. The [Native exercise](../docs/guide/network-native.md) implements the same chest with explicit methods. A contract edit needs a coordinated build. See the [comparison and packet order](framework-log.md#preserve-callback-order-and-character-lifetimes).

### FW04A.1 Contracts and events

- Define a portable contract once in the mode's `shared/` folder. Derive TypeScript payloads and runtime readers from the same bounded schema. Include a stable namespaced ID, version, direction and limits. Support integers with explicit widths, finite numbers, booleans, bounded text, bytes, lists and records. Reject duplicate IDs, incompatible schemas, unknown fields, excessive nesting and malformed lengths before dispatch.
- Use static registration and the existing game socket. Compare generated Native methods with a small fixed set of typed entry points. Select the simplest design that preserves [packet fixtures](../src/ts/tests/server/protocolCompatibility.spec.ts), including optional development callbacks, and avoids per-message engine edits. Check version mismatch at join. Changing wire contracts requires a coordinated build. Keep high-frequency region packets on their current path.
- Register handlers on their own side. Dispose them with the owning session, map or world. A client sends only to its server. Resolve the sender there and check mode, instance, rights, target, range, payload and per-connection and per-message budgets. Never dispatch arbitrary property names. Keep admin and developer traffic separate.
- Offer send to one, a deduplicated list, the current map instance, nearby observers and all ready clients in this world. Apply visibility and eligibility at delivery. Use existing subscriptions for nearby recipients. Test an overlapping list, a different private instance, a player in transit and two servers using the same mode.

### FW04A.2 Requests and state

- Implement typed request and response handlers over the existing promise mechanism where possible. Separate refusal, timeout, disconnect and version errors. Bound pending work and response sizes. Match out-of-order replies, cancel on disposal and ignore stale results. Revalidate before delayed writes. A timeout does not prove a write failed. Reconcile or deduplicate retries of mutations.
- Offer opt-in server-owned replicated values with explicit visibility and a client change callback. Start with an owner-only bag count and a chest count visible to one instance. Send an initial snapshot on entry, ordered changes and a fresh snapshot on reconnect. Clear stale values on transfer, loss of visibility or disposal. Bound update rate and bytes. Keep durable saves separate. Defer collection helpers until a recipe needs them.

### FW04A.3 Author walkthrough and acceptance

Extend the [Network API tutorials](../docs/guide/network.md#network-api-tutorials) with runnable examples for each new public operation. Keep the [Native RPC](../docs/guide/network-rpc.md) and [recipient](../docs/guide/network-state.md) paths side by side with SDK equivalents. Link generated references, prerequisites, delivery guarantees, limits, failure handling, cleanup and rollback. Label proposals until shipped.

In a disposable mode, send a one-way ready event, query chest capacity, transfer the last item once under contention and display private and shared counts. Observe each audience from independent Play sessions, including a non-recipient. Exercise late join, travel, timeout, duplicate requests, conflicting versions, disconnect and repeated teardown. Compare bytes, allocations, tick time and pending handlers against Native under the same workload. Verify existing Native RPC, chat, map editing, reconnect and [recipient visibility](../src/ts/tests/common/encoders/updateEncoder.spec.ts) in development and production. Remove the sample, rebuild and rejoin both original servers.

## FW05 Redux Studio

**Deliverable.** Create a reusable prefab, place it twice and preview the result without editing internal TypeScript. Resolve previews and exports against the selected [asset pack](#asset-packs), including its license information. Start from the existing [ToolsEntity](../src/ts/components/tools/tools-entity/tools-entity.ts), [collision](../src/ts/components/tools/tools-collisions/), [map](../src/ts/components/tools/tools-map/), [animation](../src/ts/components/tools/tools-animation/), [palette](../src/ts/components/tools/tools-palette/) and [sprite sheet](../src/ts/components/tools/tools-sheet/) tools.

In [Studio](../docs/guide/studio.md), start with the atlas selected for the build. The [comparison](audits/fw053-reference.md#studio-results) records which controls translate to Play and where preview results differ. Studio exports reviewed TypeScript for a new catalog key or a versioned trader file for an approved sprite. A creator with Bind imports the trader into the object inspector. Publishing stores its values with that copy. [Two placements and grant changes](framework-log.md#studio-trader-and-grant-replay) exercise this boundary.

```mermaid
flowchart LR
    Assets["Assets and prefabs"] --> Scene["Map and hierarchy"]
    Scene --> Edit["Inspector and Blueprint"]
    Edit --> Preview["Preview in isolation"]
    Preview -->|Fix| Edit
    Preview -->|Publish| Build["Validated content pack"]
```

1. **Import.** Select an image or atlas entry. Set the origin, draw order, palette, grip, seasonal variants, light and animation frames. Validate dimensions, provenance and required files.
2. **Geometry.** Draw or adjust collision shapes, flight blocking, platforms, interaction areas and triggers. Offer automatic suggestions with manual correction. Preview walking, flying and holding at game scale.
3. **Behavior.** Attach components, dialogues and graphs. Save a trader with a sprite, interaction area, conversation and stock as a versioned prefab. Keep instance overrides separate. Support undo, redo, draft recovery and explicit publishing.
4. **Test.** Start and stop an isolated preview. Show invalid references in the inspector and execution errors in the console. Compare lighting, occlusion and collisions with live play before publishing. Follow [UI](../SPEC_UI.md) and [game design](../SPEC_GAME_DESIGN.md) standards.

**Access.** Studio authors manage local projects, assets, scripts and debugging. In-game creators see only authorized maps, prefabs and operations. Keep island building, map editing and [developer diagnostics](#fw02c-script-hot-reload-in-development) as separate permissions.

### Sprite editor integration

**FW05.3 · Sprite authoring.** Aim for functional parity in Redux Studio. Start with the existing web tools and renderer. Compare a separate local utility using the same fixture if folder access, export, packaging or licensing warrants it. Record the choice and any gaps against the [integration checklist](framework-completion-prompt.md#4-sprite-authoring-and-studio). A file importer alone leaves this card open.

Evaluate [zaxa651’s editor](https://github.com/zaxa651/pony-town-sprite-editor) at revision `ac85517`. The [preview builder](https://github.com/zaxa651/pony-town-sprite-editor/blob/ac85517bad60b73a0bb5ea4bb0a0f28f9ab56aae/scripts/build-engine-preview.cjs) expects a different source layout and instruments `registerMix`. Redux separates `register` from view binding. Prefer an independent importer for the [version 3 project data](https://github.com/zaxa651/pony-town-sprite-editor/blob/ac85517bad60b73a0bb5ea4bb0a0f28f9ab56aae/editor.js).

- Map only supported fields such as `sprite`, `boxes`, `ox`, `oy`, `palette` and `fps`. Validate coordinates, sizes and references. Report unsupported behavior. Never evaluate `extraCode`, mixin expressions or imported scripts. Leave the draft intact on failure.
- A separate fork is an alternative subject to the [editor license](https://github.com/zaxa651/pony-town-sprite-editor/blob/ac85517bad60b73a0bb5ea4bb0a0f28f9ab56aae/LICENSE.md). Review attribution, public corresponding source, change notices, same-license distribution and commercial restrictions before reuse. Keep [Redux code and asset terms](../README.md#licensing) distinct. Track credit and license per pack. Support replacement of the bundled artwork and music.

**Acceptance.** Round-trip a supported fixture and compare anchors, interaction bounds, collision masks and palette on two clients. Reject an invalid file without losing edits. Edit one trader instance without changing its neighbor. Stop the preview without touching a live map. Test mouse, keyboard, touch, focus and unauthorized edits.

### FW05.1 In-game map editor

See the [walkthrough](../docs/README.md#edit-a-map), [bounds and collision checks](../src/ts/server/editorLayout.ts) and [versioned storage](../src/ts/server/editorStorage.ts). Placement IDs and paint form a layer over the mode and the current private save. The previous layer can replace the live one at a new revision. Each map keeps its own grants across rollback.

**Deliverable.** Give [admins and owners](../src/ts/common/accountUtils.ts) an in-game **Map editor** entry for every map in development and production. Include town, caves, private houses and islands, Expedition and future modes. Let other users enter and leave the same editor for maps where they hold an explicit grant. Show the server, map and instance being edited. Keep changes to one private instance separate from its template and other copies.

1. **Authorize every edit.** Use the [Settings entry](../src/ts/components/shared/settings-box/settings-box.pug) and [server-checked grants](../src/ts/server/mapEditor.ts) in both builds. The [old panel and commands](framework-log.md#before-script-reload-and-map-editing) no longer change the live map. Check edit, action binding and publish rights separately. Recheck identity, target, map, revision and current grants on every request. Preserve existing owner, guest and party rules for island building.
2. **Edit a draft.** Reuse the [`BuildBox` palette](../src/ts/components/shared/build-box/build-box.pug) and [`ToolsMap` preview](../src/ts/components/tools/tools-map/). Combine a grid and object inspector like the StarCraft II and Warcraft III editors with direct placement and quick playtesting as in The Sims and Trackmania. Pan and zoom, paint terrain, place, move or remove objects and edit a selected object's sprite, label, collision and interaction area. Support undo, redo, isolated playtesting and exit without publishing.
3. **Resize the playable area.** Let the author expand or shrink from a chosen edge. Show the new bounds and list affected objects, spawns, exits, triggers and players before cropping. Require confirmation for removals and resolve invalid destinations or occupied tiles before applying. Enforce [region and coordinate limits in `createServerMap`](../src/ts/server/serverMap.ts). Update terrain, collision, region subscriptions and the minimap together.
4. **Publish and recover.** Clear pre-subscription removals on first load and replacement. Reproduce the [furnished-house diagnostic](audits/furnished-region-updates.md) on the baseline and verify a clean initial region snapshot. Validate the whole draft before replacing a version. Reject stale edits and retain the last published map for rollback. Persist dimensions, objects and bindings across reload and restart. [`parseSavedMap`](../src/ts/server/serverMap.ts) checks legacy slots against their original template dimensions. Validate saved bounds before creating regions and keep older furnished saves readable through [`manageMapSlot`](../src/ts/server/mapSlots.ts). Leave the live map and original save intact on failure.

**Acceptance.** Extend the [map](../src/ts/tests/server/serverMap.spec.ts) and [slot](../src/ts/tests/server/mapSlots.spec.ts) fixtures. In both builds use two BrowserMCP sessions through Play. As an admin, edit a public map, a private instance and a mode map. Grant a second user one map, try a different map, revoke access mid-edit and replay a stale request. Check keyboard, mouse, touch and focus. Cancel a crop, resolve a blocked spawn, publish a resize in each direction and verify movement, collisions and exits on both clients. Restart, reload an older save and roll back. Check that other instances stayed unchanged.

#### Edit existing scenes

The [in-game editor](../docs/guide/editor.md) uses stable, map-local sites. Builders register the parts and their behavior. The [server](../src/ts/server/editorLayout.ts) checks the projected scene, saves one revision and then installs the changed groups. [Scene adapters](../src/ts/server/editorScenery.ts) cover trees and props, benches, fences with lights and cats, a growing carrot field, signs, lantern boxes and carts. [Crossings](../src/ts/server/editorDocks.ts) include the bridge, the pier and the island boats. Expedition exposes [grouped native interactions](../src/ts/tests/server/interactionSites.spec.ts). A duplicate owns its own controllers, item returns and group state. Reset draft, Restore original, Restore map defaults and live rollback have [different scopes](../docs/guide/editor.md#restore-one-object-or-the-map).

[Raise, Lower and Step](../docs/guide/editor.md#raise-a-terrace) work at one height. The generator owns the cliff faces. Hand-built cliffs and the private building tools keep their own rules. A site with no registered owner stays fixed. Remaining cases include scattered plants, separate seasonal events, roaming animals and other map scripts. Keep the 768-site limit and measure scene size before extending Town.

**Acceptance for each new family.** Describe the stable key, attachments and dormant parts. Verify selection, movement, duplication, configuration, removal, reset and undo. On two clients check collision, interactions, blocked positions, permissions, restart across seasons and rollback. Remove the entire group and show that its callbacks and timers stop. Include controller cleanup, crop and partial publication failure cases. Keep physical touch and software keyboard checks open until tested on a device.

### FW05.2 Object actions

Try [two barrels](../docs/README.md#bind-use-to-one-object) with **Read sign** or [register a one-use coin](../docs/README.md#try-the-one-use-coin) in a disposable checkout. The [server checks](../src/ts/tests/server/mapEditor.spec.ts) cover the [operation contract](#operation-contract-for-use) independently of the planned graph editor.

**Deliverable.** In the inspector select one placed object, choose an event, pick a registered action and fill in typed arguments. For example, bind **Use → `AddCoinToPlayer(actor, 1)`** to one of two objects with the same sprite. The second stays decorative. Supply the coin operation as a test fixture. Authors can reuse actions without writing code or editing the engine.

- Store stable object, event and operation IDs with the arguments in the map revision. Keep instance overrides separate from shared artwork and prefab defaults. List only operations the mode exposes and the author may bind. Never evaluate method names or code supplied by the client.
- Resolve the actor from the session on the server. At use time check the map instance, target, range, player eligibility, argument limits and any cooldown. Commit a one-use reward once even under simultaneous clicks. Reject missing or incompatible operations before publication and identify the object and field in the inspector.

**Acceptance.** Publish, restart and use both copies with two players. Only the bound copy rewards the interacting player. Test a race for a single reward, a distant click, a forged amount and a missing operation. Verify that failed edits preserve the working binding. Remove the binding and confirm the object is decorative again.

## FW06 Blueprint

**Deliverable.** Model a locked reward chest in Expedition as a graph. The editor connects typed value ports separately from execution order. The server interprets validated JSON using the same registered operations as TypeScript. A module supplies its node definitions, permissions, data types and descriptions once.

Follow [Build a locked reward chest](../docs/guide/blueprint.md) and compare [the two implementations in Play](framework-log.md#blueprint-and-direct-use-in-play). See [publication and pending actions](framework-log.md#publication-and-pending-actions) for recovery tests.

### Logic and SDK coverage

The [Use v1 reward exercise](../docs/guide/blueprint.md) covers the original FW06 case. [Logic](../docs/guide/logic.md) extends Blueprint to multiple events, typed values, scoped variables, bounded loops, messages, live objects and personal panels. Both canvases use a compatible-pin search, history and isolated preview. Published changes need the same map permissions as direct Use. A graph may call a versioned operation for the current Use attempt. The [code and graph races](framework-log.md#race-with-the-same-registered-reward) exercise that common path.

Keep the extension open. The [inventory](../docs/guide/sdk-and-blueprint.md#what-has-a-counterpart) identifies the remaining code-only functions and trusted host operations. Engine callbacks, custom channel registrations, native factories and reading private results need explicit decisions. A general TypeScript importer is outside the graph format. Compare edits to a complete SDK draft using the [catalog tests](../src/ts/tests/server/sdkCatalog.spec.ts).

**Acceptance for another operation.** Give the same registered implementation a stable ID, version, side, typed ports, limits, lifecycle, authorization, errors, catalog entry and code counterpart. Verify accepted and refused calls, disposal, stale references and recipient visibility in a linked SDK and Blueprint example. Preserve old records or explain recovery on refusal. Recheck the rendered reference and both Play sessions.

### Operation contract for Use

A [placed copy](../src/ts/common/mapEditor.ts) has a stable ID within its map instance. **Decorative** omits a binding. **Use** stores one `entity.interact` binding with a direct operation or a graph and one named argument. For example, `core.readSign` takes `text` (1–96 characters). The [test fixture](../src/ts/tests/server/fixtures/coin.ts) registers `fixture.addCoinToPlayer` with integer `amount` fixed at 1. [RegisteredOperation](../src/ts/server/mapActions.ts) defines text, integer and trader offer fields. Stable IDs are independent of labels, sprites and runtime entity numbers.

The author needs Edit and Bind on the target. Publishing also needs Publish. Recheck access and resolve the mode's operation and field limits before storage, on load and on rollback. Reject unavailable operations. On Use derive the actor from the connection and the target from the live copy. Validate the current instance, distance, eligibility, typed argument, claim and cooldown on the server. A synchronous success commits once and returns a private reply. A declined call changes nothing. The fixture's one-use claim lasts for the current map load, including publication and rollback.

The [graph reader](../src/ts/common/blueprint.ts) checks a closed set of typed ports for each registered operation. The [server](../src/ts/server/mapActions.ts) supplies the actor and target. It rejects a binding that also has a direct operation. A delayed graph rechecks the live binding, operation, map, character and range before it can commit. Old direct bindings without version fields use version 1.

### Graph acceptance case

Let the [object inspector](#fw052-object-actions) route **Use** to a graph through `entity.interact` in place of a direct action. Pass the same actor and target and reuse the operation registry and permission checks. Replace the coin binding with an equivalent graph, compare accepted and rejected clicks and verify that the old binding never fires alongside the graph.

```mermaid
flowchart TD
    Click["Interact"] --> Open{"Server validates chest, key, range and capacity"}
    Open -->|Allowed| Grant["Remove key, open chest and grant reward atomically"]
    Grant --> Effects["Replicate state and play sound"]
    Open -->|Rejected| Help["Explain denial and keep state unchanged"]
```

The chest is shared within one map instance. Validate range, permission, key ownership, unopened state and available inventory capacity as one server operation. Commit key consumption, the opened state and the reward together. Emit sound and visual effects after success. Two simultaneous users must never receive the same reward.

| Proposed node families beyond Use v1 | Examples, including the current subset |
| --- | --- |
| Events and time | Interact, spawn, enter area, delay, cooldown and owner-bound timer. |
| Logic and data | Branch, compare, AND, OR, scoped get/set, arithmetic, distance and bounded random values. |
| Player and world | Query position, teleport, spawn, destroy, set state, time and weather when allowed. |
| Modules and presentation | Check inventory, give or remove items, complete a trade, show a dialog, notify and play a sound. |

**Format.** The following object is the complete binding stored on one placed copy. Execution and typed values have separate edges. Use the inspector's draft export for editing. Keep layout and preview state out of the published binding.

```json
{
  "event": "entity.interact",
  "graph": {
    "schema": 1,
    "id": "market-chest",
    "nodes": [
      { "id": "use", "op": "entity.interact", "version": 1 },
      { "id": "input", "op": "integer", "version": 1 },
      { "id": "action", "op": "expedition.tryOpenChest", "version": 1 }
    ],
    "delay": 0,
    "requires": { "module": "expedition", "version": 1 },
    "execution": [
      ["use.next", "action.exec"]
    ],
    "values": [
      ["use.actor", "action.actor"],
      ["use.target", "action.target"],
      ["input.value", "action.wood"]
    ]
  },
  "args": { "wood": 3 }
}
```

**Runtime.** Use v1 allows three steps or four with a wait. An event resolves one typed input for one action. Each client can have one pending delay of 1–10 seconds. A Use v1 graph cannot start another graph, loop or allocate an entity. Neither schema accepts a socket or imported code. Import, publication and load check the schema, versions, operation, argument and ports. The [local debugger](../src/ts/components/shared/map-editor/blueprint-editor.ts) can pause and step through test values. It cannot pause the server.

**Acceptance.** Replay the same input sequence against TypeScript and Blueprint. Compare inventory, chest state, notifications and observers for success, missing key, full inventory, a race and a disconnect. Reject an oversized graph without delaying other maps. A creator must also build a door, teleport or NPC dialog without writing code.

## FW07 Physics, combat and vehicles

**Deliverable.** Extend movement to objects with their own shapes. Test a target range and a two-seat cart before committing to general rigid-body physics. Keep the existing [movement path](../src/ts/server/move.ts) for normal walking until parity is proven.

| Step | Build | Prove |
| --- | --- | --- |
| Kinematic | Shape queries, walking, flight, water, acceleration, sliding, seats and steering. | A bicycle, cart or boat respects its footprint and travel surface. Existing ponies can still stand, sit and land. |
| Dynamic | Knockback, pushing, moving obstacles and swept projectile checks. | Fast projectiles do not skip a thin wall. Nearby observers agree on hit and movement results. |
| Rigid bodies | Evaluate mass, rotation, impulses and joints only for a demonstrated mode need. | Measure CPU, bandwidth and stability before choosing a library or enabling the feature. |

The [disposable range](../src/ts/tests/server/fixtures/range.ts) uses ordinary typed functions. [Two Play sessions](audits/fw07-range.md#moving-obstacle-and-map-transfer) checked shots, a moving obstacle, boarding, private storage, travel and driver disconnect. [Matched trials](audits/fw07-range.md#matched-replay-with-separated-seats) kept the 100 ms interval. The cart follows a straight lane and the practice target moves on a short rail. Neither needs a rigid body. No weapons, vehicle controls or physics library ship in town.

The following sketches illustrate possible component syntax. The [tests](../src/ts/tests/server/range.spec.ts) use the fixture directly.

```typescript
defineItem({
	id: 'combat:revolver',
	components: [
		Equippable(),
		RangedWeapon({ damage: 20, range: 12, cooldown: 0.5 }),
		Magazine({ capacity: 6, ammo: 'combat:ammo' })
	]
});

defineEntity({
	id: 'vehicles:cart',
	components: [
		Sprite('cart'), Collider.rect(-24, -8, 48, 16),
		Vehicle({ maxSpeed: 8, acceleration: 2 }),
		Seats(2), Storage(12)
	]
});
```

**Combat.** Start with a practice target, then melee, immediate line-of-sight hits and finally traveling projectiles. The server checks equipped item, aim, ammunition, cooldown in seconds, range in tiles, obstacles, target eligibility and mode rules. Replicate the confirmed outcome and play appropriate effects.

**Vehicles.** Define speed in tiles per second and acceleration in tiles per second squared. One driver controls the vehicle. Passengers inherit its position and cannot steer. Resolve competing seat requests, safe dismount, storage ownership, transitions and driver disconnect on the server.

**Acceptance.** Measure before changing the 100 ms server interval. Test fixed physics substeps with bounded catch-up if needed. Compare client prediction, authoritative reconciliation and remote interpolation under latency and packet jitter. Record tick and delivery percentiles, missed deadlines, CPU, memory, traffic and correction frequency under matched workloads. Verify a blocked shot, simultaneous boarding and a driver disconnect from both clients.

## FW08 Distribution and isolation

The [removable mode build](framework/modes/FW09-removable-modes.md) and [local manager](framework/modes/FW15-mode-manager.md) address the later requirement to omit either bundled example without editing host source. They retain reviewed code and coordinated builds. The runtime trust decision below still applies.

**Decision.** Use direct imports and a coordinated build. The [installation and upgrade trial](../docs/guide/distribution.md#evaluation) covered a duplicate registration, an incompatible source update, restoration, a stale client and a two-player rollback. Meadow needed one import and a static registration. No second project required a shared package. Keep [artwork in packs](#asset-packs) and runtime downloads, a marketplace and untrusted execution disabled.

**When a loader is justified.** Record an actual case where an operator must independently install, combine, update and roll back a third-party feature without editing mode source. Compare the steps and failure modes with a direct import. Only then specify a manifest, supported API versions, dependency order, conflict diagnostics, permissions, attribution and rollback. Runtime code downloads, a marketplace and untrusted scripting are separate decisions.

| Trust level | Runs where | Required safeguards |
| --- | --- | --- |
| Reviewed TypeScript or JavaScript | Operator-installed server package or reviewed client bundle | Treat server code as having process privileges. Review dependencies and client data access. SDK types alone cannot isolate code. |
| Blueprint | Server interpreter scoped to the owning player or map | Allow listed operations only. Validate permissions, quotas and effects even after a delay. |
| Untrusted user scripts | Future isolated execution service, disabled by default | Grant explicit capabilities, bound time, memory, output and messages. No direct filesystem, network, database, credential or engine access. |

Evaluate a separately constrained runtime such as QuickJS in WebAssembly. [Node’s VM documentation](https://nodejs.org/api/vm.html) rules out using `node:vm` as a security boundary. Require a threat model, resource exhaustion tests and a review before enabling untrusted code. Lua remains optional behind the same operation contracts.

**Acceptance.** Publish a decision with a reproducible installation or upgrade scenario. If ordinary imports suffice, close the evaluation with the simpler guide. If packages are needed, prototype incompatible versions, failed updates and restoration of the last working set before opening a catalog. Keep untrusted execution disabled until its separate isolation checks pass.

## Expedition

**One optional demonstration.** Two players gather wood into personal inventories and exchange it through a shared chest. The first version keeps counters per character in the demo map for its lifetime, including a reconnect. Map disposal or server restart clears them. Tell testers about the reset before entry. Do not write demo data into town saves.

```mermaid
flowchart LR
    Spawn["Enter demo"] --> Gather["Gather wood"] --> Store["Inventory"]
    Store --> Deposit["Deposit"] --> Chest["Shared chest"] --> Take["Withdraw once"]
```

| Milestone | Creator task | Observable result |
| --- | --- | --- |
| FW02 | Join the demo through Play and interact with a sign. | The town server stays unchanged. Rejoining places each character on a valid map. |
| FW04 | Gather, store, withdraw and wait for a resource to return. | A second client sees the resource disappear and return. Only the owner sees personal counts. |
| FW03 | Add a new tree type with its own harvesting rules. | Both clients agree on visuals and collision. The server can restart with the same catalog. |
| FW02B | Change a rule inside Expedition and try a second mode using the guide. | The author can add and remove a server-only mode without editing the engine. |
| FW02C | Save a rule in development, break it and fix it. | Players stay connected. The developer sees which version is active and where the error occurred. |
| FW04A | Query chest capacity and show bag and chest totals. | Only the owner sees the bag. The shared total recovers on reconnect. |
| FW05 | Resize a draft and bind Use on one of two identical objects. | Both clients see the published bounds. Only the selected object runs the action. |
| FW05–FW06 | Use the same map to test a locked reward chest, then implement that variant in Blueprint. | The graph and TypeScript give identical results. The original exchange chest stays available. |

**Later experiments.** Add ore, an axe recipe, a trader or persistent progression one at a time if needed to teach an operation. Keep a single example. Any persistent variant needs a separate storage design and migration checks.

**Final exercise.** Ask an independent creator to add a harvestable using an existing sprite. The SDK recipe should require edits only to the demo. Separately ask a developer to trace and change a movement rule in a fork. Document each missing step and measure how many routine recipes still require engine changes.

## Feasibility and estimates

| Complexity | Features | Main cost |
| --- | --- | --- |
| Low | Custom maps, interactive objects, teleports | Expose existing map and interaction paths safely. |
| Moderate | Items, inventory, economy, NPC, quests, professions, melee and sprite import | Model ownership, atomic operations, authoring tools and saves. |
| High | Stable SDK, mode replication, modes, Blueprint, ranged weapons and vehicles | Define extensible contracts, debugging, simulation and replication. |
| Very high | Live packs, untrusted scripts, rigid bodies and a public catalog | Isolate workloads, moderate content and preserve compatibility across releases. |

**Planning checkpoint.** The earlier time ranges covered a broader platform, including independent package distribution. Re-estimate after FW04 using recorded setup time, files touched, unexpected engine edits and two-client results. Estimate Studio, physics and any package work separately.

## Verification and recovery

Use the [repository setup](../README.md#prerequisites), a disposable database, synthetic accounts and two independent clients. For each milestone record the revision, build flags, enabled modules, exact commands, fixtures, observed behavior and unresolved risks. Link the evidence in the [plan index](README.md#redux-framework) before closing a card.

| Gate | Evidence required |
| --- | --- |
| Architecture and build | From the repository root run `npm run build-sprites` for changed sprite sources or metadata, otherwise `npm run build`. Run `npm run check-architecture -- --compiled`, `node node_modules/typescript/bin/tsc --noEmit` and `npm test`. |
| Catalog and network | Compare [catalog fixtures](../src/ts/tests/server/entityCatalog.spec.ts), [views](../src/ts/tests/client/entityViews.spec.ts), [packet replay](../src/ts/tests/server/protocolCompatibility.spec.ts) and [recipient visibility](../src/ts/tests/common/encoders/updateEncoder.spec.ts). Test Play, admin, reconnect and the workload driver for version changes. |
| Persistence | Follow [A01](audits/A01-character-saves.md) and [A02](audits/A02-house-saves.md) before changing their formats. Extend [map](../src/ts/tests/server/serverMap.spec.ts) and [slot tests](../src/ts/tests/server/mapSlots.spec.ts) for legacy, corrupt, missing-content and current records. |
| Play and performance | Check [movement](../src/ts/tests/server/move.spec.ts), [collision](../src/ts/tests/common/collision.spec.ts) and [world lifecycle](../src/ts/tests/server/world.spec.ts). Inspect the actual UI and console on desktop and touch, including a second observer and an unrelated instance. Repeat [PERF01–02](audits/PERF01-PERF02-baseline.md) with comparable loads. The historical short runs with 2–4 live clients do not establish capacity. |

**Recovery drill.** Retain the last compatible build, configuration and pre-migration backup. On a failed upgrade, suspend writes, restore the matching artifacts and inspect a copy of the save. Verify loaded inventory, map and player state before reopening admission. Preserve any newer records separately for reconciliation.
