# Gather two branches

Two players can take one branch each from the same pine. One player can also take both. The first click leaves the pine standing. The second starts the wait for a new tree.

## Try it with a friend

[Start Expedition](./index.md#start-expedition) in two separate sessions with empty bags. Look two tiles right and three down from spawn. Hover over the small pine to find **Gather a branch**. Stand closer than four tiles.

1. Click once. Only you see **Gathered 1 wood. Bag: 1. One branch left.** Both players can still see the pine and walk around its trunk.
2. Have your friend click. They see **Gathered 1 wood. Bag: 1. The pine will regrow.** The pine disappears for both of you. If you both click for the last branch, only one bag gains wood.
3. Walk through the gap and step away. One pine returns after eight seconds. If someone is standing there, it checks again after a second.

A full bag leaves the branch in place. [Store wood in the chest](./gather.md#try-the-loop) and try again. Everyone shares the branches until the map closes or the server restarts.

## Make the pine return sooner

In [rules/pine.ts](/source/src/ts/modes/expedition/server/rules/pine.ts.txt) under `src/ts/modes/expedition/server/`, change only the delay from 8 to 5.

```ts
return { amount: 1, respawnSeconds: 5 };
```

In [development](./reload.md) save and wait for **Success**. In production, stop both processes, run `npm run build` at the game root, restart and reload. Take both branches. With the spot clear, the pine should return after five seconds. The leafy tree still takes eight. Restore 8 and repeat to undo.

## Change the spring and summer color

Open [client/entities.ts](/source/src/ts/modes/expedition/client/entities.ts.txt) inside `src/ts/modes/expedition/`. Change `palette: 0` on the `const summer` line to `palette: 2`. Stop the processes and run `npm run build-sprites` at the game root. Restart and reload both clients.

On the default spring map or in summer, look for the winter color on **Gather a branch** at (18, 20). Walk toward the trunk. Your character should go around it. Take both branches for one wood each, then walk straight through the gap. Restore 0, repeat the build and restart, then reload both clients.

## Trace the pine

- [The shared definition](/source/src/ts/modes/expedition/shared/entities.ts.txt) supplies the collider and permanent save key `expedition:branch_pine`. [Shared registration](/source/src/ts/modes/shared.ts.txt) gives it the placement name `branchPine`. [The catalog](/source/src/ts/common/entities.ts.txt) assigns number 713 on every server, including town. Append new entries in order to preserve existing numbers.
- [Client registration](/source/src/ts/modes/client.ts.txt) supplies the seasonal view to [the renderer](/source/src/ts/client/entityViews.ts.txt) and the artwork checks to [sprite generation](/source/src/ts/tools/game-data.ts.txt). If the build reports `pine_2`, check the color and shadow layers, their offsets and the three seasonal palettes. Both pines share the same 21 × 38 pixel bounds.
- The SDK's <a href="/api/types/Place.html" target="_self">Place</a> function attaches the gathering rule to this live tree. [The server](/source/src/ts/server/sdk.ts.txt) gives the replacement a fresh ID. Clicking the old ID earns nothing. See the [two-player tests](/source/src/ts/tests/server/world.spec.ts.txt).

## Recover a saved map

If Play reports an outdated page, choose **Reload to update**. Check that login and both game servers run the same build.

If a map reports **Missing map object**, keep the original save. The house owner receives this warning even when a guest opens the house first. Restore the build with the named key and restart. Return to the private house or island in town. On a party map, the leader can grant permission to load. Allow five seconds between saves and loads.

- For a named save, open **Manage maps**, select the same slot and choose **Load**. Confirm the layout change.
- For a save made with `/savemap`, use `/loadmap`. Command saves are separate from named slots.

[The map reader](/source/src/ts/server/serverMap.ts.txt) checks keys before replacing the layout. A saved pine loads as decoration. Expedition adds the gathering rule when it creates its own map. See the [save tests](/source/src/ts/tests/server/mapSlots.spec.ts.txt).
