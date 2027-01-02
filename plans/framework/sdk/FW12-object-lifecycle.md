# FW12 · Distinguish removal, absence and respawn

[Roadmap](../README.md) · [Priorities and status](../../README.md#mode-authoring-and-verification)

## Current semantics

Trace [node definitions](../../../src/ts/common/logicGraph.ts), [MapLogic](../../../src/ts/server/logic.ts), [completeUse and waitForReturn](../../../src/ts/server/placement.ts) and the [Use guide](../../../docs/guide/logic.md). Use the word **Delete** with the selected editor context. Deleting a node edits the graph.

| Action today | Live effect | Saved placement |
| --- | --- | --- |
| Remove a copy in Inspect | Applies to the running map on publication | Removed from the new layout. An original can be restored separately. |
| Blueprint `object.remove` on a live Logic object | Runs the removal handler and retires the instance, its owned objects, timers and delays | The authored placement remains. Loading the map again starts from its published layout. |
| Finish Use with a positive delay | Hides the copy, retains its reference and state, waits for clear space | Preserved. Zero seconds gives a reply without hiding. |
| Spawn a decoration | Creates a temporary object owned by the caller | Never saved. It leaves with its owner. |

## Proposed contract

Keep existing graph IDs and behavior. Use one transition table in the interpreter, public SDK, node descriptions and editor preview. Document target kinds and explicit refusal outputs for every operation.

| Proposed control | Required semantics |
| --- | --- |
| Spawn | Create a fresh instance from an allowed definition in the current map. Respect quotas, owner lifetime and placement checks. |
| Despawn | Temporarily hide a live object and disable collision and Use. Keep its identity and variables. Support an explicit return or a bounded timer. |
| Respawn object | Return a hidden instance once after checking its footprint. Keep player respawn separate. Report blocked, already live and retired targets distinctly. |
| Disable / Enable | Suspend and restore interaction while leaving appearance and collision unchanged. Define how queued Use and area events are cancelled. |
| Destroy | Explain the existing Remove semantics. Retire the handle permanently for this instance. A separate owner can create a fresh instance. Avoid adding a duplicate node if an alias and clearer help suffice. |

Expose an inspector readout for saved origin, current state, owner, return condition and remaining time. Distinguish preview state from a live instance. Explain that a timer owned by a destroyed object cannot recreate it. For a permanent one-time reward, use a durable claim with the appropriate scope and test it across restart. Keep changes to the published layout behind the editor's publication checks.

## Acceptance

1. Publish three identical boxes with separate IDs. Bind one to Remove, one to Finish Use for five seconds and one to the new visibility controls. Verify the draft, live view and second player after each operation. Repeat in SDK and Blueprint.
2. Occupy the return position. Verify no overlap, duplicate copy or repeated reward. Clear it and check one return. Race two users and an explicit respawn against a pending return. Verify collision, selection, events and reference validity.
3. Repeat with a copied object, a temporary child and an invalid target from another instance. Check owner removal, undo, publication, rollback, disconnect and map reload. Verify no orphan callback or reappearance of a deleted placement.
4. Extend [Logic tests](../../../src/ts/tests/server/logic.spec.ts), [preview tests](../../../src/ts/tests/client/logicPreview.spec.ts) and the generated catalogue. Publish recipes for a reusable resource, a temporary obstacle and a one-time claim.
