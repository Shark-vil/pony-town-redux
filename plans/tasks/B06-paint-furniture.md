# B06 · Recolor placed furniture with a brush

[Plan and status](../README.md#building) · Pony Town v0.62.0 (line 5777)

## Current behavior

The catalog lists red, blue and green cushions as distinct types. Player actions offer placement and removal without an in-place color change.

[entities.ts#L2342](../../src/ts/common/entities.ts#L2342) · [interfaces.ts#L1150](../../src/ts/common/interfaces.ts#L1150) · [serverActions.ts#L339](../../src/ts/server/serverActions.ts#L339)

## Acceptance checks

- Use the brush on an existing cushion to cycle its supported colors while preserving location and object count. Leave unsupported objects untouched.
- Check the new color on another client and after saving and reloading. Reject edits without build permission.
