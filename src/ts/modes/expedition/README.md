# Expedition

[Run Expedition](../../../../README.md#optional-expedition-server) beside town on a separate server ID. Use two disposable characters. In Play select **Expedition**. New characters start at (16, 17) with the Trailhead sign two tiles north. A returning character can start elsewhere.

| Change | Edit and check |
| --- | --- |
| Map, spawn or greeting | In [server/index.ts](server/index.ts) edit the spawn area or the Trailhead text. Click the sign within five tiles. Only you should see the greeting. Use a fresh character to test a new spawn. |
| Reward | In [server/index.ts](server/index.ts) set `woodPerHarvest` to 3. Click the leafy tree three tiles west of spawn. Look for three wood in your private reply. Restore 2. |
| Return time | In [server/gathering.ts](server/gathering.ts) change the last branch's `respawnSeconds` from 8 to 5. Click the small pine two tiles east and three south of spawn twice. Keep the tile clear. Both players should see one pine after five seconds. Restore 8. |
| Sharing | [Inventory](server/inventory.ts) counts up to 99 wood per character. [Chest](server/chest.ts) moves one unit per click. The box stores wood and the sign below it takes wood. |

After each edit or undo, stop the game processes, run `npm run build` from the repository root, restart and reload both clients. Reconnecting preserves bags until the map closes or the process restarts. Each installation starts empty. Character positions are saved under the server ID.

Follow [registration](../server.ts), the [SDK](../../server/sdk.ts) and the [lifecycle tests](../../tests/server/world.spec.ts) to trace the code. The [developer guide](../../../../docs/README.md#updating-a-fork) covers moved imports.
