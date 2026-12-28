# Dev Changelog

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
