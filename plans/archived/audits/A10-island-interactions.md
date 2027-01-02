# A10 · Island editor interaction matrix

[Plan and exit checks](../local-debug-and-island.md#a10-island-interaction-audit) · [Independent source review](island-independent-review.md) · [Prior checks](A09-island-builder.md)

## Follow-up

The [builder verification](island-builder-verification.md) covers the updated menu, map slots, materials and private map controls. The matrix below records the original visit.

## Setup and evidence

On 2026-12-27, compare the signed-in island editor on [Pony Town](https://pony.town/) with the local Test server in Chrome. The version recorded [earlier that day](A09-island-builder.md) was 0.131.1-alpha. The editor itself did not identify a build. Redux started at `c172cb5` and ran the code through `697178a`. Desktop input used a keyboard and pointer. The PT capture measured 1910 × 846 pixels. Browser zoom and world zoom were not measured separately.

- **PT** means a visible control or result on an existing populated island. Read the labels and tooltips, scroll with overlap and return with Go back. Preserve the layout. A counter read 122 of 600 objects at entry. No disposable upstream map was established. Do not infer placement, purchase eligibility, collision, saves or guest permissions from the controls.
- **Local** uses [owner navigation](../local-tools-guide.md) to reach the island, then Player mode for observation. Start on clear grass at (33, 22). For shared edits use the [two-client run](D04-local-verification.md#shared-editing). The [prior interaction run](A09-island-builder.md#verification) supplies the drag, simulated touch and input-focus results. The [independent review](island-independent-review.md) distinguishes code paths from a live check.
- **Retest** by following the parent ID, then the trigger in each row. Compare the visible result before changing the map. Use a disposable layout for the effects listed below. Rows describe the last observed state. A menu check does not close the effect tests.

## Menu tree

The local column records the initial visit at `c6a1077`. See the [usage checks](#follow-up-on-map-usage), [named saves](../tasks/M02-map-slots.md) and [object tools](A11-island-gaps.md#first-catalog-update) for later behavior.

The root has four tabs, a shared toolbar and a map-management shortcut. The ten object filters and All Objects are siblings. Use O, F and W for the [object, floor and wall lists](A11-island-items.csv). Compare them with the [local IDs](A11-local-items.csv).

| ID | Parent | Trigger and condition | PT observation | Local observation or difference |
| --- | --- | --- | --- | --- |
| R | Island | Tab or hammer with game focus | Toggle building opens the bottom panel. After closing map management, Tab reopened Walls. | Tab and the hammer toggle the catalog. Escape also puts the tool away. |
| T | R | Inspect toolbar | Nine edit buttons, compact toggle and Search. A nested list adds Go back. | Six edit buttons, compact toggle, Put away tool and Close. Search appears on Objects. |
| T1 | T | Toggle compact, then return | The two-column category list and denser card grid keep the same filters. Options groups several selectors on one card. | Same six filters and 41 cards. A final card remains reachable by touch. |
| T2 | T | Search for Cushion, clear it | Cushion, Cushioned seat, Pillow seat, Pillow blanket (1) and (2), Small pillow and Large pillow. Clearing restored the categories. | Three cushion colors match. An unmatched string shows No matching furniture. Enter leaves the field. |
| T3 | T | Undo and Redo after an edit | Both buttons present. | Z and Y reverse and repeat the guest's move or placement on both clients. Another builder starts a new history. |
| T4 | T | Move objects | Toolbar entry. | Move (V) prompts for an object and then a destination. Leaving during a move preserved the original. |
| T5 | T | Remove objects | Toolbar entry. | Remove (G) prompts for a target. Locked guest removal had no effect. |
| T6 | T | Clone objects | Toolbar entry. | Clone prompts for a source. Escape removed the placement preview in A09. |
| T7 | T | Color objects | Toolbar entry plus pre-placement color choices. | Change color cycles cushion, armchair, sofa and bed variants. Red to blue persisted after a load. |
| T8 | T | Change object seasons | Dedicated action. | No player action. Some sprites follow the world season. |
| T9 | T | Rotate objects | Dedicated action. | No player action. |
| T10 | T | Remove walls | Dedicated action. | The saw toggles a targeted edge. |
| O | R | Objects with empty search | All Objects and ten filters. Scroll to both ends of each. | All, Linden, Indoor, Outdoor, Storage and Lights have 41, 16, 25, 10, 10 and 4 cards. |
| O1 | O | Expand a color control | Cushion has 162 named choices. Escape dismisses the palette. | Each available color has a card. |
| O2 | O | Expand rotation | Small table has Horizontal and Vertical. Corner sofa offers four corners. Go back returns to cards. | No orientation selector. |
| O3 | O | Expand season | Sphere lantern post 4 double (lit) offers Auto, Summer and Winter. Go back returns to cards. | No seasonal selector. |
| O4 | O | Compact → Cushion → Options | Color and rotation controls share a popup. | Compact preserves direct selection. |
| F | R | Floors | 12 materials. Six expose color. | Seven materials and a Paint area button. Q equips the shovel. |
| F1 | F | Choose color variant | Wood and Tiled wood each offer three choices. Tile, Brick and Brick dark border each offer eight. Carpet offers 189. | No palette picker. Dirt and Grass use seasonal swatches. |
| W | R | Walls | 23 cards. The counter read 17 of 500. | One Wood card. T equips the saw. The panel has no usage counter. |
| W1 | W | Fence or Rope fence → variant | Auto, Summer, Winter and three brown or white swatches. | No fence card. |
| W2 | W | Remaining 21 wall cards → variant | Auto, Short and Tall. Sixteen also offer color. | Wood uses the same tool for both edge directions. No height picker. |
| S | R | Settings | Eight entries in four pairs. | Four entries and a reminder about party leadership. |
| S1 | S | Save map and Load map | Both controls visible. | Each opened a browser confirmation. Dismissing kept the editor usable. See D04 for actual saves. |
| S2 | S | Reset map and Clear map | Both controls visible. | Neither button is present. The house has a separate reset command. |
| S3 | S | Auto season and Auto time | Both controls visible. | No private season or time control. |
| S4 | S | Tall walls | Toggle visible. | No player toggle. |
| S5 | S or HUD | Manage maps | Saved Maps opened from Settings. The HUD also has an entry. | One save per map type. No slot picker. |
| S6 | S5 | Inspect before selecting a slot | Name field, Delete, Save, Load, New and two Close controls. Delete, Save and Load disabled. | No dialog. |
| S7 | S5 | Select an empty slot | Save enabled. Load and Delete remained disabled. | No equivalent. |
| S8 | S5 | Select an occupied slot | Save, Load and Delete enabled. Close dismissed the dialog and left the panel hidden. | No equivalent. |
| S9 | S5 | Expand Locked supporter slots | Three regular slots. Eighteen disabled entries list tiers 1 through 4 for 1, 2, 6 and 9 further slots respectively. | No equivalent. |
| S10 | S | Check editing access | No lock pair in the eight visible entries. Other PT paths remain uncertain. | Lock editing and Unlock editing call the leader commands. |

## Coverage and remaining effects

The table contains 33 observed paths, including the root. The nine edit buttons are T3 through T10 with Undo and Redo sharing T3. Settings has eight buttons across S1–S5. S6–S9 describe the dialog. S10 records the local access pair. The separate object list retains overlapping filters. Counts below use scenarios rather than buttons.

| ID | Start and retest | Local evidence | PT evidence still needed |
| --- | --- | --- | --- |
| E1 | With no tool, reopen the panel, search, select the last card, close and reopen. Repeat at narrow width. | Tab, typed search, empty result, compact and touch selection passed. Confirm the held item after the server responds. | First-use hints on a clean account, persistence of selection after reopening, favorites and recents outside the visible tree. |
| E2 | Place two objects at one position, move one to the edge, clone, recolor and remove. Repeat and undo after each step. | Shared placement, move, paint and history in D04. Clone in A09. [Placement checks](../../src/ts/server/serverActions.ts) enforce the editable area and allowed entities. | Overlap priority, precision, snapping, invalid target feedback, repetition, flip and layer controls. |
| E3 | Switch between two colored, rotated and seasonal variants before and after placement. Reopen after a load. | Four local color groups. A saved blue cushion returned blue. | Which choices combine, which survive movement and whether light, collision or interaction changes. |
| E4 | Replace ground, paint water, drag rectangles both ways, cancel mid-drag and tap two corners. | A09 verified rectangle gestures and cancel. The [server tests](../../src/ts/tests/server/building.spec.ts) cover atomic undo. | Brush sizes, water transitions, blocked edges, drag limits and repeated touch. |
| E5 | Build a corner, remove one side, leave a door gap and walk through. Change wall height. | A09 placed one edge. The [wall controller](../../src/ts/server/controllers/wallController.ts) derives joins. | Direction, height, gap collision, visibility and replacement by a different family. |
| E6 | Challenge the door, pier, return spawn, quota and locked areas as guest. Try undo after another player edits. | The [island definition](../../src/ts/server/maps/islandMap.ts) locks the entrance. Tests reject protected placements. See [public house exception](A12-public-house.md). | Feedback at both quotas and after lock, shared history and guest rights. |
| E7 | Save, load, create, rename, replace, clear, reset and delete only on a disposable map. Check cancellation and reconnect. | Canceled both confirmations, then used disposable saves in [D04](D04-local-verification.md). | Confirmation text, actual effects, recovery and the New branch. |
| E8 | Toggle time, season and tall walls. Compare a second map and reconnect. | No panel controls. | Available choices, scope and persistence. |
| E9 | Group, visit an island, enter its house, return by boat and rejoin solo. Repeat with another party. | D04 verified one paired journey and separate solo instances. Two simultaneous parties were checked in memory. | Simultaneous independent groups, leadership transfer and separate personal access. |
| E10 | Try right click, long press, wheel, modifiers, increased zoom and chat or modal focus with each tool. | A09 checked chat and character inputs. The size and tap run below covered the toolbar. | Context actions, tool-specific shortcuts, focus and physical touch. |

Ten effect scenarios remain unresolved for a full comparison. Three contexts were unavailable in the observed PT session — a clean first visit, supporter access and a second controlled party. Preserve existing maps until a disposable test layout is available. No new PT layout was created.

## Local display checks

The ordinary account walked out of the house to the island. In a touch-enabled Chrome profile, press Tab and compare the title and order of every object, floor and wall against the local inventory. Filter each category, type `cushion`, then an unmatched string and clear it. Toggle Compact mode. Switch to Floors, toggle Paint area twice, open Walls, then Settings. Dismiss both save and load confirmations. These checks passed. In the owner's Player preview at 1389 × 615, the 41 object titles and order, six filter counts, seven floor labels, wall card and settings actions matched the ordinary account. Restoring Admin, visiting the house and returning to the island also passed.

| CSS viewport | Expanded panel | Compact panel |
| --- | --- | --- |
| 1140 × 820 | 770 × 207 | 770 × 202.5 |
| 390 × 540 | 378 × 241 | 378 × 236.5 |
| 640 × 335 | 628 × 207 | 628 × 202.5 |
| 320 × 480 | 308 × 241 | 308 × 236.5 |

At all four sizes the panel had no outer overflow. Tab and toolbar buttons stayed within the viewport. At 390 × 540, emulated taps opened all four tabs, Move, Clone, Change color, Remove, Put away tool, Close and Build. Select Tea tray at the end of the compact list. Its pressed state was true after the equip response. These measurements do not establish that every preview clears the chat or HUD.

At 1.5× simulated pinch zoom in the 1140 × 820 profile, the visual viewport height fell to 546.7 CSS pixels. The expanded catalog still started at y = 561. A user at the original scroll position would need to pan or zoom out. This measures a visual viewport, not desktop browser zoom. Check physical pinch, panning and keyboard zoom separately before classifying a defect.

## Local placement and persistence

Use an ordinary disposable account. Walk from the house to the island. Open Objects and select each card in display order. Wait for its pressed state, then place it east of the house outside the entrance lock. Use Settings to save, rejoin, load, wait through the cooldown and save again.

The first rapid pass selected 41 cards but saved 27 placements. The [action handler](../../src/ts/server/serverActions.ts) declares a client rate limit of two per second. The run did not isolate the cause of each skipped click. After slower retries, including a separate Cookie table placement, the saved island contained each of the 41 expected registrations exactly once. Rejoining, loading and saving again produced an identical serialized layout. This verifies the registry and save path. The footprint, anchor and collider columns in the [local inventory](A11-local-items.csv) still come from source and in-memory checks.

Next place Dirt, Wood, Grass, Water, Ice, Stone and Brick in a vertical strip at x = 33 from y = 17 through 23. The saved tile IDs were 1, 4, 2, 3, 5, 10 and 11. Replace the original grass at (33, 19) with wood, save and reload, then select Grass again. The saved value changed from 2 to 4 and back to 2. The same record retained the vertical wall at (35, 18), horizontal wall at (34, 17) and all 41 registrations. Another full reconnect, load and save reproduced the layout.

On clear ground south of the protected entrance, place Box of lanterns, Box of fruits and Cookie table side by side within reach. Put away the tool, close the panel and click each twice. The first box gave a lantern and took it back. The second changed the held fruit. The table gave two different treats. The [interaction handler](../../src/ts/server/playerUtils.ts) cycles fruits and samples a different treat on repeat. Load the disposable save to clear these temporary additions. The three props disappeared. These are local interaction results only.

## Follow-up on map usage

The T and W rows above describe the audit baseline. The new [building panel](../../src/ts/components/shared/build-box/build-box.pug) shows both usage totals on every tab. In Player mode on an empty island, filtering down to three sofas kept the totals at 0 of 600 objects and 0 of 500 walls. An ordinary house started at 41 of 150 objects and 88 of 500 wall segments, including fixed outer edges. Loading the disposable save changed these to 42 and 90. Placement, undo and redo showed 43, 42 and 43 objects. Both totals stayed visible in regular and compact views at 1140 × 820, 390 × 540 and 640 × 335.

The [building tests](../../src/ts/tests/server/building.spec.ts) use two clients with overlapping subscriptions. They verify one update per client, no count change on move, undo, redo, load, refusal at 500 segments and removal at capacity.
