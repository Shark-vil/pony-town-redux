# P06 · Transfer the party and live island from the member card

[Plan and status](../README.md#parties) · [A13](../audits/A13-social-references.md) · `msedge_FdhzrQUW9T.png` shows the offline state. The online action and save rules come from the user's instructions.

## Before implementation

[PonyBox](../../src/ts/components/shared/pony-box/pony-box.ts) already offers Promote to party leader inside [Player options](../../src/ts/components/shared/pony-box/pony-box.pug). Its eligibility check includes accepted members regardless of connection state. [PlayerAction.PromotePartyLeader](../../src/ts/server/serverActions.ts) reaches [PartyService.promoteLeader](../../src/ts/server/services/party.ts), which checks the leader, membership, self and offline state, changes the leader and broadcasts the roster.

[findOrCreateMapForClient](../../src/ts/server/world.ts) routes the shared island and house by party ID. [isMapGuest](../../src/ts/server/serverMap.ts) checks the current leader and personal route. [Map commands](../../src/ts/server/commands.ts) and [manageMapSlot](../../src/ts/server/mapSlots.ts) use the acting account's saves.

## Acceptance checks

- Select a member from the party portraits. Show the leader a third button beside Player options and [Permissions](P05-party-permissions.md) only for another accepted, connected member. Use the current [PartyMember](../../src/ts/common/interfaces.ts) state even for a portrait from another map. An offline member retains the first two controls. Identify the action as transferring leadership of the party and its current island.
- Reuse the existing promotion action. Recheck the actor and target on the server. Reject stale clicks after disconnect, removal or a competing transfer. Granting all permissions alone must never transfer leadership.
- With two clients on a locked island, make an unsaved edit and transfer leadership. Both see the new crown and Party leader tooltip. Keep the same live island, house, guests, edits and lock. The new leader can control the map immediately. The former leader has only member rights. Check both directions, reconnect and [Use own map](M03-personal-map.md).
- Seed each account with distinct house and island saves and named slots. Transfer alone must never copy, move, overwrite or expose another account's saves, names or revisions. Check both accounts after rejoining. Each can list and manage only its own slots. An authorized save writes the live layout to the actor's account. An authorized load uses the actor's own data.

Run [A03](../audits/A03-party-routing.md) and extend [promotion](../../src/ts/tests/server/services/party.spec.ts), [routing](../../src/ts/tests/server/building.spec.ts) and [slot](../../src/ts/tests/server/mapSlots.spec.ts) checks.
