# Choose recipients and sync state

Use two independent [Expedition sessions](./index.md#start-expedition) to compare a private reply, a shared world change and a reconnect. Start with fresh characters, the default rules and an empty chest on a disposable server. Keep that process running through the test.

## Follow one harvest

1. Stand together at Trailhead. Have Alice click the leafy tree three tiles left of spawn. Bob should see the tree disappear. Only Alice gets the bag count in Local chat.
2. In [gathering](/source/src/ts/modes/expedition/server/gathering.ts.txt), find the return value with `message` and `respawnSeconds`. Trace the message through [the SDK](/source/src/ts/server/sdk.ts.txt) to `saySystem` in [the placement handler](/source/src/ts/server/placement.ts.txt). The server already knows the connection that clicked. The removal travels separately through [region updates](/source/src/ts/server/regionUtils.ts.txt).
3. Rejoin as Alice on the same server. Her old reward message should not be sent again. [Deposit one wood](./gather.md#try-the-loop) at the box and let Bob withdraw it at the sign. The transfer exercises the bag that survived the reconnect. Restarting the process would clear this example's inventory.

## Send to a group

For a round announcement in a fork, follow the [Native recipient loop](./network.md#choose-who-receives-an-update). Use a server-owned participant set and run it once when the round ends. Check these cases in order.

| Selection | Alice | Bob |
| --- | --- | --- |
| Only Alice belongs to the round | Gets one line | Gets none |
| Both belong and are ready on the same instance | Gets one line | Gets one line |
| Both belong but Bob moves to another instance before delivery | Gets one line | Gets none |

Match the actual map object. Two houses can share a template ID. For a world-wide event, follow [World.updateWorldState](/source/src/ts/server/world.ts.txt). A world covers one game server. A nearby chat message can reach fewer players.

## Decide what a late joiner needs

[Build the SDK counter](./network-sdk.md#_3-show-the-current-values) to compare an owner-only value with an instance snapshot.

A sound can be a one-time event. A chest display needs the current total on entry and after reconnect, then changes after each accepted transfer. For a custom display, clear old state on travel and keep bag contents out of shared buffers. The [example chest](/source/src/ts/modes/expedition/server/chest.ts.txt) reports counts on use and has no live counter.

Return to the [Network API](./network.md) or [trace a Native RPC](./network-rpc.md).
