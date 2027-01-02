# Dev Changelog

## Season 3 — Patch 1 | Experimental

- GitHub Actions publishes SemVer pre-releases from master and manually requested dev snapshots as source ZIPs. GitHub Packages receives stable builds.

- Added the standard pistol, rifle and bat catalogue. Town admins can preview the kit on the main map. Survival adds an axe and a piercing rifle and uses directional attacks against a server-owned NPC list.
- Rebuild sprites, client and server together for Night Mart. Survival uses kit v5, wave v3, fire and shot v3, equipment v3, aim v1, strike v2 and built v1. The original targeted SDK and Blueprint shooting contracts remain available.
- Town and Survival use `shareWeapons` to send unicorn aim angles with visible equipment. Only a confirmed attack controls the muzzle and tracer during a shot.
- Set `showBodies` in the combat definitions and call `Combat.update()` each tick to show fallen ponies. The server clears the pose on revival or travel and removes defeated NPCs after four seconds.
- Four concealed approaches lead to the shop. Player-only colliders contain defenders while NPCs and projectiles can cross the perimeter. The editor's invisible wall blocks movement and shots. Ground art draws before shadows, marks and characters.
- Tune the seven waves in the Survival rules. The controller derives the live limit, spawn interval and timeout from party size.

- Added Blueprint schema 2 and a shared `Behavior` runtime for TypeScript modes and graphs, exported from `server/sdk`. The Logic canvas includes typed wires, variable and list editors, local Preview and breakpoints. Records as a variable type and lists of UI controls remain open.
- Open direct Use, Use v1 and Logic from Blueprint. A registered action runs with one live Use attempt in the SDK or a graph. Personal panels use version 2 of `uiPanel` and `uiEvent`. Rebuild the game client and server together.
- Added registered scenery groups for docks, signs, interactions and other map objects. Bind protects changes to their actions. Duplicate creates a separate copy. Restore map defaults keeps grants and saved variables.
- Added private text notices, temporary signs and timed returns to the SDK and Logic. Show panel v3 and Hide panel v2 check names before publication. Renaming a legacy panel upgrades that node.
- Map records still read versions 1 and 2. Logic requires version 3, raised areas version 4 and scenery overrides version 5. The record covers the current and previous layouts. Persistent Logic variables stay in a separate state file. Back up both files before changing builds.
- Login and admin start checking server status when their HTTP listener opens. This shortens the offline warning after a combined restart.
- The local manager starts all visible game servers in the selected configuration. Use `status` to see their ports. Both launchers open the menu by default in a terminal. The menu reads whole lines so it works after Codex leaves Win32 key reporting enabled.
- Replicated base-map wooden deck footprints with map metadata and resolved material at grounded audio contacts without changing terrain or water depth.
- Synchronized hoofsteps, splashes and landings with the existing pony animations. Added distance attenuation, stereo panning and shared indoor reverb through Howler's Web Audio context. Idle resume preserves the first contact when audio resumes within one frame.
- Added 254 Ogg hoofstep samples through Git LFS and documented their sources in `licenses/LICENSE_HOOFSTEPS.txt`. Added browser preferences for the player sound audience, volume and UI feedback.
- Added GitLab mirroring, adopted MIT for the project code and included the separate asset notices in Docker images and source releases. The synthesized UI sounds and 16 Linden furniture and decor sprites use CC BY 4.0.

## Season 2 — Patch 2 | Experimental

- Migrated the three browser apps to Angular 22, TypeScript 6 and webpack 5. Updated styles to Bootstrap 5 and Sass 2 with shared PostCSS, and switched browser caching to Workbox 7.
- Migrated HTTP routes and sessions to Express 5 and persistence to Mongoose 9, MongoDB driver 7 and connect-mongo 6. Replaced the request HTTP client, upgraded OAuth providers and moved Patreon to OAuth 2 v2.
- Updated asset tooling, development builds and runtime dependencies while preserving socket framing. Adopted Mocha 12, c8 coverage and ESLint, and addressed dependency advisories.
- Fixed startup in WebKit, chat initialization and sizing, late disconnects after rejoining, and first log writes on Windows. Fixed admin character and notification controls and restored building shortcuts when the canvas regains focus.

