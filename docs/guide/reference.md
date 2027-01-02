# Find an API

Use the <a href="/api/index.html" target="_self">server SDK</a> for the supported mode helpers. For a source change in a fork, open the <a href="/engine/index.html" target="_self">engine reference</a>. Each reference has its own symbol search. Follow **Defined in** to read the source from the game checkout used for this build.

See [SDK and Blueprint](./sdk-and-blueprint.md) to compare a code callback with a node, inspect the generated catalog and check which tools still require TypeScript.

## Where can I use this?

The label above each API page applies to its members. Functions are module exports. Import them from the indicated file. In a mode, use `server/sdk` for the supported server entry point.

| Label | Import from | Example |
| --- | --- | --- |
| **Client** | `client/`, `modes/client`, `modes/runtime` | [Show stock](./panel.md) with <a href="/engine/interfaces/client_modeNetwork.ModePanel.html" target="_self">ModePanel</a> |
| **Server** | `server/`, `modes/server` | [Award a token](./network-sdk.md#_2-own-the-transfer-on-the-server) with <a href="/api/classes/ModeChannel.html" target="_self">ModeChannel</a> |
| **Shared** | `common/`, `modes/shared` | [Declare messages](./network-sdk.md#_1-share-one-schema) with <a href="/engine/functions/common_modeNetwork.record.html" target="_self">record</a> |

**Shared** means both builds can import the declaration. Runtime ownership still matters. For example, the browser calls <a href="/engine/classes/common_serverContracts.GameServer.html" target="_self">GameServer</a> requests and the server calls <a href="/engine/classes/common_clientContracts.GameClient.html" target="_self">GameClient</a> callbacks. The live <a href="/api/interfaces/LogicContext.html" target="_self">LogicContext</a> runs on the server. The editor supplies a local preview.

## Look up a symbol

| Kind | Start here |
| --- | --- |
| Functions | <a href="/engine/modules/common_entityUtils.html" target="_self">Entity state and range</a> · <a href="/engine/modules/common_camera.html" target="_self">Camera</a> · <a href="/engine/modules/common_positionUtils.html" target="_self">Tile and pixel conversion</a> |
| Classes | <a href="/engine/classes/client_modeNetwork.ClientChannel.html" target="_self">ClientChannel</a> · <a href="/engine/classes/server_world.World.html" target="_self">World</a> · <a href="/api/classes/MapLogic.html" target="_self">MapLogic</a> |
| Interfaces | <a href="/engine/interfaces/common_interfaces.Entity.html" target="_self">Entity</a> · <a href="/engine/interfaces/server_serverInterfaces.ServerMap.html" target="_self">ServerMap</a> · <a href="/api/interfaces/Behavior.html" target="_self">Behavior</a> |
| Enums | <a href="/engine/enums/common_interfaces.TileType.html" target="_self">TileType</a> · <a href="/engine/enums/common_interfaces.EntityState.html" target="_self">EntityState</a> · <a href="/engine/enums/common_interfaces.Action.html" target="_self">Action</a> |
| UI and combat | <a href="/engine/modules/common_logicUi.html" target="_self">Panel contract</a> · <a href="/engine/modules/client_logicUiMode.html" target="_self">Client controls</a> · <a href="/engine/modules/common_weapons.html" target="_self">Weapons</a> · <a href="/engine/modules/server_combat.html" target="_self">Combat</a> |

## Follow one value across the network

| Step | Open | What to check |
| --- | --- | --- |
| 1. Shared | <a href="/engine/functions/common_modeNetwork.message.html" target="_self">message</a> | Use `owner` for the bag and `instance` for the stock. |
| 2. Server | <a href="/api/classes/ModeChannel.html#state" target="_self">ModeChannel.state</a> | Register a reader for each value. The private reader receives a character ID. |
| 3. Client | <a href="/engine/classes/client_modeNetwork.ClientChannel.html#on" target="_self">ClientChannel.on</a> | Display incoming snapshots. Clear the old value on `undefined`. |
| 4. Client | <a href="/engine/classes/client_modeNetwork.ClientChannel.html#call" target="_self">ClientChannel.call</a> | Send the stock visible when **Take** was pressed. |
| 5. Server | <a href="/api/classes/ModeChannel.html#on" target="_self">ModeChannel.on</a> | Check the live target and expected stock before awarding a token. |

[Build the complete example](./network-sdk.md) or [compare the two players’ views](./button.md#_2-check-both-players).

**Call in** shows a short call from this checkout. Open its file to see imports and surrounding state. For a complete example, follow the tutorial in the table below.

## Write a mode

| Task | Server SDK v1 | Working example |
| --- | --- | --- |
| Start a small public map with a spawn | <a href="/api/functions/createMode.html" target="_self">createMode</a> | [Add a server-only mode](./mode.md) |
| Attach a private message to a sign | <a href="/api/functions/createSignWithText.html" target="_self">createSignWithText</a> | [Place a sign](./sign.md) |
| Place an object on a map you already own | <a href="/api/functions/createInteractions.html" target="_self">createInteractions</a> returns <a href="/api/types/Place.html" target="_self">Place</a> | [Gather and share](./gather.md) |
| Apply a Studio platform over water or ice | <a href="/api/functions/placePlatforms.html" target="_self">placePlatforms</a> | [Prepare a sprite and trader](./studio.md) |
| Reply to the player and schedule a return | <a href="/api/interfaces/UseResult.html" target="_self">UseResult</a> | [Gather two branches](./pine.md) |
| Commit after an asynchronous rule finishes | <a href="/api/types/PrepareUse.html" target="_self">PrepareUse</a> | [Reload a rule](./reload.md) |
| Expose a Use action in the inspector | <a href="/api/types/MapOperation.html" target="_self">MapOperation</a> describes the field. <a href="/api/types/RegisteredOperation.html" target="_self">RegisteredOperation</a> adds the handler. | [Bind an action](./actions.md) |
| Define a trade or an opened marker | <a href="/engine/interfaces/common_trader.Offer.html" target="_self">Offer</a> and <a href="/engine/enums/common_interfaces.BuildSound.html" target="_self">BuildSound</a> are shared engine types. | [Build a locked chest](./blueprint.md) |
| Send typed messages and replicate values | <a href="/api/functions/createChannel.html" target="_self">createChannel</a> · <a href="/api/classes/ModeChannel.html" target="_self">ModeChannel</a> | [Build a mode channel](./network-sdk.md) |

## Expedition example

[Create a trader](./studio.md#use-a-trader-twice) from the [prefab](/source/src/ts/modes/expedition/shared/trader.ts.txt) or [build a locked chest](./blueprint.md) with the [Use graph](/source/src/ts/common/blueprint.ts.txt). Both use the [registered handlers](/source/src/ts/modes/expedition/server/rewards.ts.txt).

[Trace a transfer](./gather.md) from the [mode entry](/source/src/ts/modes/expedition/server/index.ts.txt) through [gathering](/source/src/ts/modes/expedition/server/gathering.ts.txt), [inventory](/source/src/ts/modes/expedition/server/inventory.ts.txt) and the [shared chest](/source/src/ts/modes/expedition/server/chest.ts.txt). These files implement one game mode.

## Change the engine in a fork

The engine index covers selected exported modules. These interfaces can change between revisions. Check the caller and the tests before copying an internal helper. In particular, a socket signature describes what a peer can send. The receiver decides whether to accept it.

| Task | Entry points |
| --- | --- |
| Install maps and choose the mode's capabilities | <a href="/engine/interfaces/modes_server.ServerMode.html" target="_self">ServerMode</a>, <a href="/engine/classes/server_world.World.html" target="_self">World</a> |
| Create terrain and place live entities | <a href="/engine/modules/server_serverMap.html" target="_self">Map construction and saves</a>, <a href="/engine/modules/server_controllerUtils.html" target="_self">placement helpers</a>, <a href="/engine/modules/server_serverInterfaces.html" target="_self">server types</a> |
| Change a sprite or collider | <a href="/engine/modules/modes_shared.html" target="_self">Shared registration</a>, <a href="/engine/modules/modes_client.html" target="_self">client views</a>, <a href="/engine/modules/client_entities.html" target="_self">view binding</a>, [pine walkthrough](./pine.md) |
| Handle input, movement and collision | <a href="/engine/modules/client_playerActions.html" target="_self">Player input</a>, <a href="/engine/modules/common_movementUtils.html" target="_self">movement</a>, <a href="/engine/modules/common_collision.html" target="_self">collision</a>, [server checks](./movement.md) |
| Send a request, choose recipients or synchronize state | [Network API tutorials](./network.md#network-api-tutorials), <a href="/engine/modules/server_chat.html" target="_self">chat</a>, <a href="/engine/modules/server_playerVisibility.html" target="_self">visibility</a>, <a href="/engine/modules/server_regionUtils.html" target="_self">region subscriptions</a> |
| Handle a click or party action | <a href="/engine/modules/server_playerUtils.html" target="_self">Player actions</a>, <a href="/engine/modules/server_services_party.html" target="_self">party service</a>, <a href="/engine/modules/server_mapActions.html" target="_self">object bindings</a> |
| Check a reload or a rejected rule | <a href="/engine/modules/server_scripts_contract.html" target="_self">Rule process messages</a>, <a href="/engine/modules/common_scriptReport.html" target="_self">developer reports</a>, [diagnostics](./reload.md) |
| Edit, publish or recover a map | <a href="/engine/modules/common_mapEditor.html" target="_self">Draft types</a>, <a href="/engine/modules/server_mapEditor.html" target="_self">permissions</a>, <a href="/engine/modules/server_editorLayout.html" target="_self">bounds</a>, <a href="/engine/modules/server_editorStorage.html" target="_self">published revisions</a>, <a href="/engine/modules/server_mapSlots.html" target="_self">building slots</a> |

Keep browser handlers under `client/`, portable types under `shared/` and authoritative operations under `server/` in your [mode directory](./index.md#where-a-server-starts). Only [eligible server rules](./reload.md) can reload during play. Rebuild both sides together after changing a shared contract.
