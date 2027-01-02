# F02 · Protect the public test house from player edits

[Plan](../README.md#confirmed-defects) · [Reproduction](../audits/A12-public-house.md)

At `c6a1077`, [createHouseMap](../../src/ts/server/maps/houseMap.ts) set all three editable flags even for the public instance. [town setup](../../src/ts/server/maps/town.ts) renames it to `public-house`. [ServerActions](../../src/ts/server/serverActions.ts) checks instance ownership for IDs `house` and `island`. The public name skips that branch.

## Acceptance checks

- With the test flag on, ordinary players and owners in Player mode see no building entry on either public map. Direct placement, movement, removal, painting, floor, wall and history actions leave both maps unchanged.
- Check that scenery, entry and exit still work. Keep private houses and islands editable for authorized builders. Verify a second client and run the [building suite](../../src/ts/tests/server/building.spec.ts).

## Verification

The [building suite](../../src/ts/tests/server/building.spec.ts) compares snapshots before and after direct actions from two separate clients on both public maps. The ordinary player and preview owner could neither equip tools nor change objects, walls, history or terrain. Private placement, saves and guest lock tests passed. In Chrome, enter the public house and switch to Player. Tab and F did not open the builder. Walking through the door reached the public island. Walking back through its entrance reached the furnished public house. The private house still offered Build.
