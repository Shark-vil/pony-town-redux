# A11 · Island catalog and remaining work

[Plan and status](../README.md#next-work-in-order) · [Interaction evidence](A10-island-interactions.md) · [PT inventory](A11-island-items.csv) · [Palettes](A11-palettes.csv) · [Local inventory](A11-local-items.csv) · [Independent review](island-independent-review.md)

## Current catalog

See the [follow-up comparison](island-builder-verification.md) for the 70 object cards, 12 floor materials and 23 wall or fence styles at `3ac445b`. The tables below record earlier comparisons.

## What a player can build

The 2026-12-27 [PT visit](A10-island-interactions.md#setup-and-evidence) exposed 1,276 object cards, 12 floor materials and 23 wall or fence cards. At `c6a1077`, Redux exposed 41, seven and one respectively. The [first catalog update](#first-catalog-update) brings Objects to 53. All 41 local objects survived placement, save, rejoin, load and a second save. The ratio of card counts cannot measure feature parity. Several local colors have individual cards where PT groups a palette under one name.

| Branch | Cards | Distinct label families | Color selectors | Rotation selectors | Seasonal selectors | Height selectors |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Objects | 1,276 | 940 | 465 | 388 | 225 | 0 |
| Floors | 12 | 12 | 6 | 0 | 0 | 0 |
| Walls | 23 | 23 | 18 | 0 | 2 | 21 |

### Reading the inventory

- Open [A11-island-items.csv](A11-island-items.csv) as UTF-8. The stable key for this capture combines the PT branch and one-based position. Each `menu_path` preserves all filter positions after `@`. Split lists at `|`. Use `display_name` for the exact label. `family` groups trailing parenthesized variants and numbered forms, including numbers before “double”. Names such as Small table and Large table stay separate. The grouping is editorial. The branch plus family identifies 975 groups across 1,311 cards.
- Read `variant` with the family. It preserves suffixes or the full name where a number appears inside the label. `base` means no suffix. `none seen` means no corresponding selector was visible. `n/a` excludes a dimension such as wall height on a fence. Where a color list has more than eight entries, look up its P-number in [A11-palettes.csv](A11-palettes.csv) and sort by numeric position. Identical ordered lists share one ID. Labels describe what the menu offered. They establish neither RGB values nor every possible combination.
- `A10-O`, `A10-F` and `A10-W` refer to the O, F and W paths in [A10](A10-island-interactions.md#menu-tree). The prerequisite observed was an open island editor. Unlocks, exceptions and effects after placement remain unknown unless separately verified. A selector for rotation does not prove automatic flipping. Do not use local bounds or collision data as PT measurements.

### Reconciliation

Visit Objects with search cleared. Traverse All Objects in expanded mode. Then traverse each filter in compact mode and check both ends. Keep the overlap between consecutive views, remove that repeated stretch and compare the complete labels. Reopening Lantern posts showed only the final 47 cards. Scrolling back recovered 34 more.

| Filter | Cards | First | Last |
| --- | ---: | --- | --- |
| Indoor | 205 | Small table | Short planter |
| Wall Items | 139 | Short small window (1) | Wall torch holder |
| Outdoor | 147 | House | Rail V-junction |
| Food & Storage | 311 | Apple | Minecart |
| Nature | 164 | Purple lying | Sea oat (3) |
| Gardening | 106 | Flower | Large picket box |
| Tools & Smithing | 44 | Hammer | Ingot rack |
| Lights | 144 | Tiny candle | Lying sparkler (unlit) |
| Lantern posts | 81 | Small paper lantern tree 1 | Sphere lantern post 4 double (lit) |
| Holiday | 147 | Candy | Egg |

The filters contain 1,488 appearances. Exactly 1,081 objects occur in one filter, 178 in two and 17 in three. Removing the 212 repeat appearances leaves the 1,276 names in All Objects. No filter-only or All-only name remained. Floors run from Dirt to Carpet and walls from Fence to Pumpkins.

## Variant counts and limits

The 852 object cards with selectors contributed 1,078 lists. Another six lists came from floors and 18 from wall colors. All 1,102 lists have ordered entries in the inventory. Wall menus also exposed three choices for each of the 21 height controls and the two seasonal controls. Counting these separately gives 1,125 lists across all dimensions. The original island still displayed 122 of 600 objects at the end.

| Menu | Color positions | Rotation positions | Season positions | Height positions |
| --- | ---: | ---: | ---: | ---: |
| Objects | 16,902 | 954 | 770 | 0 |
| Floors | 219 | 0 | 0 | 0 |
| Walls | 2,151 | 0 | 6 | 63 |

These counts total 21,065 individual choices across the menus. They include repeated palettes and Auto. A card without selectors contributes zero choices to this table and one card to the branch table. No combinations were inferred by multiplying dimensions. The palette file contains 1,317 entries in 42 shared lists. For shorter lists, count each entry between separators, including repeated names.

- Thirty-six object color lists contain 184 repeated labels beyond the first occurrence within a list. Book alone has 26 buttons called Book. Compare by position. A shared text label cannot establish a visual match.
- Firewood offers eight numbered rotations. Short bush planter offers Auto, Summer, Fall and Winter. Calendar also offers Spring. The two fence menus use Auto, Summer and Winter. These are separate sets, so one hard-coded set would lose choices.
- Recheck the [ten interaction scenarios](A10-island-interactions.md#coverage-and-remaining-effects) before closing the comparison. The catalog covers the visible menu. Exact PT dimensions, anchors, collision tests, post-placement options, identical-label color differences, unlock requirements and behavior on disposable saves remain unresolved. Do not infer that an unmatched label requires entirely new art.

## What the fork already has

The CSV files and counts below describe the baseline at `c6a1077`. Keep the comparison keys stable when reading the later additions.

The review covered [placeable entities](../../src/ts/common/entities.ts), 671 registry names, 356 source files under [objects](../../assets-source/objects), [wall art](../../assets-source/walls), [tile definitions](../../src/ts/common/interfaces.ts), the [menu and filters](../../src/ts/components/shared/build-box/build-box.ts) and the live [local catalog](A11-local-items.csv). The [server](../../src/ts/server/serverActions.ts) uses the placeable list when accepting objects. A registered entity, held item or sprite can exist without a player placement path.

| Strongest link | Objects | Floors | Walls | How to use the row |
| --- | ---: | ---: | ---: | --- |
| label | 12 | 7 | 1 | Same display name in the same tab. Verify appearance and behavior separately. |
| family | 4 | 0 | 0 | The name matches the local family after removing a local suffix. Compare individual variants. |
| candidate | 30 | 0 | 0 | Manual comparison lead. For example, compare Lantern box with Box of lanterns and Fruit box with Box of fruits. |
| source lead | 103 | 0 | 2 | Registry or art lead without a mapped player card. Check whether the resource works on its own. |
| unmatched | 1,127 | 5 | 20 | No match in this pass. Search for aliases, atlas content and generated assets before requesting art. |

The independent recount confirmed 20 exact label matches, four family matches, 30 candidates, 105 source leads and 1,152 unmatched cards across the three tabs. The inventory records the strongest link once per row. A dash indicates no identified reference. Join `local_ids` to `card_id` in the local inventory. Wood W01 has two orientations. Nightstand had no confident upstream counterpart. The three repeated names across branches are Wood, Stone and Brick. Always retain the tab.

**How to check a lead.** Look up `entity_leads` in the entity registry. Resolve `art_leads` relative to [objects](../../assets-source/objects), except for paths starting with `walls/`, which start at [assets-source](../../assets-source). Paths ending in a slash identify a family directory. The first pass compared names without punctuation or case and tried dropping numbered suffixes. The independent review added renamed leads. Check the ID and artwork before treating two names as interchangeable.

- **Direct variants.** PT Small table and Large table have Horizontal and Vertical controls. Both local cards have fixed direction. Cushion offers 162 colors and a rotation control. Redux has three cushion cards with a cycling brush. The two local pictures cannot establish coverage of the five numbered PT choices.
- **Existing resources.** The local lit and unlit jack-o'-lantern cards use `jacko-on` and `jacko-off` with the pumpkin art. Check the separate `jacko-lantern` entities for the smaller forms. Compare both torch states, box contents and generated wall corners before commissioning sprites. The stone wall family and wooden fence beams exist outside the island material picker.
- **Functional differences.** The [wall controller](../../src/ts/server/controllers/wallController.ts) builds corners. A free-standing fence prop may need different placement. Inspect [server interactions](../../src/ts/server/playerUtils.ts) before assigning use effects to a decorative item. Using an existing world prop in the editor still needs an allowed registration, an eligible target, history and a compatible save round trip.

## First catalog update

Open Objects → Fences in the [building panel](../../src/ts/components/shared/build-box/build-box.pug). Choose a direction before placement or use Rotate fence on a beam. Change object season cycles Auto, Summer and Winter. Auto follows the map. The selected card, cursor preview and placed object use the same local artwork. Both tools are available in the [action picker](../../src/ts/client/buttonActions.ts).

These IDs continue the local inventory. Bounds and anchors come from creating each [local entity](../../src/ts/common/entities.ts) in memory. The collider columns give left, top, width and height in pixels relative to the placement point. PT keys identify the closest comparison, with no assumptions about equivalent dimensions.

| ID | Local registration | Bounds and anchor | Collider | Comparison and differences |
| --- | --- | --- | --- | --- |
| O42 | wooden-fence-pole-1 | 10×29 at 4,26 | −4 −3 8 6 | Local post for wooden beams |
| O43 | wooden-fence-beam-h-1 | 24×25 at 12,23 | −12 −3 24 6 | PT-O0418–0419. One length and color |
| O44 | wooden-fence-beam-v-1 | 5×18 at 2,18 | −4 0 8 24 | Vertical counterpart of O43 |
| O45 | stone-wall-pole-1 | 16×28 at 8,21 | −7 −6 14 12 | PT-O0409 |
| O46 | stone-wall-beam-h-1 | 50×26 at 25,20 | −25 −6 50 12 | PT-O0410–0411. One length |
| O47 | stone-wall-beam-v-1 | 10×39 at 5,8 | −7 0 14 48 | Vertical counterpart of O46 |
| O48 | lantern-on-wall | 9×37 at 4,37 | None | PT-O0831 candidate. Local light with fixed offset |
| O49 | lantern-on-table | 9×27 at 4,27 | None | Local light with lower offset |
| O50 | crystal-lantern | 9×16 at 4,15 | None | PT-O0850–0853. One upright size |
| O51 | crate-1b | 33×47 at 16,45 | −15 −20 30 20 | PT-O0752. Brush pair with O16 |
| O52 | crate-3b | 33×25 at 15,23 | −14 −14 29 14 | PT-O0753–0754. Brush pair with O17 |
| O53 | crate-2b | 32×25 at 15,23 | −14 −14 29 14 | PT-O0755. Brush pair with O18 |

O19 and O20 also support fixed Summer and Winter. Local plants have no separate Fall option. Crates and lockboxes still lack the seasonal or directional controls seen on some PT cards. The lanterns provide light without adding an interaction or attaching to a supporting object. Fence pieces consume object capacity. Joining, edge removal, wall heights and additional materials belong to the Walls tab.

The [server](../../src/ts/server/serverActions.ts) replaces only the same item, its paired direction or a member of its brush group. A change of type or season keeps the same anchor. [Fence checks](../../src/ts/server/serverMap.ts) cover every tile in the collider, including the tip after rotation. The [building tests](../../src/ts/tests/server/building.spec.ts) exercise both directions in both materials at capacity, protected tiles, history and save recovery. The [shortcut test](../../src/ts/tests/client/buttonActions.spec.ts) checks serialization and map permissions.

### Local verification

In Chrome on the Test server, an ordinary account opened a 42-object house, placed O42 through O53 and saved the 54-object result in a temporary slot. After a server restart the default house had 41 objects. Loading that slot restored 54. The old command save still loaded 42. The first 41 card names and order matched the baseline.

Choose the horizontal wooden beam, switch from Summer to Winter and compare the thumbnail with the cursor. Place the snowy beam and rotate it. The saved record contained `wooden-fence-beam-v-1` with `buildSeason` set to 4. After reconnecting and loading, Change object season showed Winter, Auto, Summer and Winter in sequence. Clone and Move kept the setting on both copies. The brush changed all three storage palettes. Actions → Building showed both new commands beside the existing four.

The independent review identified two issues. A vertical stone beam at (27, 16.5) crossed the island entrance and the selected thumbnail stayed on Auto. The server now rejects the rotation and retains the original beam. A browser check compared the Summer and Winter canvas pixels. The region encoder test decodes each reloaded beam for a second client and checks the position, type and fixed season. A simultaneous visual comparison of these variants in two browsers remains open.

At 320 × 480 and 390 × 540 the seventh category initially squeezed the labels together. At 640 × 335 the season button pushed the counts below the fold. The final panel wraps categories and reduces gaps on short screens. At these sizes and 1140 × 820 the regular and compact views showed every category label and both counters without scrolling the outer panel. The card row still scrolls horizontally.

The test account deleted both temporary slots. The original house and island saves kept the same checksums.

## Implementation order and checks

The [plan index](../README.md#building) holds priorities. These batches start from the A10 baseline. See [public map protection](../tasks/F02-public-house.md), [usage counts](A10-island-interactions.md#follow-up-on-map-usage), [named saves](../tasks/M02-map-slots.md) and the [first catalog update](#first-catalog-update) for subsequent changes.

| Batch | Impact and source | Dependencies and acceptance |
| --- | --- | --- |
| 1 · Protect maps | [F02](../tasks/F02-public-house.md) reproduces a public test house accepting edits. Shared edits and overwrites can affect other players. | Close the public write path first. Check tools, direct actions and history from a second account. Keep private building and the leader lock working. Before changing saves, rerun [A02](A02-house-saves.md), preserve old saves after decode errors and test isolated house and island reloads. |
| 2 · Expose state and recovery | [BuildBox](../../src/ts/components/shared/build-box/build-box.pug) shows filtered choices. PT shows quotas and map operations. Builders cannot see remaining capacity in Redux. | Show the actual editable object and wall totals on both clients. Verify add, remove, undo, load and rejection at each limit. Exercise compact, short, keyboard and touch layouts. Follow [M02](../tasks/M02-map-slots.md) for slot naming and replacement. Verify cancel, load and reconnect without changing a different save. |
| 3 · Tool and variant behavior | [Player input](../../src/ts/client/game.ts) and [action picker](../../src/ts/client/buttonActions.ts) lack equivalent direct rotate and seasonal actions. The existing brush handles four local groups. | Define compatible variant IDs before adding choices. Check server permission, original object, range where required and limits. Preserve position and count through replacement. Verify all orientations, palette changes, undo, two clients and legacy load. Separate per-item choices from [private map season](../tasks/M04-map-seasons.md). |
| 4 · Floors, fences and walls | [Floor list](../../src/ts/common/interfaces.ts) lacks Sand, Tiled wood, Tile, Brick dark border and Carpet. [Island construction](../../src/ts/server/maps/islandMap.ts) installs one wood wall controller. | Start with the existing stone and fence art leads. Draw original tiles with edge and corner transitions, both beam directions, end caps and height cuts. Check joining, collision, door gaps, visibility, removal, both area drag directions and undo. Round-trip materials and heights without renumbering existing tiles or interpreting old wall bits as new styles. |
| 5 · Furniture and fixtures | Additional table sizes, window forms, pictures, storage and fabric palettes affect ordinary rooms. [Local object definitions](../../src/ts/common/entities.ts) and [art sources](../../assets-source/objects) provide scale references. | For each unmatched Indoor or Wall Items family sketch a new silhouette on the local grid. Match seat or tabletop height to nearby furniture. Provide direction-specific occlusion, wall anchors, contact shadows, fabric masks and collision bounds. Check seats, wall placement, object overlap and saved direction on a second client. |
| 6 · Outdoor, light and seasonal families | Nature, Gardening, Outdoor, Lights, Lantern posts and Holiday mix small props with large scenery and lit states. Static map art alone cannot supply player placement. | Reuse eligible local sources first. Draw original stems, crowns, beam joints, snow caps, ground shadows and separate glow sprites where relevant. Check anchor and walkable space for each size, visibility in day and night, lit state, seasonal fallback and animation at map reload. |
| 7 · Functional props | Food & Storage and Tools & Smithing contain labels that resemble existing held items. [Interaction dispatch](../../src/ts/server/playerUtils.ts) distinguishes sources from decorations. | Draw independent container, contents and hand-held views where needed. Verify the intended interaction before assigning it. Test server eligibility, depletion or refill if applicable, table anchors, undo, reload and shared state. Coordinate [held items](../README.md#held-items), [table placement](../tasks/I05-table-items.md) and [cooking](../tasks/I06-cooking.md). |

Use each row's paths to select the art brief. A family shared across filters needs one source review. Record each new local registration, collider and interaction beside the matching inventory ID. The audit contains text labels and measurements only. No upstream sprite or recording is included.
