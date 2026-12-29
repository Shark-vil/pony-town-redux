# Build a game mode

An Expedition server runs a small map on the same game engine as the social town. A mode is the set of maps and rules a server starts with. Pick a task to begin.

- [Place a sign](./sign.md) and see a private reply.
- [Gather and share wood](./gather.md) with a second player.
- [Replace a tree and sound](./orchard.md) in a local build.
- <a href="/api/index.html" target="_self">Browse the server SDK</a> for the TypeScript functions available to mode authors.
- [Trace movement](./movement.md) to change the engine in a fork.

## Start Expedition

Use a disposable database. Follow the [game setup](https://github.com/Shark-vil/pony-town-redux#prerequisites) through the first sprite build. Leave your town entry in `config.json` unchanged. Add this second object to `servers` for a local town on port 8090.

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

Run each command in its own terminal at the game root. Replace `test` with your town ID. This example runs login and admin on the town port. Set `adminLocal` to the town's `local` address.

```sh
node pony-town.js --login --admin --game test --local
node pony-town.js --game demo --local
```

Open the configured site, select **Expedition** beside **Play** and join. Your character keeps a separate position on each server. Give Expedition a unique ID starting with a letter or underscore. Use only letters, digits, underscores or hyphens after that. Avoid reserved names such as `login` and `admin`. An omitted mode or `town` opens the social town. Unknown modes stop startup. To remove the demo, stop both processes, remove only its entry and restart town. If a browser last played Expedition and now shows **select server to play**, choose town from the dropdown once. Play will remember that choice.
