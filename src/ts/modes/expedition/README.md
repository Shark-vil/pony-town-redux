# Expedition

[Run Expedition](../../../../README.md#optional-expedition-server) beside town on a separate server ID. Use two disposable characters. In Play select **Expedition**. New characters start at (16, 17) with the Trailhead sign two tiles north. A returning character can start elsewhere.

| Change | Edit and check |
| --- | --- |
| Map, spawn or greeting | In [server/index.ts](server/index.ts) edit the spawn area or the Trailhead text. Click the sign within five tiles. Only you should see the greeting. Use a fresh character to test a new spawn. |
| Reward | In [server/index.ts](server/index.ts) set `woodPerHarvest` to 3. Click the leafy tree three tiles west of spawn. Look for three wood in your private reply. Restore 2. |
| Return time | In [server/gathering.ts](server/gathering.ts) change the last branch's `respawnSeconds` from 8 to 5. Click the small pine two tiles east and three south of spawn twice. Keep the tile clear. Both players should see one pine after five seconds. Restore 8. |
| Sharing | [Inventory](server/inventory.ts) counts up to 99 wood per character. [Chest](server/chest.ts) moves one unit per click. The box stores wood and the sign below it takes wood. |

After each edit or undo, stop the game processes, run `npm run build` from the repository root, restart and reload both clients. Reconnecting preserves bags until the map closes or the process restarts. Each installation starts empty. Character positions are saved under the server ID.

## Objects and appearance

[shared/entities.ts](shared/entities.ts) defines the pine's permanent save key and collision. [client/entities.ts](client/entities.ts) selects seasonal palettes and checks the artwork. To change the color in spring and summer, change `palette: 0` in `summer` to `palette: 2`. Stop the processes, run `npm run build-sprites`, restart and reload. Look for the winter color on **Gather a branch** at (18, 20). You should still walk around the trunk and get one wood per branch. Restore 0 and repeat the build and restart.

For a new object type, append a placement name and registration call in [shared.ts](../shared.ts) and add its view and any artwork checks in [client.ts](../client.ts). Keep the existing entries in order on every server. The pine uses slot 713 even with Expedition disabled. A saved tree has no gathering rule. Only the live placement in [gathering.ts](server/gathering.ts) awards wood.

Follow [registration](../server.ts), the [SDK](../../server/sdk.ts) and the [lifecycle tests](../../tests/server/world.spec.ts) to trace the code. The [developer guide](../../../../docs/README.md#updating-a-fork) covers moved imports.
