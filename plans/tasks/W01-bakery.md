# W01 · Add a bakery with portable plates

[Plan and status](../README.md#world-locations) · Pony Town v0.85.0 (line 4562)

## Current behavior

The main map provides individual food pickups. Its travel destinations and item interactions include no bakery service or plate for carrying baked goods.

[mainMap.ts#L1935](../../src/ts/server/maps/mainMap.ts#L1935) · [start.ts#L35](../../src/ts/server/start.ts#L35) · [interfaces.ts#L448](../../src/ts/common/interfaces.ts#L448)

## Acceptance checks

- Create an original bakery location and let a player collect a baked item on a plate, carry it to a table and retrieve it.
- Check access in both directions, table occupancy with two players and the result of leaving with a plate.
