# Pony Town Redux contributor guide

These rules apply throughout the repository. This custom server derives from Pony Town v0.55.2 and has its own release history. Use the current branch as the source of truth for behavior.

## Before editing

- For documentation and changes to documented behavior, follow [SPEC_DOCS.md](SPEC_DOCS.md).
- For interface work, follow [SPEC_UI.md](SPEC_UI.md). Compare with the nearest existing control before implementation and review them side by side afterward.
- For world layout, art, animation, lighting and game interactions, follow [SPEC_GAME_DESIGN.md](SPEC_GAME_DESIGN.md). Use both design specifications for features that span the world and its interface. A major visual departure requires an explicit user request.
- The repository is awaiting refactoring. Apply these standards to the change and its affected callers. Keep broader restructuring for a dedicated task.
- Check `git status --short` and preserve unrelated work. Keep the diff focused on the request. Commit, push or deploy only when the user authorizes that action.
- Start with the relevant section of [README.md](README.md) and the matching [plan](plans/README.md), if any. Trace the entry point, callers, shared types, persistence and tests affected by the change.
- Search for equivalent behavior under other names. Check whether a control actually reaches its handler and whether a feature requires `BETA`, `DEVELOPMENT`, a server flag or a privileged role.
- Prefer the smallest complete, readable change. Reuse existing components and helpers, follow [.editorconfig](.editorconfig) and explain surprising constraints close to the code. Avoid speculative abstractions, new dependencies for trivial work and unrelated formatting.

## Code ownership

| Path | Responsibility |
| --- | --- |
| `src/ts/components/` | Angular UI, Pug templates, SCSS and services |
| `src/ts/client/`, `src/ts/graphics/` | Game input, client state, animation and rendering |
| `src/ts/common/` | Shared types, game rules, entity definitions and codecs |
| `src/ts/modes/` | Static mode registrations and mode-specific code. [Expedition](src/ts/modes/expedition/README.md) groups rules in `server/`, portable definitions in `shared/` and views in `client/`. |
| `src/ts/server/` | Authoritative actions, permissions, world state, APIs and MongoDB access |
| `src/maps/`, `src/ts/server/maps/` | Map data, construction and interactions |
| `src/ts/tests/` | Mocha specs and fixtures organized by subsystem |

Use [shared interfaces](src/ts/common/interfaces.ts) for gameplay and the wire format. Extend them in [client interfaces](src/ts/client/interfaces.ts) for local state. Keep sprites, palettes and batches in [graphics interfaces](src/ts/graphics/interfaces.ts). Read DOM events in the browser. Keep queue and cleanup limits in [server constants](src/ts/server/constants.ts).

Register server modes in [modes/server.ts](src/ts/modes/server.ts). Keep the [town entry](src/ts/server/maps/town.ts) as the default. Install maps and state per world. Keep new mode choices out of the engine and preserve the server IDs used for saves.

Keep admin responses in [shared types](src/ts/common/adminInterfaces.ts). Put process APIs and caches in [server types](src/ts/server/adminInterfaces.ts). Project only the fields a subscriber needs in [AdminService](src/ts/server/services/adminService.ts). Verify updates and disposal with the [admin tests](src/ts/tests/server/adminFilters.spec.ts).

