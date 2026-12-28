# I06 · Cook held food and boil water

[Plan and status](../README.md#held-items) · Pony Town v0.127.0 (line 363)

## Current behavior

The interaction list and held-item handlers have no heat source, cookware or cooking state. The build catalog has no stove.

[interfaces.ts#L448](../../src/ts/common/interfaces.ts#L448) · [playerUtils.ts#L351](../../src/ts/server/playerUtils.ts#L351) · [placeableEntities](../../src/ts/common/entities.ts#L1460)

## Acceptance checks

- Support a working stove and a pan over a fire. Cook a compatible food and boil water in a pot. Show the active heat source and item state to nearby players.
- Test removing the item early, switching off the stove and changing maps with a cooked item. Incompatible items must remain unchanged.
