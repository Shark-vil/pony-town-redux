# E05 · Choose upper and lower side manes

[Plan and status](../README.md#characters) · Pony Town v0.131.0 (line 7)

## Current behavior

The current style fields and draw calls cover the main and back mane. Neither upper nor lower side manes have independent selections.

[compressPony.ts#L124](../../src/ts/common/compressPony.ts#L124) · [ponyDraw.ts#L726](../../src/ts/client/ponyDraw.ts#L726) · [ponyDraw.ts#L776](../../src/ts/client/ponyDraw.ts#L776)

## Acceptance checks

- Equip each side section alone or together, recolor it and remove it independently. Check layering with ears, accessories and head turns using original or project-provided sprites.
- Verify that older characters retain their appearance and new choices survive editing, saving and reconnecting. Review [A01](../audits/A01-character-saves.md) before changing serialization.
