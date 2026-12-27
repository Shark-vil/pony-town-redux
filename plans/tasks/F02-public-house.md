# F02 · Protect the public test house from player edits

[Plan](../README.md#confirmed-defects) · [Reproduction](../audits/A12-public-house.md)

[createHouseMap](../../src/ts/server/maps/houseMap.ts) sets all three editable flags even for the public instance. [start](../../src/ts/server/start.ts) renames it to `public-house`. [ServerActions](../../src/ts/server/serverActions.ts) checks instance ownership for IDs `house` and `island`. The public name skips that branch.

## Acceptance checks

- With the test flag on, ordinary players and owners in Player mode see no building entry on either public map. Direct placement, movement, removal, painting, floor, wall and history actions leave both maps unchanged.
- Check that scenery, entry and exit still work. Keep private houses and islands editable for authorized builders. Verify a second client and run the [building suite](../../src/ts/tests/server/building.spec.ts).
