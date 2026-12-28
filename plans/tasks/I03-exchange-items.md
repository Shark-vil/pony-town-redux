# I03 · Exchange two held items by mutual agreement

[Plan and status](../README.md#held-items) · Pony Town v0.91.0 (line 3923)

## Current behavior

There is no two-player item offer in the action list. The hold helpers update one entity at a time.

[interfaces.ts#L856](../../src/ts/common/interfaces.ts#L856) · [playerUtils.ts#L589](../../src/ts/server/playerUtils.ts#L589) · [pony-box.pug#L55](../../src/ts/components/shared/pony-box/pony-box.pug#L55)

## Acceptance checks

- In Player options, show Exchange items with an explanation when unavailable, as in [A13](../audits/A13-social-references.md) at 07:12:32.
- Show both items before acceptance. Recheck both players and items on the server, then swap both together or leave both untouched.
- Test decline, a changed item, a lock, different maps and repeated acceptance. Reuse the offer flow from [I02](../tasks/I02-give-item.md) when available.
