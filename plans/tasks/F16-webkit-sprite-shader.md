# F16 · Restore WebKit sprite shader startup

[Plan and status](../README.md#confirmed-defects) · [Reproduction](../audits/dependency-migration.md#f16)

## Reproduction

Use WebKit 27.2 with WebGL available, a new profile and the production build. Sign in, select a character and use Play. On the affected renderer the game returns to Home with `Failed to get uniform location (lighting)`. The [sprite program](../../src/ts/graphics/shaders/sprite.glsl) without `USE_COLOR` writes a varying that its fragment stage never uses. WebKit enumerates the related uniform but returns no location. The [shader loader](../../src/ts/graphics/webgl/shader.ts) rejects the program.

## Acceptance

Keep the loader's checks, sprite attribute order, texture coordinates, colored overlays and separate map lighting. Check the generated shader's uniform set. In WebGL 1 and 2, draw a solid RGBA texel (64, 128, 192, 255) with nearest filtering and vertex color (0.25, 0.5, 0.75, 1). Read back the original pixel for the copy pass and (16, 64, 144, 255) for `USE_COLOR`. Repeat Play, Leave, admin and Tools with fresh browser profiles including desktop and touch-sized WebKit and verify the game in BrowserMCP.
