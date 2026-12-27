# A07 · Browser comparison with Pony Town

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

## Limits and next session

Two attempts to play on Safe Russian #1 stayed on **Cancel** until canceled manually. No upstream game session was available. Repeat with a working connection before comparing live controls, chat, building or player markers. Locally, M showed terrain and a yellow position marker. The [local minimap](../../src/ts/components/shared/minimap-box/minimap-box.pug) has a toggle, canvas and marker. Compare zoom, expansion and group controls against the supplied reference and a live PT session before expanding [M05](../tasks/M05-minimap.md).

Both tabs returned to Home. The comparison adds no new confirmed defect or implementation card.
