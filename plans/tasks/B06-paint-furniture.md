# B06 · Recolor placed furniture with a brush

[Plan and status](../README.md#building) · Pony Town v0.62.0 (line 5777)

## Current behavior

Choose Color objects in the [building panel](../../src/ts/components/shared/build-box/build-box.pug). Each click cycles the [variants](../../src/ts/common/entities.ts) of a cushion, cushioned seat, armchair, sofa, bed, crate or lockbox. For a custom fabric the brush cycles the 162 swatches. A small crate with a fixed season or vertical orientation keeps its finish because the other crate cannot represent those settings. The [server](../../src/ts/server/serverActions.ts) checks the source, position and group. See the [shared cushion test](../audits/D04-local-verification.md#shared-editing) and [storage checks](../audits/A11-island-gaps.md#local-verification).

## Acceptance checks

- Use the brush on an existing cushion to cycle its supported colors while preserving location and object count. Leave unsupported objects untouched.
- Check the new color on another client and after saving and reloading. Reject edits without build permission.
