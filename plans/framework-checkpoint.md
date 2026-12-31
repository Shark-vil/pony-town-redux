# Redux framework checkpoint

Use this checkpoint to resume the [framework completion task](framework-completion-prompt.md) when authorized. Start from the latest `framework/foundation` in the same checkout as the game and site sources. Check the branch tips, worktrees, index and working tree before changing files. Preserve unrelated work, test evidence, original saves and service configurations.

## Saved work

| Revision | Results and remaining checks |
| --- | --- |
| `619f5fea` | Last revision with the full verification matrix. The compiled suite reported 3,436 passing and 23 pending. All 51 tool tests passed. The production guide crawl found no broken targets or mismatched listings across 914 pages and 105 source listings. The two-player author exercise, Native comparison and recovery evidence are in the [verification log](framework-log.md#two-traders-and-two-claims). |
| `a61f4618` | Saves eight changes across the fast asset build and Studio animation preview. The exact fast copy fix passed 35 cold processes with the same 337 manifest entries. The isolated production build and Docker export passed. The follow-up ZIP rebuild was interrupted. In Studio, the library animations now use the selected view's frame rate and frame count. The 29 focused client tests and two asset tool tests passed on this diff. Combined production verification and review are pending. |

## Resume in this order

The [31 December run](framework-log.md#blueprint-graph-workspace-and-library-playback) finished steps 1–3 apart from warm-install recovery, and part of step 4. Its "Not run" list is what remains.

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
