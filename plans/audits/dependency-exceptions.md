# Dependency migration decisions

Use this record with the [migration log](dependency-migration.md). Recheck the reason and the upstream compatibility range before reintroducing a dependency.

## DEP04

2026-12-29. Independent technical and security review accepted removing the following unused direct dependencies and their update commands. A search of the project, local manifests and lockfile found no other package requiring them.

| Package | Evidence | When to revisit |
| --- | --- | --- |
| `@angular/cdk` | The scrolling import was commented out. The [actions dialog](../../src/ts/components/shared/actions-modal/actions-modal.pug) binds the local `draggableItem` directive. No module registered CDK drag and drop. | Introducing an actual CDK control. Choose the matching Angular major. |
| `@angular/platform-server` | [Server pages](../../src/ts/server/routes/index.ts) render Pug. All three Angular entry points run in the browser. | Adding Angular server-side rendering. |
| `font-awesome` 4 | [Client icons](../../src/ts/client/icons.ts) import the SVG packages under `@fortawesome`. The old font and styles have no consumers. | Importing a theme that explicitly needs the old webfont. Prefer the supported SVG API. |
