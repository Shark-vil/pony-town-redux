# M03 · Visit a personal map while in a party

[Plan and status](../README.md#maps-and-navigation) · Pony Town v0.86.0 (line 4440)

## Current behavior

In a party, open Build → Settings → Use own map. Switching takes you to your own copy of the current house or island. The choice applies to both destinations for this connection. Switch it off to return to the party's copy. Save edits before leaving an instance. Empty instances expire. Inviting another player creates a separate shared instance. If the invitation expires or is declined, the original personal layout remains available until it expires.

The [server](../../src/ts/server/world.ts) chooses the instance again if membership changes during travel. Personal maps use the player's own permissions and default house save. The shared map keeps its leader, locks and settings. [Queue checks](../../src/ts/tests/server/world.spec.ts) change the party during travel and block the arrival region. The server resolves the new destination and uses a nearby free tile or the spawn area. [Travel checks](../../src/ts/tests/server/building.spec.ts) cover a guest switching parties. [Slot tests](../../src/ts/tests/server/mapSlots.spec.ts) cover restoring a guest's personal layout.

[world.ts#L1037](../../src/ts/server/world.ts#L1037) · [party.ts#L51](../../src/ts/server/services/party.ts#L51)

## Acceptance checks

- Offer a Use own map option. Enter the personal island and house without leaving the party. Turning it off must route the next visit back to the shared instance.
- Check travel in both directions, party changes and saving. Personal builds and permissions must stay separate from the shared map.
