# B01 · Open the building catalog from the hammer or Tab

[Plan and status](../README.md#building) · Pony Town v0.76.0 (line 5235)

## Current behavior

On a private map, open [Build](../../src/ts/components/shared/build-box/build-box.pug) with the hammer button or Tab. [BuildBox](../../src/ts/components/shared/build-box/build-box.ts) filters the shared [object list](../../src/ts/common/entities.ts). Choose a category or press Enter to search. The catalog groups related finishes under one card. Open the color, season or rotation buttons below a preview. Compact mode combines these choices in Options. The search field filters names and the counters show totals for the entire map.

## Acceptance checks

- Open and dismiss the catalog with the hammer button or Tab in a buildable area. Search and select by the actual item name.
- Choose the same item with the mouse and on a touch screen. The preview and placed object must match. Keep server restrictions, text entry and normal focus navigation intact.
