# I01 · Lock the item currently held

[Plan and status](../README.md#held-items) · Pony Town v0.122.0 (line 792) · v0.123.1 (line 717)

## Current behavior

Picking up an item replaces the current hold value. There is no lock state, lock action or command. F10 is defined in the input enum only.

[playerUtils.ts#L589](../../src/ts/server/playerUtils.ts#L589) · [playerUtils.ts#L854](../../src/ts/server/playerUtils.ts#L854) · [input.ts#L87](../../src/ts/client/input/input.ts#L87) · [commands.ts#L174](../../src/ts/server/commands.ts#L174)

## Acceptance checks

- Support `/lockheld`, `/unlockheld`, an action and F10 with visible lock feedback. Reject accidental replacement and single drops on the server.
- Test a second pickup, empty hands, explicit `/drop` and a deliberate double drop. Do not consume a pickup or award collection credit for a rejected change.
