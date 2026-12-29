# Place a sign

[Start Expedition](./index.md#start-expedition) first. A tile is one square of ground. Coordinates increase to the right and down.

1. Open [the Expedition entry point](/source/src/ts/server/modes/expedition/index.ts.txt) in your checkout at `src/ts/server/modes/expedition/index.ts`. Find the Trailhead placement before `return map`.

   ```ts
   const sign = createSignWithText(16, 15, 'Trailhead', 'Welcome to Expedition!\nTree: gather • Box: store • Sign by box: take');
   world.addEntity(sign, map);
   ```

2. Add this second sign just below those lines. The file already imports the helper from `../../sdk`.

   ```ts
   const orchard = createSignWithText(16, 20, 'Orchard', 'Welcome to the orchard!');
   world.addEntity(orchard, map);
   ```

3. Stop both processes. Run `npm run build` at the game root, restart both processes and reload. Choose **Expedition** through Play. Click Orchard three tiles south of spawn. Only you should see **Welcome to the orchard!** above it.
4. If you see no bubble, walk closer than five tiles. A returning character can start away from spawn. To undo, remove the two new lines, rebuild and restart.

## Follow the click

<a href="/api/functions/createSignWithText.html" target="_self">createSignWithText</a> constructs the sign. The [handler](/source/src/ts/server/controllerUtils.ts.txt) calls [sayTo](/source/src/ts/server/chat.ts.txt), which queues the message for one client. Check `src/ts/tests/server/world.spec.ts` for a range test.
