# Prepare a sprite and trader

Use the selected pack to turn a bench into a new catalog object. Then make a reusable trader from a sprite available to the in-game editor. The trader exercise needs no code. Only adding a new permanent catalog key requires a coordinated build.

## Open Studio

[Set up Expedition](./setup.md) on a disposable installation. Stop the managed group before switching to standalone processes. Use a host-accessible MongoDB URI for these commands. On the local login process include `--tools`. Replace `test` with your town server ID.

```sh
node pony-town.js --login --admin --game test --local --tools
```

To place a trader in Expedition, also run `node pony-town.js --game demo --local` in a second terminal with your Expedition ID. Sign in on the login origin first. In the same browser profile, open `/tools/` and choose **Redux Studio**. If the page says **Forbidden**, check that you signed in on the same host and port. Keep this local authoring server private. The Tools flag does not grant map rights. Leave the flag off a public production login. Changing the flag requires restarting that process. Other players can join the published map without Studio.

Expand **Pack**. Check the ID, version, credits and `assetFingerprint` in `build/asset-pack.json`. Studio uses this fingerprint to match artwork. The separate `fingerprint` also tracks code, including changes to the catalog. The [Orchard exercise](./orchard.md) uses a partial pack. Both Orchard and legacy contain inherited artwork. Check credit, license and permission separately before sharing an export.

## Open a bench

Save this as `bench.json`, then choose **Open project**. The version 3 descriptor records the reference sheet indices. Redux looks up `bench_1` in the selected atlas by name. It uses palette **0**, the first palette of this sprite.

```json
{
  "version": 3,
  "sprite": {
    "name": "bench_1", "kind": "shadowPalette", "index": 7137, "sheet": 1,
    "paletteIds": [84], "shadowIndex": 7138
  },
  "ox": 37, "oy": 20, "palette": 0, "fps": 8,
  "varName": "studioBench", "strName": "market:bench", "regType": "doodad",
  "selectedBox": "seat", "gameFunctions": [], "extraCode": [],
  "boxes": [
    { "id": "feet", "type": "colliderRect", "x": -30, "y": -4,
      "w": 60, "h": 8, "tall": false, "exact": false,
      "stepsCount": 2, "interactRange": 3, "itemType": "" },
    { "id": "seat", "type": "interact", "x": -36, "y": -20,
      "w": 72, "h": 37, "interactRange": 3 }
  ]
}
```

1. Check **Layers** for `market:bench` and the origin (37, 20). Choose **Regions** and select **feet**. The block extends 30 pixels on either side of the origin. Turn **Show** off to hide the guide. **Walk** toward the center. The collision still stops you. **Fly** crosses the low block. **Stop** returns to editing. This scene is local.
2. Turn **Show** back on. Drag the area with a mouse or finger, or focus the preview and press an arrow. Hold Shift for eight pixels. To resize, drag the white corner at the bottom right of the selected area. Use Ctrl+Z and Ctrl+Y to undo and redo. Text and number fields keep their editing keys. **Lock** prevents dragging and resizing that area. The last 32 edits are available until you reload.
3. Try **Suggest collision**, adjust its numbers and undo. Use **Draw** for a rectangle. A platform converts water and ice tiles when their centers fall inside it. A trigger can also include flyers. Cover changes how an object obscures the player. Use pixels for geometry and tiles for Use range. In the SDK example below keep the range at three. `place` caps it at four.
4. In **Objects**, search for `apple_1` to compare objects that use the same sprite with different palettes. **Back to draft** leaves the bench intact. **Copy art to layer** copies the supported artwork. To bring over geometry, **Copy areas** appends the listed collision masks, trigger, cover or Use rectangle. A second trigger, cover or Use rectangle cancels the whole copy. Neither button copies code. Under **Layers**, add an extra layer. Select **Sprites** and search for `lantern`. Try the frame arrows, **Limit frames**, FPS, Space on the canvas and **Animate**. Enable **Active frames**, enter first `4` and last `6`, and choose **Active · 1** beside the frame controls. Step from 4 to 6 and back to 4. Switch to **Default · 0** for the original sequence. In **Objects**, `bat` has four frames at 8 FPS, `lantern-on` eight at 12 FPS, and `torch` one by day and six at night. The lantern flame sits under the origin cross, so turn **Guides** off to watch it. **Back** and **Front** move a layer. **Order** changes the whole object's draw order.
5. Compare the seasons. For sprites with several palettes, enter palette indices for spring, autumn and winter. Summer uses the base palette. Under **Effects**, try **Light**, **Glow**, the hour slider and the two grips. In **Pony grip**, try Stand, Trot, Sit, Lie and Fly. Check **Face right** and **Turn head**. Compare **Bat grip** while the wings move. Compare the lamp at 0 h and 12 h. The preview uses the registered light bounds and glow sprite. At noon the daylight already fills the light buffer. Test enhanced lighting, nearby light sources and shadows in Play. Bat offsets are preview guides. Choosing a grip does not implement picking up an item.
6. Reopen the bench file to return to the simple fixture. **Save project** writes a Redux v1 JSON file with the pack identity and `sprite-editor-v3` provenance. Reload and check **Draft recovered**. Autosave uses this browser, origin and pack. Save files before clearing site data, changing packs or using a different machine.

