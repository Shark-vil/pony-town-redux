# Add a server-only mode

Make a grass map called Meadow with a sign that greets each player privately. You need one new file, one registration and a local server entry.

[Start town and Expedition](./index.md#start-expedition) in a disposable checkout first. Use a test database and two accounts in separate browser sessions. Leave both games and stop the processes with Ctrl+C. Run all commands below from the game root.

## 1. Create the map

Create `src/ts/modes/meadow/server/index.ts` and its parent directories.

```ts
import { createMode } from '../../../server/sdk';

export const meadow = createMode('meadow', 16, 17, place => {
	place('sign', 16, 15, 'Meadow', () => ({ message: 'Welcome to the meadow!' }));
});
```

<a href="/api/functions/createMode.html" target="_self">createMode</a> builds a 32 × 32 grass map when a server starts. The first argument names the mode and its map. Reserve `house` and `island` for private town maps. New arrivals start at (16, 17). Coordinates start at zero and increase to the right and down.

<a href="/api/types/Place.html" target="_self">place</a> puts a sign two tiles north of spawn. It stays in place after each click. The [SDK](/source/src/ts/server/sdk.ts.txt) checks the player's connection, map and distance before calling the rule. Put any counters inside the map callback so each running server gets its own copy.

## 2. Register the mode

In [src/ts/modes/server.ts](/source/src/ts/modes/server.ts.txt), add this import beside the Expedition import.

```ts
import { meadow } from './meadow/server';
```

Replace the existing `const modes = [town, expedition];` line with this one.

```ts
const modes = [town, expedition, meadow];
```

The server uses this list to check configuration and select a mode at startup. No client or shared registration is needed for an existing sign.

## 3. Give Meadow a server

Append this object to the `servers` array in your local `config.json`. Put a comma after the preceding server. Keep the other entries unchanged.

```json
{
  "id": "garden",
  "mode": "meadow",
  "name": "Meadow",
  "desc": "Click the sign for a private greeting.",
  "port": 8093,
  "local": "localhost:8093",
  "path": "/garden/ws",
  "host": "localhost:8093",
  "flags": {}
}
```

Pick an unused server ID and socket path. The `mode` selects the code. The server `id` determines where each character's position is saved. If you change `garden`, also change the path and the last command below. Match the hostname you use for town. If port 8093 is busy, change the number in all three fields.

## 4. Build and play

Run `npm run build`. After it succeeds, run each command in its own terminal. Use your original town and Expedition IDs in the first two commands.

```sh
node pony-town.js --login --admin --game test --local
node pony-town.js --game demo --local
node pony-town.js --game garden --local
```

1. Reload both browsers at the town website. Choose **Reload to update** if prompted. Pick **Meadow** beside **Play** and join with both characters.
2. Hover over the sign to see **Meadow**. Click from less than four tiles away. Look in **Local** for **Welcome to the meadow!** Only the player who clicked should see it. Let the other player try.
3. Walk several tiles east. Leave and rejoin Meadow with the same character. You should return to where you left. Walk back to the sign and click again.
4. Switch one player to Expedition, then town. Find Trailhead and your usual town location. Send a Local message on each server. The player in Meadow should see neither the other character nor their messages.

If startup reports an unknown mode, compare `mode` with the first argument of `createMode` and check the import and array. Rebuild before restarting. If Meadow is offline, check the last terminal and the port in `config.json`.

## 5. Undo the example

Leave both games and stop all three processes. Remove the `garden` server entry and its preceding comma, the import and array entry, and the new `src/ts/modes/meadow/` directory. Run `npm run build` again. Restart just the first two processes and reload both browsers.

If you last played on Meadow, look for **select server to play**. Choose town from the dropdown, join and then switch to Expedition. Meadow should be gone and your earlier positions should still be available. Removing a server entry leaves its stored positions in the database.

See the [map and sign tests](/source/src/ts/tests/server/world.spec.ts.txt) or return to [the other guides](./index.md).
