# Find an API

Use the <a href="/api/index.html" target="_self">server SDK</a> for the supported mode helpers. For a source change in a fork, open the <a href="/engine/index.html" target="_self">engine reference</a>. Each reference has its own symbol search. Follow **Defined in** to read the source from the game checkout used for this build.

See [SDK and Blueprint](./sdk-and-blueprint.md) to compare a code callback with a node, inspect the generated catalog and check which tools still require TypeScript.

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
