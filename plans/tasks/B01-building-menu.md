# B01 · Open the building catalog from the hammer or Tab

[Plan and status](../README.md#building) · Pony Town v0.76.0 (line 5235)

## Current behavior

The BuildBox template draws a button without a click handler. Its separate list of 31 entries differs from the 25 entries in placeableEntities. The game already previews and places the selected catalog entry.

[build-box.pug#L2](../../src/ts/components/shared/build-box/build-box.pug#L2) · [build-box.ts#L32](../../src/ts/components/shared/build-box/build-box.ts#L32) · [entities.ts#L2342](../../src/ts/common/entities.ts#L2342) · [game.ts#L1028](../../src/ts/client/game.ts#L1028) · [serverActions.ts#L365](../../src/ts/server/serverActions.ts#L365)

## Acceptance checks

- Open and dismiss the catalog with the hammer button or Tab in a buildable area. Search and select by the actual item name.
- Choose the same item with the mouse and on a touch screen. The preview and placed object must match. Keep server restrictions, text entry and normal focus navigation intact.
