# Trace a movement rule

In a fork, follow keyboard input in `src/ts/client/game.ts` through `src/ts/common/movementUtils.ts`. Compare the client's prediction with [createMove](/source/src/ts/server/move.ts.txt), the server check for submitted positions. Both sides use `src/ts/common/collision.ts` for collision. The server's `World.update` distributes accepted positions.

Run `npm test` from the game checkout. Start with `src/ts/tests/server/move.spec.ts`, `src/ts/tests/common/collision.spec.ts` and `src/ts/tests/server/world.spec.ts`. Walk into a tree and around it. Compare the stopping point on a second client and check town movement before shipping a change.

For a change confined to a map, start with [the sign recipe](./sign.md).
