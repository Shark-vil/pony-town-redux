# B04 · Move furniture with the crowbar

[Plan and status](../README.md#building) · Pony Town v0.58.0 (line 5958)

## Current behavior

Choose Move or press V. The [client](../../src/ts/client/game.ts) previews the selected object with its current direction and season. The [server](../../src/ts/server/serverActions.ts) keeps the source until the destination passes placement checks. See [shared editing](../audits/D04-local-verification.md#shared-editing) and [fence verification](../audits/A11-island-gaps.md#local-verification).

## Acceptance checks

- Pick up an editable object with the move tool, preview its new position and commit or cancel. Moving at the object limit must work.
- Verify that an invalid destination, a lost lock permission or a disconnect leaves the original object intact. Other clients must see exactly one copy.
