# C02 · Split whispers into conversations by player

[Plan and status](../README.md#chat) · Pony Town v0.125.0 (line 605)

## Current behavior

The log has a single Whisper tab backed by one array that combines all incoming and outgoing whispers.

[chat-log.pug#L16](../../src/ts/components/shared/chat-log/chat-log.pug#L16) · [chat-log.ts#L387](../../src/ts/components/shared/chat-log/chat-log.ts#L387) · [chat-log.ts#L759](../../src/ts/components/shared/chat-log/chat-log.ts#L759)

## Acceptance checks

- Whisper with two players at the same time. Keep sent and received messages in the correct conversation and highlight unread tabs independently.
- Verify reply targets after switching tabs or changing character. Test two players with identical display names, bounded history and closing a tab.
