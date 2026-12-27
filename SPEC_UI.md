# Pony Town Redux interface specification

This standard supplements [AGENTS.md](AGENTS.md) for player pages, in-game overlays, administration and developer tools. Follow [SPEC_DOCS.md](SPEC_DOCS.md) for related help and release notes. Use [SPEC_GAME_DESIGN.md](SPEC_GAME_DESIGN.md) for world art, interaction previews and overlays that depend on the scene.

**Must** identifies a requirement for the affected workflow. **Should** identifies a default that may yield to a specific constraint of the host interface.

## Scope before refactoring

The current UI mixes Angular components, Pug, SCSS, imperative DOM updates and canvas rendering. The boundaries below describe where to look today. A repository-wide refactor is still pending.

- **Small change.** Trace the control from its visible entry point to the owner of the effect. Reuse the surrounding component, control and style conventions. Check affected callers of shared controls.
- **New workflow.** Give it one primary location. Route shortcuts, menus and actions through the same operation and permission checks. Extract a shared helper when multiple callers need the same behavior.
- **Dedicated refactor.** Capture the existing states, input paths, side effects and persistence behavior first. Move one coherent workflow at a time. Compare the same cases before and after. Keep intentional behavior changes explicit.

Fix issues introduced by the change. Record unrelated inconsistencies separately. An existing large component or mixed implementation alone does not require a rewrite.

## Match the existing interface before implementation

**Before building or restyling a control, contributors must compare it with the nearest existing example in this fork.** A substantially different visual style requires an explicit user request. A new feature or an internal refactor alone does not authorize a redesign.

1. Find an existing control with the same purpose on the same surface. Inspect its template, styles and interaction states. Use the running view or a current capture when available. For a new kind of panel, compare its parts with neighboring panels, buttons and lists.
2. Match the visual hierarchy, type size, spacing, icon weight, corner shape, opacity, shadows and placement. Check hover, keyboard focus, selection, disabled and pressed feedback. Reuse the component or its shared styles where possible. Preserve accessible focus and contrast even when an older control lacks them.
3. Review the result beside the reference at the same viewport, browser zoom and game scale. Name the reference and explain any necessary differences in the change summary. Keep a requested redesign within its stated scope.

| Existing family | Visual cues to preserve | Reference |
| --- | --- | --- |
| In-game utility buttons | White glyphs with a fine dark shadow, transparent resting surface and consistent edge spacing | [Game buttons](src/styles/partials/_game.scss) |
| Action slots | Compact rounded squares, crisp pixel previews, small corner key labels and distinct pressed feedback | [Action button](src/ts/components/shared/action-button/action-button.scss) |
| Chat and floating panels | Dark translucent backing, readable light text, compact tabs and a clear active state | [Chat log](src/ts/components/shared/chat-log/chat-log.scss) |
| Settings and forms | Existing tab, label, field, help and footer patterns with the host's button hierarchy | [Settings modal](src/ts/components/shared/settings-modal/settings-modal.pug) |

For example, a new world utility belongs beside the existing utility icons. A new action that players assign to a slot uses the action preview and key label. A new catalog can combine existing search, selection and preview conventions. Keep each surface recognizable even when the same feature appears in several places.

## Place controls where users expect them

| Surface | Starting point | Responsibility |
| --- | --- | --- |
| Home, account, character editor and help | [Application shell](src/ts/components/app/app.pug) | Routes, page navigation and transitions into play |
| In-game panels and dialogs | [Shared components](src/ts/components/shared/) and [shared module](src/ts/components/shared/shared.module.ts) | Actions, chat, friends, party, selection, settings and modal interactions |
| Gameplay and world overlays | [Game client](src/ts/client/game.ts) and [input](src/ts/client/input/) | Camera, world coordinates, game actions and canvas drawing |
| Administration | [Admin components](src/ts/components/admin/) | Role-specific inspection and operations with explicit targets |
| Creation and diagnostics | [Tools](src/ts/components/tools/) | Development workflows and previews within their existing access gates |

Place preferences in the relevant [settings tab](src/ts/components/shared/settings-modal/settings-modal.pug). Game covers play and presence, Graphics covers rendering, Chat covers message presentation, Filters covers filtering, and Controls covers input. Put immediate actions near their target. Keep advanced options discoverable while leaving common decisions easy to reach.

## State, authority and feedback

