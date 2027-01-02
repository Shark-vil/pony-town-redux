# B03 · Undo and redo player building edits

[Plan and status](../README.md#building) · Pony Town v0.56.0 (line 6087)

## Current behavior

The undo handler in editorAction belongs to the moderator editor. Normal house actions change objects, walls and tiles without player edit history.

[serverActions.ts#L339](../../src/ts/server/serverActions.ts#L339) · [serverActions.ts#L646](../../src/ts/server/serverActions.ts#L646) · [serverActions.ts#L695](../../src/ts/server/serverActions.ts#L695)

## Acceptance checks

- Undo and redo a placement, removal, wall change and floor change with actions or Z and Y. Check the result from a second client.
- Reject a reversal if permission changed or another builder replaced its target. Clear the redo branch after a new edit and keep histories separate across maps.
