# E03 · Export an animated GIF from the character editor

[Plan and status](../README.md#characters) · Pony Town v0.92.0 (line 3860)

## Current behavior

The player editor saves animation frames to a PNG strip. A separate tools endpoint can encode GIFs, but the player export menu does not offer this format.

[character.pug#L250](../../src/ts/components/app/character/character.pug#L250) · [character.ts#L1037](../../src/ts/components/app/character/character.ts#L1037) · [api-tools.ts#L121](../../src/ts/server/routes/api-tools.ts#L121)

## Acceptance checks

- Export a playable animated GIF for the selected preview animation and zoom. Verify frame timing, transparency and framing in an independent viewer.
- Preserve PNG export and provide a clear failure state if encoding is unavailable. Keep developer-only endpoints private.
