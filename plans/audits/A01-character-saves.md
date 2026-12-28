# A01 · Check character save and reload compatibility

[Plan and status](../README.md#unconfirmed-issues-and-audits) · Pony Town v0.126.3 (line 434) · v0.131.1 (line 3)

## Why investigate

The two focused suites at the baseline reported 130 passes, 3 pending and 33 failures, all in compressPony. Some compare entire objects. Others expect a different mane ID or different fill colors. The impact on saved characters and the relevance of the upstream flower-crown defect remain unknown.

[compressPony.spec.ts#L305](../../src/ts/tests/common/compressPony.spec.ts#L305) · [compressPony.spec.ts#L692](../../src/ts/tests/common/compressPony.spec.ts#L692) · [compressPony.ts#L684](../../src/ts/common/compressPony.ts#L684) · [pony.ts#L63](../../src/ts/server/api/pony.ts#L63)

## How to verify

1. Run the focused tests below. Compare the expected defaults and sprite IDs with this fork’s current definitions. Separate stale expectations from a real change after a round trip.
2. On a disposable account, save and reopen a new appearance and a known older fixture. Compare visible styles and colors before and after a restart. Check the crown case only if a matching accessory exists.
3. Record the smallest failing fixture, format version, expected and actual values, and the first stage that changes them. Never overwrite the source fixture.

Run from the repository root in a fresh PowerShell session with the project dependencies installed.

```powershell
$env:TS_NODE_FILES = 'true'
node --max-old-space-size=6144 node_modules/mocha/bin/mocha -r ts-node/register src/ts/tests/common/compressPony.spec.ts src/ts/tests/server/serverActions.spec.ts -R dot --exit
```

## Result on b342f26

**Not reproduced** for the tested records. The focused suites reported 171 passing and three pending. TypeScript and the production build passed. The [test repair report](test-repair-151.html#changes) documents the codec fixes already present in this revision.

Chrome through BrowserMCP used a disposable password account on the local Test server with a separate MongoDB 8 volume. Seeded copies of the v2 and early v6 strings from [compressPony.spec.ts](../../src/ts/tests/common/compressPony.spec.ts) were opened in Characters. A third character was created through the editor. After restarting the game process and reloading Characters, each record still showed the same selections and colors.

| Record | Observed before and after restart |
| --- | --- |
| v2 Legacy Mane | Coat `#959595`, front mane type 2, pattern 0 and fill `#2f2f2f` |
| Early v6 Early Eyes | Coat `#123456`, the same eye and eyelash choices |
| New v7 Restore Violet | Coat `#8151ac` and Short unicorn horn |

Stored appearance bytes were identical across the restart. Duplicating Legacy Mane in the editor and saving it produced a separate v7 record and preserved the original v2 bytes. The upstream flower-crown case was outside this run because no matching accessory was identified. No player records were used.
