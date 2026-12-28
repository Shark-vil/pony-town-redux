# Drop out-of-range region updates after a same-map teleport

[Plan and status](../README.md#confirmed-defects) · [Reproduction](../audits/client-server-refactor-report.md#movement-after-a-same-map-teleport)

## Original behavior

The [world tick](../../src/ts/server/world.ts) updates the camera and subscriptions before moving entities between regions. [unsubscribeFromOutOfRangeRegions](../../src/ts/server/regionUtils.ts) keeps the old region while it still contains the player's pony. After [teleportTo](../../src/ts/server/playerUtils.ts), the camera can remain fixed at a map edge. The old region still sends movement packets until the camera changes again. Both the original and refactored servers exhibit this behavior. The separate camera check in [local chat](../../src/ts/server/chat.ts) prevented chat delivery in the reproduction.

## Acceptance

- Reproduce the retained subscription using two clients in region (6, 3) and a transfer to the harbor with a stationary camera. Extend [region coverage](../../src/ts/tests/server/regionUtils.spec.ts) through the world update. Confirm that the client and region both drop the subscription, the client receives the removal once and no subsequent movement or tile updates arrive from the old region.
- Preserve the player's own entity, a valid subscription to the destination and other clients' subscriptions. Check an ordinary region crossing, a teleport within view, a map change and disconnect during travel. Preserve recipient-specific visibility and packet order.
- Run the [spread workload](../client-server.md#run-the-local-baseline) with fixed start positions and with normal random placement. Keep its assertion for remote movement and local chat. Also run nearby motion and two parties on private islands.

## Resolution

The old region sends the player's SwitchRegion update before the client removes that region. When the pony still occupies an out-of-range region, the server invalidates the cached camera width. The next tick checks subscriptions even if the camera has stopped. The packet format and visibility rules stay unchanged.

The [world tests](../../src/ts/tests/server/world.spec.ts) cover transfer order, removal on both sides of the subscription, later movement and tile updates, nearby crossings, map changes and disconnects. Before the fix the stationary client kept the old region. All 64 focused world and region tests passed after the fix.

Two clients started at (53, 25) and one moved to (6, 73). Before the fix the spread workload failed. Afterward both fixed and random placement produced zero remote moves and zero local chat deliveries between distant players. Nearby clients observed 54 movement updates and four chat deliveries. Two parties completed 12 island trips with no crossovers. All four connection attempts in the reconnect run succeeded. The first island and reconnect runs hit the sign-in rate limit before admission. Both passed on a fresh isolated server.

BrowserMCP and a second Chrome profile confirmed that the traveler appeared at the harbor, disappeared from the other player's view at spawn and reappeared on return. Independent review approved the change and reran 100 compiled tests. The build, lint, both TypeScript checks, compiled architecture check and 15 Node tests passed. Mocha reported 3,202 passing and 25 pending.
