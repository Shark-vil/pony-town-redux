# M07 · Add world zoom buttons to the HUD

[Plan and status](../README.md#maps-and-navigation) · Pony Town 0.131.1-alpha · live HUD and supplied screenshot

On the main map the reference has two stacked buttons on the right, distinct from map zoom. The fork exposes [world scaling](../../src/ts/client/game.ts#L595) via P and O and the [settings menu](../../src/ts/components/shared/settings-box/settings-box.pug#L25).

## Acceptance checks

- Use the buttons during play, verify the current scale in Settings and stop at 1× and 8×.
- Check the keyboard controls, the saved scale after rejoining and hidden UI mode.
- Keep compact map controls separate. Check the right edge at desktop and short viewport sizes.

## Verification

Browser MCP on Chrome, Test server, 2026-12-27. At 1389 × 620 the two 41 × 41 targets matched the right-side stack in the reference. Settings reflected all four scales and the corresponding button disabled at each limit. P and O changed the same scale. F6 hid and restored the controls. A reload and rejoin retained 3×. The original 2× was restored.

The compact map retained its zoom while the world changed from 4× to 3×. A 375 × 320 frame with the rendered controls placed both buttons beside the map without overlap. Physical touch remains untested. The [regression test](../../src/ts/tests/client/worldZoom.spec.ts) checks scale limits and persistence calls.
