# E02 · Restore the live expression and head turn on rejoin

[Plan and status](../README.md#characters) · Pony Town v0.79.0 (line 5063)

## Current behavior

Character state saves facing direction and animation. It omits the live head-turn flag and permanent expression. The editor preview has its own head settings.

[playerUtils.ts#L182](../../src/ts/server/playerUtils.ts#L182) · [characterUtils.ts#L40](../../src/ts/server/characterUtils.ts#L40) · [characterUtils.ts#L100](../../src/ts/server/characterUtils.ts#L100) · [character.ts#L241](../../src/ts/components/app/character/character.ts#L241)

## Acceptance checks

- Set a permanent expression, turn the head and reconnect using the same character and server. Restore both independently of editor preview defaults.
- Check that temporary expressions expire, a different character retains its own state and older state records still load.
