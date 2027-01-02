# B02 · Select house tools directly with the keyboard

[Plan and status](../README.md#building) · Pony Town v0.58.0 (line 5960)

## Current behavior

The game cycles tools and has actions for placement and tiles. Its keyboard handlers do not select the four individual tools. Ctrl+F already has a separate binding.

[game.ts#L683](../../src/ts/client/game.ts#L683) · [buttonActions.ts#L324](../../src/ts/client/buttonActions.ts#L324) · [playerUtils.ts#L884](../../src/ts/server/playerUtils.ts#L884)

## Acceptance checks

- In a buildable area use F for the hammer, G for the broom, Q for the shovel and T for the saw. Show the active tool after selection.
- Check all four bindings with chat, the character editor and the build menu open. Typing and modified shortcuts must still work.
