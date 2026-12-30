# Furnished house sends removals on first join

Reproduced on 30 December 2026 in development with BrowserMCP on foundation `23b0f9c` and the FW05.1 draft build. Use [the disposable setup](../framework-log.md#before-script-reload-and-map-editing) with the 2,234-byte furnished house and a character last saved at (7.875, 6) in that house.

1. Stop the disposable town process. Start it in development with the matching browser build. Open the browser console.
2. Sign in and use Play to join town. Let the house load before opening any panel. Check the console for `handleRemoveEntity: Missing entity`.
3. Walk out to the island, return to town and use the cave. Compare the number of messages with the first login.

On the unchanged build the count increased by 12 during the first join and stayed fixed on that route. The house was visible with 227 entities. The editor build also showed missing entity diagnostics during the first session. Both retained the original save and furniture. No lost objects or duplicate rewards observed. These are development errors from the [removal handler](../../src/ts/client/handlers.ts).

Check the updates from replacing starter furniture in [loadMap](../../src/ts/server/serverMap.ts) before the first region subscription. The initial subscription should contain the finished layout. A fresh subscriber should never receive removals for template objects it did not see. Verify this again when replacing regions during [publication](../framework.md#fw051-in-game-map-editor).
