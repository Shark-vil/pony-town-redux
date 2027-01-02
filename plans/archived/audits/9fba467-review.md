# Dependency migration review for `9fba467`

**2026-12-29 · Result** — The production build worked from a checkout. Docker and the release ZIP omitted a script required by webpack. Both packaging paths passed after two file list changes. No regression was reproduced in the tested password sessions, game assets or gamepad styles.

The review compared `9fba467ffecc6f2833b909108a31cfcb8ea67055` with its parent `e38ef04`. The commit updates Gulp, browser data, core-js, Express, body-parser and Passport. The question was whether the [original build checks](build-dependencies.md#verification) also held for packaged builds and existing users. The [migration queue](../README.md#dependency-migration) is unchanged.

## Confirmed failures and fixes

1. **Docker build context.** At `9fba467`, `webpack-prod` loaded `tools/webpack-cli-preload.cjs`. [DEP04](dependency-migration.md#dep04) later retired this file with webpack 4. The [Dockerfile](../../Dockerfile) runs that command after copying the filtered context. A minimal BuildKit `COPY` failed with `"/tools/webpack-cli-preload.cjs": not found`. Added one exception to [.dockerignore](../../.dockerignore). The copied file then matched the source byte for byte. The full image built and started.
2. **Source ZIP.** The [release script](../../.github/release-archive.py) selected no files under `tools/`. Running the archived package commands produced `MODULE_NOT_FOUND` for the new preload and for [patch-ag-sockets.cjs](../../tools/patch-ag-sockets.cjs) at postinstall. The postinstall omission already existed in `e38ef04` and blocked installation before webpack ran. Added only those two files. The archive grew from 1,606 to 1,608 entries. Both files matched their originals, and a clean install and sprite build passed from the extracted ZIP.

## Action log

Times are Moscow local time. The two detached worktrees used Windows, Node.js 24.22.1, npm 12.2.1 and local Git LFS assets. Tests used disposable accounts and isolated MongoDB 8.0 data. The game, login and admin services ran in one production process for the browser checks.

| Time | Action and observation |
| --- | --- |
| 01:46–01:48 | Verified a clean worktree, inspected the diff, lockfile, [Gulp tasks](../../gulpfile.js), [session setup](../../src/ts/server/server.ts), [auth handlers](../../src/ts/server/routes/auth.ts) and [release workflow](../../.github/workflows/docker.yml). Ran clean installs and `npm run build-sprites` on both revisions. Reproduced the packaging failures and repeated the checks with the two edits. |
| 01:49–01:51 | Compared all 83 revision-manifest entries and their files byte for byte. All matched. Generated `terrain.bin`, `gameplay.ts` and `sprites.ts` also matched. Four stylesheets changed hashes. All five gamepad colors were preserved. Gulp reported 9.76 → 10.15 MB total and 2.42 → 2.56 MB gzip. |
| 01:51 | Simulated a trusted proxy with forwarded protocol headers. Wrong origin and HTTP returned 403, mismatched confirmation returned 422. Registration and case-insensitive login set Secure, HttpOnly and SameSite=Lax. Sign-out invalidated the old cookie at `/api1/account`. A non-admin received 403 at `/admin/`. Three failed logins returned 422, 422 and 429 with a retry delay. The next valid login remained blocked. |
| 01:52–01:55 | In Chrome through BrowserMCP, registered on Passport 0.4, saved account details, then restarted on 0.7 with the same origin, database and secret. Reload fetched the new bundle and restored the account without signing in. The Help page showed identical computed colors for X, B, A and Y. Named a character, entered the world, visually checked the minimap and left. The owner opened admin in a second tab. After sign-out its reload returned 403. Signing back in restored the character. Also checked a confirmation mismatch, fresh registration and sign-out followed by reload on 0.7. |
| 01:53–01:54 | The first `npm test` run during concurrent builds had one 2,000 ms timeout in [Minimap projection](../../src/ts/tests/client/minimap.spec.ts). All four focused tests passed on rerun. The full rerun passed with 3,222 passing and 25 pending, with no test or timeout edits. Both TypeScript configurations, lint, source and compiled architecture checks and all 15 Node tool tests passed. |
| 01:54–01:55 | Started the local image with the [Compose image override](../../compose.ghcr.yaml). Both services were healthy and the home page returned 200. Loopback HTTP registration set HttpOnly and SameSite=Lax without Secure. Replaying the owner cookie after sign-out changed admin access from 200 to 403. |
| 01:55–01:56 | Changed and restored a gamepad color in the extracted copy. The Gulp watcher regenerated CSS both times. A probe on an occupied port returned 404. After webpack reported ready on port 8091, vendor, game, admin and tools bundles each returned 200. |

The browser logged one refused status poll while the old server was stopped. Subsequent polls returned 200. The signed-out admin request produced the expected 403. No uncaught application exception appeared during the browser checks.

## Repeat the packaging checks

These steps reproduce the packaging fix at `d2594cc`. For the current release contents, see [DEP08d](dependency-migration.md#dep08d). Run from a checkout of that historical revision with LFS assets, Docker, Python 3 and the [project prerequisites](../../README.md#prerequisites). In PowerShell, use an empty temporary directory so local configuration and installed dependencies cannot mask missing files.

```powershell
$out = New-Item -ItemType Directory (Join-Path $env:TEMP ([guid]::NewGuid()))
py -3 .github/release-archive.py . "$out/source.zip"
py -3 -m zipfile -e "$out/source.zip" "$out/source"
foreach ($file in 'tools/patch-ag-sockets.cjs', 'tools/webpack-cli-preload.cjs') {
    if ((Get-FileHash $file).Hash -ne (Get-FileHash "$out/source/$file").Hash) { throw $file }
}
docker build .
Push-Location "$out/source"
try {
    Copy-Item config-template.json config.json
    npm ci
    npm run build-sprites
} finally {
    Pop-Location
}
```

Expect matching file hashes and successful builds. The template is only for compilation. Use [generated credentials](../../README.md#run-with-docker-compose) for startup.

**Limits** — No live OAuth or CAPTCHA credentials, deployed TLS proxy, external release publication, multi-process rollout or load test. The proxy check exercised Express header handling locally. Browser observations cover desktop Chrome.
