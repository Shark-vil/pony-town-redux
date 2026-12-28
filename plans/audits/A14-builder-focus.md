# A14 · Why does Z stop undoing edits until the player rejoins?

[Plan](../README.md#unconfirmed-issues-and-audits) · [Building history](../tasks/B03-building-history.md) · [F04](../tasks/F04-builder-shortcuts.md)

## Reproduced on `bd30a5a`

On the local Test server in Chrome, an ordinary account on a private island could still undo with the toolbar while the keyboard shortcut failed. No other player edited the island.

1. Open the builder and place one wall segment. Press Z and then Y. The wall count goes from 1 to 0 and back to 1.
2. Open Friends and press Escape. Press Z again. The expected count is 0. The observed count stays at 1 and the Friends button retains keyboard focus.
3. Click the **Objects / Walls** counters in the builder and press Z. Focus returns to the page and the count drops to 0. Y restores the segment.
4. Repeat step 2 and reload the tab instead. Rejoin the same live island. The wall count is still 1 and Z reduces it to 0.

Closing Notifications, Player status or Settings with a second click also left focus on a button and blocked Z. A subsequent canvas edit did not restore the shortcut. Clicking the Undo arrow worked, but Y still failed with Friends focused. BrowserMCP independently showed that Tab moved focus to Toggle chat after closing Friends instead of opening the builder.

## Cause

[Dropdown.close](../../src/ts/components/shared/directives/dropdown.ts) restores focus to its trigger. [MouseController.mousedown](../../src/ts/client/input/mouse.ts) prevents the browser's default focus change on the canvas. The [builder](../../src/ts/components/shared/build-box/build-box.ts) also prevents focus changes on tool buttons and only blurs its search input.

[isGameShortcut](../../src/ts/client/htmlUtils.ts) accepts events from the page body or canvas. A key targeted at a button therefore exits `BuildBox.keydown` before it reaches `history`. The [toolbar](../../src/ts/components/shared/build-box/build-box.pug) calls `history` directly. Both paths otherwise use the same [server history](../../src/ts/server/serverActions.ts).

A failed toolbar undo is a different symptom. Check the active map, last builder, remaining history and editing permissions separately.

## Separate layout observation during the F04 retest

At 1000 × 640 in Chrome, open Map Settings in the building catalog and then open the HUD Settings menu. The building panel overlaps and darkens the lower part of the menu. The menu stays open. F04 leaves the panel layout unchanged.
