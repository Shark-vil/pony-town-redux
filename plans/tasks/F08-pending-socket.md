# Close a pending socket before version negotiation finishes

[Plan and status](../README.md#confirmed-defects) · [Reproduction](../audits/client-server-refactor-report.md#cancelling-before-the-version-frame)

## Original behavior

The [game service](../../src/ts/components/services/gameService.ts) cancels a pending join and releases game state. With the [locked transport](../../package-lock.json), cancelling after the WebSocket opens but before the first version frame can leave the underlying connection open until the peer closes it. The public disconnect method clears its reference while the transport still reports `isConnected` as false. This also affects the original implementation at `7d7ced4`.

## Acceptance

- Exercise a loopback peer that accepts a WebSocket but delays the version frame. Verify that **Cancel** and the connection deadline each close the underlying transport once, stop retries, remove listeners and restore Play. A delayed frame from the first attempt must leave a subsequent session intact.
- Cover cancellation before the socket opens, after a normal version frame and after loss of a previously connected session. Retain the explicit update prompt for mismatches and normal reconnect behavior.
- Use the actual browser transport in the regression. Confirm socket closure at the peer. Check both the game and admin callers before changing the dependency.

## Resolution

The [install script](../../tools/patch-ag-sockets.cjs) changes the disconnect guard in ag-sockets 4.7.0. Both game and admin clients close connecting and open sockets even before validation. Version checks, retry policy and packet formats stay unchanged. Review this patch when upgrading the dependency.

The [loopback test](../../tools/pending-socket.test.cjs) failed before the fix and passed on Windows and in a clean Linux build. In Chrome, BrowserMCP exercised Cancel and the ten-second deadline against a silent peer. Each attempt opened and closed once, Play returned and the next normal join succeeded. The admin dashboard connected without errors.

Independent review approved the fix. The build, lint, both TypeScript checks, compiled architecture check and 15 Node tests passed. Mocha reported 3,199 passing and 25 pending.
