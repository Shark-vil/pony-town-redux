# I04 · Wrap a held item as a gift

[Plan and status](../README.md#held-items) · Pony Town v0.103.0 (line 2758)

## Current behavior

The current holiday gift awards a random toy. It cannot package a specific held item for later recovery.

[mapUtils.ts#L169](../../src/ts/server/mapUtils.ts#L169) · [playerUtils.ts#L739](../../src/ts/server/playerUtils.ts#L739) · [entities.ts#L1097](../../src/ts/common/entities.ts#L1097)

## Acceptance checks

- At a wrapping station, turn an eligible item into a wrapped gift that preserves its contents. Opening it must return the original item exactly once.
- Test handing it to someone else, reconnecting and opening it. Keep seasonal gifts and their random rewards separate.
