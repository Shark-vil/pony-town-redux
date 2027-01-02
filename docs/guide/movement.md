# Trace a movement rule

Try faster swimming in a disposable fork. This change affects **every server** built from that checkout. For a rule confined to one map, start with [the sign recipe](./sign.md).

## Find the shared calculation

1. In [game.ts](/source/src/ts/client/game.ts.txt), follow keyboard input to `flagsToSpeed`. [movementUtils.ts](/source/src/ts/common/movementUtils.ts.txt) maps a walk or trot to a speed. [updateEntities](/source/src/ts/client/worldMap.ts.txt) uses that velocity to predict movement between packets.
2. Look for `updatePosition` in [collision.ts](/source/src/ts/common/collision.ts.txt). It scales the displacement of a grounded pony in water. Both prediction and [World.update](/source/src/ts/server/world.ts.txt) use this function.
3. Read [createMove](/source/src/ts/server/move.ts.txt). The server checks submitted coordinates, timing, jumps and collisions. It can send a correction. Leave those checks and the packet format alone.

## Test one tenth of a second

Follow [setup](https://github.com/Shark-vil/pony-town-redux#prerequisites) through `npm ci` and `npm run build-sprites` with an isolated database. Run these PowerShell commands from the game root.

```powershell
$env:TS_NODE_FILES = 'true'
node node_modules/mocha/bin/mocha -r ts-node/register src/ts/tests/server/range.spec.ts src/ts/tests/server/move.spec.ts --exit
```

The [water speed test](/source/src/ts/tests/server/range.spec.ts.txt) starts each comparison at x = 10.5 on a [test map](/source/src/ts/tests/server/fixtures/range.ts.txt). At four tiles per second, 100 ms moves the pony 0.4 tiles on grass and in flight. Swimming moves it 0.2.

In `src/ts/common/collision.ts`, change only the water multiplier in `updatePosition` from `0.5` to `0.75`.

```ts
const speed = (!isFlying(entity) && isInWaterAt(map, ex, ey)) ? 0.75 : 1.0;
```

Run the commands again. Expect the water assertion to report 10.8 instead of 10.7. In `src/ts/tests/server/range.spec.ts` change the expected water position to `10.8`. Both grass and flight should still finish at 10.9. Rerun the tests, including the [server checks](/source/src/ts/tests/server/move.spec.ts.txt).

## Compare two players

Check the original route before changing the running game. Stop the test processes, run `npm run build` and `npm test`, restart the servers and reload **both** pages. A rule reload skips this shared change. Join town through Play with two accounts on the same map.

- With a moderator account on the original town map, use `/tp 122.5 74.5`. Bring the observer nearby. Close chat and hold D for about a second at a trot. Expect roughly two tiles east in the original build and three with the edit. Compare the motion and stopping point on both screens. Key timing and frame rate affect this distance. Use the fixed test for the exact numbers.
- Repeat from `/tp 116 71` for about four tiles on dry ground in both builds. Start at `/tp 116 70.6` to hit the tree near x = 118. Move a little south, then east to pass it. Without moderator commands, choose a clear strip of water and a tree and use the same landmarks in both runs.

Restore `0.5` and `10.7`, repeat the checks and rebuild, restart and reload. Rejoin town and [Expedition](./index.md#start-expedition).
