# C03 · Choose which channels appear in each chat tab

[Plan and status](../README.md#chat) · Pony Town v0.125.0 (line 606)

## Current behavior

Local, Personal and Party use fixed routing in addMessage. The current text filter searches lines after routing.

[chat-log.ts#L738](../../src/ts/components/shared/chat-log/chat-log.ts#L738) · [chat-log.ts#L657](../../src/ts/components/shared/chat-log/chat-log.ts#L657) · [interfaces.ts#L692](../../src/ts/common/interfaces.ts#L692)

## Acceptance checks

- Choose public, party and whisper visibility independently for each of the three tabs. Persist selections and keep existing defaults for users without settings.
- Change a setting with history open and send a new message. Both should respect the same choices. Check muted players and avoid duplicate lines.
