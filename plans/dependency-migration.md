# Dependency migration

Use the [audit](audits/build-dependencies.md) for the original package versions, symptoms and reproduction commands. The [plan index](README.md#dependency-migration) tracks order and status. Update one dependency per step where its peer requirements allow it. Keep the manifest and lockfile together. Run `npm ci` with the new lockfile and keep any required source changes with the upgrade that introduced them.

The cards below describe the original work and acceptance checks. For the implemented versions, verification limits and remaining deployment checks, see the [migration report](audits/dependency-migration.md#final-review) and [reviewed exceptions](audits/dependency-exceptions.md). The browser target follows Angular 22 without a separate legacy mobile or WebView requirement.

## DEP01 HTTP and authentication

Review Express, body-parser, express-session and cookie-parser together for overlapping dependency paths. Apply compatible updates first. Replace the deprecated rate limiter used by [requestUtils](../src/ts/server/requestUtils.ts) and check Express 5 routing semantics before moving to that major version. Replay registration, local sign-in, sign-out, admin access, same-origin and HTTPS/proxy checks, and login and registration limits. Verify existing sessions with an isolated MongoDB instance. Before rolling out authentication changes with [OAuth](../src/ts/server/oauth.ts), test sign-in, callbacks and account linking for every configured provider with test credentials.

## DEP02 Mongo and sessions

Trace Mongoose queries and updates in the [models](../src/ts/server/db.ts), the session store in [server startup](../src/ts/server/server.ts) and the manager's [MongoDB probe](../tools/dev-server.cjs). Inspect the driver and connect-mongo requirements at each supported step. Replay older account, character, house and collection records in an isolated database. Verify TTL indexes, session expiry and reconnect, save/reload and reads after restart. Keep a backup and rehearse rollback with copies of the data.

## DEP03 Internal HTTP

The [internal API client](../src/ts/server/internal.ts) originally called `request-promise` for communication between processes when a local handler is absent. Replace the deprecated client and remove its package types after verifying request bodies, headers, peer timeouts and retries, response decoding and failures. Exercise separate login, game and admin processes as well as their in-process route.

## DEP04 Angular build stack

The original Angular 8 build used TypeScript 3.5, View Engine and webpack 4 in [production](../webpack.prod.js) and [development](../webpack.dev.js). Use the [Angular compatibility matrix](https://angular.dev/reference/versions) for framework, compiler, Node and RxJS requirements. Plan each compatible major and include CDK, ngx-bootstrap, Font Awesome and Zone.js in the matching step. Replace the legacy Angular and Pug loaders after checking both client and [server templates](../views/index.pug). Review build and development flags, all three entry bundles and local/watch behavior. Run the source and compiled architecture checks, packet fixtures and browser smoke for landing, character editing, Play, admin and tools. Use supported Chrome, Edge, Firefox and desktop and mobile Safari as the proposed test matrix. Confirm minimum mobile OS/WebView versions before dropping legacy output or polyfills.

## DEP05 Stylesheets

Both the [Gulp CSS tasks](../gulpfile.js) and [webpack component loader](../webpack.common.js) compile Sass. Establish four top-level CSS baselines and compare their layouts with component styles. Replace legacy division and module imports and preserve declaration order relative to nesting. Replace the Bootstrap 4 partials and align PostCSS, Autoprefixer and the minifier across both paths. Move to the modern Sass API for Gulp and webpack before lifting the Sass pin. Compare dialogs, forms, menus and admin and tool pages at desktop and touch sizes.

## DEP06 Browser delivery

Upgrade Workbox with the existing [service-worker configuration](../workbox-config.js) and [reload tests](../src/ts/tests/client/clientUtils.spec.ts) as the baseline. Verify upgrades from a previously installed worker, revisioned assets, navigation fallback, network-only routes and the music cache. Check the production browser console and update the mobile web-app metadata and obsolete Permissions-Policy directives where reproduced.

## DEP07 Tests and coverage

Update Mocha with compatible types and replace old Istanbul in the [Gulp coverage tasks](../gulpfile.js). Test the normal compiled run, the watcher and remapped HTML coverage for a known TypeScript file. Compare skips and failures with `npm test`. Keep coverage dependencies out of ordinary build startup.

## DEP08 Install deprecations

Review the deprecations from a clean `npm ci` and the packages in `npm outdated --json`. Start with runtime imports and install hooks, including the [core-js bootstrap imports](../src/ts/bootstrap-common.ts). Replay sprite generation when updating [ag-psd](../src/ts/tools/psd-utils.ts) and the image optimizers. Compare the generated sheets, sprite bounds and terrain metadata. Retire `legacy-peer-deps` in [.npmrc](../.npmrc) once the updated dependency graph can install with peer validation. Keep install scripts explicitly scoped to packages that require them.
