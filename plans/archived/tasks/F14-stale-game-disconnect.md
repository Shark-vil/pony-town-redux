# F14 · Ignore disconnects from a previous game

[Plan and status](../README.md#confirmed-defects) · [Reproduction](../audits/dependency-migration.md#f13)

## Reproduction

In a fresh development tab use Play, leave through Settings and use Play again before the first WebSocket has finished closing. The timing depends on the transport. Both join requests returned 200 in the observed runs. The old close event reached [ClientActions](../../src/ts/client/clientActions.ts) while the new socket was connected. The minimap disappeared and [GameService](../../src/ts/components/services/gameService.ts) ended the second game ten seconds later.

## Acceptance

A late disconnect from the first game must leave the new map, player, command access and connection intact. Preserve cleanup on actual leave and loss of the active socket. Keep version rejection, reconnect, admin and [workload](../../src/ts/tools/perf-workload.ts) behavior. Add a deterministic regression check and exercise quick re-entry in BrowserMCP beyond the disconnect timeout.
