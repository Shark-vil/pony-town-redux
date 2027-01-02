# F15 · Create the log directory before the first write

[Plan and status](../README.md#confirmed-defects) · [Reproduction](../audits/dependency-migration.md#f15)

## Reproduction

In a clean Windows build without a `logs` directory, run the [OAuth tests](../../src/ts/tests/server/oauth.spec.ts) or issue a first message through the [server logger](../../src/ts/server/logger.ts). The first stream can fail to open before the directory exists. Later attempts can pass because the directory now exists.

## Acceptance

Create the directory before opening a stream. Preserve existing logs, their format and retention. Keep file operations out of imports and repeated message handling. Check both an empty and an existing directory, run the watcher on a fresh copy and verify a browser sign-in and Play.
