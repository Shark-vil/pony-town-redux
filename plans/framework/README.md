# Author and remove game modes

[Priorities and status](../README.md#mode-authoring-and-verification) · [Framework specification](../framework.md) · [Developer guide](../../docs/README.md)

A contributor should be able to build Town from a checkout without either example, then add Expedition and Zombie Survival independently using the public SDK. The same client should render both examples through documented UI and artwork contracts. Keep the existing server IDs, playable saves and social behavior throughout the change.

## Baseline

Source review at `e96e995d` on 2027-01-02. The checks below describe proposed work. The original [mode selection exercise](../framework-log.md#fw02b3-author-walkthrough) and [distribution trial](../../docs/guide/distribution.md#evaluation) used static registrations.

| Question | Current boundary | Follow-up |
| --- | --- | --- |
| Can an operator run Town alone? | Yes, by omitting the example servers from configuration. The three registries still import the examples. | [FW09](modes/FW09-removable-modes.md) and [FW15](modes/FW15-mode-manager.md) |
| Can a mode author reproduce both demos from the public API? | Both demos call internal world or map services. Some shared features already have SDK and Blueprint entry points. | [FW10](sdk/FW10-public-contracts.md) |
| Can a graph build the Night Mart shop? | The code-driven action list and the single-button Logic panel have different contracts. | [FW11](studio/FW11-ui-editor.md) |
| Does removing a live object edit the map? | Runtime removal, a timed Use and removal from a draft have distinct lifetimes. | [FW12](sdk/FW12-object-lifecycle.md) |
| Can an author recover a map? | Defaults, individual originals and the preceding publication can already be restored. | [FW13](studio/FW13-map-history.md) |
| Does every hairstyle fit the fall? | The renderer composes native parts. Complete visual coverage remains unverified. | [FW14](verification/FW14-pony-poses.md) |

## Implementation order

1. Capture the full build, Town saves and two example playthroughs. Start FW09 with the import graph and catalogue. In parallel, start FW10 with a list of private calls and their owners.
2. Build the public interfaces one working interaction at a time. Agree on the UI event contract with FW11 before porting either menu. Complete Expedition first, then the two-player Survival run. FW10 and FW11 share the final shop exercise.
3. FW12 can reuse the existing Logic interpreter. FW13 needs the distinction between saved placements and live instances. FW14 can run independently. Start FW15 once FW09 can resolve a build from a reviewed set of local sources.
4. Update the linked developer recipes and configuration template with each delivered interface. Keep priorities and completion only in the [plan index](../README.md#mode-authoring-and-verification). Record implementation evidence in the [framework log](../framework-log.md).

## Acceptance matrix

Use isolated checkouts and disposable data. Keep Town enabled in every row. Each missing example must be physically absent from that build's source and asset inputs. Run clean builds as well as a full → reduced → full upgrade without reusing generated catalogues.

| Included examples | Check in Play | Check after reconnect or restart |
| --- | --- | --- |
| Neither | Join Town with two characters, chat, interact with a sign and visit a private map. Check that ordinary players start unarmed. | Load an older character and house slot. Verify position, furniture and the original server ID. |
| Expedition | Harvest the pine, deposit and withdraw wood with two players. Check private totals and shared stock. | Match the [documented reset boundary](../../src/ts/modes/expedition/README.md). Town data remains separate. |
| Survival | Ready a party, purchase supplies, build a barricade, fire, fall, revive and return to the lobby. Observe a second party in a separate arena. | Check cleanup, isolated recipients and a fresh run. Confirm a removed example leaves no menu, input handler or live server entry. |
| Both | Switch among all three entries. Compare each demo with its single-example build. | Reinstall with the same IDs and reopen compatible editor records. Refuse mismatched clients and preserve unsupported records. |

For the final author exercise, begin with a clean Town host. Add each example using only its own files and documented build or configuration inputs. Inspect the diff and resolved imports for edits to core code, Angular templates, hand-maintained registries and dependencies on the other example. Record the exact steps another contributor can repeat.

Follow [repository verification](../../AGENTS.md#verification) and [build checks](../../AGENTS.md#builds-assets-and-data). Use Browser MCP through Play for the visible cases. Record the revision, build selection, test results, console errors, representative frames and untested paths. Keep private data out of evidence.
