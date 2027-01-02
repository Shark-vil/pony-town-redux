# Bind an action

## Give one barrel a message

Use two players on the same disposable map. As the author, get **Edit**, **Bind** and **Publish** on that instance, or use an admin or owner account. [Grant access in Play](./editor.md#give-a-creator-access). Both town and Expedition offer **Read sign** in development and production.

1. Open **Settings → Map editor** and check the server, map, instance and revision. In **Objects**, search for **Barrel** and place one to the left of the start. In **Inspect**, give it the label `Camp barrel`. Leave **Event** on **Decorative**. Choose **Apply**.
2. Return to **Objects** and place a second Barrel on the right. Keep the spawn clear. Name this copy `Trail barrel` and set **Use range (tiles)** to `2`. Scroll down to **Event → Use**. Choose **Operation → Read sign** and enter `Trail ahead` in **Text**. Choose **Apply**. Use the short copy ID in the selector to check that only the right barrel shows **Use**.
3. Try **Undo** and **Redo**, then **Publish → Confirm publication**. A private playtest checks movement and collision. Use the published map to test an action.
4. Stand within two tiles. Click or tap the left barrel, then the right. Only the second should reply with **Sign · Trail ahead**. The other player sees the same barrels and labels. Each player sees only their own reply.
5. To remove the action, choose the right copy in **Inspect**, change **Event** to **Decorative**, then **Apply** and publish. Try it again. To undo the last publication, [roll back the map](./editor.md#resize-and-publish).

**Apply** saves the fields to this draft. **Reset fields** restores the selected copy from the draft. Choose one before changing tools, selecting another copy, moving objects or using Undo. **Cancel → Discard** drops the draft. Without Bind, a creator can still edit other copies. Moving, changing, deleting or cropping a bound object requires Bind. A rollback that changes bindings needs it too. Moving a whole map origin preserves each copy’s position relative to the template.

## Try the one-use coin

This is a test operation for a disposable Expedition checkout, map and database. It has no effect on a real account balance. Back up the test server's `settings/map-editor` directory. Stop the test processes before changing the registered operations.

1. Copy [the coin fixture](/source/src/ts/tests/server/fixtures/coin.ts.txt) from `src/ts/tests/server/fixtures/coin.ts` to `src/ts/modes/expedition/server/coin.ts`. Add the import to [Expedition’s entry](/source/src/ts/modes/expedition/server/index.ts.txt) alongside the other imports.

   ```ts
   import { createCoinAction } from './coin';
   ```

2. Change the `operations` property of `expedition` to the following line. Registration is part of the coordinated build.

   ```ts
   operations: [readSign, cutKey, openChest, keyTrader, createCoinAction()],
   ```

3. Run `npm run build` from the game root. [Start both servers](./index.md#start-expedition) and reload both browsers. Rejoin Expedition. Select the right barrel in **Inspect**, choose **Use → AddCoinToPlayer**, keep **Amount** at `1` and click **Apply**. Publish, stop and restart the same game server and rejoin.
4. Leave the other barrel decorative. Stand near the right one and click together. The first valid use gives exactly one player **Coin +1 · Your balance is 1.** A second click gives nothing. An invalid amount on **Apply** identifies the copy and the field. Cancel that draft to keep the published action.
5. With the fixture still registered, choose **Blueprint** on the same copy. Choose **Convert direct Use** to retain **AddCoinToPlayer** and its **Amount** of `1`. Choose **Use graph**, apply and publish. The previous claim still blocks another grant. Restart the disposable process and repeat the race. Expect one coin and the same private message. Select **Unbind graph** to return the object to decorative use.
6. Choose **Decorative** if a direct action remains, apply and publish. Check both barrels after a restart. Remove the two test objects and publish again so neither stored revision needs the fixture. Stop the processes, restore the original registration, remove the import and temporary file, rebuild and rejoin. To return to the exact test layout from before the exercise, restore your backup while the servers are stopped.

The [fixture](/source/src/ts/tests/server/fixtures/coin.ts.txt) uses a private session counter with a maximum of five from different copies. One-use claims belong to a copy for this map load. They survive publication and rollback. Reloading the map starts a fresh set of claims. Restarting the server also clears session balances.

## How the server runs Use

Each [placed copy](/source/src/ts/common/mapEditor.ts.txt) has a permanent ID and at most one binding. A saved example for the fixture looks like this.

```json
{
  "event": "entity.interact",
  "operation": "fixture.addCoinToPlayer",
  "operationVersion": 1,
  "moduleVersion": 1,
  "args": { "amount": 1 }
}
```

The old three-field format means version 1 of both the operation and its module. Keep old IDs and their meaning stable. If you change a version, first publish replacement bindings and clear the old version from the rollback layout. Otherwise restore the previous build and the matching editor files.

The [inspector](/source/src/ts/components/shared/map-editor/map-editor.ts.txt) gets operation names and field limits from the selected [mode](/source/src/ts/modes/server.ts.txt). The [editor server](/source/src/ts/server/mapEditor.ts.txt) checks the author, instance and rights. On Use the client sends a live entity ID. The [operation handler](/source/src/ts/server/mapActions.ts.txt) supplies the connected player as `actor` and the placed entity as `target`. It rechecks the current map, copy, distance, argument, one-use claim and 500 ms cooldown. A missing operation blocks publication. If a saved operation disappears, restore the matching registration, rebuild and restart before editing that revision.

To add an operation in TypeScript, follow <a href="/api/types/RegisteredOperation.html" target="_self">RegisteredOperation</a>. Give it a permanent ID and one bounded integer, text or [trader offer](/source/src/ts/common/trader.ts.txt) field. Check any additional eligibility in `run`. Commit synchronously and return a private reply on success. Return `undefined` without changing anything to decline. Keep trusted registrations in the server code. Clients cannot send method bodies or select an actor.

[Build a locked chest](./blueprint.md) to replace a direct Use binding with a graph. Both routes use the registered operation and the same server checks. Each copy has one route.

See the [action tests](/source/src/ts/tests/server/mapEditor.spec.ts.txt), [edit another map](./editor.md) or [return to the index](./index.md).