## Season 2 — Patch 1 | Experimental

### Build, hosting and release

- Updated the build and server startup for Node.js 24. Expanded Git LFS coverage for binary assets and updated dependency installation and CI.
- Added Docker Compose with external runtime configuration and persistent MongoDB data. Added Windows and Linux test-server managers with development watchers, Docker or local MongoDB, and live console output.
- Build and smoke-test the server image for GitHub Container Registry. The master release workflow uses the package version for the release, tag, image and source ZIP. About and the server use the same package version.
- Updated generated asset and service-worker versions for local game loading. Grouped player and developer release notes under About and kept developer notes behind the server role check.
- Removed local logs and a temporary script from tracking, enforced LF and recursive lint checks, removed the upstream changelog from the README, and documented setup, contributor standards, project plans and verification.

### Accounts, tools and persistence

- Added optional nickname/password registration and login, inline form responses, password confirmation and configurable Turnstile, hCaptcha or reCAPTCHA v2 Checkbox checks. Login processes share the MongoDB failure window with TTL cleanup.
- Added browser consent controls for tab memory, legacy Analytics and client Rollbar reporting. Documented deployment configuration and checks.
- Added first-registration ownership on local servers, inherited admin commands, local owner navigation, a server-enforced player view and a session-scoped console API.
- Read older pony fields and early v6 and overflowed v7 records, guard against flag-count overflow, and preserve unreadable saves. Added editor and restart checks for legacy and current records.
- Recorded a repeatable multiplayer workload and its baseline. Documented a future PostgreSQL migration task.

### Private maps and world

- Isolate private house and island instances, personal and party roles, reversible edits, named save slots and default restores. Recheck travel and write permissions on the server, including after invitations, reconnects and live leadership transfers.
- Store map settings, wall finishes, furniture variants and island scenery edits with compatible readers. Keep existing tile and entity IDs, append new types, and check limits, slot revisions, colliders and protected areas before edits.
- Verify placeable types, both wall directions, floor materials, interactive sources, shared edits, undo and save/reload across multiple clients. Documented catalog coverage and remaining differences.
- Share seasonal surfaces and the clock between graphics modes, keep winter ice visual and preserve seasonal terrain when restoring temporary edits. Cache wall visibility and reuse the light buffer and sprite batches in Enhanced lighting.

### Social, networking and verification

- Add role-filtered command names and teleport suggestions over appended socket IDs. Preserve whisper payload compatibility and recipient routing. Bound message histories and group unread counts by conversation.
- Store validated player status and highlight preferences. Apply presence privacy during refreshes, travel and character changes. Revalidate social confirmations and party actions, keep invite codes short-lived and apply map grants on the server.
- Separate browser and server code through shared rules, socket contracts and codecs. Move rendering, editor previews, browser input and drawing state to the client. Generate compact terrain, placement and character metadata for server startup without the browser sprite sheet.
- Keep admin filtering and live subscriptions on the server and UI labels and colors in the browser. Produce each game client's visible updates before encoding. Check shared imports, platform globals and compiled dependencies in CI.
- Check build compatibility before Play, token issuance and game or admin handshakes. Bound reconnects, close pending sockets before validation and drop stale region subscriptions after teleports.
- Refresh socket, character, movement, rendering and account fixtures. Scope Sinon cleanup per suite and cover gift counters, command guards, head-turn prediction, version rejection and packet compatibility. Verify startup in combined and split processes and record the workload comparison.

## Season 1 — Path 5 | Exp. Stable

