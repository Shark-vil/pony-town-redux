# P04 · Name a party and identify it in invitations

[Plan and status](../README.md#parties) · [A13](../audits/A13-social-references.md) · `msedge_ykZcvBI7zp.png`, `firefox_pMwbPiKsaZ.png`, `msedge_FdhzrQUW9T.png`

## Before implementation

[Party options](../../src/ts/components/shared/party-list/party-list.pug) lets players leave or hide the party. [ServerParty](../../src/ts/server/serverInterfaces.ts) has an internal instance ID. [PartyService.invite](../../src/ts/server/services/party.ts) creates a generic notification and logs success for the server.

## Acceptance checks

- Give a new lobby a default display name. Allow the leader or a member with [Rename party](P05-party-permissions.md) to edit it. Validate length and content on the server and render the name as text. Keep the party ID, membership and map instance stable.
- Invite from the player card and Friends. After successful delivery show the sender the invited character and party name. Show the recipient the inviter and same party name with the existing response controls. Verify rejected sends give no success message.
- Check rename with two members, a pending invite and a leadership transfer. Responses must still target the original party even when two parties share a display name.
