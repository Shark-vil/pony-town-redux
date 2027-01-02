# F18 · Preserve queued map updates for each player

[Plan and status](../README.md#confirmed-defects) · [Reproduction](../audits/queued-map-updates.md)

A map publication refreshes the connected clients together. Keep each outgoing binary frame intact until the transport finishes sending it, even if another player receives a different frame first. Preserve the existing packet layout, text handling, version handshake and socket cancellation.

## Acceptance

Run the [loopback regression](../../tools/pending-socket.test.cjs) on a fresh install and after repeating postinstall. Check that each player sees the correct bytes while the first write waits. Repeat publication and rollback from Play with two sessions. Check the consoles, updated map dimensions and the other player. Repeat the [protocol](../../src/ts/tests/server/protocolCompatibility.spec.ts) and [recipient](../../src/ts/tests/common/encoders/updateEncoder.spec.ts) fixtures. Verify that the release and Docker build include the patch.
