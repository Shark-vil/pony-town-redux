# Reload a rule

Use a working [Expedition configuration](./index.md#start-expedition) with town first, a local MongoDB database and disposable accounts. Stop the production processes. Use only reviewed server scripts. The worker runs with your OS permissions.

## Start development

1. From the game root run `server.cmd dev --db=local` on Windows or `./server.sh dev --db=local` on Linux. This starts login and town. Wait for the listener and a successful webpack build.
2. Open a second terminal at the game root. Leave `NODE_ENV` unset or set it to `development`. Run the command below with your Expedition ID. Keep that terminal open.
3. On the test database, give only the developer the `dev` role with `node cli.js --addrole <account_id> dev`. Replace the placeholder with the developer’s account ID. Admin and owner access alone do not enable diagnostics. Sign in at the configured website URL. In Play choose **Expedition**. Have a second player join the same server. Start near Trailhead. Leave both players connected.

```sh
node src/scripts/server/server.js --game demo --local
```

## Save a reward

In [rules/index.ts](/source/src/ts/modes/expedition/server/rules/index.ts.txt) under `src/ts/modes/expedition/server/`, replace the reward line and save.

```ts
const woodPerHarvest = 3;
```

Watch the in-game [notification bell](/source/src/ts/components/shared/notification/notification-list.pug.txt) change from **Compiling** to **Success**. Check that the new and active revision numbers match. The other player should see no report. Click the leafy tree three tiles west of spawn. Your bag should grow by three. Only you see the count, both players see the tree disappear. Restore 2 and save. An existing bag keeps its contents.

## Check a pending return

[Take both branches](./pine.md#try-it-with-a-friend). While the pine is absent, edit [rules/pine.ts](/source/src/ts/modes/expedition/server/rules/pine.ts.txt) and save.

```ts
return { amount: 1, respawnSeconds: 5 };
```

The pending tree still takes eight seconds. After **Success**, take both branches again. Leave the tile clear. The next pine takes five seconds. Restore 8 and save. The leafy tree has its own eight-second delay.

## Recover from an error

Try a reward of 12 for a warning. It still applies. Then change the line to `const woodPerHarvest: number = 'three';`. **Error** leaves the active revision unchanged. Open the developer’s browser console and filter by `[scripts]`. The [browser callback](/source/src/ts/client/clientActions.ts.txt) shows the [report](/source/src/ts/common/scriptReport.ts.txt) with the mode, revision, source path, line and column. Runtime errors include mapped frames when available. A timeout or abrupt exit uses `index.ts:1:1` as the entry point. Restore 2 and save again. If no revision has worked yet, gathering waits for the first valid edit.

The [compiler](/source/src/ts/server/scripts/compiler.ts.txt) checks helpers in the same rules directory. Use static imports so a missing helper fails the check before the next click. Creating, deleting or renaming a helper checks the import paths again. For example, a new `reward.ts` takes precedence over `reward/index.ts`. A new [worker](/source/src/ts/modes/expedition/server/ruleWorker.ts.txt) initializes with the map ID and original template dimensions. Resizing Expedition to 40 × 40 still gives the rule a 32 × 32 template, even after a restart. It receives a resource kind on Use. The [host](/source/src/ts/server/scripts/host.ts.txt) drops failed or timed-out requests. It keeps a recovery copy for each resource and the last revision that worked for both. If a rule worked for the tree but failed on the pine, an earlier revision may return. Read **Active** before trying again. Both resources now use the displayed revision. [Gathering](/source/src/ts/modes/expedition/server/gathering.ts.txt) checks the proposed reward and delay. The <a href="/api/functions/createInteractions.html" target="_self">SDK</a> checks the original player and target again before the game changes a count.

## When to rebuild

Use live edits only for trusted TypeScript rules and local helpers. Restart the extra game after changes to host code. For map construction, state shape, registration, protocol or shared definitions, stop all processes, run `npm run build` and restart on one build. Use `npm run build-sprites` for artwork and gameplay metadata. Production runs the clean build directly.

When done, remove the temporary role with `node cli.js --removerole <account_id> dev` and rejoin. Stop the extra terminal with Ctrl+C. Stop the manager and rebuild before [returning to production commands](./index.md#start-expedition). For a direct TypeScript example outside the live rules, [add a second tree](./gather.md#add-another-one-click-tree).
