# Build the Redux guides

Use Node 24.15+ in the 24.x series and two sibling checkouts. Put the game revision in `game` and the docs branch in `site`. In the game checkout install with `npm ci`, configure the game and run `npm run build-sprites`. In the docs checkout run the following.

```sh
npm ci
npm run build
npm run preview
```

Set `REDUX_GAME` to the game checkout path for another layout. The build generates the SDK reference and selected source listings from that checkout. Serve `guide/.vitepress/dist` at the site root. A push to master runs the game repository's docs workflow and uploads this directory.
