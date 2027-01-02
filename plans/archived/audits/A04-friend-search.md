# A04 · Check friend search against local data

[Plan and status](../README.md#unconfirmed-issues-and-audits) · Pony Town v0.130.0 (line 36)

## Why investigate

The fork already normalizes search words and filters the friend list. The upstream note gives no failing input.

[friends-box.ts#L11](../../src/ts/components/shared/friends-box/friends-box.ts#L11) · [friends-box.ts#L205](../../src/ts/components/shared/friends-box/friends-box.ts#L205)

## How to verify

1. Search known online, offline and pinned friends using exact names, partial names, mixed case, whitespace and Cyrillic. Clear the query and change a player’s online state.
2. Record the query, anonymized fixture and expected and actual rows. Distinguish missing source data from a filter or display problem.
