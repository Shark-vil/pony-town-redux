# Implement the first working Redux framework

Implement and verify a working foundation in the Pony Town Redux repository. Start with the [contributor guide](../AGENTS.md), the [priority queue](README.md#next-work-in-order), the [framework specification](framework.md) and the [developer guide](../docs/README.md). Read the applicable repository specifications before editing. Complete the implementation, documentation, browser verification and reviewed commits below.

The deliverable is a playable Expedition server on the existing client and engine, a small TypeScript SDK demonstrated by real game mechanics, and one verified asset pack override. A server with the current configuration must continue to open the social town through Play with its existing features and saves.

## Branch and milestones

- Check the working tree and record the current `dev` commit. Create a dedicated feature branch from that commit, for example `framework/foundation`. If the current checkout has pending work, use an isolated worktree. Read any relevant uncommitted plan notes for context and preserve the original files. Keep implementation commits on the feature branch. Pushing, merging and deploying require separate authorization.
- Keep changes small enough to review by milestone. Use the existing TypeScript build, game server selector and direct module imports. Extract SDK operations from the example as they are needed. Authors should be able to use the documented API or follow its implementation and change the engine in a fork.
- Studio, Blueprint, an add-on loader, a full independent asset distribution, combat and vehicle physics belong to later cards. Keep their status visible in the plan.

| Milestone | Implementation and acceptance |
| --- | --- |
| **FW01 + FW02 · Enter Expedition** | Add an optional server mode setting and select it at startup. Give Expedition a separate server ID, a small map, a spawn and a sign exercised through the first documented server operation. Reuse Play. In MCP, enter both servers with the same test character, interact with the sign, change the season and reconnect. Verify separate positions, safe fallback for unavailable destinations and access to existing town saves. Check the default configuration and reject an unknown mode with a clear startup diagnostic. Start the documentation workflow during this milestone. |
| **FW04 · Gather and share** | Compose gathering, inventory and chest as ordinary TypeScript modules. Support a configurable wood reward, one respawn per successful harvest, private inventory feedback and a shared chest. Use two independent browser sessions. Check what each player sees, out-of-range interactions, simultaneous withdrawal of the last item and cleanup after a map is disposed. Preserve demo inventory across reconnect for the lifetime of the map and document when it resets. Show how changing one setting affects the actual reward. |
| **FW03A · Build with a selected asset pack** | Implement the first build-time pack selection using the Expedition tree and one sound as fixtures. Verify the current build, a partial override and a rebuild after reverting in the same workspace. Track provenance and reject missing required files or broken references before replacing a valid build. Use MCP to compare two clients, an existing character and map, the rendered asset, the selected sound, collisions and the harvest result. If an audio fixture is needed, use an authorized local asset or an original effect. Record which files still come from the base pack. FW03B remains open until independently sourced assets and a clean release build prove it. |

## Browser verification through MCP

- Run every player-facing acceptance test through BrowserMCP against a running local build. Use disposable test data and two independent browser sessions for multiplayer checks. Establish baseline behavior before changing startup, persistence or network-facing behavior. Follow the real player path through Play and inspect visible results and console errors.
- Use the browser to verify the docs site as well. Open its production preview and follow the getting-started guide, SDK reference and source links. Reproduce the worked game example in the browser and compare its outcome with the guide.
- Run the repository's required architecture, type, build and automated checks as supporting evidence. Run the docs workflow build for docs changes. Command-line checks cover build and internal contracts. Player-facing acceptance requires MCP evidence. If MCP is unavailable or a scenario cannot be exercised, record the blocker and keep the affected milestone open.
- Record the tested build, environment, scenario, expected and observed behavior, second-client result where relevant, and any remaining gap. Keep credentials, account data and private local paths out of the evidence.

## VitePress and TypeDoc

Maintain the documentation in the `docs` branch alongside each implementation milestone. Use the existing first-change guide as the starting point. Add a VitePress site, a TypeDoc configuration with explicit public SDK entry points, and repeatable commands for local preview and production builds. Configure the GitHub Actions docs workflow to run on pushes to `master`. Build the site from the `docs` branch and generate the API reference from the triggering `master` commit. Install dependencies from the lockfile and upload the static output as an artifact. Verify that the guide and API reference link to each other from the built site. Keep generated documentation and caches out of Git.

Use short task-based pages. Give each working example the file to edit, the few relevant lines, where to try it in game and what the player should see. The first walkthrough should place a sign that responds to a click. Add a gathering example with an observable reward and respawn as soon as it works. Explain unfamiliar terms when they first appear. Use TypeDoc for signatures, parameters and return values. Link to source when a maintainer needs to trace or change the behavior. Model the navigation and examples on the [Facepunch wiki](https://wiki.facepunch.com/gmod/) and its [function pages](https://wiki.facepunch.com/gmod/hook.Add). Consult the [VitePress guide](https://vitepress.dev/guide/getting-started) and [TypeDoc documentation](https://typedoc.org/documents/Overview.html) for setup.

## Review gate and commit

For each milestone, complete these steps before moving on.

1. Update the task status and evidence links in [the plan index](README.md#redux-framework). Record the implementation decisions, test evidence, regressions found and fixes in `plans/framework-log.md`. Update the affected guides in the `docs` branch. Mark a card complete only when all its acceptance criteria are met. When a commit delivers only part of a card, record what passed and keep the card open.
2. Spawn a fresh, independent review sub-agent before committing. Give it the milestone, its acceptance criteria, the base revision, the full proposed diff and the test evidence. Include new files and the documentation changes. Ask it to review correctness, test quality, feature regressions, compatibility and performance, with particular attention to the default town path and affected callers. The reviewer does not implement the change.
3. Require a clear **APPROVE** or **REQUEST CHANGES** verdict. For changes requested, have the reviewer explain the issue, point to the file and describe its impact or a reproduction. Fix the findings, rerun affected checks and ask for review of the revised diff. A substantive edit after approval requires another review.
4. Record the verdict and any deferred findings in the milestone log. Commit only the reviewed changes and their evidence after approval. If independent review is unavailable, preserve the work on the branch and report that the commit is pending review.

Finish with the branch name, milestone commits, documented examples, MCP results, review verdicts and any open plan items. Link to the plan and the log.
