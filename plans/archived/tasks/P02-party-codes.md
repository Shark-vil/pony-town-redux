# P02 · Manage party invite codes and join by code

[Plan and status](../README.md#parties) · Pony Town v0.118.5 (line 1179) · v0.125.8 (line 508)

## Current behavior

[Party options](../../src/ts/components/shared/party-list/party-list.pug) lets the leader and delegated members create, replace and revoke a one-hour code. [Friends settings](../../src/ts/components/shared/friends-box/friends-box.pug) and [`/joinparty`](../../src/ts/server/commands.ts) use [PartyService.join](../../src/ts/server/services/party.ts). Check the full flow with [one-person parties](P01-solo-party.md) once available.

[party.ts#L125](../../src/ts/server/services/party.ts#L125) · [party.ts#L269](../../src/ts/server/services/party.ts#L269) · [commands.ts#L174](../../src/ts/server/commands.ts#L174)

## Acceptance checks

- Let a leader create, replace and revoke a shareable code. Accept the same code from a join dialog or `/joinparty`. Preserve direct invitations.
- Test revoked and expired codes, a full party, hidden players, role changes and disbanding. Apply server membership rules and rate limits to both entry points.
