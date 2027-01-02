# F17 · Request admin notifications from the Events button

[Plan and status](../README.md#confirmed-defects) · [Reproduction](../audits/dependency-migration.md#f16)

## Reproduction

In a fresh WebKit desktop profile sign in as an administrator and open the admin page. [AdminModel](../../src/ts/components/services/adminModel.ts) asks for notification permission during connection setup. WebKit rejects the prompt without a user gesture. With permission still undecided, pressing the [Events bell](../../src/ts/components/admin/admin-events/admin-events.pug) marks it active without requesting permission. No notification can be delivered.

## Acceptance

Keep connection setup and reconnects free of permission prompts. Request permission directly from the bell action as [documented for the browser API](https://developer.mozilla.org/en-US/docs/Web/API/Notification/requestPermission_static). Preserve the existing preference and the event filters. Only show active notifications with a grant and local opt-in. Handle a cancelled, refused, rejected or unavailable request without a false active state. Check the existing small button beside Clear, pointer and keyboard activation, and touch where supported. Use a test double for permission responses without changing browser permissions.
