# FW15 · Manage reviewed local modes

[Roadmap](../README.md) · [Priorities and status](../../README.md#mode-authoring-and-verification)

## Operator goal

An operator can see which modes are present, built and running, understand dependencies and safely return to the last working setup. Use the [FW09 resolver](FW09-removable-modes.md) as the sole source of dependency and compatibility decisions.

[server.cmd](../../../server.cmd) and [the local manager](../../../tools/server-manager.cjs) already build and start configured servers. [The installation guide](../../../docs/guide/distribution.md) covers reviewed source changes. Keep normal Start, development launch and the existing status, log and stop actions available.

## Proposed workflow

1. **List.** Show mode ID, version, required SDK, local source availability, inclusion in the last successful build, configured server IDs and running status. Explain when the next action requires a restart or rebuild. Keep server names separate from permanent IDs.
2. **Inspect.** Show direct and transitive dependencies, incompatible versions, missing resources, credits and affected editor records. Identify the exact path through a dependency cycle. Show what disabling one example means for the other and for Town.
3. **Plan a change.** Preview the difference between disabling a server entry, excluding a mode from a build and updating reviewed local sources. List affected processes and active sessions. No file writes or restarts during preview. Preserve private settings and unrelated entries. Do not remove player data, saved layouts or source directories.
4. **Apply.** Validate the complete candidate set and stage the coordinated build before switching processes. Preserve the prior build, selection and matching configuration. On failure, identify the failed step and expose a recovery action. Protect secrets in logs and diagnostics.
5. **Recover.** Restore the previous compatible set, restart affected processes and check Play. A rollback of binaries must account for incompatible saved data. Refuse an unsafe downgrade and show the required backup or compatible reader.

Limit this work to reviewed local packages. Keep [FW08's trust decision](../../framework.md#fw08-distribution-and-isolation) for untrusted scripts, downloads and marketplaces.

## Acceptance

- Exercise status, preview, enable, disable, update, failed update and recovery on disposable copies of [the template](../../../config-template.json). Compare private configuration before and after a cancelled action. Verify a production start still selects the production configuration.
- Test missing dependencies, cycles, duplicate IDs, an invalid SDK range, a failed build, an occupied port and an interrupted restart. Confirm a valid Town-only checkout works without example files. Compare the resolved set with FW09 in every case.
- Run `node --test tools/*.test.cjs` and the [Play matrix](../README.md#acceptance-matrix). Verify keyboard navigation, sequential menu numbering and narrow terminals. Document setup, update, removal, backup and recovery in the local manager guide.
