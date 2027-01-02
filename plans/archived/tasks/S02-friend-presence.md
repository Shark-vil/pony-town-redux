# S02 · Show friends' map, presence and last known server

[Plan and status](../README.md#players-and-friends) · [A13](../audits/A13-social-references.md) · `msedge_WtLSkitOkW.png`, `msedge_THoCcQGxxw.png`

## Before implementation

[Friend rows](../../src/ts/components/shared/friends-box/friends-box.pug) display online or a relative time. [handleUpdateFriends](../../src/ts/client/handlers.ts) uses the client clock when it first receives an offline update. [FriendData and FriendStatusData](../../src/ts/common/interfaces.ts) lack a map label, server and last-seen timestamp. [toFriendOnline](../../src/ts/server/services/friends.ts) supplies a binary online flag.

## Acceptance checks

- Show the current map label and [status](S01-player-status.md) for a visible online friend. Update on travel and status changes. Use a generic label for private maps. Keep owner, instance and save identifiers private.
- Show the last visible server and relative last-seen time for an offline friend. Reopen the game later and verify the time against the original event. Fall back to Offline when history is unknown.
- Test with two clients, Show as offline, removal and reconnect. Suppress hidden activity at the server. Preserve search, sorting, pinned rows and account names.
