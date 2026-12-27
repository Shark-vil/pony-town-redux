# M01 · Load a saved house when its instance is created

[Plan and status](../README.md#maps-and-navigation) · Pony Town v0.55.3 (line 6100)

## Current behavior

The manual `/loadhouse` command reads `account.savedMap`. The instance creation path constructs the default house and does not read that save.

[commands.ts#L476](../../src/ts/server/commands.ts#L476) · [world.ts#L1006](../../src/ts/server/world.ts#L1006) · [houseMap.ts#L18](../../src/ts/server/maps/houseMap.ts#L18)

## Acceptance checks

- Save a distinctive layout, let the instance expire and re-enter. Restore it once for the owner, or for the party leader in a shared house. A returning visitor must never overwrite live edits.
- Test no save, an unreadable save and a guest entering first. Preserve the stored data on failure and keep manual loading available.
