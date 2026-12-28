# F03 · Show a friend's message once in Personal

[Plan and status](../README.md#confirmed-defects) · [Reproduction](../audits/A05-personal-messages.md#result-on-f68cf3c)

Keep one friend-message insertion in [ChatLog.addMessage](../../src/ts/components/shared/chat-log/chat-log.ts). Personal displays one line per incoming message from an in-range friend, including whispers. Local and Whisper keep their existing routing.

## Acceptance checks

- Send a public message from a friend with Personal open. It appears once in Personal and once in Local.
- Send another while the log is closed. Reopen Personal and verify that it appears once. A non-friend's public message stays out of Personal.
- Whisper to the friend. Verify one outgoing line in Personal and one in Whisper.

## Local retest

Chrome showed one public line in Personal and one in Local after the fix. A second message arrived while the log was closed and appeared once when reopened. A third, non-friend account appeared in Local and stayed out of Personal. The sender's outgoing whisper to a friend appeared once in both Personal and Whisper. Incoming whisper delivery was inconclusive in this run and is part of [C02](C02-whisper-tabs.md).
