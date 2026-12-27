# T01 · Search the toy picker

[Plan and status](../README.md#toys) · Pony Town v0.102.0 (line 2813)

## Current behavior

The picker builds numbered toy entries and a selection grid. It has no search control or filtering by label or number.

[select-toy-modal.ts#L71](../../src/ts/components/shared/select-toy-modal/select-toy-modal.ts#L71) · [select-toy-modal.pug#L13](../../src/ts/components/shared/select-toy-modal/select-toy-modal.pug#L13)

## Acceptance checks

- Filter the displayed toys by their available labels and numbers. Show an empty result and restore the full list when cleared.
- Select a filtered result, clear the query and confirm. It must keep the original toy ID and ownership rules.
