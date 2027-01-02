# A12 · Can an ordinary player edit the public test house?

[Plan](../README.md#unconfirmed-issues-and-audits) · [B08](../tasks/B08-island-building.md) · [Fix](../tasks/F02-public-house.md)

**Reproduced** on 2026-12-27 in local Compose production mode, Test server with `flags.test`, server revision `9b5b82b` and the D03 client under test. The [independent review](island-independent-review.md) also exercised the ordinary server action without an owner.

1. On an isolated test server, use the owner command `/goto public-house`. Verify the map ID, then enter Player mode. Check that `/speed 4` returns Invalid command.
2. Press Tab, select Cushion (red), close the panel with Tab and click an empty floor near the entrance. Put the tool away with Escape.
3. Check the floor and undo with Z. Repeat entry on `public-island`.

B08 expects public maps to reject player edits. The public house offered Build and retained the new cushion after the tool was put away. The public island had no Build entry. This affects the extra maps created by the [test flag](../../src/ts/server/maps/town.ts). The test used a disposable public instance and no account save.
