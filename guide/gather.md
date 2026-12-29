# Gather and share wood

[Start Expedition](./index.md#start-expedition) with two characters in separate sessions. Each bag belongs to one character. The chest belongs to everyone on this map. Rejoining restores your bag until the map closes or the game process restarts. Either event clears all bags and the chest.

## Try the loop

1. From Trailhead, click the small leafy tree three tiles left of spawn. Stand closer than four tiles. Both players should see it disappear. Only the collector sees **Gathered 2 wood. Bag: 2.** in Local chat.
2. Click the box three tiles right of spawn. One wood moves into the chest. The other player can click the sign just below the box to take one. Try taking the last item at the same time. Only one bag gains it.
3. Look for one tree after eight seconds. Move off the stump location if it stays empty. A blocked return retries after a second.

## Change the reward

In [index.ts](/source/src/ts/server/modes/expedition/index.ts.txt) under `src/ts/server/modes/expedition/`, change one line.

```ts
const woodPerHarvest = 3;
```

Stop the processes, run `npm run build` from the game root, restart and reload. Your first harvest should now say **Gathered 3 wood. Bag: 3.** Restore 2 and repeat to undo. Use whole numbers from 1 through 99. A bag or chest holds 99 wood. Transfers that would overflow or overdraw leave both counts unchanged.

The [branch pine](./pine.md) southeast of spawn always gives one wood per branch. Its two branches are shared by everyone.

## Add another one-click tree

Open [gathering.ts](/source/src/ts/server/modes/expedition/gathering.ts.txt) in the same directory. Inside `placeGatheringSpots`, replace only the first `place('tree', ...)` call with the following lines. Leave the branch pine below it in place.

```ts
function gather(id: string) {
	if (!inventory.change(id, woodPerHarvest)) return { message: 'Bag full. Store wood in the chest.' };
	return { message: `Gathered ${woodPerHarvest} wood. Bag: ${inventory.count(id)}.`, respawnSeconds: 8 };
}
place('tree', 13, 17, 'Gather wood', gather);
place('pine', 13, 20, 'Gather wood', gather);
```

Rebuild and restart. Walk southwest of spawn. Harvest the pine and the leafy tree. They share one bag and return independently. To try gathering alone, remove the `placeChest` call and its import from index.ts. Restore them after testing.

[The entry point](/source/src/ts/server/modes/expedition/index.ts.txt) calls <a href="/api/functions/createInteractions.html" target="_self">createInteractions</a> once. Its <a href="/api/types/Place.html" target="_self">Place</a> function supplies only the character ID to your rule. [Inventory](/source/src/ts/server/modes/expedition/inventory.ts.txt) checks counts. [Chest](/source/src/ts/server/modes/expedition/chest.ts.txt) makes the transfer before replying. See [the SDK source](/source/src/ts/server/sdk.ts.txt) for range checks and timing.
