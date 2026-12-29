# Gather two branches

Two players can take one branch each from the same pine. One player can also take both. The first click leaves the pine standing. The second starts the wait for a new tree.

## Try it with a friend

[Start Expedition](./index.md#start-expedition) in two separate sessions with empty bags. Look two tiles right and three down from spawn. Hover over the small pine to find **Gather a branch**. Stand closer than four tiles.

1. Click once. Only you see **Gathered 1 wood. Bag: 1. One branch left.** Both players can still see the pine and walk around its trunk.
2. Have your friend click. They see **Gathered 1 wood. Bag: 1. The pine will regrow.** The pine disappears for both of you. If you both click for the last branch, only one bag gains wood.
3. Walk through the gap and step away. One pine returns after eight seconds. If someone is standing there, it checks again after a second.

A full bag leaves the branch in place. [Store wood in the chest](./gather.md#try-the-loop) and try again. Everyone shares the branches until the map closes or the server restarts.

## Make the pine return sooner

In [gathering.ts](/source/src/ts/server/modes/expedition/gathering.ts.txt) under `src/ts/server/modes/expedition/`, find the line that says `The pine will regrow.` Change only its delay from 8 to 5.

```ts
return { message: message + ' The pine will regrow.', respawnSeconds: 5 };
```

Stop both processes, run `npm run build` at the game root, restart and reload. Take both branches. With the spot clear, the pine should return after five seconds. The leafy tree still takes eight. Restore 8 and repeat to undo.

## Trace the pine

- [The shared catalog](/source/src/ts/common/entities.ts.txt) registers `branchPine` at the end. Saves use its permanent key, `expedition:branch_pine`. This build sends the shorter number 713 over the network. Append new types to keep existing numbers stable.
- [The client view](/source/src/ts/client/entityViews.ts.txt) pairs the key with the small pine's seasonal artwork. Run `npm run build-sprites` after changing art. If [sprite generation](/source/src/ts/tools/game-data.ts.txt) reports `pine_2`, check the color and shadow layers, their offsets and the three seasonal palettes. Both pines share the same 21 × 38 pixel bounds.
- The SDK's <a href="/api/types/Place.html" target="_self">Place</a> function attaches the gathering rule to this live tree. [The server](/source/src/ts/server/sdk.ts.txt) gives the replacement a fresh ID. Clicking the old ID earns nothing. See the [two-player tests](/source/src/ts/tests/server/world.spec.ts.txt).

## Recover a saved map

If Play reports an outdated page, choose **Reload to update**. Check that login and both game servers run the same build.

If a map reports **Missing map object**, keep the original save. The house owner receives this warning even when a guest opens the house first. Restore the build with the named key and restart. Return to the private house or island in town. On a party map, the leader can grant permission to load. Allow five seconds between saves and loads.

- For a named save, open **Manage maps**, select the same slot and choose **Load**. Confirm the layout change.
- For a save made with `/savemap`, use `/loadmap`. Command saves are separate from named slots.

[The map reader](/source/src/ts/server/serverMap.ts.txt) checks keys before replacing the layout. A saved pine loads as decoration. Expedition adds the gathering rule when it creates its own map. See the [save tests](/source/src/ts/tests/server/mapSlots.spec.ts.txt).
