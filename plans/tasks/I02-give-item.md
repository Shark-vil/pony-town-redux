# I02 · Give a held item to another player

[Plan and status](../README.md#held-items) · Pony Town v0.64.0 (line 5723)

## Current behavior

The player menu offers social actions. Existing item interactions give objects from the environment, with no player-to-player handoff.

[pony-box.pug#L55](../../src/ts/components/shared/pony-box/pony-box.pug#L55) · [interfaces.ts#L856](../../src/ts/common/interfaces.ts#L856) · [playerUtils.ts#L351](../../src/ts/server/playerUtils.ts#L351)

## Acceptance checks

- In Player options, show Give item with an explanation when unavailable, as in [A13](../audits/A13-social-references.md) at 07:12:32.
- Offer an eligible held item to a nearby player with empty hands. On acceptance transfer it once and show the result to both players.
- Decline, walk away, disconnect or change the offered item before accepting. Retain both players’ items on failure and respect locks and interaction restrictions.
