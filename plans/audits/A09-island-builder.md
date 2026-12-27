# Island building comparison

[Plan](../README.md#building) · Browser MCP · 2026-12-27

On [Pony Town](https://pony.town/) 0.131.1-alpha, visit a party island, press Tab and switch between Objects, Floors, Walls and Settings. Repeat on the [local Test server](http://localhost:8090/) after travelling from the harbor. At local baseline `784f25e`, the island had no Build button. The house had a 25-entry catalog. The following comparison covers visible controls. The upstream save, clear and reset buttons were left untouched.

| Area | Observed upstream | Local implementation |
| --- | --- | --- |
| Panel | Bottom panel, categories, search, compact grid | [BuildBox](../../src/ts/components/shared/build-box/build-box.ts) offers four tabs, six filters, search and compact mode. Tab hides the panel. Escape puts tools away. |
| Objects | Indoor, wall, outdoor, food, nature, gardening, tools, lights, holiday and other categories | [Catalog](../../src/ts/common/entities.ts#L2342) contains 41 choices including 16 original Linden sprites. The brush cycles armchair, sofa, bed and cushion colors. |
| Editing | Undo, redo, move, remove, clone, color, season and rotation tools | [Player input](../../src/ts/client/game.ts) supports placement, move, clone, remove and color. [Server actions](../../src/ts/server/serverActions.ts) keep up to 50 edits for the last builder on each map. Another builder's edit or a map load clears the history. |
| Surfaces | Twelve floor choices, wall and fence variants, dedicated wall removal | Seven existing floor types and a wooden wall that toggles on an edge. Paint area supports up to 144 cells in one operation. |
| Limits | Object and wall counters showed limits of 600 and 500 | The [private island](../../src/ts/server/maps/islandMap.ts) allows 600 editable objects and 500 wall segments. The pier, house entrance and return spawn are outside the permitted area or locked. The catalog count shows search results. |
| Settings | Save, load, reset, clear, map management, tall walls, season and time | [Commands](../../src/ts/server/commands.ts) save, load and lock the current map. The account keeps one house in `savedMap` and one island in `savedIsland`. Loading requires the leader in a party. |

## Verification

1. Stand on the grass east of the house. Search for sofa and place the lagoon variant. Use the brush to switch it to plum. Clone the sofa and move the original. Remove the copy with G.
2. Use Q to place wood and T to add a wall. Undo the seven edits. The grass returned to its initial appearance. Z and Y reversed and reapplied a move.
3. Type F, G, Q and T in chat without submitting, then press the same keys in Edit Character. Neither changed the held tool. Check the active tool and previews in the build panel.
4. Check Linden in compact mode. All 16 sprites appeared. Select a rose sofa from search, clone it, then press Escape. The preview disappeared and the original remained. Undo removed the original.
5. Select Wood and Paint area. Drag in both directions and repeat with two simulated touch taps on opposite corners. The same rectangle changed and could be undone. Escape during a drag left the floor unchanged.
6. Run the [building specs](../../src/ts/tests/server/building.spec.ts) for two builders, independent instances, a locked destination, undo, redo and save round trips. The database update is stubbed. Two live browser clients and a real database reload still need verification.

## Remaining differences

Rotation, seasonal variants, the wider upstream object and material selection, separate wall removal, live usage counters, tall walls, clear and reset controls, [named saves](../tasks/M02-map-slots.md), [private seasons](../tasks/M04-map-seasons.md) and time controls remain outside the implemented panel.
