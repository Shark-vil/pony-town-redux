# Gather and share wood

[Start Expedition](./index.md#start-expedition) with two characters in separate sessions. Each bag belongs to one character. The chest belongs to everyone on this map. Rejoining restores your bag until the map closes or the game process restarts. Either event clears all bags and the chest.

## Try the loop

1. From Trailhead, click the small leafy tree three tiles left of spawn. Stand closer than four tiles. Both players should see it disappear. Only the collector sees **Gathered 2 wood. Bag: 2.** in Local chat.
2. Click the box three tiles right of spawn. One wood moves into the chest. The other player can click the sign just below the box to take one. Try taking the last item at the same time. Only one bag gains it.
3. Look for one tree after eight seconds. Move off the stump location if it stays empty. A blocked return retries after a second.

## Change the reward

In [rules/index.ts](/source/src/ts/modes/expedition/server/rules/index.ts.txt) under `src/ts/modes/expedition/server/`, change one line.

```ts
const woodPerHarvest = 3;
```

In [development](./reload.md) save and wait for **Success**. In production, stop the processes, run `npm run build` from the game root, restart and reload. With an empty bag your first harvest should now say **Gathered 3 wood. Bag: 3.** Restore 2 and repeat to undo. Use whole numbers from 1 through 99. A bag or chest holds 99 wood. Transfers that would overflow or overdraw leave both counts unchanged.

The [branch pine](./pine.md) southeast of spawn always gives one wood per branch. Its two branches are shared by everyone.

## Add another one-click tree

Open [gathering.ts](/source/src/ts/modes/expedition/server/gathering.ts.txt) in `src/ts/modes/expedition/server/`. Inside `placeGatheringSpots`, add this call below the two `gather` calls. This direct TypeScript rule has its own fixed reward.

```ts
place('pine', 13, 20, 'Gather wood', id => {
	if (!inventory.change(id, 2)) {
		return { message: 'Bag full. Store wood in the chest.' };
	}
	return { message: `Gathered 2 wood. Bag: ${inventory.count(id)}.`, respawnSeconds: 8 };
});
```

Stop both processes, run `npm run build`, restart and reload. Walk a couple of tiles west from spawn so both trees are within reach. Click the small pine at (13, 20), then the leafy tree at (13, 17). Both have the label **Gather wood**. Starting empty with the default reward, your bag should show two wood, then four. Each tree returns eight seconds after its own harvest if the spot is clear.

## Try gathering without storage

For a short test, remove the `placeChest(place, inventory);` call and its import from [index.ts](/source/src/ts/modes/expedition/server/index.ts.txt). Repeat the build, restart and reload. The box and the withdrawal sign east of spawn should be gone. Both trees still pay into your bag. You cannot empty a full bag until the map resets. Trailhead and the full-bag messages still mention the chest.

To undo both edits, remove the extra `place` call. Restore the chest call and import. Rebuild, restart and reload. Check that the box and sign are back and the extra pine is gone.

## Follow the rule

[The entry point](/source/src/ts/modes/expedition/server/index.ts.txt) calls <a href="/api/functions/createInteractions.html" target="_self">createInteractions</a> once. Its <a href="/api/types/Place.html" target="_self">Place</a> function supplies only the character ID to your rule. [Inventory](/source/src/ts/modes/expedition/server/inventory.ts.txt) checks counts. [Chest](/source/src/ts/modes/expedition/server/chest.ts.txt) makes the transfer before replying. See [the SDK source](/source/src/ts/server/sdk.ts.txt) for range checks and timing.
