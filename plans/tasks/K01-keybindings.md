# K01 · Let players remap game controls

[Plan and status](../README.md#controls) · Pony Town v0.122.0 (line 793)

## Current behavior

The input layer defines key codes and the game registers fixed bindings. Settings contain no player-editable binding map.

[input.ts#L1](../../src/ts/client/input/input.ts#L1) · [game.ts#L663](../../src/ts/client/game.ts#L663) · [interfaces.ts#L712](../../src/ts/common/interfaces.ts#L712)

## Acceptance checks

- Provide searchable bindings with keyboard layout selection, conflict feedback and reset to defaults. Save changes and use them in play after reconnecting.
- Test a remapped action on two layouts. Preserve chat typing, menu focus and existing defaults for accounts without bindings.
