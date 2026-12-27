# W03 · Add a library with reading and lecture rooms

[Plan and status](../README.md#world-locations) · Pony Town v0.100.0 (line 2991)

## Current behavior

The registered destinations and main-map entrances have no library, reading room or lecture room.

[start.ts#L35](../../src/ts/server/start.ts#L35) · [mainMap.ts#L1935](../../src/ts/server/maps/mainMap.ts#L1935) · [world.ts#L1006](../../src/ts/server/world.ts#L1006)

## Acceptance checks

- Create an original library with an accessible entrance, reading area, lecture space and return route.
- Check transitions, furniture collision, seating and reconnecting from the interior. Two visitors must reach the same public space.
