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

## Verification

Browser MCP on Chrome, Test server, 2026-12-27. Tested the final client from `efef5ab` at 1389 × 620 CSS pixels and checked the same control layout in a 375 × 320 frame.

- N toggled the compact view. M returned to both starting states. Escape, Expand and Restore worked. Typing J, M and N stayed in chat. Zoom changed the map scale and Fit showed all six pins, including Harbor. The expanded overlay covered chat and the action bar.
- The nearby-player toggle changed its action hint. Changing opacity to 59%, leaving and reloading restored 59%. Reset returned the default settings. Settings live under the map gear and are stored in this browser.
- [Projection and canvas tests](../../src/ts/tests/client/minimap.spec.ts) cover movement, edge clamping, visible, hidden and off-camera characters. The [transition test](../../src/ts/tests/client/clientActions.spec.ts#L142) checks invalidation. The [server test](../../src/ts/tests/server/world.spec.ts#L75) confirms terrain excludes players.
- One rapid Leave → Play attempt after roughly 550 ms showed the HUD without a map and then returned to Home. Two subsequent joins worked, including a repeat with a three-second pause. Check connection readiness if this recurs.

The 375 × 320 check measured a copy of the rendered control layout. Physical touch and a second live account remain untested. Nearby markers cover visible characters in the current camera only. Showing distant players would require a separate privacy and server design.
