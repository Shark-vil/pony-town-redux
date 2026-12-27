# Island builder verification

[Plan](../README.md#building) · [Original menu comparison](A10-island-interactions.md) · [PT inventory](A11-island-items.csv) · [Local catalog](../../src/ts/components/shared/build-box/build-box.ts)

## Coverage on 2026-12-27

The PT column counts controls seen on the populated upstream island. The Redux column counts cards rendered on the local Test server after the catalog update at `7bfcf0b`. A matching count says nothing about the appearance of a tile, the item's collision bounds or how it behaves after placement. The earlier [local CSV](A11-local-items.csv) describes the pre-update catalog.

| Control | PT | Redux |
| --- | ---: | ---: |
| Object filters including All Objects | 11 | 11 |
| Object cards | 1,276 | 175 |
| Object cards with color choices | 465 | 17 |
| Object cards with rotation | 388 | 31 |
| Object cards with season choices | 225 | 20 |
| Floor cards | 12 | 12 |
| Wall and fence cards | 23 | 23 |
| Base save slots per map type | 3 | 3 |

Redux groups multiple registrations under one name. Open Indoor → Cushion to choose from 162 fabric swatches and two directions. Searching for Cushion includes Cushioned seat and the five pillow cards. Use Food & Storage → Lockbox to choose a direction and season. Small crate (2) has its own horizontal and vertical orientations. A tall Hearts wall has 189 colors. The [materials](../../src/ts/common/buildMaterials.ts) and [patterns](../../src/ts/common/buildPatterns.ts) use locally defined colors and graphics.

## Wall, floor and furniture checks

The [inventory](A11-island-items.csv) counts menu cards separately from swatches and angles. The local menu grew from 70 to 175 cards. In All Objects, the browser check read each canvas after rendering and found visible pixels in all 175. It opened each of the 31 rotation menus and found 93 nonempty previews, distinct within each menu. These checks can detect missing views but cannot establish an art match.

| PT reference | Local check | Remaining difference |
| --- | --- | --- |
| PT-O0027, PT-O0075, PT-O0343 | Writing desk and Garden bench have four directions. Dresser has front, vertical and back views. | The desk and bench have different names and local artwork. |
| PT-O0048–0052 | Small and large pillows have four and six poses. Pillow seat and each blanket have two. | Palette values and outlines need comparison. |
| PT-O0066–0070 | Small and large sofas have versions with and without armrests. Corner sofa has four corner positions. | The older Sofa remains available for saved layouts. |
| PT-O0149, PT-O0466 | Toolbox and Apple use local display sprites. | These decorations do not equip tools or grant food. |
| PT-O0095, PT-O0322, PT-O0392 | Stove, Calendar and Firewood are absent. | These are examples of missing families. The full inventory remains open. |

In the house, drag a tall Stone brick wall across five edges. Check the translucent preview and release. The edge count rose from 90 to 95. Drag back with Ctrl to restore 90. With touch emulation the same stroke added five edges and one Undo removed them. Walk behind a tall section. The wall fades around the local player and remains opaque at the far end. Check the white outline over a floor tile and drag across several cells. A protected selection turns red. Releasing over the catalog cancels the drag. Rapidly switch between Walls and Floors and paint again. The floor should change without adding edges.

In the final browser run at `203e6a6`, searching for Cushion returned seven cards. The vertical preview retained the original fabric details. The five-edge add, remove, undo and redo sequence showed 90 → 95 → 90 → 95 → 90. Releasing over the catalog left the count at 90. A single click immediately afterward changed it to 91.

To check replication, start two disposable characters at the mainland pier, form a party and board the boat together. Joining separate private islands does not share edits. The guest dragged a three-edge stone brick wall, painted a strip of carpet and placed a right-facing writing desk. Both browsers showed the same wall, carpet and desk orientation. Both reported 1/600 objects and 3/500 walls. Three undo actions restored both counters to zero. A second pair reproduced the result.

The [building suite](../../src/ts/tests/server/building.spec.ts) places every registered type at a clear island coordinate and compares the complete set of types after a save and reload. The largest sand pile extends across the entrance protection when anchored at (34, 22). The round trip uses (34, 30) to clear that boundary. Keep the separate entrance tests for rejected placements.

## Browser checks

On a disposable account, open the catalog with Tab, enter each filter and return with Go back. Search with Enter, dismiss an options popup with Escape and switch between Objects, Floors, Walls and Settings. Check the direction and season menus on Lockbox, Small crate (2), Large plant and Hammer. Open Manage maps with no slot selected and check that Save is disabled.

In compact mode at 390 × 540, 320 × 480 and 640 × 335 CSS pixels, tap the search field, enter Cushion, open Options and tap Vertical. The two columns fit without horizontal overflow at all three sizes. At 640 × 335, scroll vertically to reach the lower categories. These checks used Chrome with touch emulation.

In a house with 42 editable objects and 90 wall edges, set Winter, Day and Tall walls. Drag a colored carpet over 12 tiles. Add a tall Hearts edge and a winter rope fence. Remove the same edge twice and undo once. The wall count goes from 92 to 91, stays at 91, then returns to 92. Place a table and a vertical cushion, undo the cushion and place it again. Save to an empty named slot. The record retained fabric 79, direction 1 and the two distinct wall finishes.

After reconnecting, Load restored 44 objects, 92 edges and the environment. Clear map left 0 objects and 56 boundary edges. Reset map restored 41 objects, 88 edges and automatic settings. Delete the temporary slot and load the original default save to restore 42 objects and 90 edges. No personal upstream layout was edited.

## Two parties

Launch four ordinary accounts in separate Chrome profiles on the local Test server. At the harbor, each leader selects a different guest and sends a party invitation. Each guest accepts. All four walk onto the boat and open Build → Settings from the hammer.

Both parties start on Auto. Set the first group's island to Winter and the second to Spring. Each guest sees the season set by their own leader. The season selectors are disabled for both guests. In the first group, turn on Use own map as the guest. The personal island starts on Auto with an enabled selector. Choose Summer. Switching back restores the shared Winter setting and guest permissions. Returning to the personal island shows Summer again. The second group's island remains on Spring.

On the first island, the guest placed a cushion. Both members saw 1/600. The other group stayed at 0/600. Undo returned the first group to 0/600. An attempt to place a cushion from the second group's pier left the count unchanged outside the editable area.

Repeat with both guests on editable ground. Each places a cushion on their own party island. The first leader saves a named layout. Undo by the first guest changes the four counts from 1, 1, 1, 1 to 0, 0, 1, 1. Loading the slot restores the first two counts to 1. The second party stays on Spring with one object throughout. Delete the test slot. The separate default house and island saves on the original test account retained their previous checksums.

## Test results

The production Compose build and TypeScript check passed. The focused building, slot, world, local debug and shortcut suites passed 65 tests. The compiled suite passed 2,653 tests, skipped 23 and failed 153. Comparing the suite and test titles with the baseline found the same 153 failures. One earlier run during a concurrent build also timed out on the minimap projection test. It passed on the repeat run.

## Independent review

The independent reviewer found that a malformed entity name could interrupt a load after furniture removal. The [reader](../../src/ts/server/serverMap.ts) now validates names, materials, wall counts and furniture options before applying the layout. The reviewer also identified stale party routing, a pending invitation taking over a personal layout, input behind Saved Maps, displaced entity IDs and incomplete direction and season controls. [Map tests](../../src/ts/tests/server/building.spec.ts), [travel tests](../../src/ts/tests/server/world.spec.ts) and [slot tests](../../src/ts/tests/server/mapSlots.spec.ts) cover the corresponding data and permission boundaries.

The follow-up review flagged missed clicks after releasing the mouse over a panel, a shared action limit for painting, outdated tool selection, incorrect previews at the house boundary and missing pillow search results. The client now captures the release before panels process it. The server checks the new tool and area requests separately. The reviewer checked the final release handler, touch instructions and Cushion search in `203e6a6` by reading the code.

The review cleared the changes for testing. Full parity remains unverified. Many PT families have no local counterpart. Category membership and ordering, artwork, color values, dimensions, individual interactions and the precise behavior of PT editing tools still need comparison. Use the recorded item IDs to check one family at a time. A menu label alone cannot establish an equivalent item.

## Private island placement and empty layouts

On baseline `9c7101c`, furniture colliders covered the seat or mattress. The island also reserved 90 tiles around the house for the entrance, and the broom could only target objects placed by players. In the old Saved Maps dialog, clicking New selected the first empty slot and filled in its name.

On an isolated loopback server, place a Cushioned seat immediately east of the house. Use the broom on the house roof and undo the removal. Place a bed, walk onto it from the front and keep walking toward the headboard. The pony stops on the mattress. Save the layout in an empty slot, choose New island, press Escape and reopen the confirmation. Confirm Create empty island. The counters show 0 objects and 0 walls, and the pier and boat are still available. Load the named slot to restore the house and furniture.

The [building tests](../../src/ts/tests/server/building.spec.ts) check the rotated collision and placement footprints, undo and redo for grouped scenery, and loading an island saved before scenery deletions were recorded. The [slot tests](../../src/ts/tests/server/mapSlots.spec.ts) verify that a leader can create an empty island with all slots occupied and that a guest cannot replace the shared layout. Island saves store removed scenery by its authored anchor and type family. Saves without that field use all starting scenery.
