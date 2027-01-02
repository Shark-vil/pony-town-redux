# T01 · Search the toy picker

[Plan and status](../README.md#toys) · Pony Town v0.102.0 (line 2813)

## Baseline

The picker builds numbered toy entries and a selection grid. It has no search control or filtering by label or number.

[Picker](../../src/ts/components/shared/select-toy-modal/select-toy-modal.ts#L32) · [Search control](../../src/ts/components/shared/select-toy-modal/select-toy-modal.pug#L9)

## Acceptance checks

- Filter the displayed toys by their available labels and numbers. Show an empty result and restore the full list when cleared.
- Select a filtered result, clear the query and confirm. It must keep the original toy ID and ownership rules.

## Verification

Chrome on Test server showed all 32 entries for an empty collection. Searching for `halo` returned Halo #32 and `#17` returned Teddy #17. An unmatched query emptied the grid and Clear restored it. Locked entries and Confirm were disabled.

The [picker fixture](../../src/ts/tests/client/toyPicker.spec.ts) selects the last toy, changes and clears the filter and checks the submitted ID. The [server test](../../src/ts/tests/server/serverActions.spec.ts) checks ownership including the high bit and rejects fractional and out-of-range values. Equipping on a populated account remains a live check under [A06](../audits/A06-toy-collection.md).
