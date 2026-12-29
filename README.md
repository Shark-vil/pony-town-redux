# Build the Redux guides

Use Node 24.15+ in the 24.x series and two sibling checkouts. Put the game revision in `game` and the docs branch in `site`. In the game checkout install with `npm ci`, configure the game and run `npm run build-sprites`. In the docs checkout run the following.

```sh
npm ci
npm run build
npm run preview
```

Open the local URL printed by VitePress. Press Ctrl+C to stop the preview. After editing a guide or the SDK, repeat the build and preview commands. A built preview works with the game server stopped.

For another layout, set `REDUX_GAME` to the game checkout before building. For example, from a docs checkout next to `pony-town-redux` in PowerShell, run the following.

```powershell
$env:REDUX_GAME = (Resolve-Path ..\pony-town-redux).Path
npm run build
npm run preview
```

The build generates the SDK reference and selected source listings from that checkout. Serve `guide/.vitepress/dist` at the site root. A push to master runs the game repository's docs workflow and uploads this directory.
