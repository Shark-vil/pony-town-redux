# FW09 · Build Town without the example modes

[Roadmap](../README.md) · [Priorities and status](../../README.md#mode-authoring-and-verification)

## Current coupling

[Server selection](../../../src/ts/modes/server.ts) imports both examples before `selectMode` reads configuration. [registerModeObjects](../../../src/ts/modes/shared.ts) adds the pine, invisible wall and city in wire order and re-exports Expedition's trader. [Client registration](../../../src/ts/modes/client.ts) imports rewards, views and artwork checks. These dependencies remain when the operator removes a server from Play.

Keep [Town](../../../src/ts/server/maps/town.ts) as the default. Preserve the [FW02B work](../../framework.md#fw02b-mode-isolation) on source ownership and the [FW08 trust model](../../framework.md#fw08-distribution-and-isolation).

## Proposed changes

1. **Inventory the imports.** Trace the three registries, editor examples, trader, test fixtures, development compiler, sprite sources, generated metadata, sounds and release packaging. Identify assets shared by Town's admin armory and the optional modes. Keep the invisible wall and standard weapons available without Survival.
2. **Define the build input.** Give each example a local manifest with its permanent mode ID, supported SDK version, dependencies, entry points, object keys, artwork, credits and example configuration. Resolve reviewed sources at build time. Generate literal imports for each platform and use the same selection for tools, tests and packaging. Fail before replacing output on duplicate IDs, missing dependencies, cycles or incompatible versions.
3. **Keep the catalogue stable.** Capture the full key-to-ID table before changing registration. Reserve absent IDs independently of folder order. Never shift later IDs, reuse a missing key for different content or offer a reserved entry in the editor. Verify the base catalogue, sprite anchors, terrain data and client views together. Reject an incompatible client before entering the map.
4. **Preserve records.** For a saved layout referencing absent content, report the exact missing key and protect the record against overwrite. Retain the current [editor recovery behavior](../../../docs/guide/editor.md). Reinstall the matching example and verify both stored revisions. Never rewrite a server ID to select another mode.
5. **Separate selection from configuration.** Keep a normal full checkout usable with the supplied [template](../../../config-template.json). Supply matching examples for reduced builds. Reject a configured but unavailable mode with its server ID and recovery instructions. Removing a server entry must remain sufficient to hide an installed mode from Play.

## Acceptance

- Run all four [build combinations](../README.md#acceptance-matrix) in disposable checkouts, including sprite generation and the production release package. Verify the reduced build has no imports, tests requiring absent fixtures or downloads of omitted resources. Run all applicable host tests in every combination and all example tests in the full build.
- Compare [entity IDs](../../../src/ts/tests/server/entityCatalog.spec.ts), [view checks](../../../src/ts/tests/client/entityViews.spec.ts) and [protocol fixtures](../../../src/ts/tests/server/protocolCompatibility.spec.ts) before removal, after each removal and after restoration. Include a saved map containing a later key with an earlier key absent.
- Add a negative fixture to the [architecture checks](../../../tools/check-architecture.cjs) for an engine import of a demo and an undeclared cross-mode import. Run against source and emitted code. Restore the last working build and matched config after an intentionally failed build.
