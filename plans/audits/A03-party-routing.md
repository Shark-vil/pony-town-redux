# A03 · Check party routing during map changes

[Plan and status](../README.md#unconfirmed-issues-and-audits) · Pony Town v0.96.7 (line 3349)

## Why investigate

The fork selects private instances using a party ID or an account ID. [Use own map](../tasks/M03-personal-map.md) lets a party member visit a personal instance. The [two-party browser check](island-builder-verification.md#two-parties) verified isolation and a guest switching between personal and shared islands. Leader transfer and reconnect still need checking together with the expected instance and its saved layout.

[world.ts#L984](../../src/ts/server/world.ts#L984) · [world.ts#L1037](../../src/ts/server/world.ts#L1037) · [party.ts#L51](../../src/ts/server/services/party.ts#L51)

## How to verify

1. Give two parties distinct layouts on a test server. Enter the island and house, transfer leadership, leave, rejoin and reconnect.
2. Compare expected and actual instance IDs and visible objects at each step. Record the first incorrect transition. Keep the optional route in [M03](../tasks/M03-personal-map.md) separate.
3. Use the existing **Promote to party leader** menu action for the baseline. Check the [P06 ownership and save cases](../tasks/P06-party-transfer.md#acceptance-checks) before adding the dedicated button. Record live edits and each account's saved layouts separately.
