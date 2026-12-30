# Expedition

[Run Expedition](../../../../README.md#optional-expedition-server) beside town on a separate server ID. Use two disposable characters. In Play select **Expedition**. New characters start at (16, 17) with the Trailhead sign two tiles north. A returning character can start elsewhere.

| Change | Edit and check |
| --- | --- |
| Map, spawn or greeting | In [server/index.ts](server/index.ts) edit the spawn area or the Trailhead text. Click the sign within five tiles. Only you should see the greeting. Use a fresh character to test a new spawn. |
| Reward | In [server/rules/index.ts](server/rules/index.ts) set `woodPerHarvest` to 3. Click the leafy tree three tiles west of spawn. Look for three wood in your private reply. Restore 2. |
| Return time | In [server/rules/pine.ts](server/rules/pine.ts) change the last branch's `respawnSeconds` from 8 to 5. Click the small pine two tiles east and three south of spawn twice. Keep the tile clear. Both players should see one pine after five seconds. Restore 8. |
| Sharing | [Inventory](server/inventory.ts) counts up to 99 wood per character. [Chest](server/chest.ts) moves one unit per click. The box stores wood and the sign below it takes wood. |

## Live rules

[Start both servers in development](../../../../README.md#try-an-expedition-rule). Give the developer the [dev role](../../../../README.md#addingremoving-roles) and leave the other account unprivileged. Enter through Play with two characters. Keep both clients connected for these edits.

1. Change the reward in [rules/index.ts](server/rules/index.ts). Use whole numbers from 1 to 99. Save and watch the developer’s in-game bell for **Compiling**, then **Success** with the active revision. Gather again. The new reward adds to your previous bag. Only the collector sees the total. Restore 2.
2. Gather both branches, then set `respawnSeconds` to 5 in [rules/pine.ts](server/rules/pine.ts). That pine still returns on the original eight-second deadline. Gather both again and step clear. Both players should see one return after five seconds. Restore 8. Use whole delays from 1 to 3,600 seconds. A blocked spot retries after one second.
3. For a warning, try a reward of 12. **Warning** stays in the menu and the change applies. For a type error, try `const woodPerHarvest: number = 'three';`. **Error** shows the failed revision and the active one. Search the browser console for `[scripts]` and open the indicated TypeScript file at the reported line and column. The other player should see no report. Restore `const woodPerHarvest = 2;` and save. If no version has worked yet, gathering waits for the first successful check.

A failed Use drops the request and restores the previous working snapshot when available. Save a fix to retry. Bags, the chest, remaining branches, positions and scheduled returns belong to the game. Reconnecting keeps the bag until the map closes or the process restarts. Positions are saved under the server ID.

Keep live edits in `server/rules/` and use static imports for helpers from that folder. A failed Use pays nothing. The host keeps a fallback for each resource and the last revision that worked for both. Check **Active** before retrying because recovery replaces the whole script for both resources. Changes to inventory shape, placement, registration, shared definitions or the protocol require a coordinated build. For those edits and every production change, stop the processes, run `npm run build` at the game root, restart and reload both clients. For sprite or gameplay metadata changes use `npm run build-sprites`. See [the process boundary](../../../../docs/README.md#reload-a-rule).

## Try a map draft

Join Expedition with an admin or owner account. Open **Settings → Map editor** and check the server ID and map before granting another creator access. [Paint and playtest a draft](../../../../docs/README.md#edit-a-map) beside Trailhead. The pine and chest are mode scenery. Adding a decorative copy cannot run their rules. Choose **Cancel → Discard** to leave the live layout unchanged.

On a disposable server, [expand west and north](../../../../docs/README.md#resize-and-publish) by one region each. Publish while the pine is absent. The original 32 × 32 map grows to 40 × 40. The start moves from (16, 17) to (24, 25). The pine returns at (26, 28) on its existing deadline. Check the second player’s bag and the shared chest. Reopen **Resize → Roll back last publication** to return to the original layout. A server restart keeps published terrain and objects but creates a new Expedition inventory and chest.

## Add an action

On that disposable map, [bind Use to one barrel](../../../../docs/README.md#bind-use-to-one-object) and leave the other decorative. Use **Read sign** with the text `Trail ahead`. Test with both players within range. For a single reward, [register the coin fixture](../../../../docs/README.md#try-the-one-use-coin) in the disposable checkout and restart after building. Compete for one coin. Unbind and publish before removing the fixture. Keep [operations](server/index.ts) separate from live reward edits in `server/rules/`.

## Objects and appearance

[shared/entities.ts](shared/entities.ts) defines the pine's permanent save key and collision. [client/entities.ts](client/entities.ts) selects seasonal palettes and checks the artwork. To change the color in spring and summer, change `palette: 0` in `summer` to `palette: 2`. Stop the processes, run `npm run build-sprites`, restart and reload. Look for the winter color on **Gather a branch** at (18, 20). You should still walk around the trunk and get one wood per branch. Restore 0 and repeat the build and restart.

For a new object type, append a placement name and registration call in [shared.ts](../shared.ts) and add its view and any artwork checks in [client.ts](../client.ts). Keep the existing entries in order on every server. The pine uses slot 713 even with Expedition disabled. A saved tree has no gathering rule. Only the live placement in [gathering.ts](server/gathering.ts) awards wood.

Follow [registration](../server.ts), the [SDK](../../server/sdk.ts) and the [lifecycle tests](../../tests/server/world.spec.ts) to trace the code. The [developer guide](../../../../docs/README.md#updating-a-fork) covers moved imports.