### Architecture
- Appended a rate-limited teleport suggestion request after the existing game socket IDs. It uses the same moderator permission as the teleport command.
- Appended the chatCommands callback after the existing socket IDs. Rebuild the game client and server together. The server sends permitted names on map entry and role or player view changes. The client filters suggestions locally and clears them on disconnect.
- Recheck region subscriptions after a long teleport so a stationary client stops receiving movement and tile updates from the old region after the transfer.
- Patch ag-sockets 4.7.0 during installation so game and admin clients close pending WebSockets before version validation. CI checks cancellation and reconnects against a loopback peer.
- Verified game startup without browser modules in combined and separate processes. Recorded clean Windows and Linux builds and compared multiplayer workloads before and after the split. The site and server still use one build.
- Keep winter tile caches, draw depth, trigger entry state and decoded character previews in the browser. The server keeps its internal OAuth profile. Added regressions for terrain updates, door entry and character saves.
- Keep moderation, duplicate detection and live account subscriptions on the server. Move admin labels, chat colors and changelog grouping to the browser. Shared account and release responses keep their existing fields.
- Check browser and Node globals and resolve compiled imports from disk in CI. Removed the temporary dependency exceptions. Push checks also run the compiled Mocha suite.
- Keep animation, graphics types, drag events and seasonal light colors in the browser. The server owns queue limits and cleanup timers. Both sides still share the same clock and game rules.
- Check the build before saving for Play, issuing a token or starting game and admin handlers. Stop failed socket handshakes after ten seconds. Gulp, Workbox and TypeScript now use the same generated version keys.
- Register game and admin requests from shared contracts. Filter each recipient’s updates on the server before writing the same binary packets with the shared codec.
- Generate default entity bounds during the sprite build. Keep IDs, placement and collision in the shared catalog. The server can start without the browser renderer or sprite definitions.
- Generate `terrain.bin` and character color counts with `npm run build-sprites`. Check the terrain data before opening the game server. Character save bytes and terrain height values remain unchanged.
- Register game and admin callbacks from shared contracts. Replay pre-refactor packets and check method order, binary fields and rate limits.
- Use the same terrain indices, height queries and colliders for movement on both sides. Keep map drawing, chat bubbles and pony animation in the browser.
- Check TypeScript imports and emitted JavaScript in CI. The tools map route and editor now use the same shared response type.
- Share name and chat filters, emoji aliases, tag permissions and character capabilities in `common/`. Keep HTML, CSS transforms and Angular HTTP errors in the browser.

### Friends and parties
- Store validated status and highlight settings per account. Use bits 4–6 of the player state byte for presence and let automatic AFK override it.
- Send generic map labels and server timestamps to friends. Suppress hidden presence during list refreshes, travel and character changes.
- Recheck hide and friend requests on confirmation. Use per-connection notification IDs to prevent a repeated response from accepting the next prompt.
- Added party details and management socket methods after existing IDs. The server checks delegated actions, map commands, building locks and named slots. Invite codes expire in one hour.
- Restored the ordinary friend limit in the search field. Friend actions follow roster changes and party grants survive reconnects within a membership.

### Accounts and privacy

- Configure Turnstile, hCaptcha or reCAPTCHA v2 Checkbox with passwordCaptcha. Registration requires confirmation. Password requests accepting application/json receive inline error details or a redirect target.
- Login processes share a MongoDB passwordFailures collection with TTL cleanup. Review proxy trust before enabling public access.
- Browser tab memory, legacy Analytics and client Rollbar reporting follow local consent choices. Adapt the general privacy notice for each deployment.

### Graphics
- Share the server clock and seasonal surfaces between graphics modes. Keep island ice visual and restore temporary main map edits to the current season.
- Reuse the light buffer and sprite batches for optional directional lighting. Cache wall visibility separately from moving lights and shadows.
- Double the radius and culling bounds of carried lights. Keep the light on the carrier’s side of partitions and use full-sized lamp fields in caves.
- Project sunlight and moonlight through supported windows. Align lantern light with each wick and clip its glow to the visible wall face and room.
- Include grouped release notes in the build and show the public entries in the Changelog dialog. Keep developer entries behind the server role check.

