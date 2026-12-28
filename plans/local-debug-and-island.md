# Local debug controls and island comparison

[Order and status](README.md#next-work-in-order) · Planning baseline `46ab06a` · 2026-12-27

First make repeated local testing possible from one account. Then inspect the complete island editor and produce a gap map for a separate implementation pass. Use the [operator guide](local-tools-guide.md) for the implemented API and [verification notes](audits/D04-local-verification.md) for runtime limits. The [interaction matrix](audits/A10-island-interactions.md) and [gap map](audits/A11-island-gaps.md) separate observations from open checks.

## Tools and working rules

- Use PowerShell, Git and ripgrep to inspect changes, trace handlers and compare the current branch with [A09](audits/A09-island-builder.md). Review [UI](../SPEC_UI.md), [game design](../SPEC_GAME_DESIGN.md) and [documentation](../SPEC_DOCS.md) before the relevant changes.
- Use Docker Compose for the local Test server, the repository CLI for roles and a minimal read-only account lookup in the local MongoDB service. Keep account identifiers, credentials, configuration, logs and player data out of commits and reports.
- Use Browser MCP on the existing tabs. Check the active origin before every action batch. Use the owner console helpers only on [localhost](http://localhost:8090/). Inspect [Pony Town](https://pony.town/) through visible controls, tooltips, screenshots and ordinary input.
- Use TypeScript, Mocha and the existing build pipeline. Keep comparison captures and the supplied `references/` directory out of Git. Commit each verified code or documentation stage in English. Verify staged paths and update the [index](README.md) against the evidence.

## D01 Local ownership

1. Check the branch, working tree, Compose project, running image and server startup flags. Record the existing local build and test baseline. Check for unsaved layouts before any restart. Preserve MongoDB volumes.
2. Identify the intended signed-in **local** account using the login and stable account ID. Distinguish the account from a character or display name. Resolve an ambiguous match before granting access. Record the original role set privately.
3. Trace [role helpers](../src/ts/common/accountUtils.ts), [player initialization](../src/ts/server/playerUtils.ts), [command dispatch](../src/ts/server/commands.ts), [socket actions](../src/ts/server/serverActions.ts), [client role state](../src/ts/components/services/model.ts) and the [editor gate](../src/ts/components/app/app.pug). Record which checks use roles, server flags, `BETA` or `DEVELOPMENT`. The [Compose image](../Dockerfile) starts login, admin and game services without beta mode.
4. Use the existing `owner` role, which includes admin and moderator checks. `dev` has a separate check. Verify any need for it independently. Use the [documented CLI](../README.md#addingremoving-roles) inside the local server container, only for a missing role. Preserve existing grants. Avoid hard-coded usernames, automatic grants on startup and changes to public servers.
5. Re-read the account and reconnect. Verify the effective role, local admin entry and one harmless privileged action. The [CLI](../cli.js) prints success without checking the matched count. Document how to remove only newly added roles and refresh active sessions. Keep the local account change separate from Git.

**Exit check** — The intended local owner can use the existing admin features. A second ordinary account retains its original permissions. The permission matrix identifies any remaining gaps.

## D02 Actions and player view

1. Reuse the existing `/map`, `/tp`, `/goto` and `/speed` implementations where their semantics fit. Inventory the existing debug overlays and editor before adding controls. Keep the new tools explicitly enabled only for the local server and authorized owners. A browser origin or a client-side flag cannot authorize a request.
2. Implement one typed set of actions for the panel and console. Prioritize map readiness, current position, main spawn, harbor, personal or party island, house, return to the previous valid position, coordinate teleport, speed presets and reset. Include opening the builder at a requested tab and inspecting the selected tool, floor or object. Provide coordinates and collision or region overlays where supported.
3. Route private destinations through [`goToMap` and `findOrCreateMapForClient`](../src/ts/server/world.ts). The existing `/goto` searches loaded instances and can select the first match. Resolve party ownership at execution time, including on return. Check finite coordinates, map bounds, walkable landing, server limits, switch state and disconnects. Return success only after the destination is ready. Reject stale requests and time out with a useful error.
4. Implement an effective **Player** mode for this game session. Preserve the owner's stored roles. Recompute gameplay permissions on the server and refresh client flags, menus, help, shortcuts, overlays and editor data. Stop active debug tools, clear pending movement and restore normal speed. Apply ordinary player restrictions to commands, game actions, map access, builder locks and limits. Keep normal party leadership and earned progress. Test private and public maps separately.
5. Preserve a discreet exit shortcut and a narrowly scoped console operation for restoring Admin mode. Recheck the real owner and local feature flag on every restore. Revoke access immediately on role loss. Specify reconnect behavior, clear session-only state on logout and verify that changing accounts cannot inherit the previous session. Describe the boundary between game preview and the separate admin site.
6. Reuse existing message types when possible. If a protocol extension is required, update shared types, both endpoints, codecs and tests together. Preserve existing numeric IDs. Keep global season, weather and clock operations separate from private-map previews. Exclude implicit world changes from quick navigation.

**Exit check** — From a fresh server, reach the correct island and house without walking, return safely and repeat under a different party. In Player mode, direct privileged calls fail as they do for a normal account. Restore Admin mode without switching accounts.

## D03 Controls and console

Use the existing settings menu and editor as UI references. Provide a visible owner-only entry, mode indicator and compact panel with destinations, coordinates, speed, overlays and build shortcuts. Show pending, disabled, failed and successful actions. Keep the canvas usable. Support keyboard and touch, respect chat and modal focus, and let Escape dismiss one layer. Keep debug controls out of ordinary player screenshots.

Local console workflow for a human or Browser MCP

```js
const debug = window.ptDebug
await debug.help()
await debug.state()
await debug.go('island')
await debug.build('objects')
await debug.mode('player')
await window.ptDebug.mode('admin')
await window.ptDebug.go('house')
await window.ptDebug.back()
```

Changing modes clears the previous position. Visiting the house after restoration establishes the return to the island.

- Define the actual names, signatures, units and available destinations in one guide. Include examples for `go('harbor')`, `go('house')`, `tp(x, y)`, speed reset, inspecting the active selection and waiting for a map change.
- Return serializable results with success, error code, message and relevant state. Provide predictable readiness and timeout behavior so automation can act without arbitrary sleeps. Avoid exposing the game object, raw socket, credentials, arbitrary execution or unrestricted command dispatch.
- Keep the ordinary player's console free of the debug API. In owner preview, limit it to mode status and secure restoration. Invalidate retained references on logout or role change. Run the same permission checks for clicks and console calls.

## D04 Verification and handoff

- Cover owner, ordinary player, owner in Player mode, revoked owner and disabled local tools. Check entry and denial through the panel, console, chat commands and server actions. Test invalid coordinates, repeated clicks, simultaneous transfers, fresh and existing islands, party changes, reconnect and stale console handles.
- Run the focused specs, `node node_modules/typescript/bin/tsc --noEmit`, `npm test` and the affected build. Compare failures against the fresh baseline. Rebuild only the local service when needed. Use Browser MCP to compare both modes with a separate ordinary test client. Verify UI and actual server effects, including what another client sees.
- Link an English operator and automation guide from the [README](../README.md). Cover activation, role grant and rollback with placeholders, UI navigation, every console call, return values, errors, recovery and limits of Player mode. Test the published examples from a clean page load.
- **Gate before A10** — Demonstrate a repeatable round trip from main spawn to island to house and back, switch modes without changing accounts, verify denial and restoration, and record evidence and outstanding risks. Resolve blockers before the live island audit.

## A10 Island interaction audit

**Question** — Which controls, interactions and states are missing, partially implemented or defective in the local island editor? Revisit every branch, including controls previously marked complete. Use [A09](audits/A09-island-builder.md) as a starting list. Record the observed upstream version, date, local commit, account context, map, viewport, zoom, input device and starting tool.

1. Establish comparable scenes on the two islands. On localhost use debug navigation, then switch to Player mode before observation. Record the route from arrival to the editor, default state, first-time hints, entry points, keyboard shortcuts, closing and reopening.
2. Traverse each visible branch to its last reachable control. Expand every tab, nested menu, overflow list, right-click or long-press action, tooltip, variant picker, confirmation and disabled option. Scroll every row, column and virtualized list to its end. Repeat with empty and populated selections, compact and expanded panels, search active and cleared, objects selected and different tools held. Add newly discovered branches to the traversal list.
3. For each tool record prerequisites, targeting, preview, click, repeated use, drag in both directions, snapping, wheel and modifier keys, touch alternative, cancel, undo, redo, invalid targets, feedback and resulting selection. Test overlapping objects, walls, edges, doors, spawn protection, locks and limits. Check what changes after a tool switch or reopening the panel.
4. Inspect these starting branches and follow any additional controls found at runtime.

| Branch | Required observations |
| --- | --- |
| Panel and toolbar | Placement, dimensions, scrolling, focus, shortcuts, compact mode, search, favorites or recents if present, counters, selected and unavailable states |
| Objects | Category and subcategory hierarchy, variants, movement, precision, clone, removal, color, rotation, flipping, layering, seasonal forms, interaction and collision |
| Floors | Every material and swatch, brush size, single tile, rectangle, replacement, boundaries, water, transitions and cancellation |
| Walls and fences | Material families, height, orientation, segment placement, corners, joins, gaps, removal, visibility and collision |
| Settings and maps | Every nested option, access rules, time, season, tall walls, map slots, naming, save, load, reset, clear, confirmation and recovery |
| Party and navigation | Solo, leader and guest controls, editing permissions, personal and shared destinations, house entry, boat return, reconnect and persistence |

5. Use disposable layouts for changes. On the live service preserve existing maps and other players' work. Stop before a destructive confirmation without a disposable setup. Record unavailable roles, seasonal locks and untested effects explicitly. Distinguish observed behavior from tooltip descriptions and hypotheses.
6. Repeat each reachable path locally. Check wide, narrow and short viewports, increased zoom, touch and keyboard. Capture clipping, hidden controls, accidental canvas clicks, blocked previews, focus loss, overlapping chat or HUD, stale selections and misleading feedback. Compare the number of steps for common tasks. Record sanitized evidence and exact reproduction steps for each local defect.
7. Write the menu tree and interaction matrix in `plans/audits/A10-island-interactions.md`. Give each path a stable ID, parent, trigger, availability condition, upstream result, local result, evidence, discrepancy and retest steps. Reconcile every parent against its children. Report tested, unavailable and unresolved counts separately.

## A11 Inventory and gap map

1. Enumerate all reachable item cards and their variants in display order. Start with All Objects, Indoor, Wall Items, Outdoor, Food & Storage, Nature, Gardening, Tools & Smithing, Lights, Lantern posts and Holiday from the earlier visit. Recheck names and discover further categories. Include floors, walls, fences and options that appear only after placement.
2. Write a searchable inventory in `plans/audits/A11-island-items.csv` and a summary in `plans/audits/A11-island-gaps.md`. Record menu path, display name, family, variant, color, orientation, season, requirements, visible footprint, anchor, collisions, interaction, evidence and confidence. Keep unknown values explicit. Count unique families and variants separately. Deduplicate repeated appearances while retaining all category paths.
3. Compare each entry with [local registrations](../src/ts/common/entities.ts), [floor types](../src/ts/common/interfaces.ts), [catalog filters](../src/ts/components/shared/build-box/build-box.ts), [wall controller](../src/ts/server/controllers/wallController.ts), [sprite sources](../assets-source/objects) and the running player UI. Check renamed equivalents, hidden assets and server allowlists. Distinguish an existing asset without a menu entry from missing art, a missing variant or missing interaction logic.
4. Use PT items as visual references for proportions, scale, material, palette and placement. Describe original pixel-art work needed for each gap. Separate sprite, palette, animation, collider, interaction and save-format dependencies. Keep protected game assets out of the repository.
5. Reconcile category totals against the complete reachable catalog. Explain duplicates and unverified entries. Link related [building](README.md#building), [map](README.md#maps-and-navigation) and [held-item](README.md#held-items) cards. For confirmed gaps, record priority, player impact, local source, upstream version or release evidence, dependencies and concrete acceptance checks. Separate reproduced UI defects from design suggestions.
6. Deliver the tree, comparison matrix, missing-item inventory, ordered implementation batches and a short report of remaining uncertainty. Start with blockers and data loss risks, then interaction and layout defects, then missing tools and art families. Update the index and commit the audit. Implementation of the resulting island backlog is a subsequent decision.