Browser and server modules may import shared TypeScript. Keep browser callbacks and server handlers on their own side. Shared code must run without either application. After generating sources, run `npm run check-architecture`. After a full build, add `-- --compiled` to compare actual Node resolution in `src/scripts/` with TypeScript emission. Use `node tools/check-architecture.cjs --compiled --map` to inspect resolved imports, entry points and cycle paths. Use direct imports or literal loaders. Shared code cannot rely on DOM or Node globals. See the [architecture plan](plans/client-server.md#arch01-enforce-module-boundaries).

## Gameplay and compatibility

- Validate client requests on the server. Check identity, permissions, current map, target, range and limits where applicable. Recheck state before completing delayed actions such as trades or invitations.
- Keep socket metadata in the shared [request](src/ts/common/serverContracts.ts) and [callback](src/ts/common/clientContracts.ts) contracts. Preserve method order, numeric IDs, enum values and bit layouts on the wire and in saves. Update both handlers, codecs and affected mocks together. Check the [packet fixtures](src/ts/tests/server/protocolCompatibility.spec.ts) and [recipient visibility](src/ts/tests/common/encoders/updateEncoder.spec.ts).
- For [session and version checks](plans/client-server.md#session-and-version-checks), exercise Play, admin, reconnect and the workload driver together.
- For character, collection or map format changes, test an older record and a new save/load round trip. Provide a migration or compatible reader when the layout changes. Preserve the original record if decoding fails.
- Check keyboard, mouse and touch paths affected by UI changes. Respect focus in chat, text fields and modals. Release subscriptions, listeners and timers when their owner closes or disconnects.
- Keep work per frame and server tick bounded. Reuse region queries and existing update paths. Verify performance claims with comparable measurements.

## Builds, assets and data

- Follow the [setup instructions](README.md#prerequisites) for Node.js 24.15 or later in the 24.x series, MongoDB and Git LFS. Use `npm ci` for a fresh install. See [package.json](package.json) and [gulpfile.js](gulpfile.js) for build commands.
- Edit sprite sources in `assets-source/`. Use `npm run build-sprites` for the initial build or changed sprites. Use `npm run build` for a regular build. Follow the [asset license terms](README.md#licensing) when adding assets.
- Preserve the [base catalog](src/ts/common/entities.ts) and [base views](src/ts/client/entityViews.ts). Append mode types in [modes/shared.ts](src/ts/modes/shared.ts) in wire order. Register the matching views and artwork checks in [modes/client.ts](src/ts/modes/client.ts). Keep the same permanent keys on every server. Run the [view checks](src/ts/tests/client/entityViews.spec.ts) after changing a key or sprite anchor.
- Keep the [gameplay metadata](src/ts/tools/game-data.ts) and `terrain.bin` in sync with the sprite sources. Run `npm run build-sprites` after changing the extractor or its inputs. Run `node --test tools/*.test.cjs` for local manager and architecture checks.
- Change sources or generators for `build/`, `build-copy/`, `src/scripts/` and generated TypeScript. Preserve the tracked exception `src/ts/generated/gamepad-template.ts`.
- Keep credentials, local `config.json`, logs and player data private. Put shareable defaults in `config-template.json`. Use disposable accounts and isolated test data for persistence checks.

## Plans and documentation

- Write plans in English. Keep priority, status and links in [plans/README.md](plans/README.md). Mark work complete after verifying the card's acceptance checks.
- Treat `pony.town.changelog`, when available, as an upstream release reference. Add only confirmed missing behavior to `plans/tasks/`. Cite the relevant release and local code. For partial implementations, describe the remaining gap.
- Record suspected defects in `plans/audits/` with reproduction steps and evidence. Open a fix task once the defect reproduces in this fork. Distinguish outdated test expectations from player-visible failures.
- Update affected setup or usage instructions. Gulp reads [CHANGELOG.md](CHANGELOG.md) for players and [DEVCHANGELOG.md](DEVCHANGELOG.md) for developers. Follow the existing release format when adding entries.

## Release versions

- Use `MAJOR.MINOR.PATCH` for a stable release and a SemVer suffix for pre-releases. Use `-alpha.N` for early previews, `-beta.N` for broader testing and `-rc.N` for release candidates. Run `npm version <version> --no-git-tag-version` to update both package files. The workflow creates the Git tag from the package version on `master`.
- Use the manual **Docker image** workflow on `dev` for a snapshot. The workflow assigns `snapshot-<full-sha>` as the tag. Keep the existing package version. Pre-releases and snapshots are ZIP releases. Only stable builds go to GitHub Packages. See [Publish a release](README.md#publish-a-release).

## Tools and Skills Usage

- **BrowserMCP.** Use it to inspect the running game and reproduce browser-side bugs. Visually verify player-facing changes through the normal game UI, including UI/UX, rendering, animations, player interactions and other browser-side behavior. Check console errors and runtime state when available. A successful build or static analysis alone cannot establish correct browser-side behavior.
- **Ponytail skills.** Select and use the applicable skill for codebase exploration, implementation, debugging, refactoring, architecture analysis, code reviews or technical audits.
- **Universal Modder.** Use it selectively for game mechanics, legacy game code, asset integration, rendering or engine-level modifications when its capabilities fit. Ordinary web and backend work does not require it.
- Select tools and skills based on the task. Read the corresponding `SKILL.md` before using a skill, and combine applicable skills with BrowserMCP when implementation requires runtime or visual verification.
- Claim runtime verification only when you performed it. Report unavailable tools and any verification limitations.

## Verification

- Reproduce bugs where practical. Add focused regression coverage for changed behavior. Keep assertions meaningful and justify fixture changes.
- After generating required sources, run `node node_modules/typescript/bin/tsc --noEmit` for type checking. Use `npm test` for the compiled suite. To run one suite directly in PowerShell, replace the example path as needed.

  ```powershell
  $env:TS_NODE_FILES = 'true'
  node node_modules/mocha/bin/mocha -r ts-node/register src/ts/tests/server/serverActions.spec.ts --exit
  ```

- For shared state, verify what a second client sees. For documentation-only changes, check paths, links and formatting.
- Review the final diff and run `git diff --check`. Report what changed, which checks ran, any failures and what still needs runtime verification.
