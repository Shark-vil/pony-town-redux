# Network messages

Use an existing interaction to respond to a click, or follow a typed socket call when a fork needs new UI. The examples use the [local game setup](./index.md#start-expedition) and two separate Play sessions. The game process owns the world. Each browser sends requests to its server. The server selects the recipients.

## Network API tutorials

[Build a mode channel](./network-sdk.md) for typed messages, requests and private or shared counters in a mode. **Native** remains the engine API for direct changes in a fork. Both use the existing game socket. The two new game requests append at 33 and 34. The new `modeMessage` callback appends at 24 in production and 25 in development. The development-only `scriptReport` keeps 24. Rebuild both processes and reload every client together. [Build the same token chest with Native methods](./network-native.md) to compare the handlers, packet slots and cleanup in a fork.

1. [Give one player a reply](#give-one-player-a-reply) with the server SDK.
2. [Trace a Native RPC](./network-rpc.md) through a private editor draft and handle failed replies.
3. [Choose recipients and sync state](./network-state.md) with two players and a reconnect.
4. [Add a message in a fork](#add-a-message-in-a-fork) when you need a new Native contract.

## Give one player a reply

Inside the map callback in [Meadow](./mode.md#_1-create-the-map), use this placement for the greeting.

```ts
place('sign', 16, 15, 'Meadow', () => ({ message: 'Welcome to the meadow!' }));
```

1. [Build and join](./mode.md#_4-build-and-play) with both players. Click from less than four tiles away. Both players see the same sign. Only the player who clicks gets the message.
2. In the [client input handler](/source/src/ts/client/playerActions.ts.txt), find `game.send(server => server.interact(entity.id))`. The request carries a live entity ID. The server already knows the sender.
3. <a href="/engine/classes/server_serverActions.ServerActions.html#interact" target="_self">ServerActions.interact</a> checks the current connection and the target's region on this exact map. <a href="/engine/functions/server_playerUtils.interactWith.html" target="_self">interactWith</a> checks the interaction range. The <a href="/api/types/Place.html" target="_self">placement</a> gives the rule a character ID.
4. The [SDK](/source/src/ts/server/sdk.ts.txt) queues the returned message with <a href="/engine/functions/server_chat.saySystem.html" target="_self">saySystem</a>. The server includes it in the player's next <a href="/engine/classes/common_clientContracts.GameClient.html#update" target="_self">update</a>. Move out of range and repeat. There should be no new reply. [Remove the sample](./mode.md#_5-undo-the-example) when done.

Try [gathering wood](./gather.md) for a second outcome. The collector sees a private count. Nearby subscribers see the tree disappear and return. The count lives in the map's server inventory until the map closes. Rejoining can restore access to that count. It does not replay earlier messages.

## Find a request or callback

The class name identifies the receiving side. Search inside each reference for the exact method. The source listings show the binary field order, widths and rate options in the decorators.

| Direction | Contract | Receiver |
| --- | --- | --- |
| Game client → server | <a href="/engine/classes/common_serverContracts.GameServer.html" target="_self">GameServer</a> · [wire options](/source/src/ts/common/serverContracts.ts.txt) | <a href="/engine/classes/server_serverActions.ServerActions.html" target="_self">ServerActions</a> |
| Game server → client | <a href="/engine/classes/common_clientContracts.GameClient.html" target="_self">GameClient</a> · [wire options](/source/src/ts/common/clientContracts.ts.txt) | <a href="/engine/classes/client_clientActions.ClientActions.html" target="_self">ClientActions</a> |
| Admin page → admin server | <a href="/engine/classes/common_serverContracts.AdminServer.html" target="_self">AdminServer</a> | <a href="/engine/classes/server_adminServerActions.AdminServerActions.html" target="_self">AdminServerActions</a> on the separate admin socket |
| Admin server → admin page | <a href="/engine/classes/common_clientContracts.AdminClient.html" target="_self">AdminClient</a> | <a href="/engine/classes/client_clientAdminActions.ClientAdminActions.html" target="_self">ClientAdminActions</a> |

### Call a function and await a result

The editor uses a remote procedure call (RPC). This line comes from [MapEditor.send](/source/src/ts/components/shared/map-editor/map-editor.ts.txt). The editor already has the current access grant, draft token and command.

```ts
const result = await this.game.send(s => s.mapEditor({ key, revision, token: this.token, ...command }));
```

<a href="/engine/classes/common_serverContracts.GameServer.html#mapeditor" target="_self">mapEditor</a> declares a promise. The [server handler](/source/src/ts/server/mapEditor.ts.txt) checks the caller, map key, revision, current permissions and draft. The <a href="/engine/interfaces/common_mapEditor.EditorResult.html" target="_self">result</a> can report a rejected edit in `error`. <a href="/engine/classes/client_game.PonyTownGame.html#send" target="_self">game.send</a> returns `undefined` when disconnected. Handle a rejected promise too. Ignore replies for a closed or replaced editor. If a publish reply is lost, read the current revision before trying the edit again.

A one-way call such as `interact` returns `void`. Returning a value inside its server handler cannot turn it into a request with a reply. The retired `editorAction` slot accepts no edits.

## Choose who receives an update

| Audience | Existing server pattern | What to check |
| --- | --- | --- |
| One player | <a href="/engine/functions/server_chat.sayTo.html" target="_self">sayTo</a> queues text for one client with a speaker. A callback such as `client.editorAccess(...)` addresses that connection. | Resolve the current connection again after a delay. |
| Selected players | [sendScriptReport](/source/src/ts/modes/expedition/server/gathering.ts.txt) filters connected clients on one map. | Development only. Requires `dev`, ordinary game view and the active account session. |
| Nearby players | <a href="/engine/functions/server_chat.sayToAll.html" target="_self">sayToAll</a> uses the speaker's region subscribers and chat filters. | A player elsewhere in the world can be outside that region. |
| One map instance | <a href="/engine/functions/server_serverMap.updateMapState.html" target="_self">updateMapState</a> sends current map settings once per subscribed client. | A player can subscribe to several regions. Two houses can share the same map ID. |
| One game world | [World.updateWorldState](/source/src/ts/server/world.ts.txt) sends settings such as season to the world's clients. | A separate Expedition process has its own world and connections. |

For example, this server-side excerpt announces the end of a round to a selection of players on one map. In a fork, import `saySystem` from `../../../server/chat` under `src/ts/modes/<id>/server/`. Here `world` and `map` belong to the round and `participants` is a server-owned set of character IDs.

```ts
for (const client of world.clients) {
	if (client.map === map && client.isConnected && !client.offline && !client.loading &&
		!client.isSwitchingMap && world.clientsByAccount.get(client.accountId) === client &&
		participants.has(client.characterId)) {
		saySystem(client, 'Round over');
	}
}
```

Try two players on the same map with one in the set. Only that player should receive the line. Remove the membership check to reach every ready player on that instance. Run this once at the end of a round. A scan of the entire world on every frame would scale with the number of players.

In a mode, [send an event](./network-sdk.md#_2-own-the-transfer-on-the-server) to these audiences or register a reader for an owner or instance value. Use the Native paths above for engine changes.

### Synchronize state

On entry the client receives <a href="/engine/interfaces/common_interfaces.MapState.html" target="_self">MapState</a> with the map description. [Region subscriptions](/source/src/ts/server/regionUtils.ts.txt) supply an initial snapshot as the camera enters an area. The [server writer](/source/src/ts/server/updates.ts.txt) can tailor that snapshot to the viewer. Later region changes share an encoded buffer among subscribers. Keep private data out of that buffer.

For a chest counter in a fork, send the current value on entry and reconnect, then update it after each accepted transfer. Send the bag total only to its owner. Clear the old display on map changes. The [shipped chest](/source/src/ts/modes/expedition/server/chest.ts.txt) reports the counts on use through a private message.

## Add a message in a fork

1. Pick the direction and define a bounded payload in portable TypeScript. The game uses binary WebSockets through `ag-sockets`. Use the existing `Bin` types for integers, floats, booleans, strings, byte arrays and lists. Validate the shape and limits of `Bin.Obj` at the receiver. TypeScript types disappear at runtime.
2. Append a method to the matching contract. Registration order assigns IDs. For a game callback, declare the member on `GameClient` and register it at the bottom, after `modeMessage`, to preserve existing slots in both builds. A decorator on the member would register it before the optional development report. Declare rate limits for requests and use `promise: true` for a request with a result. Resolve the sender and select recipients on the server.
3. Implement the receiving method and wire up its caller. Check the live instance, permissions, target, range and argument limits before changing state. For deferred work, repeat those checks before committing. If changing the entity packet, update its [encoder](/source/src/ts/common/encoders/updateEncoder.ts.txt) and [decoder](/source/src/ts/common/encoders/updateDecoder.ts.txt) together.
4. Extend the [protocol tests](/source/src/ts/tests/server/protocolCompatibility.spec.ts.txt) and [visibility tests](/source/src/ts/tests/common/encoders/updateEncoder.spec.ts.txt). Preserve the old packet fixtures. Stop the local test processes, run `npm run build` and `npm test` from the game root, restart all processes from that build and reload both clients. [Rule reload](./reload.md) only changes eligible server rules.
5. Check both Play sessions, travel, reconnect and a second private instance. Verify who receives the first snapshot and each subsequent change. If Play says **update required** for one world, check that process's build. **Reload to update** refreshes an outdated browser page.

Return to [Find an API](./reference.md) or [the guide index](./index.md).
