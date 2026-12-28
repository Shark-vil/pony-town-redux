# S03 · Offer a 15-minute hide and a confirmed block action

[Plan and status](../README.md#players-and-friends) · [A13](../audits/A13-social-references.md) · `firefox_75ALDdr7jS.png`, `firefox_nf0dklzTS6.png`, `msedge_THoCcQGxxw.png`

## Before implementation

[Player options](../../src/ts/components/shared/pony-box/pony-box.pug) offers ignore, 24-hour hide and permanent hide. [PonyBox.hidePlayer](../../src/ts/components/shared/pony-box/pony-box.ts) takes days. [ServerActions.playerAction](../../src/ts/server/serverActions.ts) clamps positive durations to at least [one hour](../../src/ts/common/constants.ts). Zero means permanent. [HidingService.requestHide](../../src/ts/server/services/hiding.ts) rejects friends and party members. The [friend menu](../../src/ts/components/shared/friends-box/friends-box.pug) lacks Block.

## Acceptance checks

- Label the gear Player options for hover and assistive technology. Offer Hide for 15 minutes alongside 24 hours. Check actual server expiry before and after each interval and across reconnects. Preserve the permanent value and [existing hide checks](../../src/ts/tests/server/services/hiding.spec.ts).
- Offer Block… from both menus. Identify the target, explain the effect and allow cancellation. The screenshots stop at the menu. Establish the intended effect on friendship and party membership before implementing confirmation. Never silently remove either relationship.
- Revalidate identity, relationship and limits on confirmation. Check both players' views, cancellation, stale requests and recovery through account settings.