An invalid file keeps the current draft. Try a missing sprite, `../bench` or a nonempty `extraCode` array. The [reader](/source/src/ts/client/spriteProject.ts.txt) accepts bounded JSON up to 64 KiB, eight layers, 64 regions and 256 collision segments. It rejects imported scripts, engine paths, unrecognized fields, item triggers and unavailable palettes. Source export supports one Use area, trigger, cover and bounds rectangle per object. Pick an atlas entry from the build. Raw image imports, drive scans, reference engine projects, executable mixins and an export back to the external editor are outside this workflow.

Each painted collision pixel must be within 256 pixels horizontally and 192 vertically of the origin. The check includes pony padding unless you choose an exact rectangle. Otherwise the engine can miss collisions beyond the neighboring map regions. Version 3 resolves names against the current pack on import. A saved Redux v1 file must have the same `pack` fingerprint as the active artwork, even after conversion from version 3. Reopen the original in its own pack if recovery fails.

Version 3 projects can carry display preferences. Studio validates those fields and keeps your local preview settings. It can convert `behavior.order`, `behavior.pickable` with optional bat offsets and enabled, opaque 4∶3 lights with an even width from 8 to 512 pixels. For example, a light at `dx: 14, dy: 26, w: 80, h: 60` appears at (−14, −26) with radius 40 in **Effects**. A boolean `behavior.autoLight` enables or disables [night switching](#switch-a-light-at-night). Enabling it requires a valid light. Studio refuses scripts and arbitrary engine flags.

### Copy a seasonal object

Choose **Objects** and search for `tree_3`. Select `tree3-2`. Switch the preview to autumn and check palette `4`. **Copy art to layer** takes all the palettes when the sprite and origin stay the same across seasons. On **Layers**, check base `0`, autumn `4` and winter `1`. Cycle the seasons again and compare the colors. **Undo** restores your previous layer.

For `sign` the winter artwork comes from `sign_winter`. Choose winter before copying that image. Studio tells you when it can copy only the selected season. Search `cushion_1` to compare three front views. Copying art leaves out furniture rotation, tint controls, window lighting and gameplay rules. When the object is drawn in code or has no artwork, **Preview only** explains why the copy button is absent. You can still copy supported areas.

### Switch a light at night

1. In **Effects** enable **Light**, **Glow** and **Night only**. Compare 5 h with 0 h. The preview uses the game's clock. Night runs from just after 20:15 through 04:45. The clock also selects the animation state. Try lantern frames 1–2 for **Default** and 4–6 for **Active**. At midnight the arrows step through 4, 5, 6 and back to 4. At 5 h they use 1 and 2. Clear **Night only** for a fixed light.
2. [Build the bench in Meadow](#build-the-bench-in-meadow) with the new catalog and view downloads. The catalog sets `EntityFlags.OnOff`. For this example use a permanent placement. The map's [TorchController](/source/src/ts/server/controllers/torchController.ts.txt) collects the switchable lights at startup. Town already has one.
3. In the Meadow server file import the controller. Change the build callback to `(place, world, map) => {` and add the last line inside it after placing the bench.

```ts
import { TorchController } from '../../../server/controllers/torchController';

// Inside the build callback, once per map
map.controllers.push(new TorchController(world, map));
```

4. Rebuild and restart. On a disposable local server an admin can run `/time 00:00` and `/time 05:00`. At midnight both nearby players should see the light and glow. At dawn they should fade. Allow a few server updates. The controller staggers changes. Restore the original time after testing.

### Preview vertical motion

Under **Effects**, enable **Bobbing**. The default `0, -1, -2, -1` runs at 6 FPS like the boat. With **Effects** selected, step with the frame arrows or choose **Animate**. The third frame draws the bench two pixels lower. The grip tests keep the held object attached. Switch to **Layers** to step the sprite animation again.

Enter 1–32 integer heights from −16 to 16 pixels, separated by commas, at 1–60 FPS. Positive heights lift the art. The origin, interaction areas and collision stay in place. A version 3 project can supply `"behavior": { "bobbing": { "fps": 6, "values": [0, -1, -2, -1] } }`. Expression strings and extra fields are refused. The generated view supplies the motion. The server catalog does not need the animation frames.

## Use a trader twice

1. In Studio open **Trader**. Keep `key-post`, the barrel, a three-tile range and the [Key trader](/source/src/ts/modes/expedition/shared/trader.ts.txt) operation. Change the label to `Gate keeper`, dialogue to `Welcome to the market!` and stock to `1`. Choose **Save trader**. Reload, then try **Open trader** with `key-post.trader.json`.
2. [Give a creator access](./editor.md#give-a-creator-access) to Expedition. They need Edit and Bind to attach the trade and Publish to release it. Use **Play → Expedition → Settings → Map editor**. In **Objects**, place a barrel. Set X to `14.5` and Y to `18.5`. **Apply** the coordinates before loading the trader. **Load trader** in **Inspect** accepts a version 1 file of at most 4 KiB. It checks the pack, sprite, operation, module, label, dialogue, range and stock. Confirm the fields and choose **Apply**.
3. Place a second barrel in a clear spot, for example (17.5, 15.5). Apply its coordinates. Choose **Use key-post** and change the label to `Evening stall`, dialogue to `Night shift` and stock to `2`. Apply. Check the first copy again. Its stock should still be one. Each placement has its own stable ID. Replacing a file later leaves published copies alone.
4. Start **Playtest**, walk and choose **End playtest**. A second player should still see the previous map. Add the [locked chest](./blueprint.md#connect-the-reward) at (17.5, 18.5). Publish and confirm. [Gather wood](./gather.md) with two accounts. Click the west trader together. One player pays one wood for a key and sees the welcome. The other sees **Sold out** and can buy a key from the evening stall instead.
5. Race for the same chest. Reconnect and check that the west trader is still sold out. A restart of the Expedition process preserves the two copies and their overrides. Each fresh map load starts with full stock, no claims, no keys and empty bags. To undo publication choose **Resize → Roll back last publication → Confirm rollback**. Rolling back during the same map load preserves purchases and claims for surviving copy IDs.

The trader uses an in-game palette object and a Use radius. To use a new catalog entry as a trader you would also have to make it an approved editor placement. Keep the bench experiment separate.

## Build the bench in Meadow

Use a disposable checkout with the [Meadow registration and server](./mode.md). Make a backup, stop its processes and keep both old and new clients on coordinated builds. Start from the simple bench with **feet** and **seat**.

1. In Studio choose **Catalog TS** and **View TS**. Review the downloads. Put `studio-catalog.ts` in `src/ts/modes/meadow/shared/studio.ts` and `studio-view.ts` in `src/ts/modes/meadow/client/studio.ts`. In this example the key is `market:bench`. Keep the generated graphics import on the client.
2. In [modes/shared.ts](/source/src/ts/modes/shared.ts.txt), add this import. Append the new entry immediately after `branchPine` in the returned object.

```ts
import { studioObject } from './meadow/shared/studio';
```

```ts
studio: register(studioObject.key, ...studioObject.mixins),
```

3. In [modes/client.ts](/source/src/ts/modes/client.ts.txt), add the import and replace the `modeViews` line. Leave other exports alone.

```ts
import { studioView } from './meadow/client/studio';

export const modeViews = [branchPineView, studioView];
```

4. Replace `src/ts/modes/meadow/server/index.ts` with this code.

```ts
import { createMode } from '../../../server/sdk';

export const meadow = createMode('meadow', 16, 17, place => {
	place('sign', 16, 15, 'Meadow', () => ({ message: 'Welcome to the meadow!' }));
	place('studio', 18, 17, 'Market bench', () => ({ message: 'Take a seat.' }));
});
```

5. Run `npm run build`, `npm run check-architecture -- --compiled` and `npm test`. Restart the login with `--tools` if you want to open Studio again. Restart the game processes and reload both clients. Select Meadow through **Play**. Expect one bench two tiles east of spawn. Approach from the left. Check the feet, hover label and private reply on both clients. Compare the origin and collision to Studio before keeping the object.

For a project with a Platform, the catalog adds `studioObject.platforms`. Import `studioObject` from `../shared/studio` in the Meadow server entry and `placePlatforms` from `../../../server/sdk`. Use `(place, world, map) => {` for the callback. After creating water or ice, call `placePlatforms(map, 18, 17, studioObject.platforms)`. See the <a href="/api/functions/placePlatforms.html" target="_self">placement helper</a>. Entering a trigger and clicking the object both send the same interaction request. An in-range `interact` handler takes precedence. Leave the trigger off a trade or reward that should require a deliberate click. Check eligibility on the server. If a mode already holds a server entity, `setEntityAnimation(entity, 1)` from [entityUtils](/source/src/ts/server/entityUtils.ts.txt) selects its active clip. Use `0` for the default. The editor can preview both states without changing the live entity.

To remove the trial, stop the processes, restore the three mode registries and local config, remove only the temporary Meadow files, rebuild and reload. A clean checkout retains base slots 0–712 and `expedition:branch_pine` at 713. Keep a permanent slot once any real save uses it.

## Test an invisible gate

In a fresh copy of Meadow try this project in place of the bench. Keep its slot disposable. Save the JSON as `gate.json` and choose **Open project**.

```json
{
  "version": 3, "sprite": null, "strName": "market:gate", "regType": "registerMix",
  "ox": 0, "oy": 0, "palette": 0, "fps": 8, "selectedBox": null,
  "boxes": [], "gameFunctions": [], "extraCode": []
}
```

1. In **Objects**, search for `trigger-door` and select it. Choose **Copy areas (1)**. In **Regions** check for a Trigger at (−32, −6) sized 64 × 12 with flight enabled. In **Fly**, move to the center. The trigger should be active even though the gate has no sprite. Choose **Save project**. Reload and check the recovered area.
2. Follow [Build the bench in Meadow](#build-the-bench-in-meadow) with the gate's **Catalog TS** and **View TS** files. In the server entry, replace the market bench placement with this line.

```ts
place('studio', 18, 17, 'Market gate', () => ({ message: 'Crossed the market gate.' }));
```

3. For a clean build run `npm run build-sprites` and the checks above. Restart and join Meadow through **Play** with two accounts. Walk east from (16, 17) past x = 19. Only the player who crossed gets **Crossed the market gate.** Walk back through for another reply. Repeat with the second player.
4. A returning character may start elsewhere. A moderator can use `/tp 16 17` to reset the starting point. Compare a walk east from `/tp 16 17.5`. Half a tile south misses this narrow trigger and gives no reply. Restore the original registrations and rebuild after the exercise.

Read the [project tests](/source/src/ts/tests/client/spriteProject.spec.ts.txt), [preview](/source/src/ts/client/studioPreview.ts.txt), [view builder](/source/src/ts/client/spriteLayers.ts.txt) and [trader validator](/source/src/ts/common/trader.ts.txt).
