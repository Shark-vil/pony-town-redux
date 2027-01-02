# M04 · Set the season of a private house or island

[Plan and status](../README.md#maps-and-navigation) · Pony Town v0.80.0 (line 4965)

## Current behavior

The owner or party leader sets the season and time in Build → Settings. Auto follows the server. Spring, Summer, Fall and Winter apply only to this map. Time choices include Day, Night, Sunrise, Sunset and Pause time. The last captures the server clock when selected. Lighting and the clock use the selected hour while movement and animations keep advancing. The administrator's global `/season` command is unchanged.

The [client](../../src/ts/client/clientActions.ts) applies environment changes on map entry and shared updates. [Saves](../../src/ts/server/serverMap.ts) include settings for both default and named layouts. Old records use the server defaults. The [tests](../../src/ts/tests/server/building.spec.ts) cover a second client, invalid values, an independent island and restoration.

[commands.ts#L1084](../../src/ts/server/commands.ts#L1084) · [world.ts#L226](../../src/ts/server/world.ts#L226) · [serverMap.ts#L31](../../src/ts/server/serverMap.ts#L31)

## Acceptance checks

- Let an authorized builder set a season for a private map and expose the choice in the building controls. Preserve the separate administrator operation.
- Verify the season for a second visitor and after a reload. Another party and the main map must retain their original seasons.
