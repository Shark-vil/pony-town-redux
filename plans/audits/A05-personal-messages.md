# A05 · Check duplicate messages in Personal

[Plan and status](../README.md#unconfirmed-issues-and-audits) · Local observation only

## Why investigate

Two similar friend checks in addMessage append to the Personal list. This is a local code observation. Whether players see duplicate lines still needs a reproduction.

[chat-log.ts#L767](../../src/ts/components/shared/chat-log/chat-log.ts#L767) · [chat-log.ts#L778](../../src/ts/components/shared/chat-log/chat-log.ts#L778) · [chat-log.ts#L809](../../src/ts/components/shared/chat-log/chat-log.ts#L809)

## How to verify

1. Send one uniquely identifiable message from an online friend. Count incoming events, Personal entries and rendered lines with the log both open and closed.
2. Repeat with a non-friend and a whisper, then switch tabs. Record where a duplicate first appears, if anywhere. Do not add another Friends tab.

## Result on f68cf3c

**Reproduced** on the local Test server using two isolated Chrome sessions. The recipient was controlled through BrowserMCP. Both accounts and their friend relation were disposable fixtures. One public message appeared once in Local and twice in Personal. On receipt, [ChatLog.addMessage](../../src/ts/components/shared/chat-log/chat-log.ts) reached both identical friend branches.

See [F03](../tasks/F03-personal-chat-duplicates.md) for the fix and browser retest.
