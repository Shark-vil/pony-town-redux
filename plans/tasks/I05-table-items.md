# I05 · Place held items on tables and save island placements

[Plan and status](../README.md#held-items) · Pony Town v0.111.0 (line 1748) · v0.126.0 (line 458)

## Current behavior

Tables are static furniture with colliders. The building action creates catalog objects and has no transfer from a player’s hand to a surface.

[entities.ts#L673](../../src/ts/common/entities.ts#L673) · [serverActions.ts#L365](../../src/ts/server/serverActions.ts#L365) · [serverMap.ts#L205](../../src/ts/server/serverMap.ts#L205)

## Acceptance checks

- Place an eligible held item on a supported table and pick it back up. Enforce occupancy, reach and map permissions. Keep public placements separate from saved island layouts.
- Save and reload a private island with an occupied table. Test simultaneous pickups and table removal without duplication or silent loss.
