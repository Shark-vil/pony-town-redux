# M05 · Make the main-map minimap available to players

[Plan and status](../README.md#maps-and-navigation) · Pony Town v0.92.0 (line 3859) · v0.118.0 (line 1263)

## Current behavior

The server sends tile colors only in beta builds. The game also gates the overlay behind BETA. Its existing draw loop already marks the local player.

[world.ts#L745](../../src/ts/server/world.ts#L745) · [serverMap.ts#L491](../../src/ts/server/serverMap.ts#L491) · [game.ts#L1589](../../src/ts/client/game.ts#L1589)

## Acceptance checks

- In a normal build, open and close a main-map minimap with a visible control and a keyboard shortcut. Show terrain and the current player position at a readable scale.
- Test movement, resizing, leaving the map and rejoining. Clear stale map data on transition and keep private player positions out of the payload.
