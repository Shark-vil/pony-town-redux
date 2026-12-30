# Trace a Native RPC

Open and discard a private map draft to see a request with a reply. Use [two Play sessions](./editor.md) on the same disposable map. Sign in as an admin or owner in one browser and an ordinary player in the other. The game socket works in development and production.

For the same request and reply pattern inside a mode, [query capacity and claim a token](./network-sdk.md#_2-own-the-transfer-on-the-server). The mode channel uses the Native promise mechanism and adds a map lifetime and validated result.

## Follow the request

1. In the first browser, choose **Settings → Map editor**. In [MapEditor.ngOnInit](/source/src/ts/components/shared/map-editor/map-editor.ts.txt), find `this.send({ action: 'open' })`. The component takes the map key and revision from its current access grant.
2. Follow the call below in `MapEditor.send`. The first open has no draft token. [GameServer.mapEditor](/source/src/ts/common/serverContracts.ts.txt) declares a promise and a binary object. The object still needs runtime validation.
3. Find `mapEditor` in [ServerActions](/source/src/ts/server/serverActions.ts.txt). It passes the connection and world to [manageEditor](/source/src/ts/server/mapEditor.ts.txt). The server checks access and creates a draft on that connection. Look for the returned scene, layout and token. Keep the token private.

```ts
const result = await this.game.send(s => s.mapEditor({ key, revision, token: this.token, ...command }));
```

## Use the reply

1. Paint a tile with **Terrain → Brick**. The editor shows the change. The other browser still shows the original tile. Each successful draft update can return a new token. Use the latest one for the next command.
2. Choose **Close map editor → Discard**. Reopen the editor. The original tile should be back in both views. Close again without publishing.
3. Compare this with [a one-way click](./network.md#give-one-player-a-reply). The private chat line arrives in a later update. Awaiting `interact` would give you no chat text.

## Handle a failed call

| What the caller sees | What to do |
| --- | --- |
| [game.send](/source/src/ts/client/game.ts.txt) returns `undefined` | Reconnect and read the current grant before opening a draft. |
| The promise resolves with `result.error` | Show the refusal. For a stale draft, reopen against the current revision. |
| The promise rejects or a reply is lost | Release the busy state. Check the published revision before repeating a write. |
| The editor closes or the grant changes while waiting | Ignore the late result. Never apply it to a new draft. |

Continue with [recipients and state](./network-state.md) or [add a Native message in a fork](./network.md#add-a-message-in-a-fork).
