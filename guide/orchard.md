# Replace a tree and sound

[Start Expedition](./index.md#start-expedition) and [gather wood](./gather.md) once. In **Settings → Game**, enable **Sound effects** and **UI and other sounds**, then click **OK**. Click Settings again to hear the short button sound.

## Select Orchard

1. Stop the game processes. In the game checkout, add this top-level field to `config.json` beside `assetsPath`. Keep the rest of your settings.

   ```json
   "assetPack": "assets-source/packs/orchard/pack.json"
   ```

2. Run `npm run build`, restart the servers and reload both browsers. A pack applies to every server sharing the client.
3. Select Expedition through Play. Look three tiles left of spawn for an orange tree with red fruit. Click it. Both players should see it disappear. Only the collector should see **Gathered 2 wood. Bag: 2.** The tree returns after eight seconds if the spot is clear.
4. Click Settings again. The button plays the longer rotate effect. Removing the pack field and rebuilding restores the green tree and the short click.

## Change one file

The [manifest](/source/assets-source/packs/orchard/pack.json.txt) lists the files the pack changes. Copy `assets-source/packs/orchard` to `assets-source/packs/apple`. Set `id` to `apple`, update the credits and set `assetPack` to `assets-source/packs/apple/pack.json`. Remove the sound entry to keep the original click. Keep packs under `assets-source/packs/`. Use regular files inside each pack folder and forward slashes in paths. Symbolic links are rejected.

| Key | Replacement |
| --- | --- |
| `tree_3` | Use a 39 × 64 PNG with a transparent background and at most 128 colors including transparency. The visible pixels must span columns 0–38 and rows 0–59. The [generator](/source/src/ts/tools/create-sprites.ts.txt) keeps the shadow and uses this one palette for all seasons. |
| `sounds/click.wav` | Use a mono 32 kHz, 16-bit PCM WAV with the standard 44-byte header. PCM stores the samples directly. |

Rebuild after editing. If the [pack checks](/source/tools/asset-pack.cjs.txt) fail, correct the named file or remove the field and rebuild. Restart only after a successful build. Changing the server configuration after compilation leaves the bundled files untouched.

## Check what the pack inherits

Open `build/asset-pack.json` after building the original Orchard example. Check the two credits and checksums in `overrides`. From the game root, run this command to count the files listed under `baseFiles`.

```sh
node -e "const p = require('./build/asset-pack.json'); console.log(p.id, p.baseFiles.graphics.length, p.baseFiles.static.length)"
```

This checkout prints `orchard 561 333`. The [tree generator](/source/src/ts/tools/create-sprites.ts.txt) still reads the shadow from `trees/tree/3.psd`. The sound replaces one static file. Removing `assetPack` and rebuilding prints `legacy 561 334`.

To trace the button sound to the browser, find `sounds/click.wav` in `build/rev-manifest.json`. Its value is the file under `build/assets/`. Compare that file with `assets/sounds/rotate.wav` for Orchard and `assets/sounds/click.wav` for the default build.

The source archive also includes unused packs and test images. Review `plans/audits/fw03b-assets.md` in the game checkout before distributing a build. Orchard still uses the base art and music.
