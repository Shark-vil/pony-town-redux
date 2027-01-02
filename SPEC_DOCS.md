# Pony Town Redux documentation specification

This standard supplements [AGENTS.md](AGENTS.md). It covers repository guides, in-game help, release notes, plans and technical references. Use [SPEC_UI.md](SPEC_UI.md) for text and behavior inside the interface.

## Work with the current project

The fork is awaiting refactoring. Describe the paths and behavior a reader can use today. Label proposed designs and migrations explicitly. Use the following scope for each change.

| Change | Documentation work |
| --- | --- |
| Local implementation detail | Check nearby comments and existing references. Update only information that became inaccurate. |
| Player workflow, command or setting | Update the affected instructions, labels, examples and permission notes together. |
| Build, configuration, protocol or storage change | Document affected consumers, compatibility, defaults and recovery where relevant. |
| Planned refactor | Describe the current contract, proposed change and evidence needed to show that behavior survives the move. |
| Completed refactor | Update paths, examples and inbound links in the same change. Verify the public entry points again. |

Keep documentation-only work scoped to documentation. Record discrepancies that need investigation through the [audit process](plans/README.md#unconfirmed-issues-and-audits).

## Choose the reader and location

| Reader | Primary source | What the reader needs |
| --- | --- | --- |
| Player | [In-game Help](src/ts/components/app/help/help.pug) and the relevant control | Where to start, what happens, restrictions and how to cancel or recover |
| Server operator | [README](README.md) and [configuration template](config-template.json) | Prerequisites, environment, defaults, restart or rebuild requirements and persistence |
| Contributor | [AGENTS.md](AGENTS.md), the relevant specification and source | Ownership, entry points, contracts and verification |
| Mode author | [Developer guide](docs/README.md), [site guides](docs/guide/index.md) and TSDoc alongside the game code | Keep examples and code in the same checkout. [Build the references](docs/README.md#build-the-documentation) from that revision. |
| Maintainer planning work | [Plan index](plans/README.md) and linked cards | Evidence, remaining work, priority, status and acceptance checks |
| Reader reviewing a release | [Public changelog](CHANGELOG.md) or [developer changelog](DEVCHANGELOG.md) | Changes in that release and any action the reader must take |

Keep a shared fact in one authoritative location and link to it from related pages. Extend the existing guide first. Add a page when a distinct reader task needs its own entry point, and link it from the relevant index.

## Verify claims

1. Trace the real entry point through its callers. Check the UI binding, command registration, handler, permissions, defaults, storage and tests relevant to the claim.
2. Identify who can use the feature and under which conditions. Check ordinary builds, feature flags, roles, map types and optional services when they affect access.
3. Distinguish source inspection, test results and observations from a running game. State any unverified condition that changes the instructions.
4. Use the fork's implementation for current behavior. Historical notes and upstream releases provide context. A visible button, enum member or passing mock alone cannot establish an end-to-end workflow.

For example, the [house commands](src/ts/server/commands.ts) share an editing check but pass different leader requirements. Verify each command separately. A player guide for `/loadhouse` should mention the house, the party leader rule, the save/load cooldown and the need for an existing save.

## Write usable instructions

- Write project documentation and plan cards in English. Match existing interface terminology. Preserve literal commands, key names, option names and filenames. Update any existing translations of affected instructions.
- Begin a guide with the goal and prerequisites. Identify the working directory, shell and environment when they matter. Give steps in execution order and include an observable result.
- Use descriptive headings, short paragraphs, numbered procedures and fenced examples with a language tag. Use tables for genuine comparisons. Give screenshots meaningful captions or alternative text.
- Show valid, minimal examples using safe placeholders. Label partial configuration snippets. Keep private paths, secrets, player records and machine-specific dumps out of published material.
- For troubleshooting, start with the symptom and a reversible check. Explain what each result means, how to restore the original state and when data could be lost. Label hypotheses and distinguish a missing prerequisite from a defect.
- For command and configuration references, include syntax, scope, supported values, units, defaults, permissions, effects and failure behavior as applicable. Explain when a setting takes effect and where it persists.
- For architecture changes, identify the owner of mutable state, the call or message flow, lifecycle and cleanup. For saved or transmitted data, cover identifiers, version handling, older inputs and behavior on failure. Link to focused tests or fixtures.

## Maintain plans and release notes

- Check the current branch before adding or closing a card. Keep priority and completion in the [index](plans/README.md). Cite a stable symbol alongside a source link when line numbers may drift.
- Describe only confirmed missing behavior in feature cards. For upstream comparisons, include the release and enough context to understand the gap without a local copy of `pony.town.changelog`.
- Give audits a reproducible question, environment, steps and expected result. Record the tested revision, observations and outcome. Link a fix only after reproducing the issue locally.
- Preserve historical entries. For a new release, use the heading pattern `## Season 1 — Patch 6 | Stable` with the actual approved numbers and status. The [version parser](src/ts/client/changelogUtils.ts) recognizes `Patch`. Check the [Gulp extraction step](gulpfile.js) when changing Markdown structure.
- Keep release notes safe to distribute. Use the public file for player-visible changes and the developer file for technical details. Edit the Markdown sources and regenerate through the normal build.

## Completion checks

- [ ] Follow the changed instructions from the reader's starting point. Verify commands, prerequisites, defaults, paths and permissions against the current branch.
- [ ] Check relative links, anchors, filename case and links back from indexes. Review tables, lists and code blocks in rendered form when layout changes.
- [ ] For changes to in-game help or release rendering, check the affected view and relevant roles. For repository-only prose, validate the documents directly.
- [ ] Review the diff and run `git diff --check`. Check new files separately before staging. Report checks performed and any remaining uncertainty.
