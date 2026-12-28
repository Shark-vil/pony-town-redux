# B07 · Preview and paint a floor area by dragging

[Plan and status](../README.md#building) · Pony Town v0.67.0 (line 5630)

## Current behavior

The shovel submits a single tile on click. The larger brush in the same input handler belongs to the beta editor.

[game.ts#L1073](../../src/ts/client/game.ts#L1073) · [serverActions.ts#L665](../../src/ts/server/serverActions.ts#L665)

## Acceptance checks

- Preview a rectangle while dragging with the shovel. Release to paint it or cancel to leave the floor untouched. Keep single-tile placement.
- Test both drag directions, touch input and a selection crossing the boundary. The server must enforce map bounds and allowed floor types. Houses also enforce editable bounds and tile locks.
- On editable islands, paint across water, scenery and the house entrance in one drag. Undo restores each tile's previous material.
