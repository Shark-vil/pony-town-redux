# A07 · Browser comparison with Pony Town

This report describes the baseline. Follow-up changes cover [map controls](../tasks/M06-map-controls.md), [editor access](../tasks/E01-editor-key.md) and [toy search](../tasks/T01-toy-search.md). See those cards for verification and limits.

On 2026-12-27, Browser MCP inspected two signed-in Chrome tabs. The reference was [Pony Town](https://pony.town/) 0.131.1-alpha (1389 × 666 CSS pixels). The local client was Your Town at `http://localhost:8090/` (1085 × 553, `bootstrap-3edca6df71.js`). Source references use `dev` at `c5ae5c5`. The running bundle did not identify its Git commit. Compare available actions, since the viewports and accounts differed.

The differences below reproduced in the indicated views. Upstream behavior is a comparison target. Product decisions, permissions and deployment settings can legitimately differ. No characters were saved or deleted.

## Reproduced in both clients

| Steps from Home | Pony Town | Local result | Follow-up |
| --- | --- | --- | --- |
| Inspect the controls beside the character name, then open Select character. | A separate **new** button appears on Home. | **new pony** is at the bottom of the list. The editor has a dedicated creation button. | Compare [Home](../../src/ts/components/app/home/home.pug#L28) with the existing [newButton input](../../src/ts/components/shared/character-select/character-select.pug#L20). Check narrow screens and the character limit before exposing it. |
| Open Select character and the options menu beside search. | **Recycle bin** and **Select ponies...** appear above sorting. | The [menu](../../src/ts/components/shared/character-list/character-list.pug#L26) offers only sorting. Both offer default order, name, creation date and recently played. | Investigate restoration and multi-selection separately. Check how filtering changes the selection before enabling bulk operations. |
| Open Edit character → mane and inspect Back mane. | Variant, Ponytail, Upper side mane and Lower side mane are separate controls. | Mane and Back mane have pattern choices. The independent selectors are absent. | Reuse [E04](../tasks/E04-ponytails.md) and [E05](../tasks/E05-side-manes.md). Run [A01](A01-character-saves.md) before changing saves. |
| Inspect head accessories under **items** on PT and **other** locally. | Match ear accessories, left and right ear controls, Forehead, Eye and Mouth accessories and Pull down mask. | [Head controls](../../src/ts/components/app/character/character.pug#L577) group ear and face accessories with an extra layer for each. | Test asymmetric ears and simultaneous eye and mouth accessories on disposable characters. The labels alone cannot establish which artwork or combinations are missing. |
| Inspect the buttons around the animated preview. | PNG and GIF exports, an independent export scale (4× observed) and Image export settings. Tooltips also advertise palette (K) and flip (F). | Save as PNG and preview scale (3× observed). Flip, undo and redo already exist. No GIF button or separate export settings appeared. | Extend [E03](../tasks/E03-gif-export.md) verification to compare exported dimensions at a fixed preview scale. Check [keyboard handling](../../src/ts/components/app/character/character.ts#L484) independently. No files were exported. |

### Character recovery needs a persistence check

The local [removal endpoint](../../src/ts/server/api/pony.ts#L129) calls the [database operation](../../src/ts/server/db.ts#L330) through the [route](../../src/ts/server/routes/api-pony.ts#L27). It uses `findOneAndRemove` with the account and character IDs. A menu alone cannot restore that record. Before implementing recovery, define retention and slot counting, then test a delete and restore across sessions, a full account and denial of cross-account access with isolated fixtures. The upstream menu was observed without testing its retention policy.

## Help compared with local gameplay

Open Help → Mouse and keyboard controls on PT and Help → Controls locally. For local runtime checks, join Test server on the main map with chat closed.

- PT lists **J** for the editor and **Settings → Keybinds**. Locally, J left the game view unchanged, M opened the minimap and **Settings → Edit Character** opened the editor. [Controls](../../src/ts/components/shared/settings-modal/settings-modal.pug#L219) offered gamepad and function-key toggles. Keep [E01](../tasks/E01-editor-key.md) and [K01](../tasks/K01-keybindings.md) separate.
- PT documents Z/Y for building history, Q/F/G for floor, place and remove, V for move or clone, and Shift/Ctrl for clone or move. [Local Help](../../src/ts/components/app/help/help.pug#L79) describes the hammer and Tab catalog. Compare [B03](../tasks/B03-building-history.md) and [B02](../tasks/B02-tool-keys.md) in an editable house. These bindings were read from Help only.
- Under Help → Chat commands, PT lists `/clearallchat`, `/cleargeneralchat`, `/clearpartychat` and `/clearwhisperchat`. Local Help lists none of these. Check command dispatch and [chat history](../../src/ts/components/shared/chat-log/chat-log.ts#L615) with disposable messages before proposing a feature. No chat was cleared.
- PT lists `/savemap`, `/loadmap`, `/listmaps` and `/mapslimit`. Local Help lists [house save and load commands](../../src/ts/server/commands.ts#L459). Verify slot behavior separately from command names in [A02](A02-house-saves.md).

## Live minimap controls

After the initial connection attempts stalled, the user opened Safe Russian #1. The follow-up compared that live session with Test server on the main map at local revision `9965a91`. Close chat and dialogs first. Dimensions are observed canvas sizes in CSS pixels, not layout requirements.

| Starting state and input | PT result | Local result |
| --- | --- | --- |
| Map hidden, press N | Opens a 225 × 225 view centered on the yellow player marker. N hides it again. | Stays hidden. M opens a 254 × 254 overview of the entire terrain with the player at their map position. |
| Compact map visible, press M twice | Expands to 959 × 455 over a dimmed game view, then restores the compact view. | First press closes the overview. The second reopens it. |
| Map hidden, press M twice | Opens the expanded view directly, then returns to hidden. The return control changes from **Restore minimap size** to **Close minimap**. | Same two-state toggle as above. |
| Compact view, click the map's plus then minus | Terrain and marker spacing change inside the same frame and return to the initial scale. A separate fit control has a visibility condition in its tooltip. | No zoom or fit controls in the [template](../../src/ts/components/shared/minimap-box/minimap-box.pug). |
| Expanded view, click Hide public players, then Show public players | White circles disappear and reappear. Six colored pins and the yellow player dot remain. In compact view, arrows at the edges indicate off-screen locations. | The [renderer](../../src/ts/components/shared/minimap-box/minimap-box.ts#L23) draws terrain and positions a single local marker. [Landmarks](../../src/ts/server/serverMap.ts#L502) contribute terrain colors. No pin layer or player filter appeared. |
| Settings → Minimap and Keybinds | Opacity, icon size, self and regular player colors have reset controls. Toggle was assigned to N. Zoom and Hide public players were unassigned on this account. | No corresponding tabs. The [shortcut](../../src/ts/components/shared/minimap-box/minimap-box.ts#L45) uses KeyM. |

Suggested follow-up after [M05](../tasks/M05-minimap.md), whose original scope is complete:

1. Implement the three view states first. Remember the previous state when expanding, cover both return paths and update [Help](../../src/ts/components/app/help/help.pug#L79) and the button hint together. Check existing M users and [K01](../tasks/K01-keybindings.md) before changing defaults.
2. Add independent map zoom and location pins. Verify that zoom keeps the player in view, edge indicators track their targets and resizing preserves the selected mode.
3. Investigate public markers separately. Keep private positions out of the payload. Verify visibility with two disposable clients before enabling any sharing. The display filter alone provides no evidence about upstream network permissions.

## Live menus and actions

| Reproduction | Observed difference | Existing work |
| --- | --- | --- |
| Press J during play, then close the editor. | PT opened the editor. Locally the menu route worked and J did nothing. | [E01](../tasks/E01-editor-key.md) |
| Open Manage maps from the PT action bar. Compare both settings menus. | PT also lists Manage maps in settings. The dialog showed three numbered slots on this account, save age, empty slots, locked supporter slots, a name field and create, save, load and delete controls. The local menu lacks this entry. | [M02](../tasks/M02-map-slots.md). Verify permissions separately from button visibility. |
| Settings → Select toy or Select toys | PT shows Search and Manage. The local [picker](../../src/ts/components/shared/select-toy-modal/select-toy-modal.pug) shows preview, collection count and selection without search. | [T01](../tasks/T01-toy-search.md) |
| Edit actions → Building on PT, Settings → Actions → Building locally | PT lists undo, redo, paint, rotate, change object season, move, clone, wall tools and map operations. The local [building actions](../../src/ts/client/buttonActions.ts#L130) cycle tools, items and tiles. | [B03](../tasks/B03-building-history.md), [B04](../tasks/B04-move-furniture.md), [B05](../tasks/B05-clone-furniture.md), [B06](../tasks/B06-paint-furniture.md) |
| In the same picker, inspect Actions and Dances. | PT offers Select toy, Lock held item, Edit character and Show full minimap. Dances lists eight moves, two applause actions, five dances and Stop dancing. Locally [Dance 1](../../src/ts/client/buttonActions.ts#L119) appears among emotes without a Dances tab. | [T02](../tasks/T02-toy-stashes.md), [I01](../tasks/I01-held-item-lock.md). Check handlers before adding any dance tasks. |
| Settings → Messaging and Chatbox on PT, Chat locally | PT separates external link permissions, typing indicators and bubble stacking from chatlog controls. [Local Chat](../../src/ts/components/shared/settings-modal/settings-modal.pug#L159) already includes timestamp format, opacity and range. | [C04](../tasks/C04-chat-links.md) |

The PT session remains in game with the compact view, original zoom and public markers restored. The local session returned to Home. No map writes, action bar changes, party interactions or chat messages were made. Building operations, toy filtering results, marker identities and touch controls still need separate tests.
