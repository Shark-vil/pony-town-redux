# Local owner tools

Use the Test server to visit a private map and check the ordinary player experience in the same account. The [role setup](../README.md#addingremoving-roles) covers the first registration and manual grants. These tools require an owner. Neither `dev` nor a beta build is required.

## Start a session

1. Keep the server on loopback with no proxy. In the root `config.json`, set `localDebug` to `true` inside the intended game server's `flags` object. Preserve other flags. The template leaves it off.
2. Save any changes you need on running maps. From the repository root run `docker compose up -d --build --no-deps server`. The build updates both ends of the game socket. For later configuration changes use `docker compose up -d --force-recreate --no-deps server`.
3. If needed, run `docker compose exec server node cli.js --addrole <account_id> owner` using the local account ID. Reload the page, join that server and open the gear menu. Select **Local tools · Admin**.
4. Select a destination or enter X and Y in world tiles. Speed **1×** restores normal movement. **Regions** displays loaded regions. **Collision** shows the movement mask. The building buttons open the corresponding editor tabs and may equip tools on editable maps.
5. Choose **Preview as player**. The game server removes moderator access and privileged commands for this connection, resets speed and clears the return position. Normal party leadership, supporter progress, building permissions and save effects still apply. Use disposable layouts. The separate admin website and stored account roles are unchanged.
6. To return, open the gear menu and choose **Player · Restore admin**, or press the key with keyboard code `Backquote` outside chat, text inputs and modals. A new connection starts with the current stored roles.

## Run the same actions in the local browser console

Wait until the character has appeared. Use only the local game page. Each action returns a promise. Await it before the next action. Read `window.ptDebug` again after a mode change or reconnect.

```js
await window.ptDebug.help()
await window.ptDebug.state()
await window.ptDebug.go('spawn')
await window.ptDebug.go('harbor')
await window.ptDebug.go('island')
await window.ptDebug.build('objects')
await window.ptDebug.go('house')
await window.ptDebug.back()
await window.ptDebug.speed(2)
await window.ptDebug.speed(1)
await window.ptDebug.mode('player')
await window.ptDebug.state()
await window.ptDebug.mode('admin')
```

| Call | Result |
| --- | --- |
| `help()` | Lists calls, tabs and destinations in Admin mode. |
| `state()` | Returns mode. Admin responses also include map name, X, Y and speed. On editable maps inspect `tab`, `tool`, `object` and `floor` when applicable. |
| `go(destination)` | Accepts `spawn`, `harbor`, `island` or `house`. Uses the current party when grouped and the account otherwise. Waits for the client to acknowledge the destination. |
| `back()` | Swaps the current position with the last valid origin of a successful navigation action. A changed private instance can invalidate it. |
| `tp(x, y)` | Moves within the current map. Use finite numbers in tiles measured from the top left, increasing right and down. For example, try `await window.ptDebug.tp(33, 22)` on a clear island. |
| `speed(value)` | Accepts 1, 2 or 4. The result reports the multiplier. |
| `overlay(name)` | Toggles `collision` or `regions`. Returns both states. |
| `build(tab)` | Opens `objects`, `floors`, `walls` or `settings`. Read `state()` after the held tool changes to check the selection. |
| `mode(name)` | Switches to `player` or `admin`. Player mode exposes only status and restoration. |

Except for help, check `ok`, `code` and `message`. For `busy`, wait for the player or previous action. For `invalid`, `missing`, `blocked`, `unavailable` or `no-return`, check the arguments, landing space and map. On `timeout` verify your position and mode before retrying. The server waits eight seconds for movement confirmation and the browser waits ten seconds for a reply. A timeout does not undo an applied move. For `offline`, `stale` or `denied`, check the active session, role and server flag, then reconnect. Ordinary accounts have no console object.

## Disable or roll back

Set the flag to `false` and recreate the server service. To remove only an owner grant added for this test, use `docker compose exec server node cli.js --removerole <account_id> owner`. The CLI writes to MongoDB directly. Reconnect affected sessions after CLI changes. The local tools recheck the stored role on each server request. An account update delivered through the running server disconnects an owner whose role was removed.

See [server authorization and transfers](../src/ts/server/localDebug.ts), [client calls](../src/ts/client/ownerTools.ts) and [regression tests](../src/ts/tests/server/localDebug.spec.ts).
