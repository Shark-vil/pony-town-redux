# Dependency migration decisions

Use this record with the [migration log](dependency-migration.md). Recheck the reason and the upstream compatibility range before reintroducing a dependency.

## DEP04

2026-12-29. Independent technical and security review accepted removing the following unused direct dependencies and their update commands. A search of the project, local manifests and lockfile found no other package requiring them.

| Package | Evidence | When to revisit |
| --- | --- | --- |
| `@angular/cdk` | The scrolling import was commented out. The [actions dialog](../../src/ts/components/shared/actions-modal/actions-modal.pug) binds the local `draggableItem` directive. No module registered CDK drag and drop. | Introducing an actual CDK control. Choose the matching Angular major. |
| `@angular/platform-server` | [Server pages](../../src/ts/server/routes/index.ts) render Pug. All three Angular entry points run in the browser. | Adding Angular server-side rendering. |
| `font-awesome` 4 | [Client icons](../../src/ts/client/icons.ts) import the SVG packages under `@fortawesome`. The old font and styles have no consumers. | Importing a theme that explicitly needs the old webfont. Prefer the supported SVG API. |

## DEP06

2026-12-29. Independent technical and security review accepted both decisions before changing the worker build.

- Remove the direct `uglify-js` dependency and its separate worker minification task. [Workbox Build](https://developer.chrome.com/docs/workbox/modules/workbox-build) emits the production worker including its runtime in one operation. Repository callers use `npm run sw` and [build/sw.min.js](../../src/ts/server/server.ts). Revisit if an additional build target needs a separate JavaScript minifier.
- Leave the externally added Permissions-Policy header alone. Chrome reported unrecognized browsing-topics, join-ad-interest-group and run-ad-auction directives. Two independent loopback probes served the same HTML from a plain Node HTTP server. The response had no policy header at the server's finish event. A local HTTP client received five directives only with a text/html content type. The application and installed server libraries contained no matching directives. The external source is unknown. Recheck the deployed origin and proxy if these warnings persist there. Do not weaken the browser policy to suppress a local warning.

## DEP07

2026-12-29. Independent technical and security review accepted both replacements before implementation.

- Retire `gulp-spawn-mocha` 5.0.1. Its peers require Mocha 5 and Istanbul 0.4. The [Gulp watchers](../../gulpfile.js) can run the same npm tasks as the command line with the existing subprocess helper. Preserve their ten-second test timeout, log the failure and rerun on the next change. Revisit if a future runner requires Gulp stream processing.
- Retire `remap-istanbul`. [c8](https://github.com/bcoe/c8) reads the source maps that the TypeScript build already emits. Keep the HTML report in `coverage-remapped`. Reconsider a separate remapper only if a future transform breaks the mapping back to the TypeScript sources.
