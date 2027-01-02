# Blueprint for map authors and event hosts

[Work order](README.md#next-work-in-order) · [Runtime separation](modular-base.md#m05-separate-editing-from-play) · [Documentation index](modular-base.md#m09-serve-documentation-over-mcp)

An event host should be able to select a map object, add a short interaction, try it privately, publish it for two players and undo it during the same session. The host should never have to write code, enter internal IDs, edit JSON or restart the server.

## Existing behavior and scope

The [Logic editor](../docs/guide/logic.md) saves a graph. [compileGraph](../src/ts/common/logicGraph.ts) validates it and prepares a behavior. [MapLogic](../src/ts/server/logic.ts) owns its live instances, timers and cleanup. Keep this path for in-game publication. Preserve direct Use, [Use v1](../docs/guide/blueprint.md), Logic, existing limits, advanced controls and older records. Defer TypeScript export, a new interpreter and full SDK parity. TypeScript remains the authoring path for new gameplay systems.

During M05 record baseline screenshots and steps for a sign, lever and door, and the Expedition chest. During M09 include the operation IDs and execution side in the documentation index. Start the changes below after M09. Apply the [shared checks](modular-base.md#checks-for-every-extraction) to each card.

## BP01 Share operation metadata

1. Trace a registered action through [MapOperation](../src/ts/common/mapEditor.ts), [operationSpec](../src/ts/common/logicGraph.ts), [logicCatalog](../src/ts/common/logicCatalog.ts), [server dispatch](../src/ts/server/mapActions.ts) and [guide generation](../docs/guide/catalog.data.js). Reuse the existing catalogue and server handler. Identify duplicate descriptions and adapters before changing them.
2. Let a module explicitly expose a supported operation. Reuse its ID, versions, types, documentation and execution side. Add only missing editor hints such as a human label, category, default or picker. Derive fields and ports from supported types. Keep flow control and timers as built-ins. Documented API visibility alone grants no execution rights.
3. Filter the picker by installed module, current map, object and grants. Validate operation, arguments, target, actor, permissions and delayed actions on the server. Keep privileged host functions inaccessible. Preserve references to missing or incompatible operations and explain how to restore them. Block destructive saves.

**Pass when** a disposable module contributes an action without edits to Blueprint. Compare its signature, help and version in the picker, guide and MCP. Execute it from code and a graph with matching success and refusal outcomes. Remove the module, reopen the draft, reject stale calls, reinstall and run the original graph. Verify a code-only operation stays unavailable.

## BP02 Edit an interaction on the map

1. Start at **Settings → Map editor → Inspect → Blueprint**. Compare the closest existing inspector controls before and after. Default to the selected object, triggering player and current map only where the event provides them. Explain missing inputs beside the field.
2. Show common actions first. Use labeled fields, choices and a map picker for supported targets. Let the user confirm or cancel and restore focus, selection and unsaved work. Keep advanced ports, variables, loops and debugging discoverable on demand in the same graph. Preserve wired values across collapse, undo, save and reload.
3. Distinguish local Preview from server execution. Show validation errors at the relevant node, preserve the draft on rejection and make the effect of Apply, Publish and rollback clear. Keep Edit, Bind and Publish independent.

**Pass when** an author can change a sign and bind a lever to a door by pointing at it. Test mouse, keyboard, touch, Escape, undo, chat focus and a denied publish. Compare the existing graph and its reopened behavior. Record actual device coverage and the number of steps before and after.

## BP03 Run a small event

1. Ship three editable starting graphs using existing operations. Start with a readable sign, a lever controlling a door and a timed event gate that closes after a delay. Reuse the [lever and door walkthrough](../docs/guide/logic.md). Show only templates supported by the current map. Let a module supply a template through the same catalogue.
2. Instantiate fresh object references and variable keys for each copy. Prompt for the target and delay. Allow edits and preview before publishing. Document a short end-to-end walkthrough and how to stop the event.
3. In two independent sessions, have an authorized host open the gate for a visitor. Verify timed closure, a second activation, cancellation on replacement, disconnect cleanup and rollback. Repeat with another copy to detect crossed references. Test restart with the published layout and recheck the Survival practice graph and Expedition reward race.

**Pass when** the host can prepare and reverse the event through the game UI. Confirm published behavior runs without the visual editor, a TypeScript-only world builds without Blueprint sources and restoring the editor reopens the saved graph. Record any step that needed developer intervention. Report a novice usability trial separately if a first-time author participated.
