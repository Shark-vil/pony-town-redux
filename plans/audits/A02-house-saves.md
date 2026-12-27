# A02 · Check manual house saves and reloads

[Plan and status](../README.md#unconfirmed-issues-and-audits) · Pony Town v0.128.3 (line 256) · v0.110.11 (line 1793)

## Why investigate

The fork saves one JSON document with editable entities, tiles and walls. A missing automatic restore is tracked separately in [M01](../tasks/M01-house-autoload.md). An upstream save failure does not establish a problem in this format.

[commands.ts#L459](../../src/ts/server/commands.ts#L459) · [serverMap.ts#L205](../../src/ts/server/serverMap.ts#L205) · [serverMap.ts#L282](../../src/ts/server/serverMap.ts#L282) · [houseMap.ts#L145](../../src/ts/server/maps/houseMap.ts#L145)

## Local round trip

The [building tests](../../src/ts/tests/server/building.spec.ts) serialize a furnished house with an edited floor and wall and compare the restored snapshot. They also reject a damaged wall layer before applying changes. The island command test stubs the database write and verifies that the house record stays intact. The following live checks remain.

## How to verify

1. Use a disposable house. Record positions and variants for similar items, a changed floor and a wall. Run `/savehouse`, change the layout, wait for the cooldown and run `/loadhouse`.
2. Compare the server snapshot and two clients after reload and re-entry. Record the item type and minimal layout if a save fails or an object changes. Distinguish permission and cooldown messages from data loss.

## Result on 2026-12-27

**Not reproduced** for the tested layout on `697178a`. See the [two-client environment](D04-local-verification.md). In a disposable party house the guest changed the floor beside the table, added a wooden wall and placed a blue cushion near a red cushion. The ordinary leader ran `/savehouse`. Undo removed the changes on both screens. After the cooldown, `/loadhouse` restored them. The guest returned via the island and saw the same layout. A second save produced the same serialized house checksum with 42 entities. The two-object island record was unchanged. This checks manual reload only. Automatic restoration remains [M01](../tasks/M01-house-autoload.md).
