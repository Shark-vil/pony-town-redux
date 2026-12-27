# B05 · Clone furniture with the wand

[Plan and status](../README.md#building) · Pony Town v0.58.0 (line 5959)

## Current behavior

The hammer takes its type from the catalog. There is no player action to sample a placed object and start a copy.

[game.ts#L1028](../../src/ts/client/game.ts#L1028) · [interfaces.ts#L1150](../../src/ts/common/interfaces.ts#L1150) · [serverActions.ts#L365](../../src/ts/server/serverActions.ts#L365)

## Acceptance checks

- Select existing furniture with the clone tool and preview an independent copy of the same variant. Cancel without altering the source.
- Confirm the normal placement limit, bounds, allowed types and house lock apply. A full house must reject the copy.
