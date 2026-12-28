# Changelog

## Season 1 — Path 5 | Exp. Stable

### Friends and parties
- Choose your status beside the bell. Turn on CHAT or RP labels to find players looking for chat or roleplay.
- Friends now shows a visible friend’s map and status, or their last visible server and time offline.
- Open the bell to review pending requests. Both players see a confirmation when they become friends.
- Hide someone for 15 minutes or 24 hours, or choose Block from Player options or Friends. Blocking a friend removes the friendship after confirmation.
- Open a friend's menu to see your note and current party membership. Use the menu to invite or remove members.
- Rename a party, create an invite code or call members together from Party options. Enter codes under Friends → Settings or with /joinparty.
- Select a member and use the key to share party and map permissions. Use the crown to transfer the live party and island to an online member. Your saves stay with you.

### Accounts and privacy

- Confirm your password when creating an account. Sign-in and registration errors keep your entries in the form.
- Servers can require a security check for password sign-in and registration. Three failed password sign-ins from one IP within 15 minutes pause password sign-in for five minutes.
- Use Cookie settings in the footer to review and change optional browser storage and reporting.
- The Terms of Service and Privacy Policy follow your interface theme.

### Graphics
- Choose Enhanced lighting (experimental) in Settings → Graphics for moving shadows, sunlight and soft moonlight through windows on Medium or High. Classic remains the default.
- Light from a carried lantern or crystal reaches twice as far. Cave lanterns also light more of the tracks in Enhanced.
- Daylight changes gradually in both modes. Island water looks frozen in winter and thaws again without changing where you can swim.

### Fixes
- Moderator teleports between players now switch maps when needed. A moderator can summon a visitor to an island or house they manage.
- If your page is out of date, choose Reload to update. If the connection drops while you join, you can try Play again.
- Cancelling a join or waiting until it times out now closes the connection even when the server has not replied.
- Z and Y undo and redo building edits again after you close Friends, Settings, Notifications or the status menu.
- A friend's message appears once in Personal chat.
- Escape closes an open Settings menu first, then cancels unsaved changes, including the lighting preview.
- Searching for Cushion now includes pillows and blankets. A vertical cushion keeps its original stitching and fabric.
- Preview furniture from each angle before placing it. Turn writing desks, garden benches, book cabinets and nightstands. Updated side and back views of beds, chairs, sofas and dressers.
- Drag with a finger to build a wall or paint the floor. Put the tool away to walk, or choose Paint area to use two taps.
- Tall walls fade where they cover your pony. Floor tools work over interactive scenery and show the tile before placement.
- Chat opens at a compact height by default. You can still drag its edge to resize it.
- Wall options show whether Auto uses Short or Tall for the current map. Catalog previews follow that height.
- Protected the public test house and island from player building edits.
- Fixed multiple issues from Path 4
- Fixed a critical issue with changelog display

### Features
- The chat menu lists whisper conversations and opens Chat settings. Unread whispers add a count to the browser tab title.
- The whisper composer keeps long recipient names clear of the message field. Moderator teleport commands suggest online account names.
- Type / in chat to see commands available to you and hints for their arguments. Use the arrow keys and Tab or tap a suggestion to fill it in.
- When the suggestion list is closed, use the arrow keys to recall sent messages and commands or return to your draft.
- Whisper conversations have their own history and unread indicators. The selected conversation has a named, closable tab.
- Use the magnifying glass beside the chat log to open the filter.
- Choose Auto, Light or Dark from the icons in the main menu or under Display in the in-game gear menu. Auto follows your system appearance, and the choice is saved in this browser.
- Turn on Sound effects in Settings → Game to hear soft feedback for building, button presses and hovering over building controls.
- Switch to a shorter building catalog with one row of icon previews. The full catalog opens by default.
- Press R to turn the selected object before placing it. The catalog and placement preview show the new orientation.
- Added small, large, armless and corner sofas, pillows, a pillow seat and blankets. Choose the angle and fabric from each card.
- Added saplings, fruit, sweets, toolboxes, water rocks, crystals, gift piles and winter decorations to the building menu.
- Drag a wall section and undo it with one key. Hold Ctrl to remove walls, Shift to sample a material and Space to change its color. Wall height and color share a picker.
- Rotate a dresser, lockbox or tool, choose Fall for large plants and customize a cushioned seat.
- Turn on Use own map in building settings to visit your house or island while staying in a party. Turn it off to return to the group.
- Search the building catalog, switch to compact mode and open an item's options to choose its color, direction or season. Choose from 12 floors and 23 wall and fence styles.
- Build or replace a wall edge with the saw. Use Remove walls to erase edges without placing new ones.
- Set a season, time of day and wall height for a private map. Clear placed objects and interior walls or reset the starting layout.
- New houses open the owner's saved layout. In a party, the leader's save opens even when a guest enters first.
- Added wooden and stone fences, three lanterns and three crate and lockbox variants. Rotate fence beams and choose a season for plants and fences.
- Added Manage maps to building settings. Open the folder beside the hammer to save, load, rename, clone or delete maps. Each account starts with three slots per map type. Supporters can use up to 21.
- Added live object and wall counts to the building panel on private houses and islands.
- Added the ability to change chat type by holding the chat tag or clicking it (LMB)
- Added typing indicator
- Added support for up to three chat bubbles
- Added VK button
- Added UI toggle in the game world (F6 key)

### Improvements
- Replaced advertisement button images with SVG icons
- Completely redesigned and updated the character list

### Removed
- Removed Discord Pony button

---

*More updates coming soon...*

---

## Season 1 — Patch 4 | Unstable

⚠ **IMPORTANT:** This update has not been tested at all due to a fatal server startup error. The build may be unstable or not function correctly.

- Added the **Imported Character** window
- Added the **Character Deletion** window
- Added the **Changelog** popup window

- Changelog improvements:
  - Opens when hovering over the "Changelog" label
  - Automatically opens after a server update
  - Automatically opens after a server restart (test builds)

- Account system changes:
  - Split `/account` into:
    - `/accountdate`
    - `/accountid`
    - `/playtime`
  - Added `/age` (displays date of birth)

- Added `/collections` (`/col`) — shows toys, gifts, eggs, clovers, candies

- Added `/achievements` (`/achs`)
  - Displays contextual player messages based on:
    - account age
    - playtime

- Updated command system:
  - Commands are now organized into categories (`/help` or `/?`)

- Fixed issues:
  - Fixed `scale` in character editor
  - Fixed `background` issues in editor


---

## Season 1 — Patch 3 | Stable

- Updated project name to **"The 🍏 Server"** across components
- Added character scale customization
- Added emoji button to character name input

- Updated `/toys` command:
  - Shows collected toys or a message if none are collected

- Added `/collect` (admin):
  - Modify gifts, candies, toys

- Added milestone tracking for collected gifts

- Added utility functions:
  - `formatISODate` (YYYY-MM-DD)
  - `alignColumns` (text alignment)


---

## Season 1 — Patch 2 | Stable

- Updated account info:
  - Added creation date
  - Added total playtime

- Updated stats UI:
  - Moved to top center
  - Added pony coordinates display

- Fixed various bugs


---

## Season 1 — Patch 1 | Stable

- Initial server release
- Updated server logo
- Added account info page
- Updated loading screen
