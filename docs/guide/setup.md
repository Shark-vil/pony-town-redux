# Start a local game

Run the website and three game worlds on one machine. Use a disposable checkout and test accounts. Commands use PowerShell at the game root. On Linux replace `.\server.cmd` with `./server.sh`.

## 1. Prepare the checkout

Install Node.js 24.15 or later in the 24.x line and Git LFS. Start Docker with Compose for automatic database setup. For an existing MongoDB server, follow [manual configuration](https://github.com/Shark-vil/pony-town-redux#configuration) first.

```powershell
node --version
git lfs pull
npm ci
.\server.cmd start
.\server.cmd status
```

The [manager](https://github.com/Shark-vil/pony-town-redux#run-the-server) builds missing sprites and starts each visible entry in `config.json`. With Docker and no existing configuration it creates a private config and database. Keep credentials and volumes together.

## 2. Check the listening ports

| Process | Manager-generated config | What to check |
| --- | --- | --- |
| Login, admin and town | localhost:8092 | Open the printed site URL. A manual template can use 8090. |
| Expedition | localhost:8093 | Choose **Expedition** beside **Play**. |
| Zombie Survival | localhost:8094 | Choose **Zombie Survival** in the same list. |

An existing config takes precedence. Check the top-level `host` for the website and `servers` for games. If startup fails, run `.\server.cmd logs`. Check for a busy port or database connection error.

## 3. Join Expedition

1. Open the website. With [password sign-in](https://github.com/Shark-vil/pony-town-redux#nickname-and-password) enabled, select **Create an account**.
2. Choose a character, select **Expedition** and press **Play**. Click the Trailhead sign between the torches. Expect **Welcome to Expedition!**
3. Switch to town and return. Positions belong to the character on each server. Restarting Expedition clears its demo inventory.

::: details Expedition missing from Play
Check for an existing `mode` of `expedition` and a hidden entry first. For older configurations missing the demo, run `.\server.cmd stop` and append this object to the root `servers` array. Use a unique ID, socket path and port. Change the port in all three fields together.

```json
{
  "id": "demo",
  "mode": "expedition",
  "name": "Expedition",
  "desc": "Demo progress resets when the map closes or the server restarts.",
  "port": 8093,
  "local": "localhost:8093",
  "path": "/demo/ws",
  "host": "localhost:8093",
  "flags": {}
}
```

Run `.\server.cmd start` and refresh the website. To undo, remove only the entry you added and restart. Choose town if Play asks you to select a server.
:::

## 4. Trace a click

| Step | Owner | Follow the code |
| --- | --- | --- |
| Choose a world | Server | [Startup](/source/src/ts/server/start.ts.txt) selects the [registered mode](/source/src/ts/modes/server.ts.txt). Omitting `mode` selects town. |
| Install the map | Server | [Expedition](/source/src/ts/modes/expedition/server/index.ts.txt) creates the sign and inventory for this world. |
| Interact | Client | [Player actions](/source/src/ts/client/playerActions.ts.txt) send intent to the server. |
| Check and reply | Server | [Sign reader](/source/src/ts/server/controllerUtils.ts.txt) sends a private reply to the visitor. |

Next, [create Meadow](./mode.md) or [edit a private draft](./editor.md).

## Upgrading an older fork

If your fork imported `src/ts/server/modes/expedition/`, move those imports to `src/ts/modes/expedition/server/`. The SDK still lives in [src/ts/server/sdk.ts](/source/src/ts/server/sdk.ts.txt). From the new directory import it as `../../../server/sdk`. Existing server IDs, `mode` settings and saves need no edits.

If your fork calls the pine factory from [common/entities.ts](/source/src/ts/common/entities.ts.txt), import `modeEntities` from that file and use `modeEntities.branchPine`. Existing SDK calls such as `place('branchPine', …)` still work. See [how the pine is registered](./pine.md#trace-the-pine).
