# B05 · Clone furniture with the wand

[Plan and status](../README.md#building) · Pony Town v0.58.0 (line 5959)

## Current behavior

Choose Clone in the [building panel](../../src/ts/components/shared/build-box/build-box.pug) and select a placed object. The [client](../../src/ts/client/game.ts) copies its type and fixed season into the hammer preview. The [server](../../src/ts/server/serverActions.ts) applies normal placement checks to each copy. See [fence verification](../audits/A11-island-gaps.md#local-verification).

## Acceptance checks

- Select existing furniture with the clone tool and preview an independent copy of the same variant. Cancel without altering the source.
- Confirm the normal placement limit, bounds, allowed types and house lock apply. A full house must reject the copy.
