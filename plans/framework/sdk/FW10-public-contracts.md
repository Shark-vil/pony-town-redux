# FW10 · Rebuild both examples through public interfaces

[Roadmap](../README.md) · [Priorities and status](../../README.md#mode-authoring-and-verification)

## Evidence and ownership

Start with the [server SDK](../../../src/ts/server/sdk.ts) and [SDK and Blueprint inventory](../../../docs/guide/sdk-and-blueprint.md). [createExpedition](../../../src/ts/modes/expedition/server/index.ts) calls server map and scenery helpers. [startRun](../../../src/ts/modes/survival/server/run.ts) accesses combat, travel, region updates and weapon delivery directly. Moving those imports under a single export would still expose mutable engine state.

| Owner | Proposed responsibility | Example proof |
| --- | --- | --- |
| Engine | Session identity, world mutation, storage, collision, networking, character drawing and cleanup | Removing Survival leaves the default Town player unharmed and unarmed. |
| Public server SDK | Map construction, scoped handles, party membership, transfers, timers, interactions, combat, visibility and cleanup | Two independent parties can enter separate instances and return safely. |
| Shared and client SDK | Validated message types, registered assets, equipment poses, effects, audio, input and declarative views | A teammate sees the same held weapon and shot. A hidden player receives no private state. |
| Example modes | Layouts, reward tables, inventory rules, pathfinding strategy, wave budgets, prices, loadouts and victory conditions | Editing a rule changes only the selected mode. |

## Proposed increments

1. Record each non-public dependency with its caller, required capability, authority, cleanup owner and test. Classify it as an existing public operation, a missing operation or behavior that belongs inside the mode. Document public entry points for server, shared and client code. Check transitive dependencies and emitted imports.
2. Port Expedition one interaction at a time. Start with building a map and placing a sign. Follow with gathering, a shared chest, a trader and editor bindings. Keep the [existing progression lifetime](../../../src/ts/modes/expedition/README.md) and development reload behavior. Race two players for the last resource.
3. Port the Survival lobby, transfer, first wave and teardown before moving the full run. Expose bounded operations for live membership checks, safe map entry, collision queries, weapon registration and recipient-filtered attacks. Let the mode compose these operations. Preserve the existing [standard catalogue](../../../src/ts/common/weapons.ts), custom axe and Piercer.
4. For each operation usable by creators, give SDK and Blueprint the same server handler, version, limits and failure outputs. Mark privileged installation and rendering tasks as code-only in the catalogue. Test stale handles, revoked access, movement during a delay, disconnection and repeat requests. Keep the server responsible for the actor, cost, target and damage.
5. Replace demo-specific client dependencies with public hooks and the [FW11 UI contract](../studio/FW11-ui-editor.md). Verify cleanup on map change, failed join, hot reload and disconnect. Include an author walkthrough with no modifications to host files.

## Acceptance

- Enforce the public import list on both examples, including generated registrations. Prove a fixture importing private world or Angular internals fails with a useful diagnostic. Keep trusted native extensions as a separately documented path.
- Compare the original and migrated examples using the [play matrix](../README.md#acceptance-matrix). Exercise the [paired practice signs](../../../src/ts/modes/survival/server/practice.ts), a two-player claim, a blocked shot and the same purchase from code and a graph. Verify equal outcomes and rejection behavior.
- Run the [SDK catalogue](../../../src/ts/tests/server/sdkCatalog.spec.ts), [channel](../../../src/ts/tests/server/modeNetwork.spec.ts), [combat](../../../src/ts/tests/server/combat.spec.ts) and [Survival](../../../src/ts/tests/server/survival.spec.ts) suites. Compare per-tick work and message volume with the same party sizes and inputs. Publish the resulting coverage table and runnable recipes.
