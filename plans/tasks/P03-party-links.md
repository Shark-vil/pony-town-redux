# P03 · Open a party invitation from a shared link

[Plan and status](../README.md#parties) · Pony Town v0.126.3 (line 427)

## Current behavior

The app handles account return parameters. No route takes an invite link through sign-in and into the party join flow.

[app.ts#L169](../../src/ts/components/app/app.ts#L169) · [party.ts#L125](../../src/ts/server/services/party.ts#L125)

## Acceptance checks

- Open a link while playing and from the home page. Show the intended party and request confirmation before joining, including after sign-in.
- Reuse the invite checks from [P02](../tasks/P02-party-codes.md). A revoked or expired link must leave the current party and server unchanged.
