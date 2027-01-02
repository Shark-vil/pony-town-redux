# M02 · Manage multiple named map saves

[Plan and status](../README.md#maps-and-navigation) · Pony Town v0.72.0 (line 5467) · [PT slot observations](../audits/A10-island-interactions.md#menu-tree)

## Using slots

Open the folder beside the hammer or choose Build → Settings → Manage maps. Each account starts with three named house slots and three named island slots. Supporter levels unlock 4, 6, 12 or 21 per map type. When a level drops, the server keeps the extra saves and hides them until the slots unlock again. The current map determines which set appears. Slot numbers distinguish duplicate names.

- Choose New for the first empty slot or pick one by number. Keep the suggested name or enter up to 40 characters and press Save. Saving into an occupied slot asks before replacing it.
- Choose a saved slot and press Load. Confirm to replace the current shared layout. Only the leader can load in a party. Guests can save the current layout to their own account. Named saves and loads share the five-second cooldown with the existing commands.
- Edit the name and press Rename to keep the same layout under the new name. Clone copies the selected save into the first empty slot using the entered name. Changing one copy leaves the other intact.
- Delete asks for confirmation. It removes only the selected save. If another session changed this list, reopen Manage maps before trying again.

Save map, Load map, `/savemap` and `/loadmap` still use the separate default save for the current map type. The [owner file commands](../../src/ts/server/commands.ts) are unchanged.

## Storage and verification

The [socket method](../../src/ts/server/serverActions.ts) accepts an action, map type, slot number, list revision and optional name. The [server](../../src/ts/server/mapSlots.ts) derives the account and instance from the session. Only names, a revision, a selected index and feedback return to the panel. The [account schema](../../src/ts/server/db.ts) excludes both new fields from ordinary queries. Each slot uses the existing [map serialization](../../src/ts/server/serverMap.ts). No migration of `savedMap` or `savedIsland` is needed.

The [tests](../../src/ts/tests/server/mapSlots.spec.ts) cover two accounts, a guest, stale confirmations, changes during reads, invalid data and three independent floor layouts. Before adding slots, the disposable 42-object house loaded and saved again with the same checksum. Its 41-object island record stayed unchanged.

In the production build with MongoDB, an ordinary client saved A with 41 objects and B with 42. Cloning A and renaming the copy to C produced a third slot. Canceling Delete at 390 × 540 preserved all three. After loading the clone, adding two objects and confirming overwrite, a fresh connection loaded A, B and C with 41, 42 and 43 objects respectively. A second account in Player mode saw three empty slots for each map type. Deleting the test slots left the default house and island checksums unchanged. Loading the original house still restored 42 objects.
