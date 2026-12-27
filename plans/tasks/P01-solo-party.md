# P01 · Create and keep a one-person party

[Plan and status](../README.md#parties) · Pony Town v0.118.5 (line 1181)

## Current behavior

PartyService creates a party during an invitation and destroys it when at most one member or pending invite remains.

[party.ts#L163](../../src/ts/server/services/party.ts#L163) · [party.ts#L232](../../src/ts/server/services/party.ts#L232) · [party.ts#L265](../../src/ts/server/services/party.ts#L265)

## Acceptance checks

- Create a party without inviting anyone. Keep the leader and party options available when the last guest leaves.
- Verify that explicit disbanding still cleans up the party, and that another player can join after the party returns to one member.
