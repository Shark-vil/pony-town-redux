# Social features and party ownership

[Plan](../README.md#players-and-friends) · [Reference review](A13-social-references.md) · 2026-12-28

This report covers the eight cards from the 25 screenshots in A13 and the additional online ownership action. Each stage included an independent review of the source and local browser captures before commit. The implementer ran the game and the tests. The reviewers checked the results and requested fixes.

## Changes by stage

| Stage | Cards | Result |
| --- | --- | --- |
| Party and friend controls · `80b7ca7` | [S04](../tasks/S04-friend-menu.md), [P04](../tasks/P04-party-name.md), [P05](../tasks/P05-party-permissions.md), [P06](../tasks/P06-party-transfer.md) | Friend notes and party badges, named invitations, ten permissions, bulk changes, party announcements and invite codes. The crown transfers leadership to another connected member. |
| Notifications and hiding · `ce173e4` | [S03](../tasks/S03-hide-and-block.md), [S05](../tasks/S05-request-notifications.md) | A bell lists pending prompts. Dismiss and ignore are separate actions. Both players get a friendship confirmation. Hide for 15 minutes, hide for 24 hours and Block have separate choices. |
| Status and friend visibility | [S01](../tasks/S01-player-status.md), [S02](../tasks/S02-friend-presence.md) | Five statuses, per-viewer CHAT and RP labels, a status icon on the player card, generic map labels and the last visible server and time. Automatic AFK temporarily overrides the chosen status. |

## Ownership and privacy

- Only the leader sees the third action for another accepted member who is online. The key controls delegated rights. Giving every permission does not promote the member. The existing Promote action and crown both use [the same server checks](../../src/ts/server/services/party.ts).
- Leadership changes who controls the current shared island and house. The instance belongs to the party. Each [slot operation](../../src/ts/server/mapSlots.ts) uses the acting account. Neither player receives the other's saved layouts, slot names or revisions.
- The screenshots did not define the effect of Block. The confirmation explains that permanent hiding of a friend removes the friendship. A shared party prevents blocking until the players separate. Unblocking in Account settings allows a new request.
- Show as offline suppresses status, location and highlights. A friend sees the last public server and time. Unknown history displays Offline. The setting does not remove a character physically present in the world or change party membership.

## Verification

- In isolated Chrome sessions, checked the original Promote action, party naming, grants and revocation, leadership changes, offline controls, a third client joining by code and a party announcement. Checked the ordinary friend limit, simultaneous friend and party requests, one-at-a-time dismissal and acceptance, and block cancellation. Pinned and filtered a friend, confirmed a block, checked removal on both clients and unblocked the player from Account settings.
- Compared all five statuses from another client, toggled the two highlights independently, checked the profile and Friends, hid presence, changed status while hidden and restored visibility. Reopened the observer's game while the friend was offline. The displayed age advanced from one to eight seconds. After the friend returned and switched characters, the other client showed the new name with the same roleplay status. Tested 1000 × 640 and 390 × 320 with mouse, keyboard and emulated touch.
- Started two disposable characters at the pier, formed a party and boarded separately. The waiting friend saw Island. Locked the island and changed the map time without saving. After the handoff both browsers retained the same time, and only the new leader could change it. Transferred back and reconnected the member. The time was still present and the returning member had guest controls.
- [Party](../../src/ts/tests/server/services/party.spec.ts) and [map slot](../../src/ts/tests/server/mapSlots.spec.ts) tests cover leadership, reconnects, authorization, personal saves and the shared instance. The transfer test seeds both accounts with separate house and island slots and legacy data, changes an unsaved tile and checks the lock, instance identity and both records after promotion.
- [Hiding](../../src/ts/tests/server/services/hiding.spec.ts), [notifications](../../src/ts/tests/server/services/notification.spec.ts) and [friendship](../../src/ts/tests/server/services/friends.spec.ts) tests cover timers, stale responses, concurrent acceptance and presence privacy. The [client regression](../../src/ts/tests/client/clientActions.spec.ts) checks that going offline closes a remote profile and that reconnecting cannot reassign chat entries with ID zero.
- Review fixes included stale invitations, notification IDs, scrollable menus, the map manager button, visibility after rejoining with an unchanged friend list and invalid or reset status preferences.

## Checks on the dev branch

The final stage was tested on top of `ce173e4` with Node.js, a local MongoDB instance and the Test server on localhost. Ran `npm run build`, `node node_modules/typescript/bin/tsc --noEmit`, `npm test` and `git diff --check`. All passed. The suite reported 3,121 passing and 25 pending. BrowserMCP showed the new Help text and public Changelog entries. The browser logged failed status polls while the local server was stopped between builds.

## Remaining scope

Touch checks used Chrome emulation. No physical phones, live deployment or production accounts were used. Automated tests covered AFK transitions and timer boundaries. The browser run did not wait 24 hours. The guest used the personal map switch after reconnecting. The [slot tests](../../src/ts/tests/server/mapSlots.spec.ts) cover the private layout separately.

[Party routing audit A03](A03-party-routing.md) remains open for the full two-party matrix across islands and houses. [P02](../tasks/P02-party-codes.md) has code creation, replacement, expiry, revocation and entry. Its solo-party checks depend on [P01](../tasks/P01-solo-party.md). [Shared links](../tasks/P03-party-links.md) remain separate.
