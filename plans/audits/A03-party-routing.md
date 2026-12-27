# A03 · Check party routing during map changes

[Plan and status](../README.md#unconfirmed-issues-and-audits) · Pony Town v0.96.7 (line 3349)

## Why investigate

The fork selects private instances using a party ID or an account ID. It has no equivalent of the optional personal route yet. A different route can be correct after leaving a party.

[world.ts#L984](../../src/ts/server/world.ts#L984) · [world.ts#L1037](../../src/ts/server/world.ts#L1037) · [party.ts#L51](../../src/ts/server/services/party.ts#L51)

## How to verify

1. Give two parties distinct layouts on a test server. Enter the island and house, transfer leadership, leave, rejoin and reconnect.
2. Compare expected and actual instance IDs and visible objects at each step. Record the first incorrect transition. Keep the optional route in [M03](../tasks/M03-personal-map.md) separate.
