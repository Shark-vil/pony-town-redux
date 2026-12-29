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

## DEP08

2026-12-29. The following scope decisions passed independent technical and security review before changing the runtime.

| Package | Decision and evidence | When to revisit |
| --- | --- | --- |
| TypeScript, `@types/node` | Keep 6.0.3 and Node 24 types. The [Angular 22 compiler](https://angular.dev/reference/versions) accepts TypeScript 6.0.x. Types from Node 26 could expose APIs outside the supported Node 24 runtime. | Check both peer ranges with the next framework or Node major. |
| `mongodb` | The manager, Mongoose 9.13.7 and connect-mongo 6 resolve one driver at 7.9.1. Mongoose requests ~7.9. Only the local probe could use a second driver at 8. | Move together when the model layer supports 8 or if a security fix requires a separate upgrade. |
| `ua-parser-js` | Update 0.7.20 to 1.0.42, the [patched](https://github.com/faisalman/ua-parser-js/security/advisories/GHSA-xmcr-vgrj-vxj8) [MIT line](https://github.com/faisalman/ua-parser-js#package-options). Version 2 changes the licensing options. Keep the matching declarations for the admin browser display. | Reassess support, advisory status and licensing before changing major. |
| `ag-sockets` | Keep 4.7.0 and the [pending connection fix](../../tools/patch-ag-sockets.cjs). Substituting 5.9.0 removed binaryHandler and changed packet hooks. Version 14.1.0 added a message number byte to the wire and produced 32 type diagnostics. Both still require a fix to close pending connections. Upgrade [ws](https://github.com/websockets/ws/releases/tag/8.0.0) separately with a text frame adapter. | Coordinate a versioned protocol change with old and new client fixtures. Recheck earlier if a security advisory affects the pinned package. |
| `node-ipc` and its types | Remove the unused server module. No project entry point called the proxy dispatchers. Current cross-process calls use the [internal HTTP client](../../src/ts/server/internal.ts). The manager uses Node's built-in child process channel. | If another transport becomes necessary, implement an explicit method allowlist and verify callers. |
| Unused build packages and types | Remove direct gulp-plumber, gulp-sourcemaps, merge2, source-list-map, tsutils, @types/glob, @types/del and @types/gl-matrix. No build step imports them directly. The DOM library and del supply the relevant types. base64-js 1.5.1 ships declarations in place of the old @types/base64-js package. | Add a direct dependency when a source file actually consumes its API. Transitive copies may still be required. |
| Unused browser and provider packages | Remove html5-gamepad, gif.js, passport-tumblr and passport-deviantart. Input uses the native gamepad API, exports use the existing project tooling and the two providers have no registered strategy. Remove obsolete provider declarations as well. | Recheck the [provider registry](../../src/ts/server/oauth.ts), supported browser targets and export process before adding a new integration. |

### DEP08c

2026-12-29. Independent technical and security review accepted these replacements before implementation.

| Package | Decision and evidence | When to revisit |
| --- | --- | --- |
| `gulp-shell` | Version 0.8.0 still depends on lodash.template and interpolates file paths into shell text. Use the existing child process helper with separate FFmpeg arguments. Preserve WAV selection, both encodings, order and failure propagation. | Check the [music task](../../gulpfile.js) when input formats or codecs change. |
| `markdown-tree` | Its only release uses the legacy marked lexer. Both project changelogs use headings and plain entry lines. A direct parse reproduced 134 public and 140 developer entries including nested lists and meaningful spaces at the end of a line. Preserve the test badge, missing-file and disabled-log behavior. | Review parsing before introducing multiline entries, fenced blocks or different release headings. |
| `gulp-live-server` | Replace its child process handling and tiny-lr server. The repository loads webpack-dev-server for browser updates and contains no client for port 35729. Keep server restarts separate from webpack updates. | Revisit the transport if a supported client needs the standalone LiveReload extension. |
| `gulp-imagemin` | Version 9 still installs optional native tool wrappers and switches the JPEG encoder. Use [lossless PNG and JPEG optimizers](https://image.napi.rs/docs/recipes) and a Gifsicle WebAssembly build. Detect image bytes because two filenames have misleading extensions. No files in the asset tree use SVG. Preserve `--fast`, other files and revisioning after optimization. | Reassess SVG optimization if SVG files enter the asset pipeline. Verify decode results with each optimizer update. |

### DEP08d

2026-12-29. Independent technical and security review accepted the following decisions before changing the final dependency graph.

| Package | Decision and evidence | When to revisit |
| --- | --- | --- |
| `canvas` 3.2.5 and `prebuild-install` 7.1.3 | Keep the current canvas release and its native installer. The [canvas package](https://github.com/Automattic/node-canvas/blob/v3.2.5/package.json) calls the installer by name with a node-gyp fallback. The [recommended replacement](https://github.com/prebuild/prebuild-install#note) requires upstream to ship the binary inside the package and change its loader. A different renderer could change [sprite generation](../../src/ts/tools/canvas-utils.ts), [server maps](../../src/ts/server/serverMap.ts) and [image tests](../../src/ts/tests/canvasUtilsNode.ts). Limit installation scripts to canvas and update the transitive ini package. The lockfile integrity covers the npm archive. A separately downloaded native binary remains a trust dependency. | Reassess when the publisher changes its installer, a security advisory applies or installation fails on a supported platform. Check a clean install, rendering and sprite output. |
| `websocket-driver` | Remove the obsolete override. The package disappeared with the LiveReload stack. The game and admin connection use ws. Keep the separate OAuth override. | Inspect the introducing dependency if it returns. |
| TSLint | Replace the [deprecated linter](https://typescript-eslint.io/users/what-about-tslint/) with ESLint 10, TypeScript support and equivalent project rules. Preserve `npm run lint`, including the CI run before generation. | Test the rules with valid and invalid code on Node 24 and TypeScript 6. Revisit the mapping with each linter major. |
