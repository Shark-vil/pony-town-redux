# F12 · Serve the current development build

[Plan and status](../README.md#confirmed-defects) · [Verification](../audits/dependency-migration.md#dep08c)

## Reproduction

Run the [development manager](../../tools/dev-server.cjs) with existing compiled files. Open the game as soon as webpack is ready. If TypeScript first emitted the previous build identifier, the account request returns 400 and the page asks for a reload. The two identifiers agree only after the next compilation and server restart.

Add a custom property to [the loading styles](../../src/styles/style-inline.scss). After Gulp compiles all four stylesheets and webpack reloads the page, the file contains the new value but the computed style still lacks it. The [server template](../../views/index.pug) embeds the old CSS from startup.

## Acceptance

The managed server waits for the current identifier before accepting requests. The first account request and Play succeed. A change to the loading styles updates the computed style on the next page reload. Verify that a server template change still restarts the child and that production HTML still embeds the loading styles.
