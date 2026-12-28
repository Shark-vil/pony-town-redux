# C02 · Split whispers into conversations by player

[Plan and status](../README.md#chat) · Pony Town v0.125.0 (line 605)

## Starting point

The log has a single Whisper tab backed by one array that combines all incoming and outgoing whispers.

[chat-log.pug#L16](../../src/ts/components/shared/chat-log/chat-log.pug#L16) · [chat-log.ts#L387](../../src/ts/components/shared/chat-log/chat-log.ts#L387) · [chat-log.ts#L759](../../src/ts/components/shared/chat-log/chat-log.ts#L759)

## Implementation

The chat menu lists whisper conversations. Select a conversation to read its history and set the composer target. The selected conversation appears by name in the tab bar. Closing the last conversation returns to Local when viewing whispers. An unfinished message keeps its original destination when selecting or closing a conversation. The chat log keeps up to 12 conversations and 100 whisper lines per connection. Closing a conversation clears its dedicated history. Unread counts are independent and the chat toggle and browser title show the combined count.

Conversation routing uses the peer entity ID. Friends also use the existing account identity from the friend list to follow their new entity when they reconnect or change character. Identical display names remain separate and get numbered labels. Leaving the game clears the connection's conversations.

Incoming whispers and the dismiss marker shared one wire value. That value stays compatible. The client uses the literal dot to dismiss a bubble, and the server accepts only the dot payload for the dismiss action.

## Acceptance checks

- Whisper with two players at the same time. Keep sent and received messages in the correct conversation and highlight unread tabs independently.
- Verify reply targets after switching tabs or changing character. Test two players with identical display names, bounded history and closing a tab.
- Switch and close conversations with an unsent reply. The composer still shows the original destination and sends the draft only to that peer.

## Local verification

- BrowserMCP and two isolated Chrome sessions verified separate histories and unread counts for two ponies named Twin Reed. Each peer received only the reply addressed to their conversation. Opening one conversation left the other unread.
- When a friend switched characters, the same tab retained both sides of the earlier history, showed the new character's name and sent the reply to the new character.
- With a draft addressed to Birch, selecting Twin Reed left the draft text and Birch destination intact. Pressing Enter on each Close button removed that conversation and restored focus to the remaining tab, then to Whisper. Sending the retained draft reached Birch only. A follow-up incoming whisper from Birch appeared once in Personal.
- At 390 CSS pixels, Chrome touch emulation selected a conversation and displayed its message without page-wide horizontal overflow. Physical touch devices were outside the run.
- Production build, TypeScript and lint passed. The full suite reported 3,102 passing and 25 pending. Focused tests cover incoming whisper decoding, dismiss payloads, duplicate names, friend ID changes, draft routing and history limits.
