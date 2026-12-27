# A06 · Check toy collection capacity and selection

[Plan and status](../README.md#unconfirmed-issues-and-audits) · Local observation only

## Why investigate

The server assigns one bit per toy. The picker also uses numeric bit shifts. That limits distinct bits to 32, but it does not establish corruption in the current catalog.

[playerUtils.ts#L621](../../src/ts/server/playerUtils.ts#L621) · [playerUtils.ts#L670](../../src/ts/server/playerUtils.ts#L670) · [select-toy-modal.ts#L143](../../src/ts/components/shared/select-toy-modal/select-toy-modal.ts#L143) · [serverActions.ts#L395](../../src/ts/server/serverActions.ts#L395)

## How to verify

1. Compare the server IDs, picker IDs and persisted collection with the first and last available toys. Check empty and fully collected accounts. Verify that selected IDs correspond to unlocked toys.
2. Test the 32nd and a synthetic 33rd entry in an isolated fixture. Separate a future capacity limit from any current selection defect. Document migration needs before expanding the catalog.
