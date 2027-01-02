# S04 · Show note and party badges in the friend menu

[Plan and status](../README.md#players-and-friends) · [A13](../audits/A13-social-references.md) · `msedge_g3F1F0N3DI.png`, `msedge_TEbB7WmHpV.png`

## Before implementation

The [friend row](../../src/ts/components/shared/friends-box/friends-box.pug) already shows a note tooltip. Its menu header supports Friend, Pinned and Offline. [FriendsBox.isInParty](../../src/ts/components/shared/friends-box/friends-box.ts) always returns false and the shared invite/remove button always sends InviteToParty. [PonyBox](../../src/ts/components/shared/pony-box/pony-box.ts) already distinguishes pending and accepted players using [party membership](../../src/ts/client/partyUtils.ts).

## Acceptance checks

- Show the saved note indicator and **In your party** beside Friend in the menu header. Reuse the private note and show its text on hover or focus. Check editing, cancellation and deletion against the row tooltip.
- Match the current friend entity to the live roster. Check pending, accepted, removed and reconnected members, including duplicate character names. Keep the badge current with the menu open.
- Offer Invite only for eligible targets. When offering removal, check permissions and send RemoveFromParty. Verify the resulting roster from both clients.
