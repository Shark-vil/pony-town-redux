# W02 · Add a marketplace with food stalls

[Plan and status](../README.md#world-locations) · Pony Town v0.89.0 (line 4117)

## Current behavior

The main map has fruit pickups and no dedicated marketplace with food stalls.

[mainMap.ts#L1579](../../src/ts/server/maps/mainMap.ts#L1579) · [mainMap.ts#L4679](../../src/ts/server/maps/mainMap.ts#L4679) · [playerUtils.ts#L351](../../src/ts/server/playerUtils.ts#L351)

## Acceptance checks

- Build an original market area with reachable stalls and a distinct selection of edible items. Use existing pickup and consumption rules where applicable.
- Verify collision boundaries, item availability and correct held-item visuals on a second client.
