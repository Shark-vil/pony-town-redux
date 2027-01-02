# Pony Town Redux development plan

Build a small multiplayer base and prove that a server author can remove, replace and restore features without editing the engine. Start from the current checkout. Read the [retention decisions](modular-base.md#what-stays-in-the-repository) before moving code.

[Implementation prompt](implementation-prompt.md) · [Agent work log](CHANGELOG.md) · [Blueprint authoring plan](blueprint.md)

## Next work in order

Work down the table. Each row links to its implementation steps and acceptance checks. The first milestone ends at M03. Review the cost of the minimap replacement before applying the pattern to larger systems.

| Done | Priority | Card | Deliverable |
| --- | --- | --- | --- |
| [ ] | P0 | [M00](modular-base.md#m00-record-the-baseline) | Full-build evidence, old saves and a dependency inventory |
| [ ] | P0 | [M01](modular-base.md#m01-spawn-two-ponies) | Two players move in an empty world through the existing connection path |
| [ ] | P0 | [M02](modular-base.md#m02-select-features-at-build-time) | One build selection for the server, client, shared code and tools |
| [ ] | P0 | [M03](modular-base.md#m03-replace-the-minimap) | Remove, replace and restore the minimap in clean builds |
| [ ] | P0 | [M04](modular-base.md#m04-isolate-the-examples) | Town runs with either example, both or neither |
| [ ] | P1 | [M05](modular-base.md#m05-separate-editing-from-play) | Published content works with authoring tools excluded |
| [ ] | P1 | [M06](modular-base.md#m06-extract-player-features) | Independently selectable sound, emotes, chat, friends and parties |
| [ ] | P1 | [M07](modular-base.md#m07-extract-private-maps-and-town) | Private maps, building and Town can leave the build |
| [ ] | P1 | [M08](modular-base.md#m08-remove-the-standard-lobby) | Authenticated direct entry and a source-minimal distribution |
| [ ] | P1 | [M09](modular-base.md#m09-serve-documentation-over-mcp) | Local read-only documentation MCP for the selected build |
| [ ] | P1 | [BP01](blueprint.md#bp01-share-operation-metadata) | Approved module actions appear in the editor, guides and MCP from one declaration |
| [ ] | P1 | [BP02](blueprint.md#bp02-edit-an-interaction-on-the-map) | Contextual fields, object picking, preview and recovery |
| [ ] | P1 | [BP03](blueprint.md#bp03-run-a-small-event) | Reusable templates and a verified two-player event |
| [ ] | P1 | [M10](modular-base.md#m10-verify-the-release) | Repeatable clean builds, upgrade, recovery and author walkthrough |

Keep completion and priority here. Close a card only after its checks and the [shared checks](modular-base.md#checks-for-every-extraction) pass. Link evidence beside the card with the revision, build selection, roles, test results and remaining gaps. Leave incomplete checks open. Update operator instructions and author examples with the implementation that changes them.

## Unconfirmed issues and audits

Record a suspected regression under `plans/audits/` with the revision, profile, environment, steps, expected and observed results. Link a fix task here after reproducing it. Compare older fixtures against both reference revisions before changing expectations.

## History

The [previous index](archived/README.md), [framework milestones](archived/framework.md) and [earlier authoring proposals](archived/framework/README.md) are historical records. The [original snapshot](https://github.com/Shark-vil/pony-town-redux/tree/83d27dc571bd7a57c7f36605c5f6d119104a885b/plans) preserves their original relative paths. Use this page to select current work.
