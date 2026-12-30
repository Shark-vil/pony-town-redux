# Install and update a reviewed mode

Build a reviewed server-only mode into your fork, verify an update in a staging checkout and keep the previous release ready to restore. Use Node.js 24.15 or newer in the 24.x series and Git LFS. Run the commands from the staging game root. See the [repository prerequisites](https://github.com/Shark-vil/pony-town-redux#prerequisites).

## Install from source

1. Pin the game revision and the matching module source revision. Review the source and its dependencies before importing it. Server code can access resources available to the server process. SDK types check how code calls the API and provide no isolation.
2. Check out the pinned game revision, hydrate its assets with `git lfs pull` and run `npm ci`. Create a private staging `config.json` from `config-template.json`. Set fresh random `secret` and `token` values and use an isolated database if you start the game. Keep live credentials and player records out of the staging copy. See [Configuration](https://github.com/Shark-vil/pony-town-redux#configuration).
3. Follow [Add a server-only mode](./mode.md) through step 3. Copy the Meadow source to `src/ts/modes/meadow/server/index.ts`, import it into `src/ts/modes/server.ts`, add it to the `modes` array and add the local `garden` server entry. Meadow uses the existing sign type, so the client and shared registries need no edits.
4. Run `npm run build-sprites` on the clean checkout. It generates the assets and runs the normal build. For subsequent source-only changes, use `npm run build`. Run `npm run check-architecture -- --compiled` after a successful build. In Windows PowerShell, use `npm.cmd run check-architecture -- --compiled`.
5. Check the emitted registry and configuration before starting a service. From the staging game root, this command should print `garden selects meadow`.

   ```sh
   node -e 'require("./src/scripts/server/boot"); const {selectMode,validateServerModes}=require("./src/scripts/modes/server"); const {servers}=require("./config.json"); validateServerModes(servers); const entry=servers.find(server=>server.id==="garden"); if(selectMode(entry).id!=="meadow") throw Error("Expected meadow"); console.log("garden selects meadow");'
   ```

6. Before deployment, use [the Play walkthrough](./mode.md#_4-build-and-play) to test the normal player path against staging. Release the game and web outputs from the same build so clients, server processes and the login service agree on the build stamp and catalog.

## Stage an update

1. Keep the exact last working source revisions, lockfile, private configuration and built release. Keep the candidate and its build output in a separate directory. For a release that may change persisted data, take and verify a restorable database backup before promoting it.
2. Replace the reviewed source in staging. To reproduce the example, change only the sign's label from `Meadow` to `Meadow trailhead`. Keep the mode ID `meadow` and server ID `garden`. The mode ID selects the code and the server ID keys saved character positions.
3. Run the normal build and configuration check again. In staging, confirm that the sign displays the new label and still gives the private greeting. Check town and Expedition before promoting the coordinated output.
4. If the build fails, retain the diagnostic and discard the candidate. If loading the registry reports a duplicate mode, check that each mode ID occurs once in the static registry. Multiple server entries may use the same mode with distinct server IDs. If the existing server SDK lacks an export or rejects a call signature, use the module revision written for that game revision or adapt and review its source before rebuilding.

## Restore the previous release

If a candidate fails before promotion, keep serving the saved release. If a promoted candidate fails, stop the affected release processes and switch back to the previous release directory with its matching configuration and dependencies. For repository builds, keep the emitted server in `src/scripts/` and the web output in `build/` together. Restart from that release and verify its stamp and expected behavior with a fresh page load. If only the source snapshot is available, restore it in a clean checkout, run `npm ci` and `npm run build-sprites`, then verify the rebuild before switching over.

If an update wrote data in a format the previous release cannot read, rehearse the recovery on a separate database before switching back. Account for writes made since the backup. The Meadow label change uses the existing storage format and needs no data migration. See the [database backup and restore guidance](https://github.com/Shark-vil/pony-town-redux#setting-up-database).

## Distribution decision

Use direct TypeScript imports and the coordinated build for this workflow. A module author can ship a source revision and an operator can pin, review, install and roll it back with the same tools used for the game. If two independent projects need a shared library, compare a plain TypeScript package using the existing package tooling. For artwork changes, follow [Select an asset pack](./orchard.md).

Revisit a loader when an operator has a concrete need to install, combine, update and roll back third-party features independently of mode source. Keep runtime downloads, a marketplace and untrusted scripting disabled. Evaluate untrusted execution separately through a threat model, resource exhaustion tests and independent review. See [FW08](https://github.com/Shark-vil/pony-town-redux/blob/ff8e499d8cc6b1ad47f9aee85b6dbced12422f1a/plans/framework.md#fw08-distribution-and-isolation).

## Evaluation

The installation exercise used game revision `ff8e499d` in a disposable Windows checkout with Node.js 24.22.1, npm 12.2.1, hydrated Git LFS files and a template-derived configuration. A fresh `npm ci` and `npm run build-sprites` succeeded. The compiled architecture check reported zero boundary violations. The emitted registry validated the configuration, selected town and Expedition as usual and installed Meadow with a spawn at (16, 17) and its sign at (16, 15).

The source-only label update passed `npm run build`. The emitted mode installed the same map with the `Meadow trailhead` label. To reproduce the conflict, list `meadow` twice in the staging registry and run `npm run ts`, then repeat the configuration check. Compilation passed and importing the emitted registry reported `Duplicate mode "meadow"`. Restore the single registration before the next check.

To reproduce an incompatible source update, replace the two numeric spawn arguments of `createMode` with one argument, `{ x: 16, y: 17 }`. The normal build failed with `TS2554: Expected 4 arguments, but got 3`. The staged update was discarded and the last working source, configuration, `src/scripts/` and `build/` were restored. The server build stamp file, web asset manifest and emitted mode matched their saved file hashes. The restored mode still installed the `Meadow trailhead` sign.

The compiled server-mode, world, join API and protocol compatibility suites passed 102 tests, including rejection of mismatched versions and stale page or socket stamps. This first check used test doubles and fixtures.

For a separate Play trial we restored eight records into a new database, started town, Expedition and Meadow on the first build, then switched the entire release to the restored second build. Two players saw **Meadow** before the update. The old page refused Play after the switch. After a reload both saw **Meadow trailhead**. Only the player clicking the sign received its greeting. Both rejoined town at their saved positions and exchanged chat in Expedition. Switching the release back and keeping the same database and server IDs restored the **Meadow** label and private responses for both players.
