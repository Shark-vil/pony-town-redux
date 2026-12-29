# F11 · Request the first account page after admin sign-in

[Plan and status](../README.md#confirmed-defects) · [Verification](../audits/dependency-migration.md#dep08a)

## Reproduction

Sign in as an administrator and open /admin/accounts directly in a fresh tab. The [pagination control](../../src/ts/components/admin/admin-accounts/admin-accounts.pug) normalizes zero to one before the socket has connected. Its [page setter](../../src/ts/components/admin/admin-accounts/admin-accounts.ts) calls findAccounts too early. Chrome reports `Error: not connected`. The list appears after a second request when the account promise resolves.

## Acceptance

Start on page one like [character search](../../src/ts/components/admin/admin-ponies/admin-ponies.ts). The [admin test](../../src/ts/tests/services/adminModel.spec.ts) must observe no request before sign-in and one request for server page zero afterwards. Check direct navigation, search and an account detail in BrowserMCP.
