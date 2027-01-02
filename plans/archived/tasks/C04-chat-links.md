# C04 · Make permitted chat links clickable and configurable

[Plan and status](../README.md#chat) · Pony Town v0.125.6 (line 522)

## Current behavior

The server filters links. The chat renderer creates text and emoji nodes, with no link element or link color preference.

[chat.ts#L41](../../src/ts/server/chat.ts#L41) · [chat-log.ts#L283](../../src/ts/components/shared/chat-log/chat-log.ts#L283) · [htmlUtils.ts#L6](../../src/ts/client/htmlUtils.ts#L6)

## Acceptance checks

- Render only permitted HTTP and HTTPS URLs as links and provide a readable color preference. Preserve the server filter and the plain text shown for blocked links.
- Check keyboard access, punctuation, emoji, malformed input and untrusted markup. Filtered destinations must stay hidden.
