# F13 · Set chat tab width before the first view check

[Plan and status](../README.md#confirmed-defects) · [Reproduction](../audits/dependency-migration.md#dep08c)

## Reproduction

Start the development manager and open Play on a wide desktop with the default chat width. In two fresh BrowserMCP tabs, Angular reported NG0100 in [ChatLog](../../src/ts/components/shared/chat-log/chat-log.ts). The [template](../../src/ts/components/shared/chat-log/chat-log.pug) first set the compact class from the initial width of zero. A measurement during view initialization cleared the class in the same check. With compact tabs already selected, the first sample whisper also changed the active conversation after the check. The game still opened and the production console showed no such check.

## Acceptance

Keep the 350 pixel inner width breakpoint. Check normal and compact tabs, toggling, resizing and Play again after leaving. No error on the first Angular view check. Release pending measurements when the chat is gone.
