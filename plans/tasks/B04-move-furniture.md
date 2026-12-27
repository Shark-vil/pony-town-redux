# B04 · Move furniture with the crowbar

[Plan and status](../README.md#building) · Pony Town v0.58.0 (line 5958)

## Current behavior

Players can place and remove furniture. Moving a selected entity is restricted to the moderator editor.

[game.ts#L1023](../../src/ts/client/game.ts#L1023) · [serverActions.ts#L339](../../src/ts/server/serverActions.ts#L339) · [serverActions.ts#L712](../../src/ts/server/serverActions.ts#L712)

## Acceptance checks

- Pick up an editable object with the move tool, preview its new position and commit or cancel. Moving at the object limit must work.
- Verify that an invalid destination, a lost lock permission or a disconnect leaves the original object intact. Other clients must see exactly one copy.
