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
