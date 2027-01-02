# Linden furniture

The existing small table (29 × 36), long table (47 × 23) and bookshelf (58 × 83) use a front view with a visible top, a dark one-pixel outline and hard transparency. The PSD importer reads separate color and shadow layers.

The 16 original [Linden sources](assets-source/objects) use the same two layers, one frame per PSD, a bottom-center anchor three pixels above the lower edge and a warm wood palette. Rose, lagoon and plum fabrics share silhouettes. Rebuild with `npm run build-sprites`. The [placeableEntities catalog](src/ts/common/entities.ts#L1460) registers new objects after the original IDs.

## Private island editing

[Reproduction and verification](plans/audits/island-builder-verification.md#private-island-placement-and-empty-layouts) cover the seating colliders, entrance bounds, removable scenery and Saved Maps confirmation.

## January framework authoring

See the [revision matrix and reproduction](plans/framework-log.md#january-authoring-baseline). The branch advanced to 7c5778cc. Reproduced the missing LogicContext implementation and intermittent socket test hang. Preserve direct Use, both graph schemas and the existing map and state files during the repair.

After c5821158, closed the server end of the frame test connections. [Reproduction and retry](plans/audits/verify-later-logic.md#socket-teardown-replay) cover 50 clean exits and the MongoDB-enabled tools suite.

After e43e31a8, implemented the previously declared LogicContext.run and the schema 2 operation adapter. See [server checks, parity gaps and next step](plans/framework-log.md#one-registered-use-path).

After e02ae030, unified Blueprint entry, added contextual creation in both formats and kept older dynamic lists readable. See [browser and compatibility checks](plans/framework-log.md#one-blueprint-entry-and-contextual-wires).

After 953b5e52, kept incomplete Blueprint edits local on Back and added multi-selection, group history, variable actions and copy/paste. See the [Play and test record](plans/framework-log.md#selection-and-a-recoverable-graph-draft).

After 1c6d7f28, added structured list, vector, key, trigger and initial value controls. [Tests and exported draft checks](plans/framework-log.md#structured-values-and-object-references) used the isolated Expedition server.

After 0d2b4e4d, bound Logic references to live instances and personal input to one displayed panel. See the [reproductions, independent review and two-player checks](plans/framework-log.md#live-references-and-private-panel-actions).

After 204ef1a1, kept invalid or concurrently edited Logic files intact and protected stored lists and object variable ownership. [Recovery tests and limits](plans/framework-log.md#logic-state-recovery) include old addresses and the independent review.

After 8ef4e195, exposed the same node construction and descriptions to the SDK, inspector and generated guide. The [coverage checks and remaining code-only capabilities](plans/framework-log.md#sdk-and-node-coverage) include both public classes.

After 6a3a1f8c, added a [local Blueprint trace](plans/framework-log.md#preview-without-publication) for schema 2 with stepping, breakpoints, initial values, owner limits and registered chest examples. No server calls or live writes.

After 65a79ef9, built [one-step elevation gestures](plans/framework-log.md#raised-terrain-with-one-undo-step) with real cliff collision, a walking entrance, seasonal ground and a compatible private house restore. Old cliff copies and paint keep their original meaning.

After ea1d964d, separated [draft, object and mode restoration](plans/framework-log.md#restore-the-mode-scene) from publication rollback. Protected the last incompatible recovery copy and kept keyboard focus during confirmation.

After 2156c182, registered [whole trees and named scenery](plans/framework-log.md#move-existing-trees-and-props) with stable site keys, attachment-aware selection and independent copies. Protected seasonal bounds, pre-existing terraces and critter targets.

After 39b22070, [bounded the return boat](plans/framework-log.md#return-to-town-from-the-boat) through the standard trigger path. Reproduced long-distance travel with an otherwise valid island session.

After 2fc70700, added [editable piers and boats](plans/framework-log.md#move-a-working-pier). Movement carries the deck, collision, arrival and travel. Protected private floors, dormant rock positions, raised terrain and seasonal restore.

After 045fb03d, added [editable native interactions](plans/framework-log.md#move-a-working-interaction) to Expedition. Chest controls, branch counters and pending returns follow the site. Duplicates start with fresh state. Confirmed movement and rollback with two BrowserMCP sessions.

After bf19597b, [filled the browser window](plans/framework-log.md#one-window-for-map-and-blueprint) with the map and both canvases. Kept the search and its wire across a resize. Verified page zoom, visible focus on return and a two-node draft in BrowserMCP.

After b8f1c358, [separated live Logic references from text](plans/framework-log.md#keep-player-references-out-of-text). Preserved old variable comparisons and genuine references in messages. Reproduced the issues in the server suite.

After 7e4e80ed, [added signs to Objects and Blueprint](plans/framework-log.md#leave-a-readable-sign). Verified private replies for a fixed copy and a temporary sign. Owners can remove their spawned signs and reuse the capacity.

After a8627ee4, [shared placement replies and returns](plans/framework-log.md#wait-for-a-clear-return) with SDK callbacks and Finish Use. A hidden copy retains its data, area and timer ownership. Compared three entry points, a blocked return and rollback.

After 15d1c470, [made existing signs editable](plans/framework-log.md#move-existing-signs-and-check-the-use-distance). Preserved the native item and text actions. Reproduced and fixed a mismatch between client and server Use distances for signs and grouped interactions.

After 4150150d, [restored three guide links and checked the two-player examples](plans/framework-log.md#follow-the-printed-guides-on-a-clean-build). The site build now rejects missing source listings. Recorded the matched token result, Studio exports, offline cache, warm update and rollback.

After 01ee8e05, [isolated Playtest movement](plans/framework-log.md#keep-the-live-pony-still-in-playtest). Verified the competing live input before the fix, a stationary observer view afterwards, chat focus and cleanup across repeated opens.

After 8f6dd3d3, [compared four entry points for the last reward](plans/framework-log.md#race-with-the-same-registered-reward). Added a working SDK example and the matching Logic steps. Rechecked actual player replies, rejoin and rollback.

After c555b9f2, [kept numeric fields stable on scroll](plans/framework-log.md#scroll-to-apply-without-changing-a-value). The same wheel gesture previously shortened a chest's range just before Apply. Checked all three inspectors.

After 90b3dd9a, [fixed movement on focus transfer](plans/framework-log.md#release-a-key-in-the-personal-panel). Reproduced a stuck key in Play and tested both controls with two signed-in players.

After 90f61160, [kept a late Studio import from changing the open Blueprint](plans/framework-log.md#keep-the-board-opened-during-a-file-read). Browser and component replays now resume the same two nodes and wire.

After eca27c19, [limited variable events to the right listeners](plans/framework-log.md#notify-the-declared-variable-and-debit-it-once) and refused a Take that cannot change the balance. Covered two users and two consecutive preview calls.

After f20997c2, [protected the last rollback when a mode claims the same Logic placement](plans/framework-log.md#retain-a-rollback-after-a-mode-change). Three reproductions now preserve both versions through grants, refusal and retry.

After 36372a9c, [guarded live Logic collision and returns](plans/framework-log.md#keep-the-routes-and-player-pixels-clear). Checked current dock approaches, spawns, hidden doors and both sides of region boundaries. Preview reports the installed coordinates.

After 8dd23505, [restored reward confirmations from retired speakers](plans/framework-log.md#deliver-the-reward-even-if-the-chest-disappears). Verified the private balance and the separate public notice in two live clients.

After a2ff1da0, [isolated failed mode sends](plans/framework-log.md#recover-individual-mode-sends). Checked two recipients, close retries, kicks, travel and publication. Independent combined review approved all ten fixes.

After ba37142a, [added Duplicate for placed objects](plans/framework-log.md#duplicate-a-placed-object). Checked the shared copy limit, Bind, version checks, keyboard targeting, independent one-use claims and saved values.

After 0adba70a, [exposed private mode text events to Use](plans/framework-log.md#send-a-private-mode-event). Verified actor-only feedback in a disposable Meadow through TypeScript, Logic, direct Use and Use v1.

After 948a6d92, [corrected the HUD in both Meadow tutorials](plans/framework-log.md#read-and-use-the-meadow-counter). Rebuilt both disposable variants and tested the last token at desktop and phone widths.

After 5a45fd58, [registered Town benches, stumps and saplings](plans/framework-log.md#move-a-town-bench). Checked the four seasonal templates, both sides of publication and the restored collision.

After 7201c823, [grouped 42 Town fences and walls](plans/framework-log.md#move-a-generated-fence), kept random post finishes compatible across restarts and made copies searchable by the original site.

After a96af947, [bound the two fence cats and 53 Christmas sprigs to their sites](plans/framework-log.md#move-a-fence-with-a-cat). Reproduced and fixed three review findings involving interrupted publication and winter reloads.

After ccf98371, [made the Town carrot field editable](plans/framework-log.md#move-the-carrot-field) with its planting area. A shared limit, rollback checks and the updated inspector cover the original and a copy.

After 6aac34c1, [added Town's river bridge and a paint eraser](plans/framework-log.md#move-the-river-bridge). Verified winter recovery, older painted surfaces and a two-way crossing.

After 59be4037, [reproduced remote item use](plans/framework-log.md#check-native-item-range) at the server entry point and applied the same range rule to both native interaction paths.

After f1778c74, [made 16 lantern boxes editable](plans/framework-log.md#move-the-lantern-boxes). 880 focused tests passed. Two players checked pickup, light, restart and rollback in Town and the cave. Next check mine carts.

After 5fbed500, [registered the ten mine carts](plans/framework-log.md#move-the-mine-carts) in Town and the Cave. 882 focused tests passed. Two players checked the crystal copy, restart and rollback. Next verify the combined build with archived saves.

After d9f43ebb, [revoked Logic after interrupted activation](plans/framework-log.md#stop-logic-on-a-partially-installed-map). The old graph wrote 5 over a committed 2 on disk. Two publication controls and 882 other checks passed. Next reject server-only range fields in old save inputs.

After c7275234, [rejected server-only range data before replacing furniture](plans/framework-log.md#replay-a-house-and-island-and-reject-malformed-item-options). 885 focused tests passed. Replayed both characters, a furnished house and the old island on two builds. Next check cold placement conflicts.

After 0e42ac72, [kept SDK startup placements reserved](plans/framework-log.md#keep-the-mode-builders-placements-recoverable) through live moves, removals and map changes. 888 focused tests passed. The independent reviewer found and then cleared a south-edge case. Next match panel names across authoring and Play.

After 91081415, [checked panel names against the SDK](plans/framework-log.md#check-panel-names-before-publication) and preserved earlier refusal paths. 890 focused tests passed. Independent integration review cleared all four findings. Next fix Undo losing the inspector selection.

After b3730c31, [kept the Logic inspector selection through Undo](plans/framework-log.md#keep-the-inspector-open-through-undo). 890 focused tests and a two-player replay passed. Next check the combined production build.

After b1467386, [updated the operator, author and Expedition entry points](plans/framework-log.md#publish-the-author-instructions-in-the-same-build) and both Experimental release notes. The parser, role checks and link checks passed. Next check both roles in About.

After 2141e2b5, [checked both production bundles](plans/framework-log.md#combined-production-build-on-2141e2b5), [replayed the guide door](plans/framework-log.md#replay-the-guide-door-through-play) and recorded the two earlier Edge sessions. All 3,701 active tests and 52 tools checks passed. The plan separates the original reward from the remaining SDK and scene coverage. Next measure the workloads.

After a9657af3, [compared the two builds](plans/framework-log.md#matched-workload-on-2141e2b5) and [reproduced a stale offline report](plans/framework-log.md#check-play-status-when-the-listener-opens). Start the state read when the HTTP listener opens. Checked failed reads, a version mismatch, recovery, admin and Play. Independent review approved the timer change. Next verify the complete build and examples.

After 85c8cce0, [built the complete revision](plans/framework-log.md#production-verification-on-85c8cce0), checked the production guide, replayed the offline upgrade and rollback, measured the two builds and [rebuilt the release archive](plans/framework-log.md#rebuild-the-source-archive). All 3,702 active tests and 52 tool tests passed. The [checkpoint](plans/framework-checkpoint.md#current-authoring-checkpoint) lists the commits, review results, upgrade precautions and open checks. Next verify the exact handoff revision with two separate Play sessions.

After 7a0975a4, [checked both Blueprint canvases](plans/framework-log.md#distinguish-execution-from-data-in-blueprint) and the [wiring example](docs/guide/logic.md#connect-an-event-to-an-action). All nine events start with Run. The editor keeps saved port IDs and restores the literal when a wire is removed. All 3,704 active tests and 52 tool tests passed. Physical touch input still needs a device check.

## City defense artwork

The 32 × 24 grid and the existing 17 × 11 pistol, 36 × 11 rifle and 19 × 14 saddle set the scale. These are individual PNGs in `assets-source/sprites-palette/` with binary alpha, 9–11 opaque colors and a dark one-pixel outline. Art faces left. The renderer mirrors the head and body separately. The saddle uses a back offset, the muzzle anchors near (30, 43) in head coordinates. Check new art in both directions beside the original supply box, lamps and walls.

### Town armory and Survival loadout

Added left-facing palette sprites for the horizontal bite pistol (26 × 8), bat (27 × 7), fire axe (26 × 13) and Piercer (37 × 13). The pistol with a downward grip is reserved for levitation. A short air swish accompanies the 14-frame swing. The melee pivot is at (31, 43) in head coordinates or (20, 42) in the magic pose. The two Survival additions use the same poses and attack protocol as the standard weapons.

### Night Mart

The 64 × 48 island uses 32 × 24 art pixels per tile. The store facade spans three 128 × 108 panels at y = 19.25, behind the existing supply box. The two 128 × 140 station roofs sort at y = 26 in front of the spawn lanes. Reserve the bright accents for the store name, the metro signs, signal lights and weapons. Compare the entrances at dusk and under attack. Keep the floor, street markings and litter in the decal pass.
