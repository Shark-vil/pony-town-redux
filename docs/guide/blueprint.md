# Build a locked chest

Create two objects in [Expedition](./index.md). The first cuts a key from one wood. The second offers one reward to the first player with a key and room for the wood. The normal storage box by the sign continues to work. You can also [place a reusable trader](./studio.md#use-a-trader-twice) in place of the key cutter.

Use a disposable map and two accounts. The author needs **Edit**, **Bind** and **Publish** here. Ask an admin or owner to [grant access](./editor.md#give-a-creator-access) if needed. Both players can use the published objects with ordinary accounts.

## Place a key cutter

1. From **Play** join Expedition. Open **Settings → Map editor**. Check the server, instance and revision in the header.
2. Choose **Objects**, search for a barrel, select it and tap a clear tile by the spawn. In **Inspect** enter `Key cutter` as the label. Try X `14.5` and Y `18.5` and a Use range of `3`. Keep the spawn clear.
3. Set **Event** to **Use** and **Operation** to **Cut a key**. Keep **Wood** at `1` and choose **Apply**. This copy uses a direct action.

## Connect the reward

1. Place another barrel. Use the label `Locked chest` and a different position, such as (`17.5`, `18.5`). Set the range to `3`. Choose **Blueprint** in Inspect.
2. Search for `chest` and choose **Open locked chest**. Enter `3` for **Wood**. The server supplies the connected player and this exact copy. The orange connection controls execution. The green connections supply the player, target and amount.
3. Select the **wood** wire (**input.value → action.wood**) to disconnect it. The inspector names the missing connection and disables **Use graph**. Select the link again or choose **Undo**. Try `11` wood and correct it to `3`. Use Tab to move between controls and Space or Enter to activate a button. Undo and Redo work inside the board. Use **+** to enlarge the board, scroll inside it to pan, then choose **Fit**.
4. Try a delay of `2` seconds. Check the new Wait node. Click **Wait** to set a breakpoint there. Choose **Run**. In **Inspector**, check the test actor, amount, position and simulated time. **Step** advances two simulated seconds to Input. Set **Break before** to **action**, then **Run** and **Step**. Starting with a key and one wood should leave four wood, an open chest and no key. Choose **Reset**. Repeat with no key, a full bag or an open chest. Each denial keeps the test inventory unchanged. These examples run the [same pure rule](/source/src/ts/modes/expedition/shared/reward.ts.txt) locally without contacting a player, waiting in real time or pausing the game. Other operations can show their inputs without a sample outcome. The separate **Playtest** tests walking and collision.
5. Restore the delay to `0`. Use **Save draft** to download `use.json`. **Load draft** checks the file against this mode and assigns the graph to the current copy. An invalid import keeps your work. **Back** leaves the inspector unchanged.
6. Choose **Use graph** and **Apply**. Use **Playtest**, then **End playtest**. The second player should still see the old scene. Choose **Publish → Confirm publication**. A player who has just changed maps may need to finish joining before you publish.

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

Both paths call [the same server operation](/source/src/ts/modes/expedition/server/rewards.ts.txt). Compare the [direct and graph tests](/source/src/ts/tests/server/mapEditor.spec.ts.txt). To add a guide, place a new barrel, give it a name, open **Blueprint** and choose **Read sign**. Enter `Welcome. Trade one wood for a key.` in **Text**. Choose **Use graph → Apply**, publish and click it with one player. Only that player should see the line. To restore a decorative object remove the graph or choose **Decorative**, then apply and publish. To restore the prior published layout use **Resize → Roll back last publication → Confirm rollback**.

## What the server accepts

[Use v1](/source/src/ts/common/blueprint.ts.txt) accepts one event, one optional wait of 1–10 seconds, one typed input and one registered action. It validates the module and node versions, required ports and argument before use. The event cannot loop, start another graph or allocate entities. A draft file is limited to 4,096 bytes. Load only files from the same operation version. Keep a backup of `settings/map-editor` and a matching release before changing registrations.

Edits to a graph need publication. Changes to operation definitions or the graph format need a coordinated rebuild and restart. When you retire an operation, first publish a replacement while the old definition is available. Check the previous version too if you need rollback. If a revision cannot load, the server keeps the file and blocks publishing. Follow [Recover a saved map](./editor.md#recover-a-saved-map).

See the [graph inspector](/source/src/ts/components/shared/map-editor/blueprint-editor.ts.txt), [Use handler](/source/src/ts/server/mapActions.ts.txt) and [direct actions](./actions.md).
