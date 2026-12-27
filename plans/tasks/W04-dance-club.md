# W04 · Add a dance club with a stage and dance floor

[Plan and status](../README.md#world-locations) · Pony Town v0.129.0 (line 167)

## Current behavior

The fork has an individual dance action. The main map and registered destinations have no dance club venue.

[commands.ts#L456](../../src/ts/server/commands.ts#L456) · [start.ts#L35](../../src/ts/server/start.ts#L35) · [mainMap.ts#L1935](../../src/ts/server/maps/mainMap.ts#L1935)

## Acceptance checks

- Build an original public venue with a dance floor, stage, seating and exit. Let players use the existing dance action on the floor.
- Check movement, depth ordering and visibility with several visitors on and off the stage. Verify that the exit returns to a walkable position.