### Building
- Allow building letter shortcuts when a closed menu button retains focus. Keep shortcuts out of open menus and let Enter and Space activate the Friends and Settings buttons.
- Play original synthesized effects for confirmed object placements, rotations and undo on the editing client. Store the sound effects toggle in browser settings separately from music volume.
- Appended the sofa and pillow families after the existing registrations. The direction picker and map reader use the same limits, including six poses for large pillows.
- Separate area painting and equipment changes from the general action limits. Keep mouse release handling active over panels. Use world coordinates for floor patterns and taper wall opacity across adjacent segments.
- Reused existing scenery in the catalog. Display food, gifts and tools have separate entity IDs so they cannot grant rewards or equip a tool. Added a save and reload check for every placeable type.
- Shared direction limits between the furniture picker and placement checks. Rotated furniture uses the same footprint on both clients and the server.
- Validate each edge of a saw stroke before applying it. Kept the old single-edge action and added a separate rate limit for strokes. Sent protected tiles to builders for previews.
- Kept personal and party maps separate when a pending invite creates a party. Rechecked group membership on arrival and moved blocked arrivals to a nearby free tile or the spawn area.
- Added season overrides to storage items and a Fall palette for large plants. Added rotations for tools, dressers and storage boxes. Appended the cushioned seat after the existing entity registrations.
- Stored furniture colors and directions in entity options. Checked placement against the full collider and rejected invalid material, furniture and name data before replacing a layout.
- Applied supporter slot limits on the server and preserved saved layouts outside the current allowance.
- Kept the original wall masks and stored non-default finishes by edge. Retained tile IDs 0 through 12 and reserved 100 and 101 for the saw. Added local pixel patterns and color ramps for building materials.
- Shared per-map lighting, season and automatic wall height through map state. Preserved old map records and kept private reset templates separate from public maps.
- Restored the default house save during instance creation. Invalid data leaves the starting furniture and stored record intact.
- Extended the object picker and action bar with fence rotation and season controls. The server checks replacements in place and stores fixed seasons in entity options.
- Added a mapSlot socket method and separate versioned houseSlots and islandSlots on accounts. Existing command saves keep their original fields.
- Sent map-wide building usage through map state. The server sends each change once per subscribed client.
- Restricted building flags and editable furniture to private instances. Public test maps reject building history and terrain changes.

### Tools
- Manage a host test server and its development watchers through `server.cmd` on Windows or `server.sh` on Linux. The manager supports Docker-backed or externally managed MongoDB and runs tests on demand.
- Fully redesigned the Tools homepage
- Added a new icon preview tab in tools/ui (some icons may be missing)


#### Updated Icons
- Discord
- Patreon
- VK

#### Icons added
- CircleUser
- HandWave
- Megaphone
- Note
- Pencil
- Redo
- Slash
- Thumbtack
- Undo
- UserCheck
- UserMinus
- UsersSlash


## Season 1 — Patch 4 | Experimental

### Commands & Permissions

- Updated `/time` (moderators):
  - Can freeze time at specific value  
    Example: `/time 12:54 stop`

- Updated `/tp`:
  - Teleport to players
  - Teleport players to yourself
  - Added system messages

- Added moderator commands:
  - `/speed` (movement speed, currently not working)
  - `/locations` (list all locations)
  - `/players` (list players on map)
  - `/maps` (list all maps)

- Updated `/map` output

---

### Admin Tools

- Updated `/time`:
  - Infinite day/night support

- Updated `/collect`:
  - Can clear granted items

- Added:
  - `/setplaytime` (custom playtime)
  - `/setcreated` (custom account creation date)
    - format: `<YYYY-MM-DD | reset>`

---

### UI / Help System

- Updated **Help page**:
  - Commands grouped by categories
  - Categories depend on role:
    - Player
    - Mod
    - Admin
    - Dev
    - Owner

---

## Season 1 — Patch 3 | Internal

- Implemented **Build Box** component
- Updated icon to `faHammer`

- Added tests:
  - `/collect`
  - gift milestones
  - seasonal leaderboard messages

- Improved dev workflow:
  - Updated `start server.bat`
  - Updated `start server sprites.bat`


---

## Season 1 — Patch 2 | Internal

- Added Build Box component (early version)
- Updated Credits (team)
- Added test visuals
- Updated `README`
