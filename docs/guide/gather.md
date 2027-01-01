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

## Register a movable group

Inside the same `placeGatheringSpots` function use this example in place of the extra pine. The [group registration](/api/types/Interactions.html) runs once at map construction. Give the group a unique lowercase key of 1–59 letters, digits or hyphens, beginning with a letter or digit. Keep it and the order of its parts stable. Use a new key for an incompatible replacement. The first object anchors all the others.

```ts
place.group('counter', () => ({ visits: 0 }), add => {
	add('sign', 13, 20, 'Count', (_, state) => {
		state.visits++;
		return { message: 'Visitors so far: ' + state.visits };
	});
	add('sign', 14, 20, 'Check', (_, state) => ({ message: String(state.visits) }));
});
```

Rebuild and restart. Click Count, then Check. Both should report 1. In [Map editor](./editor.md#edit-an-expedition-interaction), duplicate the group. Check on the new pair starts at 0. Only the player who clicked receives the reply. Remove the example after restoring a publication and rollback without edits to this group.

Use the supplied `add` function only during registration. Each copy creates its own state on first use. All its parts share that state until this map ends. For a deferred action, make changes in the accepted commit. A successful publication cancels earlier proposals. Returning to a moved site keeps the original timer and checks for players before spawning. A plain `place(...)` call still works outside the inspector.

## Try gathering without storage

Start on a fresh instance with no editor changes to the chest in either saved revision. For a short test, remove the `placeChest(place, inventory);` call and its import from [index.ts](/source/src/ts/modes/expedition/server/index.ts.txt). Repeat the build, restart and reload. The box and the withdrawal sign east of spawn should be gone. Both trees still pay into your bag. You cannot empty a full bag until the map resets. Trailhead and the full-bag messages still mention the chest.

To undo both edits, remove the extra `place` call. Restore the chest call and import. Rebuild, restart and reload. Check that the box and sign are back and the extra pine is gone.

## Follow the rule

[The entry point](/source/src/ts/modes/expedition/server/index.ts.txt) calls <a href="/api/functions/createInteractions.html" target="_self">createInteractions</a> once. Its <a href="/api/types/Place.html" target="_self">Place</a> function supplies only the character ID to a standalone rule. A registered group also supplies per-copy state. [Inventory](/source/src/ts/modes/expedition/server/inventory.ts.txt) checks counts. [Chest](/source/src/ts/modes/expedition/server/chest.ts.txt) makes the transfer before replying. See [the SDK source](/source/src/ts/server/sdk.ts.txt) for range checks and timing.
