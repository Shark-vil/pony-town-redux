# M03 · Visit a personal map while in a party

[Plan and status](../README.md#maps-and-navigation) · Pony Town v0.86.0 (line 4440)

## Current behavior

For private maps findOrCreateMapForClient always selects the party ID when the client has a party. The personal account ID is selected only when playing solo.

[world.ts#L1037](../../src/ts/server/world.ts#L1037) · [party.ts#L51](../../src/ts/server/services/party.ts#L51)

## Acceptance checks

- Offer a Use own map option. Enter the personal island and house without leaving the party. Turning it off must route the next visit back to the shared instance.
- Check travel in both directions, party changes and saving. Personal builds and permissions must stay separate from the shared map.
