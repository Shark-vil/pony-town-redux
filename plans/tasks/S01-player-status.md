# S01 · Set a player status and highlight players looking for chat or roleplay

[Plan and status](../README.md#players-and-friends) · [A13](../audits/A13-social-references.md) · `firefox_AFCGVsZdeU.png`, `msedge_HewVaXmCeJ.png`

## Before implementation

[MenuBar.setStatus](../../src/ts/components/shared/menu-bar/menu-bar.ts) changes the hidden setting. [PonyBox](../../src/ts/components/shared/pony-box/pony-box.ts) reads AFK from [EntityPlayerState](../../src/ts/common/interfaces.ts). The [game HUD](../../src/ts/components/app/app.pug) lacks the manual status selector and highlight switches.

## Acceptance checks

- Offer Online, Looking for chat, Looking for roleplay, Away and Busy from the HUD. Show the current icon there and the selected player's status on their card. Check another client and [Friends](S02-friend-presence.md) after each change.
- Allow each viewer to toggle chat and roleplay highlighting independently. Test both, either and neither against visible players. Respect hidden players, Show as offline and automatic AFK transitions.
- Validate updates on the server. Test reconnect, character changes and existing accounts with no preference. Keep the control reachable beside notifications on narrow screens.
