# T02 · Open the toy picker from a stash or action

[Plan and status](../README.md#toys) · Pony Town v0.101.0 (line 2948)

## Current behavior

The settings menu opens the existing picker. A toy stash cycles to the next toy on the server. The action list lacks a picker action.

[settings-box.ts#L297](../../src/ts/components/shared/settings-box/settings-box.ts#L297) · [mainMap.ts#L46](../../src/ts/server/maps/mainMap.ts#L46) · [playerUtils.ts#L707](../../src/ts/server/playerUtils.ts#L707) · [buttonActions.ts#L305](../../src/ts/client/buttonActions.ts#L305)

## Acceptance checks

- Open the same picker from a stash and from a selectable action. Cancel without changing the current toy and preserve access to existing special choices.
- Verify the confirmed toy against the server collection and check both entry points with an empty collection.
