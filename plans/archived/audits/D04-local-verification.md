# Local tools and two-client verification

[Plan](../README.md#next-work-in-order) · [Operator guide](../local-tools-guide.md) · [Building tests](../../src/ts/tests/server/building.spec.ts)

On 2026-12-27, the local Compose Test server ran the production build of `697178a` with MongoDB 8, test maps and local tools enabled. The browser checks used Chrome at 1389 × 615 CSS pixels, game scale 3 and an isolated ordinary Chrome profile at 1140 × 820, scale 2. The second profile also opened the catalog at 390 × 540. Browser MCP drove the existing local tab. Playwright drove the isolated profile. Only disposable layouts were saved.

## Access and recovery

1. Compare Settings with **Local tools · Admin**. The original gear, dropdown, buttons and volume controls provide the reference. The owner panel replaces the dropdown contents and scrolls in short windows. The initial build lost the dropdown on entry and let the tool label cover the heading. Both checks passed after rebuilding.
2. Join as the local owner. Verify `/admin/`, `/map` and the console guide. Reach spawn, harbor, island and house, then return. Chain the island transfer with opening Objects. Repeat after joining and leaving a party. The group leader walked through the normal boat and house triggers. Both clients reached the same party maps.
3. Try negative X, change speed, enable both overlays, preview Player mode and try `/speed 4` and a retained navigation function. Invalid coordinates returned blocked, the command returned Invalid command and the retained function returned denied. The global exposed only state and mode. Restore Admin with Backquote or the console. Speed returned to 1. The ordinary profile had no console API and received HTTP 403 on the admin route.
4. Leave during a furniture move. The console object disappeared and its old state and restore functions returned stale, including after rejoining. The connection reopened in Admin mode. The second client still saw the one original object.

[Focused tests](../../src/ts/tests/server/localDebug.spec.ts) cover disabled tools, a non-owner, a revoked stored role, simultaneous requests and a changed party. Role revocation was simulated. The actual owner grant was preserved. The production Compose build and TypeScript check passed. The compiled suite reported 2627 passing, 23 pending and the same 153 failing cases as the pre-change run (2622 passing, 23 pending). Full-suite failures remain open.

## Transfer timeout observation

On two returns to spawn from the party house after changing modes, the main map appeared but the request returned timeout and state kept returning busy. Reloading and rejoining restored navigation. Repeat island → house → Player → Admin → spawn with another party member in the house. After reconnect, 19 iterations of that route and eight shorter house → Player → Admin → spawn iterations succeeded. No reliable trigger was isolated. Keep timeouts visible to automation and reconnect if busy persists. Hardware touch, narrow owner-panel layout and all beta editor combinations were not verified.

## Shared editing

- The ordinary leader placed a red cushion on an island, saved it, rejoined after a server restart and loaded the cushion. In a shared instance the leader could load that layout. The guest in Player mode placed another cushion. The second screen showed it disappear on Z, return on Y, then move with V. The original position cleared and a single cushion appeared at the destination.
- Change color turned that cushion blue on the leader's screen. The leader saved the island. Undo made the cushion red and loading restored blue. The MongoDB record held one red and one blue cushion. Leaving during a subsequent move preserved the blue cushion. Lock and unlock returned confirmation to the leader. A removal attempt during the lock did not change the second view.
- For the house test and database result see [A02](A02-house-saves.md). The public house is a [separate reproduced exception](A12-public-house.md). The [isolation test](../../src/ts/tests/server/building.spec.ts) resolves four clients in two parties through the same World. Both guests change the same tile in their respective instances. The first guest undoes the change and the second leader still sees Water. All seven building tests passed. The new total is 2628 passing, 23 pending and the same 153 failing test titles as the baseline. This check used in-memory clients. Two simultaneous parties in four browsers remain unverified.
