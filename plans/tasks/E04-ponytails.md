# E04 · Select a ponytail independently of the back mane

[Plan and status](../README.md#characters) · Pony Town v0.77.0 (line 5194)

## Current behavior

The saved appearance and renderer have mane and backMane selections. They do not expose an independent ponytail slot.

[compressPony.ts#L124](../../src/ts/common/compressPony.ts#L124) · [ponyDraw.ts#L387](../../src/ts/client/ponyDraw.ts#L387) · [ponyDraw.ts#L726](../../src/ts/client/ponyDraw.ts#L726)

## Acceptance checks

- Choose, recolor and clear a ponytail without replacing the back mane. Verify the layers facing both ways and in motion with original or project-provided art.
- Check older appearances and a new save, reload and export cycle. Preserve existing style IDs. Review [A01](../audits/A01-character-saves.md) before modifying the appearance format.
