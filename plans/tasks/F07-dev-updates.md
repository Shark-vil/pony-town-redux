# F07 · Load development updates from the Webpack server

[Plan and status](../README.md#confirmed-defects) · [Local reproduction](../audits/client-server-refactor-report.md#development-module-update)

## Reproduction before DEP04

In [development mode](../../README.md#running-in-development-compiles-faster-and-has-extra-tools), open the tools page and edit the [bootstrap module](../../src/ts/bootstrap-common.ts) in a disposable checkout. Webpack recompiles successfully. BrowserMCP shows an HTTP 404 for the hot update manifest on the game port, followed by a full page reload. The same manifest is available from Webpack on port 8091. The [page](../../views/index.pug) loads development scripts from Webpack. The output path was relative to the page origin. See the [development configuration](../../webpack.dev.js) and [verification](../audits/dependency-migration.md#dep04).

## Acceptance

- Fetch the development manifest and changed chunk from the development server, preserving loopback defaults and the configured site origin. Keep production asset paths and service worker behavior unchanged.
- Use BrowserMCP to verify that an accepted change in the bootstrap module reaches the page without a new navigation. Exercise the main, admin and tools entry points. Preserve full reload as a fallback for changes that cannot be applied in place.
