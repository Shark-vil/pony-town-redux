# P05 · Manage individual party and map permissions

[Plan and status](../README.md#parties) · [A13](../audits/A13-social-references.md) · `msedge_FdhzrQUW9T.png`

## Before implementation

[PonyBox](../../src/ts/components/shared/pony-box/pony-box.pug) has a player menu. [ServerParty](../../src/ts/server/serverInterfaces.ts) tracks a leader, members and pending invites. [PartyFlags](../../src/ts/common/interfaces.ts) carries leader, pending and offline state. [PartyService](../../src/ts/server/services/party.ts) restricts invitations and removal to the leader.

[Building actions](../../src/ts/server/serverActions.ts) check the instance and edit lock. [Commands](../../src/ts/server/commands.ts) and [named slots](../../src/ts/server/mapSlots.ts) allow a guest to save to their own account. Loading a shared map requires leadership. Preserve these defaults until permissions are explicitly changed.

## Acceptance checks

- Open a key menu beside Player options for an accepted party member, including one who is offline. Show effective grants and update them on reconnect. Bind grants to membership in this party. Clear them on removal or disbanding.
- Support the ten controls in the capture. Check each separately with a leader, a delegate and an ordinary member.
  - **Invite members** and **Remove members** govern direct roster actions.
  - **Edit locked map** permits building while locked. **Lock/unlock map** controls the lock itself.
  - **Save map** and **Load map** govern writes from and loads into the shared instance through both commands and Manage maps. Respect [personal saves](P06-party-transfer.md) and personal map access.
  - **Rename party** controls [P04](P04-party-name.md). **Manage permissions** governs delegation. **Manage invite** controls [P02](P02-party-codes.md) separately from direct invitations. **Send notifications** governs party announcements to members.
- Offer **Give all permissions** and **Revoke all permissions** with hints explaining their scope. Prevent self-escalation, grants beyond the actor's authority, removal of the leader and changes to other parties. Keep ownership transfer exclusive to the leader.
- Apply the same checks to [builder controls](../../src/ts/components/shared/build-box/build-box.ts), player and friend menus, commands and direct server requests. Recheck delayed operations after revocation. Verify the affected clients receive the updated rights. Preserve existing wire values when extending [party updates](../../src/ts/client/clientActions.ts).
