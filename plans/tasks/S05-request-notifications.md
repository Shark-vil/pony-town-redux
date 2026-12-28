# S05 · Group requests under a notification bell and confirm acceptance

[Plan and status](../README.md#players-and-friends) · [A13](../audits/A13-social-references.md) · `msedge_g0baFqAvdq.png`, `msedge_PuUCADYPfT.png`, `firefox_pMwbPiKsaZ.png`

## Before implementation

[NotificationList](../../src/ts/components/shared/notification/notification-list.pug) pages individual portraits. [NotificationItem](../../src/ts/components/shared/notification/notification-item.ts) handles acceptance, rejection and ignoring the sender. [FriendsService.acceptInvitation](../../src/ts/server/services/friends.ts) updates both lists and tells the sender the request was accepted. The recipient lacks the matching added-friend message.

## Acceptance checks

- Open the existing [notification queue](../../src/ts/client/gameUtils.ts) from a HUD bell with a pending count. Show portraits, names and actions for friend requests and [party invitations](P04-party-name.md). Keep other confirmation types usable.
- Handle simultaneous requests, expiry, cancellation and repeated clicks. Count each pending request once. Dismissing a single invitation must keep ignoring the player a separate choice.
- Confirm a successful friendship once to the recipient and once to the sender. Check both tags, lists and the count. A declined or expired request must produce no success message.
