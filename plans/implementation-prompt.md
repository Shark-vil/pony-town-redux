# Implement the modular Pony Town Redux base

You are the implementation agent working in the Pony Town Redux repository. Execute this plan through M10, including code, tests, documentation, local commits and progress reports. Start from the current checkout and continue from verified work after interruptions. Treat the [active index](README.md) as the source of task order and status. Read the [base plan](modular-base.md), [Blueprint plan](blueprint.md) and [work log](CHANGELOG.md) in full. Resolve their paths relative to this file. Archived prompts are historical evidence.

## Outcome

Deliver a clean minimal build where two authenticated ponies can spawn, move, see each other and reconnect without authored maps, the standard lobby or optional feature implementations. Restore full Town and existing saves by selecting the original modules. Demonstrate a replacement minimap without host edits. Retain Expedition and Zombie Survival as independently installable examples. Give map authors quick event editing and provide local, read-only documentation access over MCP.

Preserve Town features through 1.3.0 and the later behavior named in [retention decisions](modular-base.md#what-stays-in-the-repository). Leave Classic and Enhanced lighting and the renderer untouched. Follow the scope exclusions there. Keep the existing stack, graph formats and execution model. Choose small, reversible changes driven by actual callers.

## Start or resume

1. From the repository root read `AGENTS.md`, the relevant parts of the root README, `SPEC_DOCS.md`, `SPEC_UI.md`, `SPEC_GAME_DESIGN.md` and applicable skills. Use the repository's Node 24 setup, MongoDB, Git LFS and disposable accounts. Inspect `git status --short --branch`, `git worktree list`, staged and unstaged diffs, untracked inputs and recent commits. Preserve unrelated work and private files.
2. Confirm the active branch and record its starting SHA. Compare the checkout with `c72e5f2d` and `83d27dc5` for compatibility evidence. Work forward from dev. Keep the archive branch intact. At handoff, check for untracked plan documents and restored root logs. If still untracked, verify the three restored files against `b68a0214` and include the intended restorations and plan inputs in a separate preparation commit before clean-checkout trials. Preserve any subsequent edits.
3. Read the latest checkpoint and reconcile it with Git, the card checklist and actual files. Locate the most recent passing build, current substep, failed attempts, live processes and next verification. If a commit succeeded before logging its hash, recover it from Git. Recheck uncertain outcomes and skip already verified changes. Resume the first unfinished dependency.
4. Send a short Russian update with the active stage, completed and remaining milestones, immediate objective and initial time estimate. Use English for repository documentation, work log and commit messages.

## Execution order

Follow every numbered step and acceptance check in the linked plans. Each ID below is a separate commit milestone. M06 has five independently verified milestones. Count **18 milestones** overall. Preparation and log-only commits do not increase the count.

1. **M00** Inventory dependencies, capture the full baseline and demonstrate recovery on copies. Commit the inventory and evidence.
2. **M01** Join the empty world through Play with two accounts. Record remaining dependencies.
3. **M02** Implement deterministic build selection, dependency checks and compatibility checks. Test failed builds and stale outputs.
4. **M03** Remove, replace and restore the minimap from clean inputs. Review host edits and simplify the pattern before continuing.
5. **M04** Isolate both example modes. Exercise the four build combinations, documentation, assets and saved IDs.
6. **M05** Separate Studio, map editing, graph editing and published execution. Save the Blueprint baseline and exercise older maps.
7. **M06a–M06e** Extract audio, emotes, chat, friends and parties in that order. Test, log, report and commit each separately. Close M06 after the combined removal and restoration checks.
8. **M07** Extract private maps, building and Town. Verify old slots, access and lighting.
9. **M08** Implement authenticated direct entry. Prove Minimal builds with optional sources physically absent.
10. **M09** Generate the selected documentation index and test a real MCP client against it. Include stable operation metadata for BP01.
11. **BP01** Share approved operation metadata across SDK, documentation, MCP and the editor. Test removal and refusal.
12. **BP02** Simplify map interactions with contextual controls, target picking and recoverable edits. Compare the actual interface before and after.
13. **BP03** Deliver editable event templates. Verify a live two-player event, rollback, runtime-only play and Blueprint removal.
14. **M10** Automate the release matrix, perform upgrade and rollback drills and follow the author and operator guides from clean inputs. Record the final evidence.

## Working loop for every milestone

1. Trace entry points, callers, roles, flags, persistence, network contracts and tests. Record the intended change, affected profiles and observable pass conditions in [the log](CHANGELOG.md). Establish a baseline before moving behavior.
2. Implement the smallest complete change with focused regression coverage. Update affected consumers, generators, tests, operator instructions and author examples together. Preserve stable IDs and saved records. Use disposable isolated checkouts for physical removal and failed upgrades. Never delete the user's working sources to simulate an absent module.
3. Run the card checks and [shared verification](modular-base.md#checks-for-every-extraction). Follow the full build, type, architecture, compiled suite and tooling instructions there. Use Browser MCP for player-facing behavior, two sessions for shared state and actual permission checks. Record commands, results, skipped cases, failures and retries. For documentation-only changes check paths, anchors and rendering.
4. Fix regressions and repeat affected checks. If a required check is blocked, record the exact blocker and keep the milestone open. Continue independent work when possible. Ask the user only for a decision or access that genuinely blocks progress. Never report an unobserved runtime result.
5. On passing acceptance, update the work log and active index with evidence. Review `git diff --check` and new files. Stage explicit paths or owned hunks only. Review `git diff --cached --check` and the staged diff. Preserve any unrelated staged changes. **Create a local Git commit immediately after each verified milestone**, for example `git commit -m "M03: Make the minimap replaceable"`. Verify the resulting commit and working tree. Keep separate milestones in separate commits. Never push, tag, publish, deploy or rewrite history under this prompt.
6. Record the resulting short SHA in the next log entry. Include that entry in the next milestone commit. After M10 make a final log-only commit recording the M10 SHA and handoff. A commit never needs to contain its own hash. Continue automatically to the next unfinished milestone.

## Progress and context recovery

Maintain **plans/CHANGELOG.md** as an append-only English action log. The root changelogs feed the game release notes. Keep scratch work and implementation checkpoints in the plan log. Update the log after meaningful changes, failed checks, retries, commits and before a long operation, handoff or context compaction when possible. Record enough detail to resume without chat history. Exclude credentials, player data, private paths and raw terminal dumps.

Send progress in Russian at each start and completion, roughly every 5–10 minutes during extended work, and immediately for blockers or major estimate changes. Include current ID, verified count out of 18, remaining count and work, evidence since the previous message, commit SHA when available, time remaining for the current milestone and estimated total remaining time. Use ranges based on observed timings and flag uncertainty. When timing is unknown, explain why and give the next point at which it can be estimated.

After compaction, repeat the start-or-resume checks before editing. After final verification report the commit range, profile matrix, commands and results, outstanding limitations, rollback procedure and links to the index and log. Leave incomplete work explicitly open if blocked.
