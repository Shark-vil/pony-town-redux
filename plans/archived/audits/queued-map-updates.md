# Queued map updates

**Reproduced.** On 30 December 2026 with Node 24.22.1 on Windows, `ag-sockets` 4.7.0 and `ws` 8.23.4. [Task F18](../tasks/F18-queued-map-updates.md) covers the fix.

## Symptom in Play

With two players in the same corner of town, publish an east expansion and roll it back. This refreshes the minimap and the visible regions for both players. On the FW05.1 follow-up build before the transport fix, the second player logged one `RangeError: Invalid typed array length` while reading a region subscription in `update`. Both clients still saw the correct width. The next four publications succeeded. That intermittent error alone does not identify a cause.

## Repeatable check

1. Start from foundation `23b0f9c` with `npm ci` and take just the queued-frame test from [the socket checks](../../tools/pending-socket.test.cjs). Alternatively use a disposable checkout with the final test and the [install patch](../../tools/patch-ag-sockets.cjs) from that base.
2. Run `node --test --test-name-pattern="queued map" tools/pending-socket.test.cjs`. The test opens two local WebSockets with compression disabled as in [game startup](../../src/ts/server/server.ts). It holds the first write while sending a second message to the other player.
3. The first frame should keep its own method ID, length and body. The second should carry its own ID and value. On the original foundation the first two bytes of the first frame changed to the second frame's ID and value. This reproduced independently of the editor.

The server gave the transport a view of shared writer memory. Reusing the writer could change a pending frame, including a response meant for just one player. The postinstall fix copies the used bytes before each binary send. The encoded format and method order stay unchanged. See the [publication checks](../framework-log.md#fw051-rejoin-and-queued-updates).
