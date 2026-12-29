# Framework verification

[Priority and scope](README.md#redux-framework) · [Design](framework.md) · [Guide sources](https://github.com/Shark-vil/pony-town-redux/tree/docs)

## Enter Expedition

FW01 + FW02, 29 December 2026. Game base `7182c2a`, guides base `b04fcc5`. Windows, Node 24.22.1, npm 12.2.1, MongoDB 8.0 in a disposable loopback container, Chrome via BrowserMCP at 1389 × 666 CSS pixels. All builds used the original art. Used the production client, a combined login/admin/town process and a separate demo process with `--local`. For multiplayer, a second loopback login origin used an independent session and the same game servers.

The game server selects its maps before the shared world loop. The demo uses the existing minimap and position key. A missing map previously reached the private map factory and could throw or load a house. Resolution now checks the mode before creating an instance. Only town applies its seasonal layout. The first [SDK export](../src/ts/server/sdk.ts) reuses the sign helper and its private message. No protocol or save format changes.

### Browser results

| Exercise | Expected and observed |
| --- | --- |
| Baseline without mode | Play opened town. Local chat showed the test message. The sign at (70.5, 70.5) showed its construction bubble. The boat opened the island and `/savemap` reported Saved. No console errors. |
| Upgrade and Play | The same character returned to the island and `/loadmap` reported Loaded. The selector listed the demo and its reset notice. Expedition opened on the dirt path at (16, 17). Trailhead showed Welcome to Expedition! only on the clicking client. |
| Reconnect and fallback | Left the demo at (19, 18), restarted and rejoined there. The town position still referenced the island. With the demo stopped, changed only the disposable demo destination to house at (5, 5). Rejoining landed at Trailhead. |
| Seasons and guide | Restarted both game processes with `--beta` to enable the admin command `/season winter`. Snow appeared and the demo remained playable. Added the guide's two Orchard lines for a separate build. Clicking the new sign at (13, 17) showed Welcome to the orchard! Removed the lines afterward. |
| Town regression | Returned by boat, entered the mine at (76.5, 25.88) and exited at (27.5, 55.4). The winter town and named locations returned. Accepted a party invite from the player menu and saw the other player's party message. Settings opened Edit Character. Removed the demo entry and restarted without beta. Only town appeared and the same character resumed beside the mine in spring. |
| Docs preview | Followed Start here → Place a sign → createSignWithText → source and back to the recipe, then opened sayTo. Fixed a generated source path and a VitePress router 404 by using explicit browser navigation for TypeDoc. Clean preview and final town tabs reported no console errors. |

Old tabs logged refused status polls while stopped, an old-build HTTP 400 and a service worker startup timeout. Reloading on the current build restored Play. Desktop mouse events used the canvas input handlers, with moderator teleport for travel setup. Browser-dispatched touchstart and touchend also showed each sign bubble in town and Expedition. No physical touch run or independent newcomer trial. FW01 remains open for the latter.

### Checks

- `npm ci`, Gulp sprites then `npm run build` for baseline, `npm run build` for the mode and Orchard builds. Recompiled the server after undoing Orchard. Starting with `expediton` exited 1 and named the server and both allowed modes.
- `npm test` passed 3,265 with 25 pending. `npm run lint`, `node node_modules/typescript/bin/tsc --noEmit` and `npm run check-architecture -- --compiled` passed with zero boundary violations. `node --test tools/*.test.cjs` passed 32, skipped MongoDB, then all seven MongoDB checks passed with `PONY_TEST_MONGO` set.
- Docs checkout ran `npm ci`, `npm run build` and the VitePress production preview with the local game checkout. The [workflow](../.github/workflows/docs.yml) uses the master push SHA and docs branch. No hosted Actions run or upload.

Review requested changes to prevent a dotted Expedition ID from writing into a town's MongoDB state path. Restricted demo IDs, rejected reserved names and conflicting state keys, and added [startup validation tests](../src/ts/tests/server/config.spec.ts). A compiled launch with `test.map` exited 1 before admission. A second review found numeric and leading-hyphen IDs can be parsed as other argument types. Required a leading letter or underscore and added CLI regression cases. Independent re-review **APPROVE**. No deferred findings.
