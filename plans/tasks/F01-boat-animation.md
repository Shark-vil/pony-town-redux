# F01 · Keep the harbor boat visible throughout its animation

[Index](../README.md#confirmed-defects) · [Reproduction](../audits/A08-harbor-boat.md)

Use a shared [looping frame calculation](../../src/ts/common/utils.ts#L239) for [bobbing entities](../../src/ts/common/worldMap.ts#L584), [boat tiles](../../src/ts/client/tileUtils.ts#L596) and the [wake](../../src/ts/common/mixins.ts#L295). Preserve the original speed, height sequence, artwork and island trigger.

## Acceptance checks

- Check every frame of the hull, bow, rope, sail, deck and wake at normal, epoch-sized and negative clock values in the [world map test](../../src/ts/tests/client/worldMap.spec.ts).
- Repeat the stationary pier observation in the browser. The hull should remain visible across multiple complete cycles.

## Verification

The regression test failed on the previous implementation and passed on `02690fe`. After rebuilding the local service, Browser MCP showed the hull in all 40 samples on the main pier. The camera settled slightly lower on rejoin, so the grid started at 26% of canvas height to track the same wood panel. A separate 20-sample check at the original point (37% across, 26% down) also showed wood throughout. The island crossing was not exercised.
