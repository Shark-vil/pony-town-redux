# M06 · Expand the minimap and add landmark navigation

[Plan and status](../README.md#maps-and-navigation) · [Pony Town 0.131.1-alpha live comparison](../audits/A07-browser-comparison.md#live-minimap-controls)

## Work sequence

1. Extend the [existing overlay](../../src/ts/components/shared/minimap-box/minimap-box.ts) with compact and expanded views. Keep world zoom independent. Update Help and keyboard hints.
2. Mark local [main map destinations](../../src/ts/server/maps/mainMap.ts#L1587) and indicate offscreen locations. Use only already visible local players for optional markers. Keep the terrain protocol unchanged.
3. Compare in Chrome, then check [E01](E01-editor-key.md) and [T01](T01-toy-search.md) as independent menu changes. Keep map storage under [M02](M02-map-slots.md) and run [A02](../audits/A02-house-saves.md) before changing saves.

## Acceptance checks

- Toggle the compact map with N. From hidden and compact, press M twice and verify the previous state returns. Offer pointer controls and Escape. Ignore text input and dialogs.
- Zoom and fit without changing world scale. Follow movement, clamp edge indicators and keep controls reachable on short screens.
- Hide nearby markers without hiding the local player or locations. Exclude hidden characters. Never request additional player positions.
- Check a map transition and compare the overlay with the normal HUD. Record any multiplayer and device checks still outstanding.
