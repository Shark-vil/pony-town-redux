# Developer guide

| Learning path | Steps |
| --- | --- |
| First mode | [Run the local servers](guide/setup.md) → [Create Meadow](guide/mode.md) → [Share a token](guide/network-sdk.md) |
| Interface | [Show a counter](guide/panel.md) → [Handle a button](guide/button.md) → [Build a custom view](guide/network-sdk.md#3-show-the-current-values) |
| Reference | [Choose Client, Server or Shared](guide/reference.md) → [Build the searchable reference](#build-the-documentation) |

Use this guide to change the current game directly. Start from the repository root with a [local test server](../README.md#manage-a-local-test-server) and disposable data. The [site sources](guide/index.md) live alongside the game. The town walkthrough works without [Expedition](../README.md#optional-expedition-server).

## Build the documentation

Use Node.js 24.15 or later in the 24.x series. Complete the game's [first build](../README.md#your-first-build) once to generate the TypeScript inputs. From the repository root, install the documentation tools with `npm ci --prefix docs` on first use and after changes to [their lockfile](package-lock.json).

- Run `npm run docs:dev` to generate both API references and edit the Markdown in [docs/guide](guide/index.md) with live preview. Wait for VitePress to print the local URL and open it. The default is `http://127.0.0.1:5173/`. Keep the terminal running while you browse. Restart this command after TypeScript changes to refresh the references and source listings.
- Run `npm run docs:build` followed by `npm run docs:preview` to check the production site. Open the local address printed by VitePress. Press Ctrl+C to stop the preview.

Keep changes to guides, TSDoc and the corresponding code together. [TypeDoc](typedoc.mjs) reads the server SDK from this checkout. Add selected engine modules to [the engine index](typedoc-engine.mjs) and link their tasks in [Find an API](guide/reference.md). The [generator](build.mjs) publishes their source alongside the reference. List example mode files only in the generator and link them from walkthroughs. Check each new listing before publishing.

[Reference generation](reference.mjs) labels each page by module. For a new environment, update the mapping there. Add a short TSDoc summary next to the declaration. The build checks functions, methods, classes and enums after resolving inherited descriptions. Inline object types are excluded. State units, side effects and refusal conditions when relevant. Use `@example` for multi-step calls. If there is no authored example, the generator can show a short call from a published source listing matched to the exact TypeScript overload.

The [docs workflow](../.github/workflows/docs.yml) builds both the guides and API from the commit pushed to `master`. It uploads `docs/guide/.vitepress/dist` as the `redux-docs` artifact. Generated pages, source listings and caches stay outside Git.

## Find an API

Open [Find an API](guide/reference.md) in the [local site preview](#build-the-documentation). **Server SDK** searches the supported exports from [sdk.ts](../src/ts/server/sdk.ts). **Engine API** searches selected client, server, mode and shared modules for work in a fork. Each reference links to the source version used for the build.

| Task | Start here |
| --- | --- |
| Create a public map or attach a private reply | [Server-only mode](guide/mode.md), [sign example](#reference-for-createsignwithtext) and [SDK tests](../src/ts/tests/server/world.spec.ts) |
| Install, upgrade and roll back a reviewed mode | [Direct imports and recovery](guide/distribution.md) |
| Change the result of a click | [UseResult and PrepareUse](../src/ts/server/sdk.ts), [rule lifecycle](#reload-a-rule) and [registered actions](#how-the-server-runs-use) |
| Prepare artwork, a trader and a locked chest | [Studio](guide/studio.md), [Blueprint](guide/blueprint.md) and the [Use tests](../src/ts/tests/server/mapEditor.spec.ts) |
| Write an interaction in code or on the canvas | [Logic](guide/logic.md), [SDK and Blueprint](guide/sdk-and-blueprint.md) and the [catalog checks](../src/ts/tests/server/sdkCatalog.spec.ts) |
| Run the full two-player exercise | [Typed interaction, Studio, Blueprint and rollback](guide/index.md#two-players-and-one-reward) |
| Send game data and choose who sees it | [Network messages](#network-messages) and [socket compatibility](../plans/client-server.md#arch03-preserve-the-network-contract) |
| Change a built-in feature directly | [Source map by task](#find-the-right-edit) and [updating a fork](#updating-a-fork) |

## Network messages

Follow the [Network API tutorials](guide/network.md#network-api-tutorials) to [trace a Native RPC](guide/network-rpc.md) and [check recipients and state](guide/network-state.md). [Build the same chest with Native methods](guide/network-native.md) to compare packet slots, private state and teardown in a fork.

To reply privately from a mode, return `{ message: 'Welcome!' }` from a [placement](../src/ts/server/sdk.ts). For an existing object, [the browser](../src/ts/client/playerActions.ts) calls `game.send(server => server.interact(entity.id))`. [ServerActions.interact](../src/ts/server/serverActions.ts) identifies the sender from the current connection and checks the exact map instance. [interactWith](../src/ts/server/playerUtils.ts) dispatches the click. [saySystem](../src/ts/server/chat.ts) queues the SDK reply for that player.

| Direction | Contract and handler | Example |
| --- | --- | --- |
| Browser → game server | [GameServer](../src/ts/common/serverContracts.ts) → [ServerActions](../src/ts/server/serverActions.ts) | [Map editor](../src/ts/components/shared/map-editor/map-editor.ts) awaits an [EditorResult](../src/ts/common/mapEditor.ts). Check for disconnection, refusal and stale replies. |
| Game server → browser | [GameClient](../src/ts/common/clientContracts.ts) → [ClientActions](../src/ts/client/clientActions.ts) | [Developer reports](../src/ts/modes/expedition/server/gathering.ts) filter by connection, map and role. [World](../src/ts/server/world.ts) distributes season changes to its clients. |
| Admin page ↔ admin server | [AdminServerActions](../src/ts/server/adminServerActions.ts) and [ClientAdminActions](../src/ts/client/clientAdminActions.ts) | The admin socket has its own contracts and subscriptions. |

The engine sends [region snapshots and changes](../src/ts/server/regionUtils.ts) to subscribers. A shared region buffer reaches every subscriber. Send private data separately. For example, [Expedition](../src/ts/modes/expedition/server/gathering.ts) shares tree removal and reports the bag count only to the collector.

For a new RPC in a fork, follow the [network guide](guide/network.md). Append to the contract, validate on the receiving side and run the [packet](../src/ts/tests/server/protocolCompatibility.spec.ts) and [visibility](../src/ts/tests/common/encoders/updateEncoder.spec.ts) checks. Rebuild the client and servers together. [Build a mode channel](guide/network-sdk.md) for a typed command, a request and owner or instance state. [Install and update](guide/distribution.md) reviewed mode source with the coordinated build.

## Reload a rule

[Start the development pair](../README.md#try-an-expedition-rule) and [try both edits](../src/ts/modes/expedition/README.md#live-rules). The direct TypeScript examples below work in a normal build too.

[The host](../src/ts/server/scripts/host.ts) runs one incremental [compiler](../src/ts/server/scripts/compiler.ts) per opted-in world. [The worker entry](../src/ts/modes/expedition/server/ruleWorker.ts) imports the initializer by name. A candidate gets a disposable description with the map ID and the original template width and height. After you resize Expedition to 40 × 40, rules still see 32 × 32, even after a restart. On Use the rule receives only the resource kind. Its [proposal](../src/ts/server/scripts/contract.ts) contains a whole quantity and a delay in seconds. Keep inventory, shared counts, timers and all other persistent state in the game process.

[Grant `dev`](../README.md#addingremoving-roles) to the test developer and rejoin in the normal view. In development [gathering](../src/ts/modes/expedition/server/gathering.ts) sends a [report](../src/ts/common/scriptReport.ts) only to current developer sessions on this map. The [notification bell](../src/ts/components/shared/notification/notification-list.pug) shows one update at a time. A warning applies. An error keeps the last working revision when possible. Dismissing the report leaves party invitations alone. Filter the browser console by `[scripts]` for all diagnostics. For a timeout or exit with no stack, `index.ts:1:1` points to the rule entry. Rerun `node node_modules/typescript/bin/tsc --noEmit` locally for unsanitized compiler messages. Fix the source and save again.

[Gathering](../src/ts/modes/expedition/server/gathering.ts) checks the proposal and asks [the SDK](../src/ts/server/sdk.ts) to commit. The SDK checks the original connection, character, map, target and range again. Only then does the game change the bag and branches, send the private reply and schedule a return. An ordinary `place` callback can still return its reply synchronously. See the [world checks](../src/ts/tests/server/world.spec.ts) and [process checks](../src/ts/tests/server/scriptReload.spec.ts).

Use static imports for helpers inside the rules folder. The checker rejects `require` and dynamic imports. If you create, rename or delete a helper, the checker resolves imports again. A new `reward.ts` can take precedence over `reward/index.ts` even when the importer did not change. Development accepts up to 32 rule files totalling 512 KiB. A check has 15 seconds, initialization 2.5 seconds and Use 500 ms. At most 16 requests wait or run per world. Expired or superseded requests have no effect. The worker has ordinary OS privileges. Use only reviewed scripts. Production uses the clean build directly and starts no script processes.

The compiler writes each checked revision to a private temporary folder. If the game reports a problem creating it, restore write access to the system temporary directory and save again. Stop the separate Expedition terminal with Ctrl+C and use [the manager’s stop command](../README.md#manage-a-local-test-server) for town. If the standalone game exits unexpectedly, the compiler removes its snapshots when it detects the closed connection. Killing the entire process tree or losing power can still leave temporary files. A new game always starts from source.

## Edit a map

Start the [local server](../README.md#manage-a-local-test-server) or use an isolated production build. Join through **Play** as an [admin or owner](../README.md#map-editor). Take a second player to the same map. Both can keep playing while one edits.

1. Open **Settings → Map editor**. Check the server ID, map, instance and revision. To let the second player edit, choose **Access**, check **Edit** beside the character and **Save access**. Compare the short ID for namesakes. Bind and Publish are separate rights. Clear Edit and save to revoke all three. Saving a grant closes that player’s draft immediately. Only an admin or owner can change grants.
2. Turn on **Pan** to drag the view. Turn it off before painting. Use the wheel or zoom buttons, or press the arrow keys to move one tile and Shift with an arrow to jump eight. The white square is the keyboard cursor. With the grid focused, Enter applies the tool.
3. Choose **Terrain → Paint → Brick**, then drag a rectangle. Paint up to 144 tiles per stroke. In **Objects**, search for a table, select it and tap an empty cell. **Inspect** opens for that copy. Try a different sprite, add a label, choose **Solid tile**, set Use range from 1 to 5 tiles and select **Apply**. Drag the copy, tap a new position or enter coordinates and choose **Apply**. **Reset fields** cancels changes to the inspector fields. The ring marks its range. Select the copy by ID if objects overlap. Use **Remove**, then Undo and Redo.
4. Choose **Playtest** and walk with the arrow keys or tap the map. The preview tests static collision locally. It cannot run live interactions or award items. The second player should see your pony stay put. **End playtest** returns to the draft.
5. Choose **Cancel → Discard** to drop the draft. Escape leaves playtest or starts cancellation. Changing map, disconnecting or losing access drops the draft. Reopening starts fresh. The ordinary hammer menu, party permissions and house slots still work separately.

Edit allows private drafts. Add Publish to apply a revision or roll it back. Bind controls object actions separately. With Bind, try moving the original [Expedition chest](guide/editor.md#edit-an-expedition-interaction) or a [pier and boat](guide/editor.md#move-a-pier-or-boat) as a unit. Check [which reset to use](guide/editor.md#restore-one-object-or-the-map) before clearing a draft. If another administrator saves first, select **Refresh players** before changing access. If closing is rate-limited, wait a second and try again. The editor closes after the server acknowledges the discard.

The [server](../src/ts/server/mapEditor.ts) checks the connected character, actual map, revision and draft token on each request. [Editor messages](../src/ts/common/mapEditor.ts) use permanent sprite keys, never live entity IDs. The old `editorAction` slot is inert. Rebuild and restart matching server and browser bundles when updating from an older revision.

### Resize and publish

1. Choose **Resize → East**, enter `1` in **Regions** and select **Expand → Preview resize**. A green strip shows the extra eight tiles. **Apply resize** changes your draft. Try Undo and Redo. West and north move the original coordinates by eight per region. East and south leave them unchanged.
2. Place a barrel on the new strip. Choose **Shrink → Preview resize** on the same edge. Review the red strip, tile counts and copies by name or ID. **Cancel resize** keeps the strip. **Confirm crop** removes it in one undoable step. Move any affected player clear first. Pick another edge if it cuts a fixed object, spawn, door, trigger, return point or private building area.
3. Leave an expansion in the draft. Choose **Publish → Confirm publication** with Publish permission. Everyone on this instance gets a fresh map and any other drafts there close. Walk the new edge with a second player. On town or Expedition press N to check the minimap. Reconnect and check the new size.
4. To undo a publication, open a fresh draft and choose **Resize → Roll back last publication → Confirm rollback**. This publishes the previous layout as a new revision. It rechecks players and exits and leaves current grants in place.

Keep spawns and doorways clear of solid objects. If a player moves into the crop or is changing maps, wait for them to clear it and try again. A rejected publication leaves the draft open. Reopen after a competing publication. The editor allows 1,024 regions in total, 150 copies and 4,096 terrain edits. Duplicated groups and generated cliff pieces use copy slots. A painted and raised cell counts twice. See [terrace limits](guide/editor.md#raise-a-terrace). Region dimensions must fit signed 16-bit pixel coordinates.

### Recover a saved map

Public and personal layouts and grants survive restarts in `settings/map-editor`. Back up this directory along with the database. The key covers server, mode, map and instance. A party layout lasts for the party’s lifetime, including an idle map unloading. A later party with the same number starts fresh.

The server builds the mode map first. It then applies the published dimensions, paint, elevation, placed objects and changes to registered scenery. Keep the current and previous layouts and the [saved Logic state](guide/logic.md) together. Rolling back a layout leaves saved variables unchanged. Seasonal terrain changes underneath the paint. A temporary change such as missing grass keeps its remaining time across publication. Repainting that cell with a different tile replaces it immediately. A house or island slot still stores furniture, walls and floors in its original building area. Loading an old slot keeps the editor layer. A character saved before a west or north resize follows the original position, or returns to a spawn if that position was cropped.

If a save fails, check write access and free space. Stop the server before inspecting the revision and any leftover `.tmp` file. Copy both to a backup first. Restore a matching build and a valid record for that instance, then restart. A rejected record leaves the original file untouched and the base map playable. Resolve the load warning before publishing or changing grants.

The server [projects bounds and checks collision](../src/ts/server/editorLayout.ts) before [saving the revision](../src/ts/server/editorStorage.ts). See the [permission and storage tests](../src/ts/tests/server/mapEditor.spec.ts) and [older furnished slot](../src/ts/tests/server/mapSlots.spec.ts).

## Bind Use to one object

Use two players on the same disposable map. As the author, get **Edit**, **Bind** and **Publish** on that instance, or use an admin or owner account. [Grant access in Play](#edit-a-map). Both town and Expedition offer **Read sign** in development and production.

1. Open **Settings → Map editor** and check the server, map, instance and revision. In **Objects**, search for **Barrel** and place one to the left of the start. In **Inspect**, give it the label `Camp barrel`. Leave **Event** on **Decorative**. Choose **Apply**.
2. Return to **Objects** and place a second Barrel on the right. Keep the spawn clear. Name this copy `Trail barrel` and set **Use range (tiles)** to `2`. Scroll down to **Event → Use**. Choose **Operation → Read sign** and enter `Trail ahead` in **Text**. Choose **Apply**. Use the short copy ID in the selector to check that only the right barrel shows **Use**.
3. Try **Undo** and **Redo**, then **Publish → Confirm publication**. A private playtest checks movement and collision. Use the published map to test an action.
4. Stand within two tiles. Click or tap the left barrel, then the right. Only the second should reply with **Sign · Trail ahead**. The other player sees the same barrels and labels. Each player sees only their own reply.
5. To remove the action, choose the right copy in **Inspect**, change **Event** to **Decorative**, then **Apply** and publish. Try it again. To undo the last publication, [roll back the map](#resize-and-publish).

**Apply** saves the fields to this draft. **Reset fields** restores the selected copy from the draft. Choose one before changing tools, selecting another copy, moving objects or using Undo. **Cancel → Discard** drops the draft. Without Bind, a creator can still edit other copies. Moving, changing, deleting or cropping a bound object requires Bind. A rollback that changes bindings needs it too. Moving a whole map origin preserves each copy’s position relative to the template.

## Try the one-use coin

This is a test operation for a disposable Expedition checkout, map and database. It has no effect on a real account balance. Back up the test server's `settings/map-editor` directory. Stop the test processes before changing the registered operations.

1. Copy [the coin fixture](../src/ts/tests/server/fixtures/coin.ts) from `src/ts/tests/server/fixtures/coin.ts` to `src/ts/modes/expedition/server/coin.ts`. Add the import to [Expedition’s entry](../src/ts/modes/expedition/server/index.ts) alongside the other imports.

   ```ts
   import { createCoinAction } from './coin';
   ```

2. Change the `operations` property of `expedition` to the following line. Registration is part of the coordinated build.

   ```ts
   operations: [readSign, cutKey, openChest, keyTrader, createCoinAction()],
   ```

3. Run `npm run build` from the game root. [Start both servers](../README.md#optional-expedition-server) and reload both browsers. Rejoin Expedition. Select the right barrel in **Inspect**, choose **Use → AddCoinToPlayer**, keep **Amount** at `1` and click **Apply**. Publish, stop and restart the same game server and rejoin.
4. Leave the other barrel decorative. Stand near the right one and click together. The first valid use gives exactly one player **Coin +1 · Your balance is 1.** A second click gives nothing. An invalid amount on **Apply** identifies the copy and the field. Cancel that draft to keep the published action.
5. With the fixture installed choose **Blueprint → AddCoinToPlayer** and keep **Amount** at `1`. Choose **Use graph**, apply and publish. The original claim remains. Restart and repeat the race. Expect the same single winner. Choose **Unbind graph**.
6. Choose **Decorative** if a direct action remains, apply and publish. Check both barrels after a restart. Remove the two test objects and publish again so neither stored revision needs the fixture. Stop the processes, restore the original registration, remove the import and temporary file, rebuild and rejoin. To return to the exact test layout from before the exercise, restore your backup while the servers are stopped.

The [fixture](../src/ts/tests/server/fixtures/coin.ts) uses a private session counter with a maximum of five from different copies. One-use claims belong to a copy for this map load. They survive publication and rollback. Reloading the map starts a fresh set of claims. Restarting the server also clears session balances.

## How the server runs Use

Each [placed copy](../src/ts/common/mapEditor.ts) has a permanent ID and at most one binding. A saved example for the fixture looks like this.

```json
{
  "event": "entity.interact",
  "operation": "fixture.addCoinToPlayer",
  "operationVersion": 1,
  "moduleVersion": 1,
  "args": { "amount": 1 }
}
```

An older direct binding without versions means version 1 for both. Before changing either version, replace old bindings in the current and rollback layouts, or retain the previous build and data to restore together.

The [inspector](../src/ts/components/shared/map-editor/map-editor.ts) gets operation names and field limits from the selected [mode](../src/ts/modes/server.ts). The [editor server](../src/ts/server/mapEditor.ts) checks the author, instance and rights. On Use the client sends a live entity ID. The [operation handler](../src/ts/server/mapActions.ts) supplies the connected player as `actor` and the placed entity as `target`. It rechecks the current map, copy, distance, argument, one-use claim and 500 ms cooldown. A missing operation blocks publication. If a saved operation disappears, restore the matching registration, rebuild and restart before editing that revision.

To add an operation in TypeScript, follow [`RegisteredOperation`](../src/ts/server/sdk.ts). Give it a permanent ID and one bounded integer, text or [trader offer](../src/ts/common/trader.ts) field. Check any additional eligibility in `run`. Commit synchronously and return a private reply on success. Return `undefined` without changing anything to decline. Keep trusted registrations in the server code. Clients cannot send method bodies or select an actor.

[Open Studio](guide/studio.md) on a private Tools-enabled login. Compare `assetFingerprint` in `build/asset-pack.json`, save a trader, then load it in Inspect. A file import fills the fields for one selected copy. Apply, playtest and publish separately. Leave the map grant and Studio access independent.

[Build a locked chest](guide/blueprint.md) in the same inspector, run the private trace and race another player. Each copy has a single direct or graph binding. Both use the same server checks.

See the [action tests](../src/ts/tests/server/mapEditor.spec.ts), the [FW06 contract](../plans/framework.md#operation-contract-for-use) and the [setup guide](../README.md#map-editor).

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
| Add a server-only mode | Follow [Add a server-only mode](guide/mode.md) in the local [guide preview](#build-the-documentation). | Create `src/ts/modes/<id>/server/index.ts` with [`createMode`](../src/ts/server/sdk.ts), add a [static registration](../src/ts/modes/server.ts) and a [local server entry](../README.md#optional-expedition-server) with a fresh ID. Rebuild, restart and join through Play. |
| Change Expedition or select a mode | [Expedition](../src/ts/modes/expedition/README.md) and [server registrations](../src/ts/modes/server.ts) | [Startup](../src/ts/server/start.ts) installs one mode. The [world](../src/ts/server/world.ts) keeps its flags, season rules and private travel policy. |
| Change the branch pine's delay | In [rules/pine.ts](../src/ts/modes/expedition/server/rules/pine.ts) change `respawnSeconds`. [Save in development](#reload-a-rule) or rebuild and restart in production. | [Place](../src/ts/server/sdk.ts) attaches the rule to one live tree. [Saved maps](../src/ts/server/serverMap.ts) store `expedition:branch_pine` as decoration. If a key is missing, restore the matching build and retry the [same slot](../src/ts/tests/server/mapSlots.spec.ts). |
| Change walking or collision | [Test a water rule](guide/movement.md) or trace [client movement](../src/ts/client/game.ts) → [shared movement](../src/ts/common/movementUtils.ts) and [collision](../src/ts/common/collision.ts) | [Server checks](../src/ts/server/move.ts) and [world updates](../src/ts/server/world.ts). Run [movement](../src/ts/tests/server/move.spec.ts) and [collision](../src/ts/tests/common/collision.spec.ts) tests. Verify with a second player. |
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
