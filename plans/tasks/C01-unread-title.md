# C01 · Show unread whispers in the browser tab

[Plan and status](../README.md#chat) · Pony Town v0.99.1 (line 3053)

## Current behavior

ChatLog uses the combined unread count for the chat toggle and the browser tab title. Reading or closing a conversation clears its contribution. The original title returns when the count reaches zero or the player leaves the game.

See `updateWhisperUnread` and `updatePageTitle` in [chat-log.ts](../../src/ts/components/shared/chat-log/chat-log.ts).

## Acceptance checks

- Receive two incoming whispers with the log closed and see the count in the page title. Public, party and outgoing messages must not increment it.
- Clear the indicator when the messages are read and restore the original page title on leaving the game.

## Local verification

- Two isolated game sessions received and read whispers with the chat log closed. The title counted the two whispers, ignored a public message, and returned to its original text when the dialogue was opened.
- Leaving the game with an unread whisper restored the original title. The compiled suite checks count changes without stacking prefixes.
