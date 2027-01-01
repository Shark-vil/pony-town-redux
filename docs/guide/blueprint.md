# Build a locked chest

Create two objects in [Expedition](./index.md). The first cuts a key from one wood. The second offers one reward to the first player with a key and room for the wood. The normal storage box by the sign continues to work. You can also [place a reusable trader](./studio.md#use-a-trader-twice) in place of the key cutter.

Use a disposable map and two accounts. The author needs **Edit**, **Bind** and **Publish** here. Ask an admin or owner to [grant access](./editor.md#give-a-creator-access) if needed. Both players can use the published objects with ordinary accounts.

## Place a key cutter

1. From **Play** join Expedition. Open **Settings → Map editor**. Check the server, instance and revision in the header.
2. Choose **Objects**, search for a barrel, select it and tap a clear tile by the spawn. In **Inspect** enter `Key cutter` as the label. Try X `14.5` and Y `18.5` and a Use range of `3`. Keep the spawn clear.
3. Set **Event** to **Use** and **Operation** to **Cut a key**. Keep **Wood** at `1` and choose **Apply**. This copy uses a direct action.

## Connect the reward

1. Place another barrel. Use the label `Locked chest` and a different position, such as (`17.5`, `18.5`). Set the range to `3`. Leave **Event** set to **Decorative** and choose **Blueprint → Use v1 recipes** in Inspect. The empty canvas receives keyboard focus. **Nodes** and **Inspector** hide or show the side panels.
2. Right-click empty canvas to choose where the graph starts, or choose **Add node** to start near the center. Search for `chest` and choose **Open locked chest** in Recipe. The recipe adds and connects the event, input and action; **Open locked chest** in Action adds only the action. Enter `3` for **Wood**, on the input node or in the inspector. The server supplies the connected player and this exact copy. White wires control execution. Blue carries the actor, salmon the target and teal the typed input.
3. Drag a node by its header to rearrange it. Drag empty canvas to pan (or focus it and use the arrow keys), scroll or use **−** and **+** to zoom, and use **Fit** to frame the whole graph. Click the **wood** wire (**input.value → action.wood**) to disconnect it; the status line names the missing connection and disables **Use graph**. Drag from one pin to the other or choose **Undo** to restore it. Pins are also buttons: select a pin, then its partner, to connect or disconnect without dragging. Only the ports of the closed Use v1 program exist, so an invalid connection is refused and your draft stays intact. Try `11` wood and correct it to `3`. Use Tab to move between controls and Space or Enter to activate a wire, pin or button. Arrow keys move a node when its header has focus (Shift for larger steps). Node positions last while the editor is open and are not saved in the draft. Undo and Redo work inside the workspace.
4. Try a delay of `2` seconds. Check the new Wait node. Click **Wait** to set a breakpoint there. Choose **Run**. In **Inspector**, check the test actor, amount, position and simulated time. **Step** advances two simulated seconds to Input. Set **Break before** to **action**, then **Run** and **Step**. Starting with a key and one wood should leave four wood, an open chest and no key. Choose **Reset**. Repeat with no key, a full bag or an open chest. Each denial keeps the test inventory unchanged. These examples run the [same pure rule](/source/src/ts/modes/expedition/shared/reward.ts.txt) locally without contacting a player, waiting in real time or pausing the game. Other operations can show their inputs without a sample outcome. The separate **Playtest** tests walking and collision.
5. Restore the delay to `0`. Use **Save draft** to download `use.json`. **Load draft** checks the file against this mode and assigns the graph to the current copy. An invalid import keeps your work. **Back** leaves the inspector unchanged. Reopen **Blueprint** to resume a local edit or choose **Discard Blueprint edits** before changing the binding in Inspect.
6. Choose **Use graph** to return the valid binding to Inspect. Choose **Apply** to put it in the map draft. Use **Playtest**, then **End playtest**. The second player should still see the old scene. Choose **Publish → Confirm publication** to change the live map. A player who has just changed maps may need to finish joining before you publish.

A direct binding or an existing Use graph opens here automatically. **Export original** saves the inspector binding even if the operation is unavailable. Keep that file and the matching mode version for recovery. A new copy starts in [Logic](./logic.md). Both formats keep their own IDs and arguments. Only one can be active on a copy.

Drag from a pin to empty canvas to create and wire a compatible node. For keyboard or touch, select a pin and choose **Add connected node**. A complete Use v1 recipe may have no free nodes to add. Inserting **Wait** on the execution wire preserves the chain. Right-drag pans without opening the picker. **Disconnect pin** or Alt+click removes the wire.

To wire a graph yourself, add **Use** in Event, a registered **Action**, and the **Value** input for that action. The status line shows the first missing node, argument or connection. **Use graph**, **Save draft** and executable preview require a complete graph. A different action or recipe asks you to confirm replacement. Use Ctrl+Z, Ctrl+Y or Ctrl+Shift+Z (Cmd on macOS) for graph history; text fields keep their own Undo. Undo can return to the empty canvas. In the picker, use Up and Down to reach results and Enter to select. Escape closes the picker or cancels the active connection or drag before leaving Blueprint. Back and Escape return focus to the Inspect button that opened it.

## Race for the last reward

Stand near the new chest and click without a key. Expect **You need a key.** [Gather wood](./gather.md) and click the cutter with each character. After both see **Key ready**, click the same chest together. One character gains three wood and spends one key. Other eligible observers in the area hear a sound and see the opening. The second claimant keeps their key. A bag above 96 wood cannot accept three more. Store wood and try again.

Reconnect in the same server process. Hover over the copy to see **Locked chest · Open**. A claimed chest remains open, including across publication and rollback of the same copy. A new Expedition map load or server restart restores published bindings and starts with empty bags, no keys and fresh claims. These session rewards never enter town saves.

For a cancellation check, restore a two-second delay and publish a new copy. Walk out of range before the wait ends. Try changing characters, leaving the map or replacing the binding during a wait. Each prevents that pending grant. Only one wait can be outstanding per player.

## Compare the direct action

In Inspect, choose **Unbind graph**, then **Use → Open locked chest** with `3` wood and **Apply**. This replaces the graph. For a fresh race use another copy or restart the disposable server. The direct binding is equivalent to this TypeScript value.

```ts
// From src/ts/modes/expedition/server/ in a disposable checkout.
import { directUse, useGraph } from '../../../common/blueprint';
import type { GraphBinding } from '../../../common/mapEditor';
import { openChest } from './rewards';

export const direct = directUse(openChest, 3);
export const graph: GraphBinding = {
    event: 'entity.interact',
    graph: useGraph('market-chest', openChest),
    args: { wood: 3 },
};
```

These values show what the inspector writes. You only need one of them in a copy's `binding`. To run both implementations in a clean build, run `node node_modules/mocha/bin/mocha src/scripts/tests/server/mapEditor.spec.js --grep "last reward atomic" --exit` with the test database configured. Expect two passes. The [coin exercise](./actions.md#try-the-one-use-coin) uses the same comparison.

Both paths call [the same server operation](/source/src/ts/modes/expedition/server/rewards.ts.txt). Compare the [direct and graph tests](/source/src/ts/tests/server/mapEditor.spec.ts.txt). To preserve a direct binding while opening Blueprint, choose **Back**. To convert it, explicitly choose **Convert direct Use**. Conversion keeps its operation and argument and still needs **Use graph** and **Apply**.

To add a guide in Town or Expedition, place and name a new barrel, open **Blueprint → Use v1 recipes**, and choose **Read sign** in Recipe. Enter `Welcome. Trade one wood for a key.` in **Text**. Run the preview to check the input and order. **Use graph → Apply**, then publish and click it with one player. Only that player should see the line. To restore a decorative object remove the graph or choose **Decorative**, then apply and publish. To restore the prior published layout use **Resize → Roll back last publication → Confirm rollback**.

## What the server accepts

[Use v1](/source/src/ts/common/blueprint.ts.txt) accepts one event, one optional wait of 1–10 seconds, one typed input and one registered action. It validates the module and node versions, required ports and argument before use. The event cannot loop, start another graph or allocate entities. A draft file is limited to 4,096 bytes. Load only files from the same operation version. Keep a backup of `settings/map-editor` and a matching release before changing registrations.

Edits to a graph need publication. Changes to operation definitions or the graph format need a coordinated rebuild and restart. When you retire an operation, first publish a replacement while the old definition is available. Check the previous version too if you need rollback. If a revision cannot load, the server keeps the file and blocks publishing. Follow [Recover a saved map](./editor.md#recover-a-saved-map).

## Add an operation to the catalog

Town registers **Read sign**. Expedition also registers **Cut a key**, **Open locked chest** and its key trader. Each registered operation provides a stable key and versions, a named typed argument, bounds, and optional help and one-use behavior. The action and its recipe share that registration. The catalog displays whether it has local examples or an input-only preview. Initial values and validation come from the same Use contract as the inspector and server.

For example, add this to the Expedition server module in a disposable checkout and append `readTrailMarker` to its `operations` array:

```ts
import type { RegisteredOperation } from '../../../server/mapActions';

const readTrailMarker: RegisteredOperation = {
    id: 'expedition.readTrailMarker',
    version: 1,
    moduleVersion: 1,
    name: 'Read trail marker',
    field: 'distance',
    type: 'integer',
    min: 1,
    max: 20,
    help: 'Show the distance in tiles to the next trail marker.',
    run: (_actor, _target, distance: number) => `Next marker: ${distance} tiles.`,
};
```

Rebuild and restart. Both the direct inspector and Blueprint expose this action to authors with Bind. A new bounded action can wrap an existing mode rule without changing Use v1. Map installation, entity placement, controllers, raw networking and low-level SDK helpers stay in TypeScript. They are not authorable nodes.

For area events, comparisons and sequences use [Logic](./logic.md). To replace a Use graph, export it before choosing **Unbind graph**. Direct Use converts to a Use v1 graph on request. There is no automatic conversion to Logic or from arbitrary TypeScript.

See the [graph inspector](/source/src/ts/components/shared/map-editor/blueprint-editor.ts.txt), [Use handler](/source/src/ts/server/mapActions.ts.txt) and [direct actions](./actions.md).
