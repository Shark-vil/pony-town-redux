# A13 · Player, friend and party controls

[Plan and status](../README.md#browser-comparisons) · 2026-12-28 · Redux `dev` at `bd5a14b`

Reviewed the 25 local PNGs in `references/` by ascending modification time. Creation times reflect the copy. The captures show Pony Town and carry no visible release number. The local checkout lacked `pony.town.changelog`. Filenames below identify the evidence without publishing the images or player records.

The comparison follows the social interactions across the two browsers. It covers the supplied images and Redux source. Runtime checks belong to the linked cards. Use two ordinary clients, compare the existing controls side by side, check keyboard, mouse and touch, and inspect both clients after reconnecting. Use disposable accounts for save and privacy checks.

## Capture order

| Time | PNG | Observed action and local coverage |
| --- | --- | --- |
| 07:11:49 | `firefox_AFCGVsZdeU.png` | Selected player shows Away. [S01](../tasks/S01-player-status.md) covers manual status. |
| 07:11:57 | `msedge_HewVaXmCeJ.png` | Five statuses and two independent highlight switches. See S01. |
| 07:12:24 | `firefox_75ALDdr7jS.png` | [Player options](../../src/ts/components/shared/pony-box/pony-box.pug) already opens from the gear. [S03](../tasks/S03-hide-and-block.md) includes its label. |
| 07:12:32 | `firefox_nf0dklzTS6.png` | Whisper, friend request, invite and 24-hour hide exist. See S03, [Give item](../tasks/I02-give-item.md) and [Exchange items](../tasks/I03-exchange-items.md). Both item actions show disabled hints. |
| 07:12:54 | `firefox_Cs2w6HJ3rB.png` | Named whisper tab and composer target covered by [C02](../tasks/C02-whisper-tabs.md). |
| 07:13:00 | `msedge_NfzuAxL5xJ.png` | One unread whisper on the chat toggle and browser tab. [C01](../tasks/C01-unread-title.md) covers the missing title count. |
| 07:13:02 | `firefox_JaerqeFiEr.png` | Sender's private history matches C02. [M06](../tasks/M06-map-controls.md) documents the local visibility limits on minimap markers. |
| 07:13:38 | `firefox_xaDvvN10kY.png` | [FriendsService.add](../../src/ts/server/services/friends.ts) reports sending. The player card has a pending tag. |
| 07:13:43 | `msedge_g0baFqAvdq.png` | Friend request under a counted bell. See [S05](../tasks/S05-request-notifications.md). |
| 07:13:49 | `msedge_PuUCADYPfT.png` | Recipient sees a friend tag and an added-friend message. S05 covers the message. |
| 07:13:50 | `firefox_ifUl7eNft2.png` | Sender sees acceptance and the friend tag. Both paths exist in FriendsService and PonyBox. |
| 07:13:51 | `firefox_SmSCSGVTSc.png` | Same acceptance still visible on the sender. |
| 07:14:02 | `msedge_WtLSkitOkW.png` | [FriendsBox](../../src/ts/components/shared/friends-box/friends-box.pug) has search, count, portraits and names. [S02](../tasks/S02-friend-presence.md) covers map, server and last seen. Keep the fork's friend limit. |
| 07:14:15 | `msedge_THoCcQGxxw.png` | [View profile](../../src/ts/components/app/app.ts), whisper, note, pin, remove and invite have handlers. See S03 for Block. |
| 07:14:55 | `msedge_efkKoG4SXX.png` | Inline note entry exists in [FriendsBox](../../src/ts/components/shared/friends-box/friends-box.ts). |
| 07:15:00 | `msedge_uhG4n6ZvfG.png` | Save and cancel already exist. |
| 07:15:14 | `msedge_D5t2r5HN9y.png` | Saved note icon exists in the friend row. |
| 07:15:18 | `msedge_vCJL5NNJGJ.png` | Row tooltip already reads the saved note. |
| 07:15:59 | `msedge_g3F1F0N3DI.png` | Menu header also shows the note icon. See [S04](../tasks/S04-friend-menu.md). |
| 07:16:09 | `msedge_ykZcvBI7zp.png` | Direct invite from Friends and pending portrait exist. [P04](../tasks/P04-party-name.md) covers named feedback. |
| 07:16:13 | `firefox_pMwbPiKsaZ.png` | Named invite in the bell. See P04 and S05. |
| 07:16:29 | `firefox_SBl9IQFLSZ.png` | [Party list](../../src/ts/components/shared/party-list/party-list.pug) already shows members and options. |
| 07:16:35 | `firefox_gQu190oai8.png` | [PartyBox](../../src/ts/components/shared/party-box/party-box.pug) has a crown and leader title. Check its hover target in [P06](../tasks/P06-party-transfer.md). |
| 07:16:45 | `msedge_TEbB7WmHpV.png` | Friend menu shows note, friend and party badges together. See S04. |
| 07:25:32 | `msedge_FdhzrQUW9T.png` | Offline member with friend and party tags, player options and a key menu. [P05](../tasks/P05-party-permissions.md) covers all ten permissions and both bulk actions. The user specified the third button for online members and the save boundary in P06. |
