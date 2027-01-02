# VERIFY-LATER authoring and object logic review

## January follow-up

The [baseline comparison](../framework-log.md#january-authoring-baseline) separates the committed declaration from its working implementation. Follow the [two-client SDK and Native exercise](../framework-log.md#play-the-sdk-and-native-tutorials), [four reward paths](../framework-log.md#race-with-the-same-registered-reward) and [independent Edge sessions](../framework-log.md#two-traders-in-independent-edge-sessions) for later evidence. The single-session limitations below describe the first investigation. The original Use-creation exit still has no reproduction. The socket test hang and the input and graph failures below have separate reproductions.

## Scope and environment

Reviewed the seven `[VERIFY-LATER]` commits from `d8511b04` through `d4ce839e` on `framework/foundation`, and the accompanying fixes. The working tree was clean before the review. Checks ran on Windows with Node 24.22.1 and the repository's installed TypeScript and Angular dependencies. Browser checks used Chrome through BrowserMCP and the local production build.

| Commit | Reviewed behavior | Result |
| --- | --- | --- |
| `d8511b04` | Use v1 authoring, base scenery, elevated terrain, cliff catalog and deck hoofsteps | Existing automated coverage passes. No new defect confirmed in the scenery or hoofstep changes. |
| `ad7dd2f0` | Schema 2 declarations, compiler, events, state and editor records | Confirmed broken list inputs and accepted invalid wire suffixes/event names. Fixed and covered by regression tests. |
| `9583682f` | Logic canvas, personal UI channel and server checks | Confirmed broken pointer wiring, lost binding metadata, incompatible trader replacement and compatible-channel registration failure. Fixed. |
| `31e23b39` | Template typing and spec indentation | Build and type checking pass. No separate defect confirmed. |
| `3634ff74` | Panel lifetime, panel-name quota and removed runtime state | Lifetime and quota tests pass. Confirmed that deleting previously flushed runtime values did not mark storage dirty. Fixed. |
| `791de332` | Omitted panel parts and panel placement | Existing omitted-part tests pass. No separate regression confirmed in the default values. |
| `d4ce839e` | Logic node heights | Browser measurement found no field overflow for the tested Branch and Show panel nodes. Boolean inputs incorrectly used text-field styling; fixed using the existing Bootstrap checkbox family. |

## Reported exit while adding Use

**Not reproduced.** On the unmodified build at `d4ce839e`, entered Play, opened **Settings → Map editor**, placed a disposable barrel in the draft and added **Event · Use** in Blueprint. Also added **Event · On Use** in Logic, including **Undo → Add node → search → Enter**. The editor stayed open and the browser console had no errors during these actions.

This is not evidence that the reported exit cannot occur. No fix is claimed for that exit. An exact reproduction or a console/server error from the failing attempt is still needed to identify its cause. Unpublished trial drafts on the existing map were discarded; its published revision was not changed.

## Confirmed defects and checks

### Pointer wiring

On the original build, dragged `use.next` onto `branch.in` in Logic. The browser showed zero wires and zero `[data-port]` elements. `pinDown` looks for that attribute on release, but the Logic template did not provide it. After the fix, repeating the same drag produced one wire. The new-connection highlight and pending-wire direction also use the actual pin direction rather than requiring an existing wire.

### Binding preservation and limits

The editor retained only `graph`, so loading or reopening a door with `key` or `area`, then choosing **Use logic**, removed that metadata. History, import, export and Apply now carry the complete `ObjectLogic`. Import errors preserve the current binding. The client and server use one binding validator, including the existing 3,000-byte serialized limit.

A trader applied to a logic object previously left both `binding` and `logic`, which the server rejects. Replacing the logic with a trader now removes the old logic. The abandoned second importer in MapEditor was removed; the Logic canvas remains the import entry point.

### Compiler and runtime

- List nodes and **For each** declared an input named `any` with an empty type, but read `list`. Regression tests execute all six list operations and For each using the corrected `list:any` input.
- Wire endpoints with an extra suffix, such as `use.next.extra`, passed validation but did not match executable wire keys. They are now rejected.
- A name on an unnamed event could change the compiled handler into a table. Such names are now rejected before publication.
- A preinstalled, identical UI contract was found by signature, but handler registration used message objects from a different contract instance. Registration now uses the installed channel's messages.
- Removing a non-authored object deleted its persistent values in memory without scheduling another flush. A regression test flushes before removal and verifies that a second flush removes only that object's stored values, retaining authored state.

### Interface integration

Logic now uses the same full-width modal rule as Blueprint. Closing either editor returns focus to its own opener. The Logic summary is outside the Remove logic button. Boolean node fields use the same Bootstrap checkbox class as the existing custom checkbox. Personal panel keyboard events stay inside the panel; Escape blurs its control without also activating a game shortcut.

## Fixed-build browser verification

Used the production build containing the fixes. At a desktop viewport of approximately 1,397 × 629 CSS pixels:

1. Repeated Use authoring in Blueprint through the library and the searchable picker. The editor stayed open.
2. Added On Use and Branch in Logic. Dragging between their execution pins produced one wire, whereas the baseline produced none.
3. Measured Branch and Show panel nodes: their field contents did not overflow their boxes. On the final build, a checked Branch condition had the visible Bootstrap check-mark background, and all five displayed nodes reported zero vertical overflow. Closing Logic returned focus to **Edit logic**.
4. Started a temporary, loopback-only configuration with a fresh server ID, `verify_later`. The original private configuration and published map were not overwritten. Imported a four-node panel graph with a lookup key and area, applied it, reopened it, then published it in this separate world.
5. Read back only that trial map's record: version 3, revision 1, key `reviewPanel`, area `{ "w": 2, "h": 3 }`, four nodes. This confirms metadata survived import, Apply, reopening and publication.
6. Interacted with the published barrel through the canvas's mouse handlers using BrowserMCP-dispatched mouse events. The live server showed **Verification / Personal panel / Close panel**. No progress bar was rendered for the omitted progress input. The panel's top edge was 52 CSS pixels below the top of the viewport.
7. Clicked **Close panel**; the server-owned panel disappeared. Opened it again, focused its button and pressed Escape: focus returned to the body, the panel remained, and the settings menu did not open. Closed it through its button.

The final trial tab's console contained no errors. The temporary server was stopped after leaving Play. This was one signed-in browser session; a second browser recipient was not part of the live trial.

## Automated verification

- Baseline `npm test`: **3,460 passing, 23 pending**.
- With fixes and regression coverage, `npm test`: **3,470 passing, 23 pending**.
- The production build completed successfully for the main, admin and tools bundles. `tsc --noEmit` passed after generation.
- ESLint passed for every TypeScript file touched by the seven reviewed commits and the new client panel tests.
- Source architecture checks passed with zero boundary violations. Compiled architecture checks also passed after the build.
- The complete tools suite reported **44 passing and 1 skipped**, but did not exit after the four pending-socket tests passed. Its remaining `pending-socket.test.cjs` process was stopped after roughly ten minutes; the enclosing file was consequently reported as failed. That file exercises installed socket packages and was not changed by this review. The tools suite is **not** reported as fully passing.

The test suite prints an intentionally exercised shader-link failure from `lighting.spec.ts`; that test passes on both the baseline and fixed source.

## Verification limits

Physical touch and a second independently signed-in browser session have not been tested. Automated tests cover two-player claims, private panels, publication, rollback, saved editor records and protocol fixtures. The reported Use-creation exit remains unconfirmed.

## Socket teardown replay

On 1 January at 7c5778cc, run `node tools/pending-socket.test.cjs` in fresh processes on Windows with Node 24.22.1. Three of 20 processes remained alive at four seconds after printing all four passes. A local diagnostic attached to the server listen and connection events traced the open TCP handle to the text frame tests at line 99. Closing the HTTP listener does not close an upgraded peer. Explicitly disconnect the server end as the queued frame test already does. After this change 50 of 50 processes exited 0 without forced exit and the full tools suite exited 0 with all 51 tests passing against isolated MongoDB.

## Input in Playtest

On 1 January in production `bootstrap-ff4a883da9.js`, join Expedition at spawn with an owner and an observer. Open **Settings → Map editor → Playtest** as owner. Without clicking the canvas, hold Left for about a third of a second. The preview coordinates stay put and the observer sees the real pony walk. The new position survives reconnect. Both Playtest and End playtest lose focus to the body when the originating button disappears. A keydown then bypasses the [editor](../../src/ts/components/shared/map-editor/map-editor.ts) and reaches the live [keyboard controller](../../src/ts/client/input/keyboard.ts).

Fixed in the [input replay](../framework-log.md#keep-the-live-pony-still-in-playtest). This is separate from the reported exit on Use creation, which remains unconfirmed.

## Scrolling to Apply

On the clean 8f6dd3d3 release, open Inspect at 1397 × 629. Set a barrel's **Use range** to 3. Keep the pointer over that focused input and scroll down to **Apply**. The first scroll can lower the value to 2. A player at (16, 17) then sees the label at (17.5, 18.5) but cannot use the chest.

BrowserMCP in Edge recorded input 3, wheel delta 33, input 2 and a click on Apply in that order. The server stored 2. Chrome reproduced two downward steps and one upward step. Tabbing to the next control before scrolling kept 3. Opening and leaving Blueprint preserved the actual field. Fixed in the [editor wheel handler](../../src/ts/components/shared/map-editor/map-editor.ts).

## Holding a key across panel focus

On 90b3dd9a with a personal panel containing a text field, hold S for 115 ms on the canvas. Click the field, release S and wait 1.3 seconds. On `bootstrap-92d1fa40bc.js` the owner moved from (16, 17) to (16, 22.7). The window received keyup during capture only. Stopping propagation on the panel prevented the [keyboard controller](../../src/ts/client/input/keyboard.ts) from releasing a direction pressed outside it. See the [replay after the fix](../framework-log.md#release-a-key-in-the-personal-panel).

## Studio import during Logic editing

On 90f61160 start importing a valid trader on an unbound copy. Delay the file promise. Open Blueprint and edit Logic, then resolve the promise before Back. Reopen Blueprint. Use v1 opens and the paused Logic changes are inaccessible. The parent only registers the pending edit on Back. The selected object identity and permissions still match when the file completes. See the [replay](../framework-log.md#keep-the-board-opened-during-a-file-read).

## Map listeners and Take

At eca27c19 write a boolean map variable and observe the handlers of seven objects with the same change name. All seven fire, including one player variable, one private variable, a persistent map declaration, a different type and a listener without a declaration. Only two share the written address.

Try two Takes from number stock 1e16 at a cost of 1, or from integer stock 1 at 1e-20. Both attempts follow taken as the subtraction rounds to the same value. Taking 0.5 from the integer throws before either output. [Live and preview replay](../framework-log.md#notify-the-declared-variable-and-debit-it-once) covers both refusals and valid fractional number amounts.

## Rollback after mode registration

Publish a Logic copy with key door and replace its binding with decoration. On restart let the mode place an object with the same key. Repeat with the same ID and an overlapping persistent list address. The decoration loads. Rollback fails but changing a grant is possible. On f20997c2 a subsequent paint-only publish still rotated away the conflicting Logic layout. The [regression](../framework-log.md#retain-a-rollback-after-a-mode-change) checks the stored layouts, the new grant and the live revision and draft.

## Solid Logic after publication

On 36372a9c publish passable copies at the starting spawn, a named spawn and the edge of a boat trigger. Connect On Created to Set collision on Self. All turn solid. Repeat with a delayed move over a relocated dock arrival, trigger and dormant island exit. Set position can also put a blocker at (5.9, 5) or (5, 5.69) with a pony at (5, 5). Preview reports the unsnapped position.

After simple rounding the generated collider still covers a pony at Y 16.125 for a block at Y 16.84 and at Y 386/24 for a block at Y 15.46. Region-local floors shift an edge. Strict checks miss it on movement and respawn. See [the corrected replay](../framework-log.md#keep-the-routes-and-player-pixels-clear).

## Retired reward speaker

On 8dd23505 wire On Use to Open locked chest and connect done to Remove on Self. Give A a key. With B in range, claim the chest. The actor and observer receive different system lines addressed to the retired ID. The [client](../../src/ts/client/clientActions.ts) has already removed it when it displays chat and the info lookup can only recover players. A move or a collision change replaces the entity in the same way. [Replay and fix](../framework-log.md#deliver-the-reward-even-if-the-chest-disappears).

## One failed mode send

On a2ff1da0 attach two clients to personal panels. Throw once on A's channel opening, panel show or empty panel frame and run a world tick. The exception interrupts B. With an outer diagnostic catch, the following sync sent state to A without the missed handshake, or left A's old panel visible after a missed clear. A failed event also blocked the next recipient.

On the first fix e8d7a17e throw on close during a forced kick or map transfer. Player removal stops before the region and account cleanup. Travel stops after queueing. The [retest](../framework-log.md#recover-individual-mode-sends) checks ordinary cleanup, the next state frame and publication failure handling.

## Duplicate and the keyboard cursor

On ba37142a place a barrel in Inspect, then try Duplicate. The button appeared only for registered scenery. Sending the existing command with a placed ID returned `Invalid map edit.` Four new [server cases](../../src/ts/tests/server/mapEditor.spec.ts) failed across decorative, direct Use, Use v1 and Logic copies.

On the first proposal select a trader at (14.5, 18.5), set it to (25.5, 6.5), Apply and use Duplicate. Tab from Tools to the map grid and press Enter. Chrome moved the new copy from (27.5, 6.5) back to (14.5, 18.5). Omitting Duplicate sent the original back to the same stale cell. The [client test](../../src/ts/tests/client/mapEditor.spec.ts) failed on the cursor assertion. After sharing the dropdown's centering behavior across Apply, Duplicate and Restore, both Enter trials kept their coordinates. Dragging still follows the pointer.

## Meadow counter and Take

Use the SDK Meadow tutorial through step 3 and join in Play. At 1,397 × 629 the count and status on `bootstrap-dac83701cd.js` rendered in RGB 38, 36, 35 on RGB 34, 34, 34. Contrast measured 1.03 to 1. The compiled game CSS did not include `.text-light`. Both examples used the same classes. With only the color corrected, compare the counter with the game button rectangles. Five overlapped at 320 pixels and four at 390 and 430. Hit testing the center of Take missed the button at 320 and 430. Checked both corrected examples again in [two Play sessions](../framework-log.md#read-and-use-the-meadow-counter).

## Fence attachments and interrupted publication

In [the saved revision tests](../../src/ts/tests/server/mapEditor.spec.ts), let the central cat emerge, boop it, remove both fences and fail the next entity removal after retiring the first cat. On c443c0c4, advancing by 0.51 seconds still queued a Thinking reply under its retired ID. A failure before the durable write must preserve the reply. The corrected update list distinguishes these cases.

Move the central fence to y 74 in summer, duplicate it and remove its western neighbour. Switch to Christmas. All 53 sprigs were still placed at fixed coordinates. The [Town builder](../../src/ts/server/maps/mainMap.ts) now owns them with their rail. Confirmed the corresponding 51 sprigs and both positions after a hot change, a repeated change and a cold load, then the original 53 after rollback.

On d9304a0d move `fence-center-west` to (61, 25) with Solid tile and Christmas holly enabled. Publish in summer. Switching to Christmas gave five colliders instead of one. A cold load failed with “Keep the starting spawn clear” because the left sprig reached the spawn. The corrected server and preview leave the trim passable. [Verification](../framework-log.md#move-a-fence-with-a-cat)

## Carrot field rollback

On tree 86131481, start the Town field with a sprout at (118.125, 16 + 14/24). Temporarily replace (120, 16) with Grass and publish a two-tile move east. The sprout survives. Set temporary Grass at (118, 16) and roll back. The sprout disappears although both permanent tiles are Dirt. The [installer](../../src/ts/server/editorLayout.ts) inspected the incoming region while temporary terrain was still being copied. Use the complete authored tile layer in both directions.

Open Inspect with four plants in the plot. The old label showed 87 parts even though Duplicate charged only the 83 fence parts. The [inspector](../../src/ts/components/shared/map-editor/map-editor.ts) now lists the growing plants separately. [Verification](../framework-log.md#move-the-carrot-field)

## Bridge surface and clearance

On 71c0638e remove the Town bridge, paint Water over x 110–112 and y 37–38, then restore it. The draft accepted a deck with Water over its two walking rows. Moving it back by hand had the same gap. The [authoring handler](../../src/ts/server/mapEditor.ts) now rejects newly covered paint and lets the author clear that patch. Old paint on an already published deck continues to load and roll back.

Place the bridge at (113.4375, 27.5). A grounded collision probe at (113.25, 27.875) returned true on tile 7. A rock on the lower rail caught the pony's edge. The [builder](../../src/ts/server/maps/mainMap.ts) now reserves the expanded footprint separately from elevation. [Verification](../framework-log.md#move-the-river-bridge)

## Native box range

On 59be4037 place a fruit box at (16, 1) and a native lantern box at (18, 1). In [ServerActions](../../src/ts/tests/server/serverActions.spec.ts) keep the connected player in their map at (1, 1) and call Interact with each target. Both changed the held item. The callback range check failed on the lantern box, then execution continued into the built-in action. The fruit box has only the built-in action. Both now check range before dispatch. [Verification](../framework-log.md#check-native-item-range)

## Logic after interrupted publication

On d9f43ebb, publish two On Created → Delay one second → Set score to 5 graphs. Declare score as a persistent map integer. Set it to 2 through the SDK. Publish defaults with a successful disk write and throw during the first old entity removal. Advance 1.5 seconds and read the state in a new runtime. The surviving graph wrote 5 after activation had stopped. The same test with the write itself refused must still run the graph. [Fix and verification](../framework-log.md#stop-logic-on-a-partially-installed-map)

## Native range in older map slots

On c7275234 save an island slot and then add editable furniture. Insert a box-lanterns entity with `options.nativeRange` set to `{ "toString": null }` into the saved copy. Loading it reaches `Math.min` after replacement starts and throws. The older house reader also accepted zero, disabling the normal range check. Neither value belongs to the building record. The regression checks reject every supplied range and retain both the slot bytes and existing furniture. [Results](../framework-log.md#replay-a-house-and-island-and-reject-malformed-item-options)

## Mode objects on a fresh instance

In a 16 × 8 mode put a blocking Logic barrel at (10, 2) with key gate. Move it to (2, 6), raise the original cell, then repeat validation with the unchanged builder. On 0e42ac72 only the fresh map refused. After removing the barrel it was also possible to crop its region or to reuse its key. A removed blocker at (45.5, 14.8) let the island return boat move ten tiles north over a cold obstruction. On edd83171 a barrel at (4, 7.875) left its lower half unprotected when expanding south and raising (4, 8). [Resolution and checks](../framework-log.md#keep-the-mode-builders-placements-recoverable)

## Panel name disagreement

On 91081415 the graph checker accepted Counter, which the SDK and Preview refused. It rejected test-panel, which the SDK accepted. Reproduced through Play on the previous production build and with the current source tests. New panel nodes share the SDK rule. The old refusal remains available to a saved graph. [Checks and migration](../framework-log.md#check-panel-names-before-publication)

## Undo closes the inspector

On b3730c31 import a Logic graph, select Show panel, edit Panel name and undo. The original graph exported correctly but the inspector lost its selected node. The same loss occurred with a multi-selection. [Resolution and checks](../framework-log.md#keep-the-inspector-open-through-undo)

## Play waits for the second status after a cold login

Reproduced on `6rwmXqPFRj` and `GaWASJTC3F`. Use a disposable combined login, admin and Town process with the current browser files. Restart the process and enter the signed-in page within one second of its listening message. Try Play as soon as the home page appears. In the slow case the game was reported offline until the next status response ten seconds later. Loading the same page after waiting 2.5 seconds bypassed the problem. A real offline or incompatible server must still be refused. This is separate from the intentional delay when reloading a game without leaving.

[The initial state](../../src/ts/server/internal.ts) starts with `dead: true`. The [poller](../../src/ts/server/polling.ts) waited one second before asking the local HTTP API for state. The [browser](../../src/ts/components/services/gameService.ts) waits ten seconds between successful status responses, including an offline report. The initial fetch now starts when the listener is available. Startup still requires a successful response before marking the server live. [Reproduction, timings and tests](../framework-log.md#check-play-status-when-the-listener-opens)
