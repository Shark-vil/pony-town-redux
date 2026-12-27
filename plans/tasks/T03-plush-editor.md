# T03 · Customize and save plush toys separately

[Plan and status](../README.md#toys) · Pony Town v0.110.0 (line 2008)

## Current behavior

The game selects a fixed toy ID. The character editor and account storage have no separately editable plush designs.

[playerUtils.ts#L604](../../src/ts/server/playerUtils.ts#L604) · [select-toy-modal.ts#L71](../../src/ts/components/shared/select-toy-modal/select-toy-modal.ts#L71) · [db.ts#L96](../../src/ts/server/db.ts#L96)

## Acceptance checks

- Create, name, edit and save a plush design independently of a character. Equip the same saved design on another character and verify it on a second client.
- Use original or project-provided artwork. Keep existing collected toys usable and ensure that removing a design never deletes a character.
