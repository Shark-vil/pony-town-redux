# Place a sign

[Start Expedition](./index.md#start-expedition) first. A tile is one square of ground. Coordinates increase to the right and down.

1. Edit `src/ts/modes/expedition/server/index.ts` in your game checkout. Search for `Trailhead` inside `createExpedition`. Compare the [source listing](/source/src/ts/modes/expedition/server/index.ts.txt) if you have trouble finding it.

   ```ts
   const sign = createSignWithText(16, 15, 'Trailhead', 'Welcome to Expedition!\nTree: gather • Box: store • Sign by box: take');
   addEditorSign(world, map, 'trailhead', sign, 'text');
   ```

2. Add this second sign just below those lines. The file already imports the helper from `../../../server/sdk`.

   ```ts
   const orchard = createSignWithText(16, 20, 'Orchard', 'Welcome to the orchard!');
   world.addEntity(orchard, map);
   ```

3. Press Ctrl+C in both game terminals. Run `npm run build` at the game root, then repeat the [two start commands](./index.md#start-expedition). Reload the page and join **Expedition** through **Play**.
4. Follow the dirt path down from Trailhead. Click **Orchard** three tiles south of spawn, five tiles south of Trailhead. Only you should see **Welcome to the orchard!** above it.

If you see no bubble, walk closer than five tiles. A returning character can start away from spawn. To undo, remove the two new lines and repeat step 3.

For an editable sign, use `addEditorSign(world, map, 'orchard', orchard, 'text')` instead of `world.addEntity(orchard, map)`. The [map builder](/source/src/ts/server/editorScenery.ts.txt) keeps the template and its permanent key. Use the standard sign and a stateless private reply. Keep the key and registration while either saved revision depends on it. [Edit a sign](./editor.md#edit-a-sign) describes the map controls.

## Follow the click

<a href="/api/functions/createSignWithText.html" target="_self">createSignWithText</a> constructs the sign and `world.addEntity` places it on this map. [ServerActions.interact](/source/src/ts/server/serverActions.ts.txt) accepts a click from the active connection once the map loads. It checks that the target belongs to that exact map. After travel, click the sign in the new location.

`interactWith` checks the distance. The [sign handler](/source/src/ts/server/controllerUtils.ts.txt) calls [sayTo](/source/src/ts/server/chat.ts.txt), which queues the message for one client. The [Orchard test](/source/src/ts/tests/server/playerUtils.spec.ts.txt) checks the exact five-tile boundary and the message at spawn.
