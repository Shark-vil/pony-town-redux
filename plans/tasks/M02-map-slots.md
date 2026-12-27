# M02 · Manage multiple named map saves

[Plan and status](../README.md#maps-and-navigation) · Pony Town v0.72.0 (line 5467)

## Current behavior

The account has one savedMap string. The player commands overwrite or read it. The existing owner-only file commands serve a different purpose.

[db.ts#L133](../../src/ts/server/db.ts#L133) · [commands.ts#L459](../../src/ts/server/commands.ts#L459) · [commands.ts#L1112](../../src/ts/server/commands.ts#L1112)

## Acceptance checks

- Expose a map manager with save, load, rename, clone, list and confirmed deletion. Keep old saves readable and the default house commands working.
- Save distinct layouts A and B, clone A, change the clone and reload all three. Verify isolation across accounts, permissions and cooldowns. Do not repurpose owner file commands.
