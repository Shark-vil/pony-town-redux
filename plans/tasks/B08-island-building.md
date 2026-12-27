# B08 · Build on the party island

[Plan and status](../README.md#building) · Pony Town v0.74.0 (line 5414)

## Current behavior

House maps opt into editable entities and floors. Island instances start without these flags, and the player save commands accept only a house.

[houseMap.ts#L35](../../src/ts/server/maps/houseMap.ts#L35) · [islandMap.ts#L32](../../src/ts/server/maps/islandMap.ts#L32) · [serverMap.ts#L79](../../src/ts/server/serverMap.ts#L79) · [commands.ts#L149](../../src/ts/server/commands.ts#L149)

## Acceptance checks

- Place and remove allowed objects on a private island. Protect the boat, doors, spawn points and public maps. Enforce the island limits and permissions on the server.
- Verify isolation with two parties. Save and restore island edits alongside the correct house without changing an existing house-only save.
