# F10 · Move players between maps with teleport commands

[Plan and status](../README.md#confirmed-defects) · [Reproduction](../audits/A15-island-teleport.md)

- Use the map switch queue for cross-map `/tp to` and `/tp here`. Send confirmation after the destination map is assigned.
- Let a moderator summon visitors to their own map or their party's map as its leader. Visitors keep their party and permissions. Going to someone else's private map still requires access.
- Recheck privileges, sessions and the destination when the queued transfer is processed. Resume the source map if the transfer is cancelled.

## Verification

BrowserMCP sent the summon from an owner's personal island. A separate Chrome session started on the main map and received an island map update and the owner's position. Both players appeared on the island and the visitor received no building tools. The owner's player list confirmed two players on the same map instance.

The world tests in [world.spec.ts](../../src/ts/tests/server/world.spec.ts) cover that transfer, cancellation after losing moderator access, cross-map travel to a player on a public map and denial of an uninvited transfer into a private island.
