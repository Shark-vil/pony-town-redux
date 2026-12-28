# E01 · Open the in-game character editor with J

[Plan and status](../README.md#characters) · Pony Town v0.84.0 (line 4751)

## Baseline

Edit Character already opens the modal through settings. The game declares KEY_J but has no binding to that existing action.

[settings-box.ts#L306](../../src/ts/components/shared/settings-box/settings-box.ts#L306) · [app.ts#L179](../../src/ts/components/app/app.ts#L179) · [game.ts#L663](../../src/ts/client/game.ts#L663) · [input.ts#L42](../../src/ts/client/input/input.ts#L42)

## Acceptance checks

- Press J during play to open the existing editor once. Use the same eligibility checks as the menu action.
- Typing J in chat, a search field or another modal must not open the editor. Verify that the original menu still works.

## Verification

On Test server in Chrome, J opened one editor. A second J in the dialog left one editor open. Closing it and choosing Settings → Edit Character (J) opened the same modal. Typing `jmn` in chat kept the letters in the input. Typing in toy search filtered the grid without triggering game shortcuts.
