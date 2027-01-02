# FW11 · Author game interfaces in Studio

[Roadmap](../README.md) · [Priorities and status](../../README.md#mode-authoring-and-verification)

## Existing controls

The [UiPanel contract](../../../src/ts/common/logicUi.ts) accepts one optional input and one button. The [ModePanel interface](../../../src/ts/client/modeNetwork.ts) supports multiple actions and status text. The [app host](../../../src/ts/components/app/app.pug) chooses the Logic panel first. The [game UI template](../../../src/ts/components/shared/game-ui/game-ui.pug) renders both. This explains why the Survival action list cannot be recreated with a single [Show panel node](../../../src/ts/common/logicGraph.ts).

## Proposed author workflow

1. **Create a view.** In Studio, choose a HUD, a window or a modal. Start from an empty view or convert a supported panel. Give each view and control a stable ID. Provide a hierarchy, preview, property inspector, undo and redo. Use the existing editor's selection and keyboard conventions.
2. **Arrange controls.** Support rows, columns, grids, anchors, spacing, scroll areas and size limits. Start with text, registered icons, progress, buttons and input. Add tabs, repeated inventory slots and item details. Allow drag and drop with a select-then-place alternative for keyboard and touch.
3. **Bind data.** Define typed values and events shared by TypeScript and Blueprint. Support opening, updating and closing a named view, selecting an item, submitting text and activating a control. Preserve the selected item, focus and scroll position across an unrelated update. Show invalid bindings on the affected control before publication.
4. **Preview and publish.** Preview with sample data, including empty lists, long labels and rejected actions. Never execute a purchase from a preview. Store versioned view definitions and bindings with the appropriate mode or map revision. Require Edit for layout, Bind for actions and Publish for a live editor change. Preserve old panel and graph readers.

## Server and client contract

The server owns the visible view generation, authorized recipients, item IDs, prices and results. The client owns layout, focus, pending feedback and pointer capture. Send an action ID and validated input scoped to the current view and session. Recheck the actor, map, phase, stock and funds. Duplicate submissions must never spend twice. Discard delayed responses after travel, replacement or close.

Use a bounded, allowlisted widget schema. Define limits for nesting, repeated items, payload bytes and update rates before adding large grids. Register assets by key. Reject arbitrary HTML, script, CSS and external asset URLs. Test unknown versions and oversized data without losing a working layout.

## Reference exercise and acceptance

Recreate [Night Mart supplies](../../../src/ts/modes/survival/client/index.ts) in both SDK and Blueprint with the same renderer. Keep wave, HP, rounds and credits visible in a compact HUD while the shop presents a grid of weapons, ammunition and barricades. Select an item, inspect its price, buy it and see the updated balance. Show insufficient funds, a closed shop and the last second of preparation. Keep the existing quick actions reachable.

- Compare the new views side by side with the current panel and editor under [UI rules](../../../SPEC_UI.md) and [game design rules](../../../SPEC_GAME_DESIGN.md). Check day, night, zoom, narrow screens, hidden UI, chat, mobile keyboard, interrupted drag and touch without hover.
- With two players, verify that opening a shop leaves the other player's view alone. Closing the top window with Escape must return focus once. A click on a control must never fire a weapon underneath. Test stale events after a phase change, reconnect and map transfer.
- Load an existing graph with `ui.show` and `ui.hide`, run the [legacy UI tests](../../../src/ts/tests/client/logicUi.spec.ts) and add equivalent tests for named windows. Document the control catalogue, event pins, backward compatibility and migration examples.
