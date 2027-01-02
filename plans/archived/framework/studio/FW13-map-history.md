# FW13 · Preview map history and restore revisions

[Roadmap](../README.md) · [Priorities and status](../../README.md#mode-authoring-and-verification)

## Existing recovery paths

[Restore one object or the map](../../../docs/guide/editor.md#restore-one-object-or-the-map) covers original scenery, removed originals, draft reset and immediate rollback of the last publication. [saveEditor](../../../src/ts/server/editorStorage.ts) retains the current and previous layouts. [publish](../../../src/ts/server/mapEditor.ts) checks binding changes and player transfers, prepares the layout, saves it and refreshes the map. A stale record or failed installation requires recovery.

## Proposed History view

1. Put **History** beside the existing map editor tools. Keep the existing Resize routes working during migration. Show server, mode, map, instance, live revision and whether the current draft has edits.
2. Separate **Undo draft edit**, **Restore map defaults**, **Roll back last publication** and **Restore saved revision**. Give each action a description of its scope and when other players will see it. Link to Inspect for a single original. Never discard an unsaved draft just by opening History.
3. On publication allow a short label. List retained revisions with time, label, revision number and change counts. Preview terrain, dimensions, entrances, additions, removals and changed bindings against the live map. Preview cannot trigger Use, grant rewards or change the shared world.
4. Restore a chosen snapshot into a private draft, playtest it, then confirm publication as a new revision. Preserve a way to undo the restoration. Show missing keys, changed operations and blocked spawns before confirmation. Require current Edit, Bind where applicable and Publish permissions on the server.

## Storage and failure behavior

Keep [editorKey](../../../src/ts/server/editorStorage.ts) scoped by server, mode, map and instance. Preserve public and personal records across restarts. Party revisions expire with their party even if a later party reuses its number. Keep access grants, character inventories, private building slots, claims and live NPC state outside layout restoration. Explain these exclusions in the confirmation.

- Read existing versions 1–5, including records without a predecessor. Retain the original bytes if validation or migration fails. Run the [house save audit](../../audits/A02-house-saves.md) before changing persistence.
- Specify retention by count and byte budget. Show the limit and any impending eviction before saving. Keep the last known working revision. Reuse [writeRecord](../../../src/ts/server/editorRecords.ts) conflict detection and [prepareLayout](../../../src/ts/server/editorLayout.ts) validation. Test interrupted writes, stale authors, disk exhaustion and a failure after durable save.
- Document backup and recovery of the history and its matching build. A missing mode dependency blocks restoring the affected snapshot and preserves it for a later retry.

## Acceptance

Publish A, B and C with different dimensions, a removed sign and a changed action. Restart, preview A, cancel and confirm C still runs for a second player. Restore A as D, roll back to C and separately restore the map defaults. Verify grants and claimed rewards throughout. Repeat with revoked Bind, pending transfer, simultaneous publishers, a missing object type and a party map that unloads while idle.

Extend the [client](../../../src/ts/tests/client/mapEditor.spec.ts) and [server](../../../src/ts/tests/server/mapEditor.spec.ts) editor suites. Check keyboard, touch, dialog focus, narrow layouts and recovery text against [existing controls](../../../SPEC_UI.md). Update the operator backup guide and the editor walkthrough.
