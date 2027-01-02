# Independent review of island building

[Plan index](../README.md#building) · [A10 and A11 scope](../local-debug-and-island.md#a10-island-interaction-audit) · [Local inventory](A11-local-items.csv)

**Question.** Which editor features observed in Pony Town 0.131.1-alpha can an ordinary player use in Redux at `c172cb5`?

**Finding.** The fork supports the main placement, editing and manual save workflows. Map management, tool shortcuts, surface choices and usage counters still differ. A percentage of upstream coverage would require a full count of its cards, variants and interactions.

This review used [A07](A07-browser-comparison.md#live-menus-and-actions) and [A09](A09-island-builder.md) for prior browser observations. It checked the fork independently on Windows with Node.js 24.22.1 on 2026-12-27. The local `references/` directory was empty and `pony.town.changelog` was unavailable. No new browser session or database connection was used.

## Comparison by player action

| Player action | Recorded PT evidence | Redux evidence and remaining difference |
| --- | --- | --- |
| Enter the editor | A09 found four tabs, search and compact mode. | [BuildBox](../../src/ts/components/shared/build-box/build-box.ts) has all four. [App](../../src/ts/components/app/app.pug) shows it during play with the UI enabled. [PonyTownGame.canBuild](../../src/ts/client/game.ts) requires a loaded map, a player and editable entities. No moderator role or beta build is required. |
| Select a building action | A07 found separate actions for move, clone, history, rotation and season. [PT Help](A07-browser-comparison.md#help-compared-with-local-gameplay) described modifier keys. | The [toolbar](../../src/ts/components/shared/build-box/build-box.pug) offers Move, Clone, Change color, Remove, Undo and Redo. The [action picker](../../src/ts/client/buttonActions.ts) exposes only four cycling actions. V selects Move. [isGameShortcut](../../src/ts/client/htmlUtils.ts) excludes modified keys. Check modifier behavior in PT before assigning shortcuts. |
| Change placed furniture | A09 recorded paint, rotation and object season controls. | [buildObject](../../src/ts/client/game.ts) cycles the four fabric groups below. [Action.PlaceEntity](../../src/ts/server/serverActions.ts) checks the group and original position for a color change. The player panel offers no rotation or per-object season selection. |
| Undo a shared edit | A09 observed history controls. Upstream rules between builders remain unknown. | [recordBuild](../../src/ts/server/serverActions.ts) retains up to 50 edits on the map for the last builder. Another builder's edit starts a new history. [loadMap](../../src/ts/server/serverMap.ts) clears it. Compare two live clients before closing [B03](../tasks/B03-building-history.md). |
| Paint floors and build walls | A09 counted 12 floors, several wall and fence variants and separate wall removal. | [houseTiles](../../src/ts/common/interfaces.ts) lists seven materials. A rectangle may cover 144 tiles. The [saw](../../src/ts/client/playerActions.ts) toggles the nearest edge. [WallController](../../src/ts/server/controllers/wallController.ts) computes corners. The island offers one wood card, without a fence picker, height switch or dedicated removal tool. |
| Check capacity | A09 saw counters with limits of 600 objects and 500 walls. | [createIslandMap](../../src/ts/server/maps/islandMap.ts) and [changeTile](../../src/ts/server/serverActions.ts) enforce these limits. The toolbar counts filtered choices. A builder cannot read the remaining quota there. |
| Save or replace a layout | A07 observed named slots. A09 saw save, load, reset, clear, time and season controls. Their destructive effects were untested. | [createCommands](../../src/ts/server/commands.ts) stores one house and one island per account. A guest can save to their own account. Only the party leader can load or lock. Save and load share a [five-second cooldown](../../src/ts/server/constants.ts). The panel confirms save and load. `/resethouse` applies only to houses. See [M01](../tasks/M01-house-autoload.md), [M02](../tasks/M02-map-slots.md) and [M04](../tasks/M04-map-seasons.md). |
| Choose a private instance | [M03](../tasks/M03-personal-map.md) describes independent personal access while in a party. | [findOrCreateMapForClient](../../src/ts/server/world.ts) chooses the party ID when grouped and the account ID when solo. [ownsMapInstance](../../src/ts/server/serverMap.ts) checks the same identity. A live party change still needs a retest. |

## Local inventory and counts

The [CSV](A11-local-items.csv) lists 49 menu cards in display order. Its 50 rows cover 41 distinct object registrations, seven floors and two edge directions for one Wood card. The joint key is `card_id` and `orientation`. Fixed scenery, automatically generated corners and moderator editor entries are outside this count.

| Objects filter | All | Linden | Indoor | Outdoor | Storage | Lights |
| --- | --- | --- | --- | --- | --- | --- |
| Cards with empty search | 41 | 16 | 25 | 10 | 10 | 4 |

The counts come from running `BuildBox.filter` for each category. Filters overlap. For example, Box of lanterns matches Outdoor, Storage and Lights. The Lights filter includes the unlit jack-o'-lantern. A match by name alone says nothing about light emission.

- **Families.** Removing parenthesized suffixes gives 31 object names. The 12 brush-compatible registrations form four groups of three colors. Picture and Jack-o'-lantern have separate cards for their variants without a brush group. The counts use local labels, with no inferred PT matches.
- **Geometry.** For objects and short wall segments, [createAnEntity](../../src/ts/client/entities.ts) provides draw bounds in pixels. The anchor is the entity origin measured from their top left. Collider bounds give x, y, width and height relative to the origin. Multiple [collider parts](../../src/ts/common/colliders.ts) can leave space inside that box. The tall flag describes collision. The floor footprint covers one tile. Horizontal and vertical wall origins are offset by (0.5, 0.125) and (0, 0.5) tiles from the edge's grid point.
- **Color and interaction.** Multiple [floor swatches](../../src/ts/common/colors.ts) appear in summer, autumn, winter and spring order. Fixed colors have no brush choice. [interactWith](../../src/ts/server/playerUtils.ts) supplies the three item actions. A flag alone establishes no effect. [Water](../../src/ts/common/worldMap.ts) checks submersion and flight. The live check column was added after this review during the [A10 placement run](A10-island-interactions.md#local-placement-and-persistence).
- **Existing art outside the catalog.** [Entity registrations](../../src/ts/common/entities.ts) include wall and table lanterns and alternate crate palettes. [Island generation](../../src/ts/server/maps/islandMap.ts) also uses wooden fences. Check placement rules, interactions and save support before classifying these as missing artwork.

## Reproduce the server checks

From the repository root with generated sources present, run the [building suite](../../src/ts/tests/server/building.spec.ts).

```powershell
$env:TS_NODE_FILES = 'true'
node node_modules/mocha/bin/mocha -r ts-node/register src/ts/tests/server/building.spec.ts --exit
```

All six tests passed. The run emitted circular dependency and client-side entity update warnings. The island save test stubs `Account.updateOne`. Use [A02](A02-house-saves.md) for real persistence.

The following additional checks ran in memory with the same `World`, `mockClient` and `ServerActions` fixture. They exercised handlers directly, without client rendering, transport or rate limiting.

1. Create a private island with the mock account as its instance. Place every [catalog type](../../src/ts/common/entities.ts) once with the hammer, starting at (11, 11) in rows of 20. Serialize tiles, editable entities and walls. Parse and reload the JSON. The 41 objects survived and the serialized layouts matched. Interacting at each dispenser's position gave a held item from Box of lanterns, Box of fruits and Cookie table.
2. Apply each floor at (33, 22) with the shovel. All seven tile values matched. Toggle each wall orientation twice there. Each added and removed a segment. Attempt 601 total objects and fill vertical edges across the editable rectangle. Counts stopped at 600 and 500. Load the first layout and then the full layout. Counts returned to 41 and 0, then 600 and 500.
3. **Public test house exception.** Construct both public maps with `instanced = false` and assign their IDs as in [town setup](../../src/ts/server/maps/town.ts). Equip the hammer and place a red cushion at (33, 22) on the public island and (5, 8) in the public house. [B08](../tasks/B08-island-building.md) calls for public map protection. The island stayed at zero editable objects. The house went from 41 to 42. [createHouseMap](../../src/ts/server/maps/houseMap.ts) sets the edit flags even for the public fixture. The existing building test checks only the public island flag. Verify whether the shared test house is intended to support editing before changing it.

## Live checks in order

1. **Protect layouts first.** On an isolated server with the test flag, follow the [Public Island sign](../../src/ts/server/maps/mainMap.ts) and enter the house. Compare an ordinary account and owner preview. Record whether the hammer appears and whether a second client sees the placement. Use a disposable layout for this check.
2. **Check isolation and recovery.** With two parties, save a different island and house for each leader. Reconnect, load both, compare the second client's view and verify the other party's layout. Include an old house-only record. Verify guest save, leader-only load and lock, and attempts during cooldown.
3. **Compare edits on two screens.** Move and recolor a chair, undo, redo, then let the guest edit. Check that old history is rejected. Disconnect mid-move and check for a single intact object. Verify the same behavior at capacity and beside the protected entrance.
4. **Complete the upstream comparison.** Revisit all branches under [A10](../local-debug-and-island.md#a10-island-interaction-audit), including touch and keyboard alternatives. Reconcile each reachable PT card against the CSV in [A11](../local-debug-and-island.md#a11-inventory-and-gap-map). Record inaccessible options separately and verify any proposed asset gaps against existing registrations first.
