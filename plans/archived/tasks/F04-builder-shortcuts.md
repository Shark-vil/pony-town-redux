# F04 · Restore building shortcuts after closing a HUD menu

[Plan and status](../README.md#confirmed-defects) · [Reproduction and cause](../audits/A14-builder-focus.md)

## Acceptance checks

- After closing Friends, Settings, Notifications or Player status by mouse or Escape, verify that Z and Y undo and redo exactly one edit per press. Repeat after placing another object and with the catalog closed.
- Preserve keyboard navigation and focus for open menus, dialogs, chat, search, map settings and slot names. Keep modified shortcuts and repeated key events from editing the map.
- Check the toolbar and a second client on a shared island. Keep the [server history and permission checks](../../src/ts/server/serverActions.ts) intact. Cover the [builder keyboard handler](../../src/ts/components/shared/build-box/build-box.ts) with a regression test and repeat the browser steps in A14.

## Local retest

In Chrome on Windows, closing each of the four menus by mouse or Escape left focus on the button. Z removed one wall segment and Y restored it without reloading. The shortcuts still worked after another edit and with the catalog closed. Enter and Space reopened each menu.

Clicking the heading of the open Settings menu moved focus to the page. Z left the wall in place. Typing in chat, search and the map name field, focusing the map time selector and pressing Ctrl+Z or Shift+Z also left the map unchanged.

Two clients on a shared island saw the same wall counts. Placement, Z, Y, toolbar Undo, toolbar Redo and Z produced 1, 0, 1, 0, 1 and 0 segments respectively. The server history and permissions were unchanged.

The [regression tests](../../src/ts/tests/client/buildBox.spec.ts) also cover key repeat, composition, dialogs and keyboard navigation. The build and type check passed. The full suite reported 3,124 passing and 25 pending.

The [panel overlap at 1000 × 640](../audits/A14-builder-focus.md#separate-layout-observation-during-the-f04-retest) remains a separate layout issue.
