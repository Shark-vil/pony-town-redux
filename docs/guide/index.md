# Pony Town Redux developer guide

Build a game mode in TypeScript, edit a live map or look up a symbol in this checkout.

## First game mode

| Step | What you will see |
| --- | --- |
| 1. [Start a local game](./setup.md) | One website, three worlds and a private reply from a sign |
| 2. [Create Meadow](./mode.md) | A new entry beside **Play**, a spawn point and your own sign |
| 3. [Build a mode channel](./network-sdk.md) | Two characters compete for one token |
| 4. [Add a game panel](./panel.md) | A stock counter and a button driven by server state |

## Interface tutorials

| In the browser | In source |
| --- | --- |
| [Edit a private map](./editor.md#try-a-private-draft) · paint, inspect and playtest | [Show a counter](./panel.md) · use the built-in panel |
| [Open Redux Studio](./studio.md) · make a bench and a trader | [Handle a button](./button.md) · send a request and handle refusal |
| [Bind Use](./actions.md) · give one barrel a message | [Build a custom view](./network-sdk.md#_3-show-the-current-values) · mount and remove DOM controls |
| [Blueprint](./blueprint.md) · wire a locked chest | [Compare code and nodes](./sdk-and-blueprint.md) · find a matching operation |

## API by environment

| Where | What belongs here | Reference |
| --- | --- | --- |
| **Client** | Input, panels, sprites and camera controls | <a href="/engine/classes/client_modeNetwork.ClientChannel.html" target="_self">ClientChannel</a> · <a href="/engine/modules/client_playerActions.html" target="_self">Player actions</a> |
| **Server** | Map lifetime, permissions and rewards | <a href="/api/index.html" target="_self">Server SDK</a> · <a href="/engine/classes/server_world.World.html" target="_self">World</a> |
| **Shared** | Portable types, geometry and message readers | <a href="/engine/modules/common_interfaces.html" target="_self">Types and enums</a> · <a href="/engine/modules/common_modeNetwork.html" target="_self">Messages</a> |

[Find an API by task](./reference.md) or [trace a network request](./network-rpc.md).

## Start Expedition

[Launch the included demo](./setup.md#_3-join-expedition) and try [a second sign](./sign.md), [shared wood](./gather.md) or [a returning pine](./pine.md).

## Where a server starts

[Follow startup through the first click](./setup.md#_4-trace-a-click) or [update an older fork](./setup.md#upgrading-an-older-fork).

## Two players and one reward

[Run the integration exercise](./exercise.md) to test a trader, a locked chest, reconnects and rollback with two accounts.