- Establish whether state belongs to the open view, browser, account, character, party, map or server. Tell users when a change affects other players. Check the actual save and restore paths before promising persistence.
- Use [SettingsService](src/ts/components/services/settingsService.ts) for browser and account preferences. Preserve the distinction between `false`, `0`, an unset value and a default. For example, the AFK timeout menu represents Unlimited as zero and marks that option as requiring tier 4.
- The [settings modal](src/ts/components/shared/settings-modal/settings-modal.ts) edits live objects and keeps backups. Changes must respect OK, Cancel, Reset, dismissal and leaving the game. Restore preview side effects as well as values. Check import and export when the preference participates in them.
- Keep the server authoritative. Check role, tier, feature flag and gameplay conditions for direct entry and shortcuts as well as menus. Hide restricted actions where appropriate. Explain disabled choices when the user can resolve the restriction.
- Distinguish a local preview, a pending request and a confirmed result. Prevent accidental duplicate submissions. On failure, offer a usable recovery path and preserve recoverable edits. Ignore stale responses after a target, character or map changes.
- Opening a panel, rendering it or searching its contents must not commit edits. Keep template bindings free of network writes. Bound work in frequently evaluated getters, pointer handlers and frame loops. Release owned timers, subscriptions, listeners and temporary styles when the view closes.

## Layout and accessibility

- Reuse the host's Bootstrap conventions, [shared colors](src/styles/partials/_variables.scss), [controls](src/styles/partials/_controls.scss) and [mixins](src/styles/partials/_mixins.scss). Keep feature-specific rules local. Check shared styles in every affected host.
- Use spacing, alignment and heading weight to show hierarchy. Keep the primary action clear. Wrap long labels and stack controls on narrow screens. Allow scrolling while keeping confirmation, cancellation and recovery reachable.
- Check text and focus against the actual background, including bright and dark map areas behind translucent panels. Aim for 4.5:1 contrast for normal text and 3:1 for essential control boundaries and indicators. Pair color with text, shape or an icon.
- Preserve crisp pixel art at supported scales. Keep CSS layout, canvas pixels and world coordinates distinct. Check that hit areas still match their visible targets after zoom, resizing and rotation.
- Check overlap with chat, the action bar, touch controls and other open panels. Decide how new overlays participate in [hidden UI mode](src/ts/components/app/app.scss). Keep a way to restore the interface.

## Choose controls and wording

| Control | Required behavior |
| --- | --- |
| Button or icon | Use a native button where possible. Give it an accessible action name, visible focus and a usable touch target. Provide essential instructions outside hover-only tooltips. |
| Checkbox or switch | Bind one independent value. Match label polarity to the actual effect, including inverted storage flags. |
| Exclusive choice | Show the current selection, include custom values when supported and preserve valid existing values on open. |
| Slider or number field | Show units, bounds and special values. Support keyboard adjustment. Validate typed values and check rounding through save and reload. Avoid a request per drag event. |
| Searchable list | Keep selection tied to a stable ID. Show empty results, support clearing the query and preserve the intended target across filtering and sorting. |
| Destructive action | Name the target and consequence. Confirm irreversible changes. Cancel and Escape must leave the target intact. |

Use concise English labels consistent with existing menus and Help. Preserve supported translations and search behavior, including Cyrillic matching where available. Render player names and messages as text through established safe rendering paths. Keep help, shortcut hints and actual bindings synchronized.

## Input and dialog behavior

- Use the existing modal and dropdown infrastructure. Give dialogs a meaningful title. Move focus into the active dialog, contain keyboard navigation and return focus to the opener when available. The current [focusTrap directive](src/ts/components/shared/directives/focusTrap.ts) skips mobile, so verify touch behavior separately.
- Escape should dismiss the topmost active prompt or menu once. Prevent the same input from triggering an underlying game action. Preserve text entry, selection, clipboard shortcuts, chat and existing browser preferences for function keys.
- Keep every essential operation reachable on supported touch devices. Provide a visible alternative to hover, right-click or keyboard-only actions. Handle interrupted drags and a software keyboard covering the bottom of a dialog.
- Preserve existing entry points and their effects. For example, opening the character editor through a shortcut should use the same modal path as Edit Character in the [settings menu](src/ts/components/shared/settings-box/settings-box.pug).

## Accept a UI change

Apply the relevant checks to the changed path. Capture the viewport and reproduction steps for layout defects.

1. **Open and navigate.** Use the normal entry point. Exercise pointer, keyboard and applicable touch paths. Check focus, dismissal, reopening and clicks near the canvas boundary.
2. **Inspect layout.** Compare the result with the chosen [interface reference](#match-the-existing-interface-before-implementation). For responsive changes, inspect a desktop viewport, a narrow or short viewport and increased zoom. Include long names, empty or full lists and relevant disabled, pending and error states. Review actual browser output.
3. **Verify state.** Test cancel, reset, save and reload where supported. For multiplayer changes, check both clients and verify allowed and denied actions with the relevant roles. Use disposable data for destructive operations.
4. **Check integration.** Review browser errors, run focused tests and exercise the affected build. A TypeScript check alone cannot verify Pug bindings, styling or in-game input.
5. **Report evidence.** Identify what ran in a browser, what automated checks covered and what remains unverified. For specification-only edits, use the [documentation checks](SPEC_DOCS.md#completion-checks).
