# Drop out-of-range region updates after a same-map teleport

[Plan and status](../README.md#confirmed-defects) · [Reproduction](../audits/client-server-refactor-report.md#movement-after-a-same-map-teleport)

## Current behavior

The [world tick](../../src/ts/server/world.ts) updates the camera and subscriptions before moving entities between regions. [unsubscribeFromOutOfRangeRegions](../../src/ts/server/regionUtils.ts) keeps the old region while it still contains the player's pony. After [teleportTo](../../src/ts/server/playerUtils.ts), the camera can remain fixed at a map edge. The old region still sends movement packets until the camera changes again. Both the original and refactored servers exhibit this behavior. The separate camera check in [local chat](../../src/ts/server/chat.ts) prevented chat delivery in the reproduction.

## Acceptance

- Reproduce the retained subscription using two clients in region (6, 3) and a transfer to the harbor with a stationary camera. Extend [region coverage](../../src/ts/tests/server/regionUtils.spec.ts) through the world update. Confirm that the client and region both drop the subscription, the client receives the removal once and no subsequent movement or tile updates arrive from the old region.
- Preserve the player's own entity, a valid subscription to the destination and other clients' subscriptions. Check an ordinary region crossing, a teleport within view, a map change and disconnect during travel. Preserve recipient-specific visibility and packet order.
- Run the [spread workload](../client-server.md#run-the-local-baseline) with fixed start positions and with normal random placement. Keep its assertion for remote movement and local chat. Also run nearby motion and two parties on private islands.
