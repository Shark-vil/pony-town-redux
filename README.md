# The 🍏 Server

![TypeScript](https://img.shields.io/badge/typescript-%23007ACC.svg?style=for-the-badge&logo=typescript&logoColor=white)
![Angular](https://img.shields.io/badge/angular-%23DD0031.svg?style=for-the-badge&logo=angular&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-%234ea94b.svg?style=for-the-badge&logo=mongodb&logoColor=white)
![Pug](https://img.shields.io/badge/Pug-FFF?style=for-the-badge&logo=pug&logoColor=A86454)
![SASS](https://img.shields.io/badge/SASS-hotpink.svg?style=for-the-badge&logo=SASS&logoColor=white)

Pony Town Redux is an independent [Pony Town](https://pony.town) custom server project based on [Pony Town Next Gen](https://github.com/kurobaaka/pony-town-next-gen).

## Licensing

Pony Town Redux distributes its code under the [MIT License](LICENSE).

- Pony Town art and music use CC BY-NC 4.0. Commercial use, including crowdfunding through Patreon or PayPal donations, requires permission. See [art terms](licenses/LICENSE_ART.txt) and [music terms](licenses/LICENSE_MUSIC.txt).
- The 16 AI-generated Linden furniture and decor sprites use [CC BY 4.0](licenses/LICENSE_LINDEN_SPRITES.txt). Commercial use and modification are allowed with attribution.
- The imported hoofstep library has [its own credits and license terms](licenses/LICENSE_HOOFSTEPS.txt).
- The five synthesized interface and building sound effects use [CC BY 4.0](licenses/LICENSE_UI_SFX.txt). Commercial use and modification are allowed with attribution.
- The [weapon and Night Mart sprites, combat sounds and Nightwatch music](licenses/LICENSE_SURVIVAL.txt) use CC BY 4.0. The file lists each source and credits the AI-generated audio.

To discuss licensing, contact `ponytownhelp@gmail.com`.

## Run with Docker Compose

Install Docker with Compose. From the repository root, generate an editable `config.json` once. The generator creates the server secrets and MongoDB credentials, and leaves an existing file alone.

```bash
node docker/init-config.cjs
```

If you only have Docker, generate the same file from PowerShell on Windows.

```powershell
docker run --rm --mount "type=bind,source=$($PWD.Path),target=/project" node:24-bookworm-slim node /project/docker/init-config.cjs
```

On Linux or macOS, use your host UID and GID so you can edit the generated file.

```bash
docker run --rm --user "$(id -u):$(id -g)" --mount "type=bind,source=$PWD,target=/project" node:24-bookworm-slim node /project/docker/init-config.cjs
```

On rootful Docker Engine on Linux, grant the server and MongoDB container users read access to the config file with `setfacl -m u:1000:r,u:999:r config.json`. Apply the same permissions to any replacement config file.

### Run the GitHub Packages image

Use [`compose.ghcr.yaml`](compose.ghcr.yaml) with the base Compose file. This mode uses the prebuilt Linux x86-64 image and needs no Git LFS checkout. Run the same command again to update the containers.

```bash
docker compose -f compose.yaml -f compose.ghcr.yaml up -d --pull always
```

The image defaults to `ghcr.io/shark-vil/pony-town-redux:latest`. Set `PONY_IMAGE` in the shell or in Compose's `.env` to select another tag or pin a digest. Keep the same Compose file flags for commands such as `logs`, `exec` and `down`.

[GitHub Actions](.github/workflows/docker.yml) builds and tests the image with MongoDB on pushes to `master` that include changes outside workflow files, the README or plans. Successful builds with a stable package version publish the `latest` and `sha-<full-sha>` tags. Pre-releases and snapshots publish a ZIP through GitHub Releases. After the first successful image publication, the package owner must select **Package settings → Change visibility → Public** to enable anonymous pulls. [GitHub package visibility](https://docs.github.com/en/packages/learn-github-packages/configuring-a-packages-access-control-and-visibility#configuring-visibility-of-packages-for-your-personal-account)

### Build from source

For a Git checkout, download the repository's assets with `git lfs pull`. Then build and start the server.

```bash
docker compose up -d --build
docker compose logs -f server
```

The initial build generates the sprites and browser bundles. All three applications target [Angular 22's browser baseline](https://angular.dev/reference/versions#browser-support). The build emits modern JavaScript without a separate ES5 bundle.

### Server configuration and data

Open `http://localhost:8090/` in either mode. The generated configuration enables nickname and password registration. Compose publishes the game and admin routes on the loopback interface and keeps MongoDB on its private network.

Edit `config.json` on the host to change runtime settings such as the title, hostname, or OAuth providers. Apply those changes with `up -d --no-deps --force-recreate server` using the Compose file flags for your installation. Set `PONY_CONFIG` in the shell or in Compose's `.env` to use a different config file. For build-time options such as analytics, client Rollbar settings and the source assets path, edit `config-template.json` and build from source.

Use `mongo` as the host in `db` to connect to the Compose database. MongoDB initializes its application user from that URL on the first start. Keep those credentials in `config.json` when reusing the database volume. MongoDB data, server settings, saved maps and logs persist in named volumes across `docker compose down` and subsequent starts.

For public access, use an HTTPS reverse proxy, set `host` to the public HTTPS origin and configure `proxy` for the trusted proxy. Keep the loopback publishing rule when the proxy runs on the Docker host.

## Publish a release

Pony Town Redux reads its release version from `package.json`. The server and About display that version, and the About changelog groups changes by season and patch. [Package metadata](package.json)

| Build | Trigger | After the MongoDB smoke test |
| --- | --- | --- |
| Stable, such as `2.0.0` | Push the version to `master` | GitHub Release, source ZIP and GHCR tags |
| Pre-release, such as `2.0.0-rc.1` | Push the version to `master` | GitHub Pre-release and source ZIP |
| Development snapshot | Run **Docker image → Run workflow** and select branch **dev** | GitHub Pre-release and source ZIP tagged `snapshot-<full-sha>` |

For a versioned release, run `npm version <version> --no-git-tag-version` to update `package.json` and `package-lock.json` together. Use a SemVer version without a `+` build suffix. Update the public changelog and merge into `master`. The workflow uses the package version as the Git tag. A published tag is skipped on future runs. To publish another candidate, increment the suffix, for example to `2.0.0-rc.2`. [Public changelog](CHANGELOG.md)

The manual snapshot button appears after the workflow with `workflow_dispatch` reaches the default branch. The snapshot uses the selected `dev` commit and leaves the package version as it is. GitHub keeps the existing latest release when publishing a pre-release or snapshot. GHCR receives only stable builds.

Download `pony-town-redux-<tag>-source.zip` from GitHub Releases. Extract it and follow the Docker Compose instructions to generate a config and build from source. The ZIP includes the Git LFS assets, licenses and both changelogs used by the build. Use a Git checkout to run tests. The release ZIP and Docker build omit the test suites and disposable gameplay fixtures. Review the [asset inventory](plans/audits/fw03b-assets.md) before distributing a build. [GitHub Releases](https://github.com/Shark-vil/pony-town-redux/releases) · [Run with Docker Compose](#run-with-docker-compose)

## Prerequisites

* [Node.js](https://nodejs.org/) 24.15.0 or newer in the 24.x series
* [MongoDB Community](https://www.mongodb.com/docs/manual/administration/install-community/) and [mongosh](https://www.mongodb.com/docs/mongodb-shell/connect/). The test environment and Compose use MongoDB 8.0.
* [ImageMagick](https://imagemagick.org/script/download.php#windows) (optional, required for generating preview gifs in animation tool)
* [Git LFS](https://git-lfs.github.com/)

## Before you clone

**Ensure you have Git LFS installed before you clone the repo!** Git LFS is required to pull down the asset files the game uses, as storing them in normal Git would stuff up the tree pretty badly.

## Installation

Once you have the project cloned, open your terminal of choice (Command Prompt, bash, etc), navigate to the directory you cloned the project in, and run:

```bash
npm ci
```

Run `npm ci` on existing checkouts before rebuilding as well. Its [postinstall script](tools/patch-ag-sockets.cjs) fixes cancellation during the WebSocket handshake, restores text frame handling and keeps queued map updates intact for ag-sockets 4.7.0 with ws 8. If install scripts are disabled, run `npm run postinstall` before building.

## Setting up Database

- Start the MongoDB service. Connect with `mongosh` as a user who can create the application user.
- Select the application database with `use your_database_name`.
- Create the user in that database.
  ```javascript
  db.createUser(
    {
      user: "your_username",
      pwd: "your_password",
      roles: [ { role: "readWrite", db: "your_database_name" } ]
    }
  )
  ```
- Type `quit()` to exit mongosh. Set `db` in `config.json` to the connection URL for that database.

Before upgrading a live database, take a backup and verify a restore on a separate instance. The [MongoDB tests](tools/mongo.test.cjs) run after `npm run ts` with `node --test tools/mongo.test.cjs`. Set `PONY_TEST_MONGO` to an isolated server URL with permission to create and drop a temporary database. Without that variable the test is skipped.

## Nickname and password

Set `"passwordAuth": true` in `config.json` to show the nickname and password form. You can use `"oauth": {}` for a server that only uses password accounts. Use HTTPS for a public server. If a reverse proxy terminates HTTPS, set `proxy` to trust that proxy so the app recognizes HTTPS. HTTP is accepted on loopback for local testing.

Login nicknames are unique within password accounts, ignore letter case, and use 3–24 Latin or Russian letters, digits, or underscores. Passwords must be 15–128 characters. Registration creates an account with a permanent MongoDB ID. Changing the display name in account settings leaves the login nickname and characters tied to that ID.

Registration requires the same password twice. The form keeps the fields on errors. Three failed password sign-ins across nicknames from one IP in a rolling 15-minute window block password sign-in for five minutes. CAPTCHA failures and service errors do not count. Registration and OAuth use their own checks. The existing request throttles also apply. MongoDB stores a keyed digest of the IP and timestamps in `passwordFailures`. Share the database and server secret across login instances. Allow creation of the TTL index. Expiry checks run at request time.

Each login process also throttles requests in memory. Login and registration share an IP limit of one request plus eight retries. Login allows one request plus twelve retries per normalized nickname across IPs. Subsequent requests must wait at least half a second, with increasing delays up to 15 minutes. Only accepted requests advance the delay. The counters expire after 15 minutes of inactivity. Each limiter tracks up to 65,536 keys and returns HTTP 429 with `Retry-After` for new keys at capacity.

Leave `proxy` disabled for direct connections. Behind a reverse proxy configure the trusted hop count only if every path has the same length and the edge overwrites forwarded headers. Verify the client IP from two different networks. A shared public IP means a shared lockout. See [Express proxy configuration](https://expressjs.com/guide/behind-proxies/).

### Password CAPTCHA

Leave `passwordCaptcha` set to `false` to disable it. With `passwordAuth` enabled, replace that value in the private server configuration and restart the login service.

```json
{
  "passwordCaptcha": {
    "provider": "turnstile",
    "siteKey": "<public site key>",
    "secret": "<server verification secret>"
  }
}
```

Choose [Turnstile](https://developers.cloudflare.com/turnstile/get-started/) (`turnstile`, managed mode), [hCaptcha](https://docs.hcaptcha.com/) (`hcaptcha`) or [Google reCAPTCHA v2 Checkbox](https://developers.google.com/recaptcha/docs/display) (`recaptcha`, Siteverify-compatible secret). Register the hostname from `host` and allow the provider's scripts and frames through any additional CSP. Both password forms require server verification. A timeout or rejected challenge requires a retry. OAuth is independent. Check accessibility, local consent rules, vendor data use and alternative access before enabling a provider.

### Browser storage

Players can reopen Cookie settings in the footer. Optional tab memory, configured legacy Analytics and client Rollbar reporting start disabled. The choice is local to each browser until cleared or changed. Server logs and server Rollbar are separate. Before publishing, adapt [the privacy notice](public/privacypolicy.html) for your operator, contact, actual services, legal bases, data retention, transfers and local requirements. Include any additional proxy or hosting cookies.

## Setting up OAuth keys

Keep provider credentials in the private `oauth` object in `config.json`. Register the exact callback URL for the public HTTPS `host`. For local tests, use the same loopback hostname for the game and the callback so the browser sends the session cookie. Check sign-in, denied consent and linking with a dedicated test account before enabling each provider for players. Start a new login after upgrading if a previous callback was still in flight.

The server matches an existing provider ID first. When linking another provider from the account page, complete the request in the same browser session within ten minutes. A new sign-in for that provider cancels the pending link.

### GitHub

Create a [GitHub OAuth app](https://github.com/settings/developers) with `https://<your domain>/auth/github/callback`. Sign-in uses [PKCE](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps) and requests [user:email](https://docs.github.com/en/rest/users/emails) to match only a verified primary address.

```json
"github": {
  "clientID": "<your_client_id>",
  "clientSecret": "<your_client_secret>"
}
```

### Twitter

Register a confidential web app in the [X Developer Console](https://developer.x.com/) with `https://<your domain>/auth/twitter/callback`. Use [OAuth 2.0 with PKCE](https://docs.x.com/fundamentals/authentication/oauth-2-0/user-access-token). Keep the `twitter` key and callback path so existing X user IDs continue to match.

```json
"twitter": {
  "clientID": "<your_client_id>",
  "clientSecret": "<your_client_secret>"
}
```

The server requests `tweet.read` and `users.read`. Set `includeEmail` to `true` only if the app can request `users.email` and needs the [confirmed email field](https://docs.x.com/x-api/users/get-my-user) for matching.

Existing apps with `consumerKey` and `consumerSecret` can still use OAuth 1.0a. [X schedules retirement for March 31, 2027](https://docs.x.com/fundamentals/authentication/overview). Replace both values with the OAuth 2.0 credentials before that date. A configured `clientID` selects OAuth 2.0.

### Google

Register a web client in the [Google Cloud console](https://console.cloud.google.com/apis/credentials) with `https://<your domain>/auth/google/callback`. The server requests [openid and email](https://developers.google.com/identity/openid-connect/openid-connect) and uses the Google subject ID and verified email.

```json
"google": {
  "clientID": "<your_client_id>",
  "clientSecret": "<your_client_secret>"
}
```

### Facebook

- Go to https://developers.facebook.com/apps/ add a new app.
- Add "Facebook Login" product to your app
- Enable "Web OAuth Login"
- Add `https://<your domain>/auth/facebook/callback` to Valid OAuth Redirect URIs
- Copy the app ID and secret from Settings → Basic and select a [supported Graph API version](https://developers.facebook.com/docs/graph-api/changelog/). Update older configurations that still specify `v3.1`.

```json
"facebook": {
  "clientID": "<your_app_id>",
  "clientSecret": "<your_app_secret>",
  "graphApiVersion": "v27.0"
}
```

### VKontakte

- Go to https://vk.com/apps?act=manage and create new app
- Set Authorized redirect URI to `https://<your domain>/auth/vkontakte/callback` or `http://localhost:8090/auth/vkontakte/callback` for localhost server.
- Add this to `oauth` field in your `config.json`

```json
"vkontakte": {
  "clientID": "<your_app_id>",
  "clientSecret": "<secure_key>"
}
```

### Discord

Register a [Discord application](https://discord.com/developers/applications) with `https://<your domain>/auth/discord/callback`. Sign-in requests [identify and email](https://docs.discord.com/developers/topics/oauth2). Only a [verified address](https://docs.discord.com/developers/resources/user) can match an account by email.

```json
"discord": {
  "clientID": "<your_client_id>",
  "clientSecret": "<your_client_secret>"
}
```

### Patreon

Use a [Patreon API v2 client](https://docs.patreon.com/#migrating-from-api-v1-to-api-v2). Register the exact redirect URI `https://<your domain>/auth/patreon/callback`. Set `oauth.patreon` in the private `config.json` to an object with `clientID` and `clientSecret` from that client. Replace v1 credentials before deployment.

The strategy requests `identity` and `identity[email]` for the [v2 identity endpoint](https://docs.patreon.com/#get-api-oauth2-v2-identity). It checks the session state on callback, looks up the existing Patreon ID and uses only confirmed email addresses for account matching. Test sign-in and account linking with a dedicated provider account before enabling the route for players.

### Other

If you want to add other sign-in methods you need to find appropriate [passport](http://www.passportjs.org/) package and add it in `src/ts/server/oauth.ts` and add correct entry in `config.json`.

## Configuration

Add `config.json` file in root directory with following content. You can use `config-template.json` as a starting point for your own config. (do not include comments in your `config.json` file)

```javascript
{
  "title": "Pony Town",
  "discordLink": "https://discordapp.com/invite/<invite_code>", // optional
  "telegramLink": "https://t.me/<channel>", // optional
  "contactDiscord": "your_contact_discord#0000", // optional
  "twitterLink": "https://twitter.com/<twitter_name>", // optional
  "contactEmail": "<your_contact_email>",
  "port": 8090,
  "adminPort": 8091,
  "host": "http://localhost:8090/",
  "local": "localhost:8090",
  "adminLocal": "localhost:8091",
  "proxy": false, // set to true or to the ip of your proxy server if hosting pony town behind a proxy like nginx
  "secret": "<some_random_string_here>", // use a long and random string here, it's crucial for your security that nobody else knows this value
  "token": "<some_other_random_string_here>", // use a long and random string here, it's crucial for your security that nobody else knows this value
  "db": "mongodb://<username>:<password>@localhost:27017/<database_name>", // use values you used when setting up database
  "analytics": { // optional google analytics
    "trackingID": "<tracking_id>"
  },
  "facebookAppId": "<facebook_id>", // optional facebook app link
  "assetsPath": "<path_to_graphics_assets>", // optional, for asset generation
  "assetPack": "assets-source/packs/orchard/pack.json", // optional build setting, omit for the existing assets
  "season": "spring", // optional, defaults to spring; season for all servers, seasons are "spring", "summer", "autumn" and "winter"
  "holiday": "none", // optional, defaults to none; holiday for all servers, holidays are "none", "halloween", "christmas", "stpatricks" and "easter"
  "oauth": {
		"google": {
			"clientID": "<CLIENT_ID_HERE>",
			"clientSecret": "<CLIENT_SECRET_HERE>"
		}
    // other oauth entries here
  },
  "servers": [
    {
      "id": "dev",
      "port": 8090,
      "path": "/s00/ws",
      "local": "localhost:8090",
      "name": "Dev server",
      "desc": "Development server",
      "season": "summer", // optional, defaults to summer, seasons are "spring", "summer", "autumn" and "winter"
      "holiday": "none", // optional, defaults to none, holidays are "none", "halloween", "christmas", "stpatricks" and "easter"
      "flag": "test", // optional flag ("test", "star" or space separated list of country flags)
      "flags": { // optional feature flags
        "test": true, // test server
        "editor": true, // optional moderator lighting and rendering preview
      },
      "alert": "18+", // optional 18+ alert (also blocks underage players)
    },
  ]
}
```

The [configuration template](config-template.json) includes Town, Expedition on port 8093 and Zombie Survival on port 8094. The [local manager](#manage-a-local-test-server) starts every configured entry. The default Docker Compose setup starts Town.

### Optional Expedition server

Leave `servers[].mode` unset or set it to `town` for the existing town. To offer [Expedition](src/ts/modes/expedition/README.md), keep the template’s `demo` entry. If it is missing, keep the town ID and add a server with a fresh ID (start with a letter or underscore, then use letters, digits, hyphens or underscores, excluding `login` and `admin`), `"mode": "expedition"`, its own socket path and port. Use the [local manager](#manage-a-local-test-server) to start both entries and restart after editing the configuration. Play lists both entries. An unknown mode stops startup.

Set the demo's `desc` to warn players before Play that progress resets when the map closes or the server restarts. The leafy tree west of spawn gives two wood per harvest. Change `woodPerHarvest` in the [reward rule](src/ts/modes/expedition/server/rules/index.ts). [Try a live edit](#try-an-expedition-rule) in development. For production, rebuild and restart.

The [small pine](src/ts/modes/expedition/server/gathering.ts) two tiles right and three down from spawn has two shared branches. Each gives one wood. After the last branch, the pine returns in eight seconds when the spot is clear. The box east of spawn deposits one wood and the sign below it withdraws one. Bags are private to each character. Reconnecting before a reset preserves counts.

Character positions use the server ID. An unavailable saved destination falls back to spawn. Expedition cannot open private town maps. To withdraw the demo, remove its entry and restart the managed servers. If a browser last selected Expedition and shows **select server to play**, choose town from the dropdown once. See the [local guides](docs/guide/index.md) for setup and SDK examples.

`telegramLink` is an optional Telegram channel URL. The About page hides the Telegram section when the field is omitted or empty. Restart the server after changing `config.json`.

### Optional Zombie Survival server

Keep town as the default. Use a separate server ID and `"mode": "survival"` for the cooperative [Zombie Survival demo](src/ts/modes/survival/README.md). Run `npm run build-sprites` once for the new artwork. Follow the [local configuration and Play steps](docs/guide/survival.md#start-a-local-server) to start both processes.

Select **Zombie Survival**, click **Play** and choose **Ready** in the lobby. The practice signs are optional. Defend Night Mart in Manehattan for [seven waves](docs/guide/survival.md#defend-night-mart). Each party gets its own district and larger parties face more zombies. Click or tap to aim. **Draw bat** or **Draw axe** works even with an empty firearm. Leaving forfeits your seat. Credits, equipment and barricades reset on return.

On the main Town map, admins and owners can preview the standard kit without player damage in **Settings → Admin · Armory**. See [adding a weapon to a mode](docs/guide/survival.md#add-a-weapon-to-a-mode) for the shared catalogue and the Survival extensions.

### NOTE!

You **MUST** provide **unique**, **random** values for the `secret` and `token` fields of your config. It is **extremely dangerous** to leave these as default, as these values serve as authentication tokens for internal APIs and session cookies.

To generate new values for these parameters, you can use the following command:

```bash
node -e "console.log(require('crypto').randomBytes(64).toString('base64'))"
```

## Running

<a id="manage-a-local-test-server"></a>

### Run the server

Install Node.js 24.15.0 or newer in the 24.x series, pull the Git LFS assets and run `npm ci`. From the repository root, use `server.cmd` on Windows and `./server.sh` on Linux to launch the production server. Use [the development launcher](#running-in-development-compiles-faster-and-has-extra-tools) for live reload.

```powershell
.\server.cmd start
.\server.cmd status
.\server.cmd logs
.\server.cmd stop
```

```bash
./server.sh start
./server.sh status
./server.sh logs
./server.sh stop
```

`start` reads the root `config.json`, builds missing sprites and bundles, then starts production login, admin and all visible entries in `servers`. Each game server needs its own port. A game on the top-level `port` shares its process with login. A distinct `adminPort` starts a standalone admin process. Set `adminLocal` to its internal address and open `/admin` on that port. Omit `adminPort` or set it to the login port to run admin in the login process.

Set `local` to the address login uses to reach each game server. Set `host` to the URL that players open. With a reverse proxy, forward the login and game routes to their configured ports. The HTTP listeners bind to loopback by default. Set `PONY_SERVER_BIND` to an interface address if the proxy runs on another host. `status` lists the managed processes and their ports after all listeners are ready. If a process exits, the manager stops the group. Startup and server output go to `logs/server-manager.log`.

Later starts reuse the build while its asset pack still matches. Use `stop`, `build`, then `start` to apply source changes. Use `restart` to reload runtime configuration for the whole group. To open the management menu in a terminal, run `.\server.cmd` on Windows or `./server.sh` on Linux. You can also pass `cli` explicitly. The menu shows the current status and offers controls for starting, restarting and stopping the server, viewing status and reading logs. Enter `0` to close it.

With Docker and Compose available, the manager can generate a missing root `config.json` and start a MongoDB container bound to `127.0.0.1:27018`. Open `http://localhost:8092/` for the generated configuration. When upgrading, the manager copies an old `.pony-dev/config.json` only if the root config is missing. If both files exist, edit the root config. Keep the config with the named MongoDB volume because it contains the database credentials. MongoDB stays running when the game stops. If the database port is already in use, set `PONY_DEV_MONGO_PORT` before the first container start.

In auto mode, an authenticated `db` URI with host `mongo:27017` selects Docker. A host-accessible URI uses an already running MongoDB instance. See [Setting up Database](#setting-up-database) for a local instance. `PONY_DEV_CONFIG` selects another config file in either mode. The game config must use a loopback HTTP origin whose port matches `port`, with proxying disabled.

| Command | Effect |
| --- | --- |
| `start --watch` or `restart -w` | Stream output from startup. Press Ctrl+C to detach and leave the server running. |
| `console`, `c` or `watch` | Show recent background output and follow new messages across restarts. The console is read-only. |
| `logs` | Print the last 60 lines within the most recent 64 KiB. Add `-w` to follow live. |
| `restart [--db=auto\|docker\|local]` | Restart all managed servers using the current database mode unless overridden. |
| `cli [--db=auto\|docker\|local]` | Open the management menu. If supplied, use this database mode for Start and Restart. |
| `build [--sprites]` | Build on the host. Add `--sprites` to regenerate existing spritesheets. Use `PONY_DEV_CONFIG` to select build settings. |
| `test` | Run the compiled test suite on the host. Run `build` first on a fresh checkout. |
| `db [--db=auto\|docker\|local]` | Ensure the selected MongoDB is reachable. |
| `help` | List commands and options. |

### Your first build

The Server has modified the Pony Town archive such that compiled game assets are no longer included. To compile the game assets for the first time, you must use the following command, which will generate the necessary spritesheets and corresponding data **and** run a full production build of the site:

```bash
npm run build-sprites
npm start
```

**If you want to build sprites __only__** (useful if you want to develop the project before deployment), you can use:

```bash
npx gulp sprites
```

The build detects PNG, JPEG and GIF assets by their contents and optimizes them before adding file hashes. Pass `--fast` to Gulp to skip optimization during development. The optional `gulp music` task requires FFmpeg on the system path.

The sprite task also generates `src/ts/generated/gameplay.ts` and `src/ts/generated/terrain.bin`. Run `npm run build-sprites` or `server.cmd build --sprites` when upgrading from a checkout without generated entity bounds or with a sprite module that still imports `Sprite` from `common/interfaces`. The current template uses [graphics interfaces](src/ts/graphics/interfaces.ts). Repeat this after changing sprite anchors or the [base](src/ts/client/entityViews.ts) or [mode](src/ts/modes/client.ts) views that supply default bounds. Keep `terrain.bin` with the matching build. The game server checks its size, format and checksum before accepting players.

If a catalog or view check fails during sprite generation, keep the previous compiled build with its `terrain.bin`. The generator may already have written TypeScript for the rejected inputs. Fix or revert the change and run `npm run build-sprites` again before compiling or publishing new output.

### Select an asset pack

Stop the servers. To try [Orchard](assets-source/packs/orchard/pack.json), add `"assetPack": "assets-source/packs/orchard/pack.json"` to the top level of the build configuration. Run `npm run build` from the repository root, restart and reload the browsers. The [local manager](#manage-a-local-test-server) also checks the pack on build and start. Use the same configuration for both. Changing a running container's settings alone cannot update its bundled files.

Every server sharing this client gets the orange tree and the longer button sound. Enable **Sound effects** and **UI and other sounds** in Settings to hear it. The [Expedition](#optional-expedition-server) leafy tree still gives two wood. The branch pine keeps its original artwork. To revert, remove `assetPack` and repeat the build and restart. With no selection, the generator uses `assetsPath` and the usual static files.

The [resolver](tools/asset-pack.cjs) accepts schema 1 manifests with a lowercase ID, version, explicit `legacy` base and credited overrides for `tree_3` and `sounds/click.wav`. This base uses the repository's `assets-source` and `assets` directories. Keep each pack in its own folder under `assets-source/packs/`. Use a repository-relative manifest path and pack-relative file paths with forward slashes. Use regular files and directories without symbolic links. If validation fails, fix the named file or remove the selection before rebuilding. Check `build/asset-pack.json` for the selection, checksums, credits and inherited files. Orchard includes original tree art and an unchanged copy of [rotate.wav](licenses/LICENSE_UI_SFX.txt). It still relies on the original shadow, characters, terrain and music. [Existing licenses](#licensing) apply.

### Production environment

After your initial build (see above), you can use the following commands to generate a fresh production build of the site.

```bash
npm run build
npm start
```

This reuses existing sprite sheets unless the pack selection, manifest or an override changed, or generated files are missing. After editing the underlying art or generator, run `npm run build-sprites` or use the [server manager](#manage-a-local-test-server) with `build --sprites`.

Run `npm run lint` after a full `npm ci`. [ESLint](eslint.config.mjs) checks the tracked TypeScript sources before or after generation, including the gamepad template. The [style baseline](eslint-suppressions.json) records existing counts per file and rule. Additional violations fail lint. After reducing a count, run `npm run lint -- --prune-suppressions` and review the changes. The Docker build omits the lint packages.

Pull requests run [lint, the application build and tests](.github/workflows/push.yml). To repeat the post-build checks locally, run `npm run check-architecture -- --compiled`, `node --test tools/pending-socket.test.cjs` and `npm run test-js`. If the checker reports a missing or stale compiled dependency, verify the import and rebuild. See [module ownership](AGENTS.md#code-ownership).

After the first build, run `npm test` to compile and test or `npm run test-ts` to run the TypeScript sources directly. Use `npm run test-ts-watch` for source edits. With a separate `npm run ts-watch` process, `npm run test-watch` watches the compiled files. Each change starts a fresh test process.

Run `npm run coverage` for the TypeScript HTML report in `coverage-remapped/index.html`. To refresh it as the compiler writes files, run `npx --no-install gulp test --coverage` alongside `npm run ts-watch`. The coverage task uses the normal build's source maps.

### Beta environment (with dev tools and in-development features)

```bash
npm run build-beta
node pony-town.js --login --admin --game --tools --beta
```

### Starting as multiple processes

```bash
node pony-town.js --login                    # login server
node pony-town.js --game main                # game server 1 ('main' has to match id from config.json)
node pony-town.js --game safe                # game server 2 ('safe' has to match id from config.json)
node pony-town.js --admin --standaloneadmin  # admin server
```

Use an HTTP proxy to route game and admin paths to their respective ports on the same origin. Route `/api1/account` to the login server. Opening the standalone admin port directly without a login route returns HTTP 404 for that request.

Keep the internal HTTP ports on a trusted private network and route only public paths through the proxy. Do not expose `/api-internal`, `/api-internal-admin` or `/api-internal-login` to the public. Peers use the same `token` in `config.json`. State polls time out after five seconds and resume on the next cycle. Other calls time out after 30 seconds. A timeout can occur after a write has reached the peer. Check its state before repeating the operation.

It is recommended to run processes with larger memory pool for large user bases (especially admin and game processes), example:

```bash
node --max_old_space_size=8192 pony-town.js --game main
```

### Recommended production server update procedure

1. Build everything
2. Issue a restart notice (from admin panel `<base_url>/admin/`)
3. Wait around 30s
4. Issue shutdown servers command (from admin panel `<base_url>/admin/`)
5. Wait for the user count to become 0
6. Restart the server

You do not need to shut down the server to build.

Use the same build for the site, login, game and admin processes. Each full build generates fresh identifiers, even when the package version stays the same. For an outdated tab, choose **Reload to update** on Play. This loads the current home page without clearing cookies. If a world shows **update required**, players can choose another world while the operator checks the running processes and the files served by the proxy. Restart separately launched worlds such as Expedition too. Play checks their status automatically. Restore the matching files and restart affected processes before asking players to reload. Existing saves need no conversion. [Session and version checks](plans/client-server.md#session-and-version-checks)

### Running in development (compiles faster and has extra tools)

Stop the production server group first. Run `.\dev.cmd` on Windows or `./dev.sh` on Linux to start live reload. Press Ctrl+C to stop the watchers. Add `--sprites` to regenerate sprite sheets at startup and watch `src/ts/tools/trigger.txt` for later edits. Add `--tests` to run the suite from TypeScript at startup and after source edits, including live rules. The game uses the configured port and webpack serves development bundles on loopback port 8091. Open the exact URL in `host` since webpack only accepts that application origin. Wait for the game server to start and webpack to finish compiling. The manager starts both compilers after generating the revision files and waits for TypeScript to emit the current build identifier. Webpack applies accepted module updates from port 8091 in place. Other browser TypeScript, Pug or component Sass changes reload the page after compilation. Gulp rebuilds the four global stylesheets together. Webpack reloads the page after the last one. Development pages load the startup CSS as a separate file. Production pages embed it. Separate Angular bindings in Pug with commas. When running the tools separately, wait for the Gulp generation step to finish before compiling the server. Compiling earlier can leave the server and page with different version identifiers.

#### Try an Expedition rule

Use a working [two-server configuration](#optional-expedition-server) in `config.json`, town first, with a local test database. Stop the production processes. Run `.\dev.cmd --db=local` on Windows or `./dev.sh --db=local` on Linux. After compilation, run the following from the game root in a second terminal. Substitute your Expedition server ID for `demo`. Leave `NODE_ENV` unset or set it to `development`.

```sh
node src/scripts/server/server.js --game demo --local
```

Give only the test developer [the `dev` role](#addingremoving-roles). Rejoin and select Expedition in Play. Change `woodPerHarvest` from 2 to 3 in [rules/index.ts](src/ts/modes/expedition/server/rules/index.ts). Watch the notification bell change from **Compiling** to **Success**, then gather at the leafy tree. Filter the browser console by `[scripts]` for source locations. The demo terminal also shows the result. Your private total should rise by three. Restore 2 and save again. Follow the [rule walkthrough](src/ts/modes/expedition/README.md#live-rules) to test the pine and recover from errors.

Only trusted rules and their local TypeScript helpers reload. Other server edits can restart the managed game. Restart a separately launched game yourself after those edits. Keep all processes on the same build when changing registration, the protocol or artwork. Stop the extra terminal with Ctrl+C when done.

### Adding/removing roles

On a local installation, the first successful password or OAuth registration in an empty accounts collection receives `owner`. This default requires a loopback `host` and no proxy. Keep the listener private during setup. Set `firstAccountOwner` to `false` before starting the login service to disable it. Public deployments use the CLI. Existing accounts and later sign-ins keep their roles, including explicit revocations.

The first registration sets a sparse unique marker on the new account so concurrent registrations cannot both win. Removing the last account makes the collection empty again. Back up the database before clearing accounts.

```bash
node cli.js --addrole <account_id> <role>   # roles: owner, admin, mod, dev
node cli.js --removerole <account_id> <role>
```

To setup owner role use following command

```bash
node cli.js --addrole <your_account_id> owner
```

With Compose, run the command inside the server container using `docker compose exec server node cli.js --addrole <account_id> owner`. Replace `--addrole` with `--removerole` to undo that grant. Check the account ID first. The CLI can print `done` even if the ID did not match. Reload the page, rejoin and verify access to `/admin/` and the in-game `/map` command.

| Permission | Effective access |
| --- | --- |
| `owner` | Owner commands plus admin and moderator privileges |
| `admin` | Admin site, admin commands and moderator privileges |
| `mod` | Moderator commands and actions. The optional rendering preview uses the `editor` flag. |
| `dev` | Receives rule diagnostics while playing the affected map in development. Owner and admin roles alone do not grant this access. |

### Map editor

Join the intended server through **Play**. As an `admin` or `owner`, open **Settings → Map editor** on any map. This works in development and production without `--tools`, `--beta`, `dev` or a feature flag. In **Access**, grant another player **Edit** on this instance. Choose **Bind** and **Publish** separately. Island building permissions remain independent. Follow the [draft and playtest walkthrough](docs/README.md#edit-a-map).

[Raise a terrace](docs/guide/editor.md#raise-a-terrace) or edit a registered group such as a dock, a sign or the Expedition chest. Test movement in the private draft. [Restore one object or the map](docs/guide/editor.md#restore-one-object-or-the-map) before publishing if you want to return to the mode defaults.

Use **Resize** to preview a change in eight-tile steps. **Publish** replaces the live layout for everyone on that instance. **Resize → Roll back last publication** restores the previous version. Keep `settings/map-editor` with your private server data. The Compose settings volume preserves it between starts. See [publication and recovery](docs/README.md#resize-and-publish).

### Bind Use to one object

Try a private sign on [two copies of a barrel](docs/README.md#bind-use-to-one-object). In **Inspect**, set **Event** to **Use**, select **Read sign** and enter a message. **Apply** updates the draft. Publish to let nearby players use that copy. Choose **Decorative** and publish again to remove the action. Both shipped modes offer Read sign. The [one-use coin](docs/README.md#try-the-one-use-coin) is a disposable test fixture.

### Redux Studio and Blueprint

For local authoring, start the login process with `--tools`, sign in on that origin and choose **Redux Studio** at `/tools/`. [Prepare a bench and reusable trader](docs/guide/studio.md). Projects and drafts stay in your browser or downloaded files. Import a trader through **Inspect → Load trader** on a map that offers the trade. The selected pack must match. Rebuild both applications to add a catalog object or operation in source.

**Inspect → Blueprint** opens [Logic](docs/guide/logic.md) on a decorative copy. Direct Use actions and earlier graphs open the [Use v1 canvas](docs/guide/blueprint.md). On [Expedition](#optional-expedition-server), try the locked chest in either editor. Set a local breakpoint, apply and publish, then race another player. Keys, claims, remaining stock and wood last for one map load. Published copy IDs and bindings survive restart. Back up `settings/map-editor` with the matching build before changing a registration or its version.

Follow [Two players and one reward](docs/guide/index.md#two-players-and-one-reward) to build a temporary mode, export artwork, race for stock, and compare a visual rule with the same direct action.

### Additional tools

The [local owner guide](plans/local-tools-guide.md) covers the Settings panel, Player preview, console calls, errors and recovery.

The [graphics guide](plans/graphics-guide.md) explains the optional Enhanced lighting setting, seasonal surfaces and how to inspect rendering costs. The bundled modes use the same server settings and map format.

For local testing only, set `servers[].flags.localDebug` to `true` on the intended server in `config.json` and restart it. The default is off. The server requires a loopback host, no proxy and an owner account. Keep the Compose loopback binding. Rebuild the client and server together for the appended `localDebug` socket method.

Admin panel is accessible at `<base_url>/admin/` (requires admin or owner role to access)
Tools are accessible at `<base_url>/tools/` (only available in dev mode or when started with --tools flag)

## Customization

- **First mode** · [Start a local game](docs/guide/setup.md) → [Create Meadow](docs/guide/mode.md) → [Share a token](docs/guide/network-sdk.md)
- **Interface** · [Show a counter](docs/guide/panel.md) → [Handle a button](docs/guide/button.md)
- **API** · [Find a symbol](docs/README.md#find-an-api) or [trace a request and its recipients](docs/README.md#network-messages)
- **Maintenance** · [Install or restore a mode](docs/guide/distribution.md) and [check framework support](plans/framework.md)

After the first game build, run `npm ci --prefix docs` once and `npm run docs:dev` from the game root to [preview the guides and API](docs/README.md#build-the-documentation).

- `package.json` - settings for title and description of the website
- `changelog.md` - your public updates
- `assets/images` - logos and team avatars
- `public/images` - additional logos
- `public` - privacy policy and terms of service
- `favicons` - icons
- `src/ts/common/constants.ts` - global settings
- `src/ts/server/maps/*` - maps configuration and setup
- [Server modes](src/ts/modes/server.ts) - static registration and configuration checks
- [Add a server-only mode](docs/guide/mode.md) - make a map with a spawn and a private sign reply
- [Expedition](src/ts/modes/expedition/README.md) - sample map, spawn and gathering rules
- [World startup](src/ts/server/start.ts) - terrain, initialization and the game loop
- `src/ts/components/services/audio.ts` - adding/removing sound tracks
- `src/ts/client/credits` - credits and contributors
- `src/style/partials/_variables.scss` - page style configuration

### Custom map introduction

- [Expedition](src/ts/modes/expedition/README.md) for a mode with its own map, rules, shared objects and seasonal views
- [Shared catalog](src/ts/common/entities.ts) for entity IDs, interactions and gameplay bounds
- [Entity views](src/ts/client/entityViews.ts) for sprites, lighting and animation
- [Town setup](src/ts/server/maps/town.ts) registers the sample map and its entrance under `DEVELOPMENT`.
- [Sample map](src/ts/server/maps/customMap.ts) shows tile loading, spawn placement, signs and pickups.

## Adding assets

1. Edit sprites (`assets-source` folder)
2. Compile sprites (`npm run dev-sprites`)
3. Add relevant code
4. (In some cases) compile sprites again
