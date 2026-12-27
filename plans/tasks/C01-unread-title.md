# C01 · Show unread whispers in the browser tab

[Plan and status](../README.md#chat) · Pony Town v0.99.1 (line 3053)

## Current behavior

ChatLog increments an unread count and updates the chat toggle. The game page title does not reflect that count.

[chat-log.ts#L789](../../src/ts/components/shared/chat-log/chat-log.ts#L789) · [chat-log.ts#L931](../../src/ts/components/shared/chat-log/chat-log.ts#L931)

## Acceptance checks

- Receive two incoming whispers with the log closed and see the count in the page title. Public, party and outgoing messages must not increment it.
- Clear the indicator when the messages are read and restore the original page title on leaving the game.
