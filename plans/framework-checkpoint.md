# Redux framework checkpoint

Use this checkpoint to resume the [framework completion task](framework-completion-prompt.md) when authorized. Start from the latest `framework/foundation` in the same checkout as the game and site sources. Check the branch tips, worktrees, index and working tree before changing files. Preserve unrelated work, test evidence, original saves and service configurations.

## Current authoring checkpoint

1 January 2027, Windows and Debian WSL, Node 24.22.1. The [January baseline](framework-log.md#january-authoring-baseline) starts at `7c5778cc` and reviews the commits since `619f5fea`. Both supplied prompts belong to the local workspace. The game and documentation share one checkout. Use the same asset pack, registration order, server IDs and configuration when repeating these checks.

| Work | What to use | Remaining boundary |
| --- | --- | --- |
| [Blueprint](../docs/guide/logic.md) | Open Inspect → Blueprint on a placed copy. Direct Use, Use v1 and Logic remain distinct on disk. Use **Save draft** on the canvas to keep a local file before leaving Map editor. Use the contextual picker, typed values, scoped variables and local Preview. | A local preview cannot execute a live handler. The [reported exit](audits/verify-later-logic.md) when adding Use has no reproduction. |
| [SDK](../docs/guide/sdk-and-blueprint.md) | Build and compile the same Logic JSON from TypeScript or run an authorized Use operation on the current placement. [Compare the four paths](framework-log.md#race-with-the-same-registered-reward). | The inventory names code-only callbacks, factories, arbitrary channel schemas and trusted runtime access. Sharing the format does not convert arbitrary TypeScript. |
| [Terrain and sites](../docs/guide/editor.md) | Raise or lower one level with north steps. Edit registered originals and groups, duplicate them or restore the template. Publish explicitly. | [Other registrations](framework.md#edit-existing-scenes), extra heights, scattered plants, separate seasonal events, roaming animals and fixed geometry remain outside these tools. Private furniture keeps its own owner. |
| [Studio](audits/fw053-reference.md#studio-results) | Keep the local Tools integration, selected pack and reviewed source exports. A server with the trade can import trader files without Tools. | FW05 and FW05.3 remain open for the listed artwork, lighting and physical input checks. Real browser zoom and emulated touch have [separate results](framework-log.md#one-window-for-map-and-blueprint). |
| [Distribution](audits/fw03b-assets.md) | Deployments use static registrations and a coordinated build. Only Town and Expedition ship. The disposable examples are outside the production registrations. | FW03B requires the outstanding permissions or cleared replacements before independent release. Current checks used the local authoring pack. |

### Evidence by build

- [Production matrix](framework-log.md#production-verification-on-85c8cce0), [matched workload](framework-log.md#matched-runs-after-the-startup-correction), [scene comparison](framework-log.md#compare-untouched-scenes) and [offline upgrade](framework-log.md#check-the-production-guide-startup-and-update) on `85c8cce0`. The current handoff changes only these records.
- [BrowserMCP with two traders](framework-log.md#two-traders-in-independent-edge-sessions), [direct, SDK and graph races](framework-log.md#race-with-the-same-registered-reward) and [the repaired range control](framework-log.md#scroll-to-apply-without-changing-a-value). The log identifies the actual build, flags and roles for each trial.
- [Old save replay](framework-log.md#replay-a-house-and-island-and-reject-malformed-item-options) used a copied island and two characters. For the furnished house, the available archived compatibility fixture was used because the earlier personal copy was missing.
- [Archive checks](framework-log.md#rebuild-the-source-archive) address packaging and compatibility only. Keep the [asset permission review](audits/fw03b-assets.md) open.

### Upgrade and recovery

1. Stop the affected game processes and copy the matching build, private configuration, database and `settings/map-editor`. Include both layouts and the separate Logic state. Keep untouched originals. Use a disposable copy to test a change.
2. Install both lockfiles for the game and site. Rebuild sprites on a clean checkout, then the regular build. Update browser and server together. Keep the 0–712 base slots and Expedition's `expedition:branch_pine` at 713. [Compatibility checks](framework-log.md#replay-a-house-and-island-and-reject-malformed-item-options)
3. Preserve object and operation IDs, keys and versions in both publications. A record can still use versions 1 or 2. Logic requires 3, elevations 4 and scenery overrides 5. Show panel v3 and Hide panel v2 apply to new or renamed nodes. [Existing names and refused paths](framework-log.md#check-panel-names-before-publication) remain readable.
4. On load refusal, keep the rejected file and restore matching registrations or the matching build and backups. On **Revision saved but not fully installed**, stop and restart the game with the durable revision. [Recovery procedure](../docs/guide/editor.md#recover-a-saved-map)
5. Roll back a live layout only after checking both players, spawns and routes. Rollback revalidates the previous layout and creates a new revision. It retains grants and persisted variables. Per-load claims, stock and bags clear at restart. A version 1 state file with an ambiguous null cannot identify its former owner. Keep its original declarations. [Storage limitations](../docs/guide/logic.md)

### Review record

Independent read-only reviews used the inherited GPT-6 model. The [log](framework-log.md#january-authoring-baseline) records proposed tree IDs, findings, failed cases, fixes and retests. **REQUEST CHANGES** led to corrections before **APPROVE** on the affected high-risk paths. In particular, see [the first combined review](framework-log.md#recover-individual-mode-sends), [the later four findings](framework-log.md#stop-logic-on-a-partially-installed-map) and [the final recheck](framework-log.md#check-panel-names-before-publication). These verdicts cover the specified changes. The requester's review remains pending on all the January commits. The requester retired the subject marker for verified work after `7201c823`. Historical subjects and trailers remain intact.

### January commits through 85c8cce0

The first 51 local commits follow in order. The table omits the former subject prefix. Use the command under [Review and handoff](#review-and-handoff) to include the handoff itself and read the full messages.

| Revision | Change |
| --- | --- |
| `c5821158` | Record authoring baseline and isolate the failing revision |
| `e43e31a8` | Close upgraded server peers in socket frame tests |
| `e02ae030` | Run registered Use operations through one server commit for SDK and Logic |
| `953b5e52` | Open one Blueprint inspector and create compatible nodes from wires |
| `1c6d7f28` | Recover local Blueprint drafts and edit node groups with history |
| `0d2b4e4d` | Edit typed lists, vectors, object keys and trigger areas on the canvas |
| `204ef1a1` | Bind Logic references and private panel actions to their live owners |
| `8ef4e195` | Protect saved Logic values across reload, removal and competing writers |
| `6a3a1f8c` | Build SDK drafts, node help and the reference from the same catalog |
| `65a79ef9` | Step through an isolated Blueprint trace before applying a draft |
| `ea1d964d` | Raise and lower connected terrain with owned cliffs and walkable steps |
| `2156c182` | Restore the current map template and guard its rollback copy |
| `39b22070` | Edit whole trees and registered scenery across seasonal reloads |
| `2fc70700` | Check the island return trigger against the player position |
| `045fb03d` | Move whole docks with their travel routes, decks and arrivals |
| `bf19597b` | Move and duplicate Expedition interaction groups with their controllers |
| `b8f1c358` | Fit Map and both Blueprint canvases to the browser and keep search through resize |
| `7e4e80ed` | Keep live Logic references separate from player text |
| `a8627ee4` | Create private readable signs from the map, SDK and Blueprint |
| `15d1c470` | Share private Use replies and safe delayed returns with Blueprint |
| `4150150d` | Edit existing signs and send native Use distances to viewers |
| `01ee8e05` | Check published source links and verify the SDK and Native guides |
| `8f6dd3d3` | Keep Playtest input and held movement out of live play |
| `c555b9f2` | Verify the same last reward through both graphs and the SDK |
| `90b3dd9a` | Keep focused numbers unchanged when scrolling editor panels |
| `90f61160` | Release held game keys after focus moves to a personal panel |
| `eca27c19` | Cancel a pending Studio trader read when opening Blueprint |
| `f20997c2` | Match map change listeners by address and require a real Take debit |
| `36372a9c` | Protect the last rollback against incompatible mode placements |
| `8dd23505` | Protect player pixels and map routes from live Logic blockers |
| `a2ff1da0` | Keep committed system replies visible after retiring the speaker |
| `ba37142a` | Retry missed mode state and finish cleanup on a failed channel close |
| `0adba70a` | Duplicate placed objects with independent claims and align the inspector cursor |
| `948a6d92` | Expose opt-in private mode events through the versioned Use registry |
| `5a45fd58` | Keep Meadow tutorial counters legible and clear of game controls |
| `7201c823` | Edit Town benches as whole seats and expose loose stumps and saplings |
| `a96af947` | Move generated Town fences and mounted lanterns as complete groups |
| `ccf98371` | Keep Town cats and Christmas holly attached through map edits and reloads |
| `6aac34c1` | Keep the Town carrot field and its growing plants together through publication |
| `59be4037` | Move the Town bridge as a unit and clear selected terrain paint |
| `f1778c74` | Check reach before either native item interaction path |
| `5fbed500` | Keep Town and Cave lantern actions on their editable boxes |
| `d9f43ebb` | Edit whole mine carts and keep the pickup on the crystal pile |
| `c7275234` | Stop Logic callbacks and retained contexts on interrupted publication |
| `0e42ac72` | Reject runtime pickup ranges before loading saved house and island objects |
| `91081415` | Reserve mode startup objects when validating published layouts |
| `b3730c31` | Check panel names at authoring time and retain legacy refusal paths |
| `b1467386` | Restore the selected Logic nodes when undoing field edits |
| `2141e2b5` | Explain map recovery and Blueprint in the guides and release notes |
| `a9657af3` | Record the combined editor checks and remaining SDK and scene coverage |
| `85c8cce0` | Check game availability when the login listener opens |

## Saved work

The table and numbered recovery list below record the December handoff. Use the [current checkpoint](#current-authoring-checkpoint) above for January results.

| Revision | Results and remaining checks |
| --- | --- |
| `619f5fea` | Last full verification matrix at the December handoff. The compiled suite reported 3,436 passing and 23 pending. All 51 tool tests passed. The production guide crawl found no broken targets or mismatched listings across 914 pages and 105 source listings. The two-player author exercise, Native comparison and recovery evidence are in the [verification log](framework-log.md#two-traders-and-two-claims). |
| `a61f4618` | Saves eight changes across the fast asset build and Studio animation preview. The exact fast copy fix passed 35 cold processes with the same 337 manifest entries. The isolated production build and Docker export passed. The follow-up ZIP rebuild was interrupted. In Studio, the library animations now use the selected view's frame rate and frame count. The 29 focused client tests and two asset tool tests passed on this diff. Combined production verification and review are pending. |

## Resume in this order

The [31 December run](framework-log.md#blueprint-graph-workspace-and-library-playback) finished steps 1–3 apart from warm-install recovery, and part of step 4. Its "Not run" list was the starting point for January.

1. **Finish the fast build check.** Rebuild the saved source ZIP with the config template and a clean assets build. Compare the web, ZIP and Docker outputs by manifest key. Check that the normal optimizer, file inventory and warm-install recovery still work. Record completed and interrupted runs separately. [Build failure and reproduction](audits/build-dependencies.md#fast-asset-copy-on-node-24) · [Distribution inventory](audits/fw03b-assets.md#rebuild-from-the-combined-source)
2. **Verify Studio playback.** In a production Tools build use BrowserMCP to choose `bat` (four frames at 8 FPS), `lantern-on` (eight frames at 12 FPS) and `torch` (one frame by day and six at night). Try Animate, both frame arrows, wraparound, library selection changes and both grip previews. Confirm changing the preview leaves the draft intact and the public game bundle excludes the Tools-only animation hook. Add the results to the Studio tutorial, comparison table and verification log. Keep physical touch and outstanding artwork and lighting checks explicit. [Studio guide](../docs/guide/studio.md) · [Reference comparison](audits/fw053-reference.md#studio-results)
3. **Record the earlier night lamp replay.** Use the saved local observations for the two-player Play comparison, frame selection at midnight and dawn, and the independent review that caught and verified the animation-state correction. Keep that reviewed revision distinct from the pending animation preview commit. [Night lamp recipe](../docs/guide/studio.md#switch-a-light-at-night) · [Reviewer ledger](framework-log.md#framework-review-assignments)
4. **Repeat final integration checks.** Run the full matrix on the combined revision with Node 24.15+ within 24.x, including both architecture checks, the compiled tests, tool tests and the production docs preview. Restore copies of the old character, furnished map and island fixtures in the isolated lab. Join town and Expedition through Play with two sessions and compare the restored saves and catalog IDs. Repeat the matched workload and record comparable join, reconnect, tick and delivery results. Include errors, browser availability and any gaps in the log. [Verification matrix](framework-completion-prompt.md#verification-commits-and-handoff) · [Prior workload](framework-log.md#production-workload-repeat) · [Architecture rules](client-server.md)
5. **Leave the independent release gate open.** Use the current pack for local authoring trials. Wait for cleared replacements or permission for the outstanding groups before repeating the independent release and upgrade checks. Keep town as the default and Expedition as the only bundled example. [Asset groups and credits](audits/fw03b-assets.md#source-groups-and-credits)

## Review and handoff

Keep verified follow-up changes in small local commits. Use `Review-Status: pending` in each commit message until the requesting reviewer sees the full diff and evidence. Report the hashes in order with the checks run and remaining gaps. Take a fresh independent review of substantive changes to the protocol, permissions, graph runtime or persistence. Keep lab credentials, save copies, logs and replay binaries local.

```powershell
git log --format='%h %s%n%b' 619f5fea..HEAD
git diff --check 619f5fea..HEAD
```
