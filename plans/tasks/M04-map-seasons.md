# M04 · Set the season of a private house or island

[Plan and status](../README.md#maps-and-navigation) · Pony Town v0.80.0 (line 4965)

## Current behavior

The existing beta admin `/season` command changes the world season. Players have no per-instance season control.

[commands.ts#L1084](../../src/ts/server/commands.ts#L1084) · [world.ts#L226](../../src/ts/server/world.ts#L226) · [serverMap.ts#L31](../../src/ts/server/serverMap.ts#L31)

## Acceptance checks

- Let an authorized builder set a season for a private map and expose the choice in the building controls. Preserve the separate administrator operation.
- Verify the season for a second visitor and after a reload. Another party and the main map must retain their original seasons.
