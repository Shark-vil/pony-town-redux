# Node 24 build and dependency audit

The baseline is `e38ef04` on `dev`, tested on Windows with Node.js 24.22.1 and npm 12.2.1. `server.cmd build` completed in about 92 seconds. The compiled suite reported 3,222 passing and 25 pending. `npm outdated --json` listed 131 direct packages. `npm audit --json` reported 230 entries, including 105 high and 34 critical. After the first changes it reported 222 entries, including 105 high and 33 critical. The counts measure advisory matches in the dependency graph, including build tools and transitive packages. Prioritize affected runtime paths separately.

## Reproduce the baseline

Follow the [setup guide](../../README.md#installation). Run the first build with `--sprites` if the generated files are absent. For each later run, capture the build and dependency inventory separately.

```powershell
$buildLog = Join-Path ([IO.Path]::GetTempPath()) 'pony-redux-build.log'
$env:NODE_OPTIONS = '--trace-warnings'
cmd /d /c ".\server.cmd build > `"$buildLog`" 2>&1"
npm.cmd outdated --json
npm.cmd audit --json
Remove-Item Env:NODE_OPTIONS
```

`npm outdated` and `npm audit` return a nonzero status when they report findings. Keep local logs and deployment configuration out of Git.

## Findings and first changes

| Finding | Evidence and first change |
| --- | --- |
| Node reported `DEP0180` during `assetsCopy`. | Gulp 4.0.2 → 5.0.1 removed the warning. Gulp 5 defaults to UTF-8, so [Gulp's binary streams](../../gulpfile.js) now read bytes explicitly. The Gulp-only build reproduced all 83 manifest entries and the checksums of 82 sampled binary and CSS files. [Gulp 5 release notes](https://gulpjs.com/blog/announcing-gulp-5/) |
| Gulp startup loaded Istanbul and reported a circular `VERSION` access. | Requiring `remap-istanbul/lib/gulpRemapIstanbul` reproduced the warning by itself. The [coverage task](../../gulpfile.js) now loads it only when remapping is requested. The old coverage stack remains in [DEP07](../dependency-migration.md#dep07-tests-and-coverage). |
| Gulp and webpack reported stale Browserslist data. | `caniuse-lite` 1.0.30000989 → 1.0.30001835 removed both warnings with the existing CSS configuration. All four generated stylesheet revisions changed when the browser data changed. |
| Sass printed 617 slash-division, 69 mixed-declaration and 30 color-interpolation warnings before repeated messages omitted by the compiler. | Bootstrap 4 partials account for most of the Sass output. The [gamepad color map](../../src/styles/partials/_variables.scss) now gives Sass string keys for CSS class names, removing the 30 warnings. Sass 1.77.8 remains pinned pending [DEP05](../dependency-migration.md#dep05-stylesheets). Both build paths still use the legacy Sass API. [Sass migration notes](https://sass-lang.com/documentation/breaking-changes/) |
| The audit flagged old HTTP and authentication packages. | Express 4.17.1 → 4.22.3 resolved `body-parser` to 1.20.9 on the same major. Passport 0.4.0 → 0.7.0 now rotates the session in Passport and waits for sign-out before responding. [Auth routes](../../src/ts/server/routes/auth.ts) · [Passport release notes](https://github.com/jaredhanson/passport/blob/master/CHANGELOG.md) · [DEP01](../dependency-migration.md#dep01-http-and-authentication) |
| The first clean webpack build after the Express upgrade failed on `async-function/require.mjs`. | Express's dependency chain through `qs` exposed a `webpack-cli` 3 compile-cache hook that treated an ES module as CommonJS. Requiring the production configuration with and without that hook reproduced the difference. The [CLI preload](../../tools/webpack-cli-preload.cjs) disables the legacy cache for that command. Remove it with [DEP04](../dependency-migration.md#dep04-angular-build-stack). |
| Clean installs reported deprecated packages and blocked the core-js postinstall script. | The [direct polyfills](../../src/ts/bootstrap-common.ts) now use core-js 3.52.0. The [install policy](../../package.json) explicitly skips the upstream sponsorship-banner script. Legacy packages still bring older polyfills, image tools, glob, UUID, Istanbul and other deprecated packages into the graph. [DEP08](../dependency-migration.md#dep08-install-deprecations) |
| Sprite regeneration logs `Unhandled additional info: cinf`. | The [PSD importer](../../src/ts/tools/psd-utils.ts) asks ag-psd 6.3.0 to log unhandled PSD features. Compare regenerated sheets before updating the reader. [DEP08](../dependency-migration.md#dep08-install-deprecations) |
| Chromium reports obsolete web-app metadata and several Permissions-Policy directives. | The [page template](../../views/index.pug) emits `apple-mobile-web-app-capable`. Confirm the source of the header before changing it. [DEP06](../dependency-migration.md#dep06-browser-delivery) |

## Verification

- A clean `npm ci` and `server.cmd build --sprites` succeeded. The final build printed 617 slash-division and 69 mixed-declaration warnings. Sprite generation printed 29 `cinf` messages. The three regenerated sheets preserved their decoded pixels through both Gulp pipelines. The four stylesheet hashes from the Browserslist-only build stayed the same after quoting the gamepad color keys.
- `npm test` reported 3,222 passing and 25 pending. Both TypeScript checks (`tsconfig.json` and `tsconfig.tools.json`), lint, the compiled architecture check and all 15 Node tool tests passed.
- Used an isolated MongoDB 8.0 container. An account and session created on Passport 0.4 remained usable after the upgrade. Tested registration, local sign-in and sign-out again after the full build. The account API accepted the fresh cookie and rejected the signed-out session. The loopback login response used `HttpOnly` and `SameSite=Lax`.
- In Chrome, loaded a saved account, changed and saved a character, entered the game, opened the minimap and verified the saved values after navigating back. OAuth providers, HTTPS with a reverse proxy and the development watcher remain follow-up checks.
- The Gulp size summary moved from 9.76 MB to 10.15 MB, and from 2.42 MB to 2.56 MB gzip across the files it reports.

See the [prioritized migration queue](../README.md#dependency-migration) for the remaining stages and their acceptance checks.

## Fast asset copy on Node 24

A fresh local [Docker build](../../Dockerfile) of the `619f5fea` source ZIP stopped at `assetsCopy` with “Did you forget to signal async completion?” An unchanged retry succeeded. On Linux Node 24.24.0, 40 copies in a single process also passed. The failure recurred with separate processes.

To reproduce, use a disposable unpacked build with dependencies, the config template copied to `config.json` and the three generated images under `assets/images`. In that directory only, copy [gulpfile.js](../../gulpfile.js) to `copy.cjs`. Append `pack = {}; module.exports = { default: assetsCopy };` to isolate the inherited pack copy. Run `node node_modules/gulp/bin/gulp.js --gulpfile copy.cjs default --fast` in a new process for each trial with an empty build directory. Check the exit status, compare the 337 entries in `build/rev-manifest.json` and count the files under `build/assets`.

* The original task failed 4 times in 35 runs and once in 18 control runs. In a separate trace, all three failures in 25 runs wrote the manifest and 337 files. The `gulp-if` bypass stream emitted `finish` and `end` without `close`. Other streams closed.
* Omitting the bypass from both image pipelines passed 25 and then 65 trials. The shared stage selector passed another 35. SHA-256 of the JSON array of sorted key and value pairs matched the control at `333c4ef0386d28e4e46d501a4ab689b287a415e197e2a54120c20cfaa3d4f540`. Normal builds still use the [optimizer](../../tools/build-assets.cjs) and its [pixel checks](../../tools/build-assets.test.cjs).
