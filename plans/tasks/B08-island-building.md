# B08 · Build on the party island

[Plan and status](../README.md#building) · Pony Town v0.74.0 (line 5414)

## Current behavior

[Private islands](../../src/ts/server/maps/islandMap.ts) allow objects, floors, fences and walls. The server reserves the house entrance and return spawn. The boat lies outside the building area. Freestanding fence posts and beams consume the object budget. The [placement checks](../../src/ts/server/serverMap.ts) reject an object when its collider bounds crosses the boundary or touches a protected tile.

[Public test maps](F02-public-house.md) reject player edits. Private [houses](../../src/ts/server/maps/houseMap.ts) and islands keep separate [command saves](../../src/ts/server/commands.ts) and [named slots](M02-map-slots.md). See [shared editing](../audits/D04-local-verification.md#shared-editing) for the two-browser visit and the [isolation test](../../src/ts/tests/server/building.spec.ts) for two parties in memory.

## Acceptance checks

- Place and remove allowed objects on a private island. Protect the boat, doors, spawn points and public maps. Enforce the island limits and permissions on the server.
- Verify isolation with two parties. Save and restore island edits alongside the correct house without changing an existing house-only save.
