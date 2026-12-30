# Build a game mode

An Expedition server runs a small map on the same game engine as the social town. A mode is the set of maps and rules a server starts with. Pick a task to begin.

- [Place a sign](./sign.md) and see a private reply.
- [Gather and share wood](./gather.md) with a second player.
- [Reload a rule](./reload.md) in development with both players connected.
- [Edit a map](./editor.md) in Play and try a private draft with a second player.
- [Prepare a sprite and trader](./studio.md) in Redux Studio, then place two independent copies.
- [Bind an action](./actions.md) to one of two identical barrels.
- [Build a locked chest](./blueprint.md) with Blueprint and compare the direct action.
- [Gather two branches](./pine.md) from one pine and change how fast it returns.
- [Add a server-only mode](./mode.md) with its own map, spawn and sign.
- [Install and update a mode](./distribution.md) with a staged rollback.
- [Network API tutorials](./network.md#network-api-tutorials) cover [typed mode channels](./network-sdk.md), [the equivalent Native chest](./network-native.md), recipients and state.
- [Replace a tree and sound](./orchard.md) in a local build.
- [Find an API](./reference.md) by task or search the server SDK and engine reference by name.
- [Trace movement](./movement.md) to change the engine in a fork.

## Start Expedition

Use a game checkout that contains `src/ts/modes/expedition/server`, a disposable database and a working local town. Follow the [game setup](https://github.com/Shark-vil/pony-town-redux#prerequisites) through `npm run build-sprites`. These commands read `config.json` at the game root. The Docker manager uses a separate `.pony-dev/config.json` whose database address is internal to Docker.

Stop the running town. In the root `config.json`, set `adminLocal` to the town's `local` address. In the `servers` array, put a comma after the town object and add this second object. This example uses `localhost:8090` for town. If port 8092 is busy, use a free port in all three fields below. Match the hostname in `local` and `host` to the one you use to open the site.

```json
{
  "id": "demo",
  "mode": "expedition",
  "name": "Expedition",
  "desc": "Demo progress resets when the map closes or the server restarts.",
  "port": 8092,
  "local": "localhost:8092",
  "path": "/demo/ws",
  "host": "localhost:8092",
  "flags": {}
}
```

Run each command in its own terminal at the game root. Replace `test` with your town ID. The first process serves the website, admin and town. The second runs Expedition.

```sh
node pony-town.js --login --admin --game test --local
node pony-town.js --game demo --local
```

Open the website at the top-level `host` URL, usually `http://localhost:8090/`. Sign in with a test account. With password sign-in enabled, you can select **Create an account**. Choose a character, select **Expedition** beside **Play** and join. Look for the Trailhead sign between the torches. Click it to see **Welcome to Expedition!** Each server remembers your character's position separately.

## Where a server starts

The [static mode list](/source/src/ts/modes/server.ts.txt) supplies the valid configuration names. [Startup](/source/src/ts/server/start.ts.txt) installs the selected mode. [Town](/source/src/ts/server/maps/town.ts.txt) keeps the existing maps and private travel. [Expedition](/source/src/ts/modes/expedition/server/index.ts.txt) starts with a fresh inventory and chest.

If your fork imported `src/ts/server/modes/expedition/`, move those imports to `src/ts/modes/expedition/server/`. The SDK still lives in [src/ts/server/sdk.ts](/source/src/ts/server/sdk.ts.txt). From the new directory import it as `../../../server/sdk`. Existing server IDs, `mode` settings and saves need no edits.

If your fork calls the pine factory from [common/entities.ts](/source/src/ts/common/entities.ts.txt), import `modeEntities` from that file and use `modeEntities.branchPine`. Existing SDK calls such as `place('branchPine', …)` still work. See [how the pine is registered](./pine.md#trace-the-pine).

## Troubleshooting

- **Startup stops.** Check the mode spelling and give Expedition a unique ID starting with a letter or underscore. Use only letters, digits, underscores or hyphens after that. Avoid reserved names such as `login` and `admin`. Town accepts `town` or an omitted mode.
- **Expedition is offline.** Check the second terminal and the port in all three fields. Restart both processes after a config change.
- **Returning to town only.** Stop both processes, remove the demo entry and its preceding comma, then restart town. If Play shows **select server to play**, choose town once in the dropdown.
