# A08 · Reproduce the flickering harbor boat

[Index](../README.md#unconfirmed-issues-and-audits) · [Fix](../tasks/F01-boat-animation.md)

Reproduced on `9015ccb`, 2026-12-27, Browser MCP, localhost:8090 Test server, 1920 × 852 drawing buffer.

1. Stand on the wooden pier south of the [main harbor boat](../../src/ts/server/maps/mainMap.ts#L2011). Keep the camera stationary.
2. Watch the hull for several cycles. Expect the boat to bob continuously with the water.
3. The boat repeatedly disappeared while the dock and its sign remained visible. A 30 × 6 sample grid inside the hull showed water in 30 of 40 samples taken at least 65 ms apart. The sampled area started at 26% of canvas width and 21% of height, spanning 16% × 5.6% of the drawing buffer.

At six frames per second, the [world clock](../../src/ts/server/world.ts#L138) produced a frame number around 10.79 billion. Signed 32-bit conversion before taking the remainder gave negative array indices on three of four frames. The deck height became undefined and the bobbing parts received invalid vertical coordinates. A regression test reproduced the missing height before the fix.
