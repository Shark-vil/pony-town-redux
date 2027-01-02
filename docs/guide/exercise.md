# Two players and one reward

Test private inventory, shared stock and rollback. Use a disposable installation and separate browser profiles. Back up the source, config, published maps and database together.

## 1. Race for one token

1. [Start Expedition](./setup.md) alongside town and [register Meadow](./mode.md) through step 3.
2. [Build a mode channel](./network-sdk.md). Keep it installed after the race.
3. With one token in the chest, press **Take** together and rejoin.

Both players should see zero stock. Only the winner should see **Bag 1**.

## 2. Add a bench without losing the counter

[Open the Studio bench](./studio.md#open-a-bench). Save the project, catalog and view. Follow [Build the bench in Meadow](./studio.md#build-the-bench-in-meadow) with two changes.

- Keep `meadowClient` in `clientModes`.
- In step 4, keep the SDK server file. Rename `_place` to `place` and insert the `place('studio', …)` line before `const target`.

Rebuild and restart. Each player should see the counter and get a private reply from the bench.

## 3. Publish two traders

1. Remove the temporary client, view, object and server registrations and [undo Meadow](./mode.md#_5-undo-the-example).
2. Rebuild and rejoin town and Expedition. The token counter should be gone.
3. Complete the first three steps of [Use a trader twice](./studio.md#use-a-trader-twice). Place both copies in Expedition, change only the second offer and finish the walking playtest.
4. Publish both traders. Leave both offers available for the race.

## 4. Spend one key

1. [Connect the reward](./blueprint.md#connect-the-reward) at (17.5, 18.5). Set the delay to zero and publish. Skip the cutter because the traders supply keys.
2. Gather two wood per player. Buy one key at the first stall and another at the second with different characters.
3. [Race for the last reward](./blueprint.md#race-for-the-last-reward) and reconnect. Only the winner should need a new key. Buy it from the second stall.

## 5. Compare rollback and restart

[Bind the direct action](./blueprint.md#compare-the-direct-action) to a fresh barrel at (14.5, 15.5). Set **Use range** to `3` and **Use → Open locked chest** to `3` wood. Publish and repeat the race.

| Check | Expected result |
| --- | --- |
| Roll back the last publication | The original chest stays open. |
| Restart Expedition and reconnect | Published actions remain. Both players need new keys. |

If a content change cannot load, [restore the earlier build](./distribution.md#restore-the-previous-release) from the matching backup.
