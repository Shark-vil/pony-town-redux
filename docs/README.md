# Developer guide

Use this guide to change the current game directly. Start from the repository root with a [local test server](../README.md#manage-a-local-test-server) and disposable data. The [docs branch](https://github.com/Shark-vil/pony-town-redux/tree/docs) contains the VitePress site and SDK examples for [Expedition](../README.md#optional-expedition-server). The town walkthrough below works without the demo.

## Reload a rule

[Start the development pair](../README.md#try-an-expedition-rule) and [try both edits](../src/ts/modes/expedition/README.md#live-rules). The direct TypeScript examples below work in a normal build too.

[The host](../src/ts/server/scripts/host.ts) runs one incremental [compiler](../src/ts/server/scripts/compiler.ts) per opted-in world. [The worker entry](../src/ts/modes/expedition/server/ruleWorker.ts) imports the initializer by name. A candidate gets a disposable copy of the map ID, width and height. It receives only the resource kind on Use. Its [proposal](../src/ts/server/scripts/contract.ts) contains a whole quantity and a delay in seconds. Keep inventory, shared counts, timers and all other persistent state in the game process.

[Grant `dev`](../README.md#addingremoving-roles) to the test developer and rejoin in the normal view. In development [gathering](../src/ts/modes/expedition/server/gathering.ts) sends a [report](../src/ts/common/scriptReport.ts) only to current developer sessions on this map. The [notification bell](../src/ts/components/shared/notification/notification-list.pug) shows one update at a time. A warning applies. An error keeps the last working revision when possible. Dismissing the report leaves party invitations alone. Filter the browser console by `[scripts]` for all diagnostics. For a timeout or exit with no stack, `index.ts:1:1` points to the rule entry. Rerun `node node_modules/typescript/bin/tsc --noEmit` locally for unsanitized compiler messages. Fix the source and save again.

[Gathering](../src/ts/modes/expedition/server/gathering.ts) checks the proposal and asks [the SDK](../src/ts/server/sdk.ts) to commit. The SDK checks the original connection, character, map, target and range again. Only then does the game change the bag and branches, send the private reply and schedule a return. An ordinary `place` callback can still return its reply synchronously. See the [world checks](../src/ts/tests/server/world.spec.ts) and [process checks](../src/ts/tests/server/scriptReload.spec.ts).

Use static imports for helpers inside the rules folder. The checker rejects `require` and dynamic imports. If you create, rename or delete a helper, the checker resolves imports again. A new `reward.ts` can take precedence over `reward/index.ts` even when the importer did not change. Development accepts up to 32 rule files totalling 512 KiB. A check has 15 seconds, initialization 2.5 seconds and Use 500 ms. At most 16 requests wait or run per world. Expired or superseded requests have no effect. The worker has ordinary OS privileges. Use only reviewed scripts. Production uses the clean build directly and starts no script processes.

## Edit a map

Start the [local server](../README.md#manage-a-local-test-server) or use an isolated production build. Join through **Play** as an [admin or owner](../README.md#map-editor). Take a second player to the same map. Both can keep playing while one edits.

1. Open **Settings → Map editor**. Check the server ID, map, instance and revision. To let the second player edit, choose **Access**, check **Edit** beside the character and **Save access**. Compare the short ID for namesakes. Bind and Publish are separate rights. Clear Edit and save to revoke all three. Saving a grant closes that player’s draft immediately. Only an admin or owner can change grants.
2. Turn on **Pan** to drag the view. Turn it off before painting. Use the wheel or zoom buttons, or press the arrow keys to move one tile and Shift with an arrow to jump eight. The white square is the keyboard cursor. With the grid focused, Enter applies the tool.
3. Choose **Terrain → Brick**, then drag a rectangle. Paint up to 144 tiles per stroke. In **Objects**, search for a table, select it and tap an empty cell. **Inspect** opens for that copy. Try a different sprite, add a label, choose **Solid tile**, set Use range from 1 to 5 tiles and select **Apply**. Drag the copy, tap a new position or enter coordinates. The ring marks its range. Select the copy by ID if objects overlap. Use **Remove**, then Undo and Redo.
4. Choose **Playtest** and walk with the arrow keys or tap the map. The preview tests static collision locally. It cannot run live interactions or award items. The second player should see your pony stay put. **End playtest** returns to the draft.
5. Choose **Cancel → Discard** to drop the draft. Escape leaves playtest or starts cancellation. Changing map, disconnecting or losing access drops the draft. Reopening starts fresh. The ordinary hammer menu, party permissions and house slots still work separately.

Edit allows private drafts. Add Publish to apply a revision or roll it back. Bind controls object actions separately. If another administrator saves first, select **Refresh players** before changing access. If closing is rate-limited, wait a second and try again. The editor closes after the server acknowledges the discard.

The [server](../src/ts/server/mapEditor.ts) checks the connected character, actual map, revision and draft token on each request. [Editor messages](../src/ts/common/mapEditor.ts) use permanent sprite keys, never live entity IDs. The old `editorAction` slot is inert. Rebuild and restart matching server and browser bundles when updating from an older revision.

### Resize and publish

1. Choose **Resize → East**, enter `1` in **Regions** and select **Expand → Preview resize**. A green strip shows the extra eight tiles. **Apply resize** changes your draft. Try Undo and Redo. West and north move the original coordinates by eight per region. East and south leave them unchanged.
2. Place a barrel on the new strip. Choose **Shrink → Preview resize** on the same edge. Review the red strip, tile counts and copies by name or ID. **Cancel resize** keeps the strip. **Confirm crop** removes it in one undoable step. Move any affected player clear first. Pick another edge if it cuts a fixed object, spawn, door, trigger, return point or private building area.
3. Leave an expansion in the draft. Choose **Publish → Confirm publication** with Publish permission. Everyone on this instance gets a fresh map and any other drafts there close. Walk the new edge with a second player. On town or Expedition press N to check the minimap. Reconnect and check the new size.
4. To undo a publication, open a fresh draft and choose **Resize → Roll back last publication → Confirm rollback**. This publishes the previous layout as a new revision. It rechecks players and exits and leaves current grants in place.

Keep spawns and doorways clear of solid objects. If a player moves into the crop or is changing maps, wait for them to clear it and try again. A rejected publication leaves the draft open. Reopen after a competing publication. The editor allows 1,024 regions in total, 150 placed copies and 4,096 painted tiles. Region dimensions must fit signed 16-bit pixel coordinates.

### Recover a saved map

Public and personal layouts and grants survive restarts in `settings/map-editor`. Back up this directory along with the database. The key covers server, mode, map and instance. A party layout lasts for the party’s lifetime, including an idle map unloading. A later party with the same number starts fresh.

The server builds the mode map first. It then applies the published dimensions, paint and placed objects. Seasonal terrain changes underneath the paint. A temporary change such as missing grass keeps its remaining time across publication. Repainting that cell with a different tile replaces it immediately. A house or island slot still stores furniture, walls and floors in its original building area. Loading an old slot keeps the editor layer. A character saved before a west or north resize follows the original position, or returns to a spawn if that position was cropped.

If a save fails, check write access and free space. Stop the server before inspecting the revision and any leftover `.tmp` file. Copy both to a backup first. Restore a matching build and a valid record for that instance, then restart. A rejected record leaves the original file untouched and the base map playable. Resolve the load warning before publishing or changing grants.

The server [projects bounds and checks collision](../src/ts/server/editorLayout.ts) before [saving the revision](../src/ts/server/editorStorage.ts). See the [permission and storage tests](../src/ts/tests/server/mapEditor.spec.ts) and [older furnished slot](../src/ts/tests/server/mapSlots.spec.ts).

## First change

Change what one sign says without changing the rules for every sign.

1. Open [mainMap.ts](../src/ts/server/maps/mainMap.ts). Find `formatAppleServerMessage` and change its local `subtitle` from `[under construction]` to `Welcome to the orchard!`. Keep the existing line break and centering logic.
2. Stop your local test instance before rebuilding. On Windows with the local manager and an existing sprite build, run the following in PowerShell. Reuse your original database option if you selected one explicitly. On Linux or macOS use `./server.sh` in place of `.\server.cmd`.

   ```powershell
   .\server.cmd stop
   .\server.cmd build
   .\server.cmd start
   ```

3. Reload the site, join through Play and approach the sign named **The 🍏 Server** near the map's center at (70.5, 70.5). Click it from a nearby tile. The interacting player should see the new subtitle. A second player should see the sign and receive the text only when they interact with it.
4. To undo, restore just the subtitle, repeat the build and restart, then reload. If the old text persists, check that the local manager is running the same checkout and configuration you built. If the name changed but the message did not, check which argument you edited below.

## Reference for createSignWithText

**Server** · [Definition](../src/ts/server/controllerUtils.ts) · [Map example](../src/ts/server/maps/mainMap.ts) · [Interaction tests](../src/ts/tests/server/playerUtils.spec.ts)

```typescript
const sign = createSignWithText(70.5, 70.5, 'Orchard', 'Welcome to the orchard!');
world.addEntity(sign, map);
```

This is a placement example inside a map factory with `world` and `map` in scope. Import the helper from `../controllerUtils` when writing a factory under `server/maps/`. Replace an existing placement or choose a free position.

| Argument | Meaning |
| --- | --- |
| `x`, `y` | World coordinates in tiles, including fractional tiles. |
| `name` | Entity name shown to the player. |
| `text` | System message sent to the player who interacts. |
| `create` | Optional entity factory. Defaults to `entities.sign`. Its definition supplies the collider and interaction range. |

**Returns** a server entity with an interaction handler. The helper creates it in memory. Adding it to a map registers it with the world. This placement comes from the factory each time it runs. It does not write an account save.

**Behavior.** The built-in [sign definition](../src/ts/common/entities.ts) uses a range of five tiles. [`interactWith`](../src/ts/server/playerUtils.ts) uses a strict distance comparison, so exactly five tiles is outside the range. [`sayTo`](../src/ts/server/chat.ts) queues the message for one client. If the sign should do something else, use `createSign` with a handler. For a shared change, verify the player, current map, target, permissions and range on the server first.

## Find the right edit

| Goal | Start here | Follow the change |
| --- | --- | --- |
| Rename a server or change what Play offers | [Server entries](../config-template.json) and [configuration](../README.md#configuration) | [Server selection](../src/ts/server/config.ts) and [PlayBox](../src/ts/components/shared/play-box/play-box.pug). Keep the existing server ID when renaming. |
| Change a spawn or place an object | [`createMainMap`](../src/ts/server/maps/mainMap.ts) or [`createCustomMap`](../src/ts/server/maps/customMap.ts) | [`installTown`](../src/ts/server/maps/town.ts) registers town maps. The sample custom map requires a development build. Returning characters can have a saved position. |
| Change what a click does | [`interact`](../src/ts/client/playerActions.ts) and [mouse input](../src/ts/client/game.ts) | [Request](../src/ts/common/serverContracts.ts) → [`ServerActions.interact`](../src/ts/server/serverActions.ts) → [`interactWith`](../src/ts/server/playerUtils.ts) → the object's handler. |
| Trace a click after travel or reconnect | [`World.joinClientToWorld` and `leaveClient`](../src/ts/server/world.ts) | A reconnect can reuse a live ID. [Interaction dispatch](../src/ts/server/serverActions.ts) checks the active connection and the target region on the player's current map. See [session tests](../src/ts/tests/server/world.spec.ts) and [map checks](../src/ts/tests/server/serverActions.spec.ts). |
| Replace the small tree or a button sound | [Select an asset pack](../README.md#select-an-asset-pack) and copy the [Orchard manifest](../assets-source/packs/orchard/pack.json). | [Pack validation](../tools/asset-pack.cjs) → [sprite generation](../src/ts/tools/create-sprites.ts) and [static files](../gulpfile.js). Compare the [pack tests](../tools/asset-pack.test.cjs). |
| Add a mode object or change its appearance | Follow the [pine definition](../src/ts/modes/expedition/shared/entities.ts) and [seasonal view](../src/ts/modes/expedition/client/entities.ts). | Append the definition in [wire order](../src/ts/modes/shared.ts) and register its [view and artwork checks](../src/ts/modes/client.ts). Rebuild [sprite data](../README.md#your-first-build), then check the [catalog](../src/ts/tests/server/entityCatalog.spec.ts) and [views](../src/ts/tests/client/entityViews.spec.ts). |
| Add a server-only mode | Follow [Add a server-only mode](https://github.com/Shark-vil/pony-town-redux/blob/docs/guide/mode.md) in the local [guide preview](https://github.com/Shark-vil/pony-town-redux/blob/docs/README.md). | Create `src/ts/modes/<id>/server/index.ts` with [`createMode`](../src/ts/server/sdk.ts), add a [static registration](../src/ts/modes/server.ts) and a [local server entry](../README.md#optional-expedition-server) with a fresh ID. Rebuild, restart and join through Play. |
| Change Expedition or select a mode | [Expedition](../src/ts/modes/expedition/README.md) and [server registrations](../src/ts/modes/server.ts) | [Startup](../src/ts/server/start.ts) installs one mode. The [world](../src/ts/server/world.ts) keeps its flags, season rules and private travel policy. |
| Change the branch pine's delay | In [rules/pine.ts](../src/ts/modes/expedition/server/rules/pine.ts) change `respawnSeconds`. [Save in development](#reload-a-rule) or rebuild and restart in production. | [Place](../src/ts/server/sdk.ts) attaches the rule to one live tree. [Saved maps](../src/ts/server/serverMap.ts) store `expedition:branch_pine` as decoration. If a key is missing, restore the matching build and retry the [same slot](../src/ts/tests/server/mapSlots.spec.ts). |
| Change walking or collision | [Client movement](../src/ts/client/game.ts) → [shared movement](../src/ts/common/movementUtils.ts) and [collision](../src/ts/common/collision.ts) | [Server checks](../src/ts/server/move.ts) and [world updates](../src/ts/server/world.ts). Run [movement](../src/ts/tests/server/move.spec.ts) and [collision](../src/ts/tests/common/collision.spec.ts) tests. Verify with a second player. |
| Change character or map saves | [Character state](../src/ts/server/characterUtils.ts) and [map slots](../src/ts/server/mapSlots.ts) | Character position is keyed by server ID. House and island slots belong to accounts. Read [A01](../plans/audits/A01-character-saves.md) and [A02](../plans/audits/A02-house-saves.md) before changing formats. |

## Updating a fork

Keep the existing server IDs, configuration and saves. An omitted mode still starts town. Rebuild with `npm run build`, restart your processes and reload the website.

- Update imports from `src/ts/server/modes/expedition/` to `src/ts/modes/expedition/server/`. Inside that directory use `../../../server/sdk` for the [server SDK](../src/ts/server/sdk.ts). Existing placement calls work unchanged.
- If you imported the `branchPine` factory from [common/entities.ts](../src/ts/common/entities.ts), import `modeEntities` there and call `modeEntities.branchPine`. Keep `place('branchPine', …)` and the saved key `expedition:branch_pine`. The [client registry](../src/ts/client/entityViews.ts) uses that same key. Keep these registrations even on a town-only installation.
- If you construct a [World](../src/ts/server/world.ts) directly, pass the mode after the server configuration as in [the game server](../src/ts/server/serverActionsManager.ts). Import `selectMode` and `validateServerModes` from [modes/server.ts](../src/ts/modes/server.ts). [Server startup](../src/ts/server/server.ts) validates all entries before connecting to the database.
- For a public grass map with a fixed spawn and clickable objects, see `createMode` in the [SDK](../src/ts/server/sdk.ts) and [its tests](../src/ts/tests/server/world.spec.ts). For more control, a fork can use the map and rendering code directly.

## Working on the engine

Start at the smallest owner in the table. Keep shared rules portable, DOM input in the browser and authoritative decisions on the server. If a change crosses the network, follow the [contracts and compatibility checks](../plans/client-server.md#arch03-preserve-the-network-contract) before changing a field. Keep one example and its test next to the rule they demonstrate. Explain surprising constraints in code and link the owning symbol from this guide.

Follow the [contributor checks](../AGENTS.md#verification). For a change to interaction behavior, run the focused suite after generating the required sources.

```powershell
$env:TS_NODE_FILES = 'true'
node node_modules/mocha/bin/mocha -r ts-node/register --file src/ts/tests/lib.ts src/ts/tests/server/playerUtils.spec.ts --grep interactWith --exit
```

Load `tests/lib.ts` first to initialize the build flags this suite expects. This checks dispatch and range. Confirm the actual message, visibility and input in the running game separately.
