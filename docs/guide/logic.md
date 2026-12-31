# Object logic

Object logic gives a placed object variables and event handlers. You write it as a TypeScript [Behavior](/source/src/ts/common/logic.ts.txt) or as a schema 2 [Blueprint graph](/source/src/ts/common/logicGraph.ts.txt). A graph compiles to a `Behavior`, and both act through the same `LogicContext` on the server.

This is a first stage. The canvas editor still edits [Use v1](./blueprint.md) only. Load a schema 2 graph from a JSON file.

## Build a lever and door

1. In **Map editor**, place two barrels. You need **Edit**, **Bind** and **Publish**.
2. Select the door, choose **Load logic** and pick `door.json`. Choose **Apply**.
3. Select the lever, load `lever.json` and choose **Apply**. Then **Publish**.

`door.json`:

```json
{ "key": "door", "graph": { "schema": 2,
  "variables": [{ "name": "open", "type": "boolean", "scope": "object", "initial": false, "persist": true }],
  "nodes": [
    { "id": "on", "op": "event.message", "version": 1, "name": "toggle" },
    { "id": "get", "op": "var.get", "version": 1, "name": "open" },
    { "id": "not", "op": "logic.not", "version": 1 },
    { "id": "set", "op": "var.set", "version": 1, "name": "open" },
    { "id": "self", "op": "object.self", "version": 1 },
    { "id": "init", "op": "event.init", "version": 1 },
    { "id": "closed", "op": "logic.not", "version": 1 },
    { "id": "apply", "op": "object.setCollision", "version": 1 }
  ],
  "execution": [["on.next", "set.in"], ["set.next", "apply.in"], ["init.next", "apply.in"]],
  "values": [["get.value", "not.a"], ["not.result", "set.value"], ["get.value", "closed.a"],
    ["self.result", "apply.target"], ["closed.result", "apply.solid"]]
} }
```

Collision is not saved. **On Created** restores it from the saved `open` variable.

`lever.json`:

```json
{ "graph": { "schema": 2, "variables": [],
  "nodes": [
    { "id": "use", "op": "event.use", "version": 1 },
    { "id": "door", "op": "object.find", "version": 1, "values": { "key": "door" } },
    { "id": "send", "op": "object.send", "version": 1, "name": "toggle" }
  ],
  "execution": [["use.next", "send.in"]],
  "values": [["door.result", "send.target"]]
} }
```

The same door in a TypeScript mode, using public SDK imports from `server/sdk`:

```ts
const logic = mapLogic(world, map);
const apply = (ctx: LogicContext) => { ctx.setCollision(ctx.self, !ctx.get('open')); };
const door = logic.add({ id: 'door', key: 'door', sprite: 'barrel', x: 8, y: 8 }, {
    variables: [{ name: 'open', type: 'boolean', scope: 'object', initial: false, persist: true }],
    init: apply,
    message: {
        toggle: ctx => {
            ctx.set('open', !ctx.get('open'));
            apply(ctx);
        },
    },
});
const lever = logic.add({ id: 'lever', sprite: 'barrel', x: 5, y: 6 }, {
    use: ctx => { ctx.send(ctx.find('door'), 'toggle'); },
});
logic.start([door, lever]);
```

## Execution

- Events wait in one queue per map. A handler never runs inside another handler. At most 64 events run per pump and 256 can wait; extra events are dropped and logged.
- Execution follows one wire from each output. **Sequence** runs `first`, `second`, `third` in order.
- Data is pulled when a node needs it. Pure nodes are recomputed on every pull. AND, OR and Select evaluate only the inputs they need.
- Wires cannot form cycles. **For** and **For each** allow 64 iterations. **For each** keeps the list it started with. **Break** ends the closest loop and **Return** ends the handler.
- One event can run 512 steps. **Delay** continues the same handler later and is not allowed inside a loop. Removing or republishing the owner drops its delays and timers.
- An error stops the handler and logs the node ID. Changes made before the error stay. Missing values, division by zero, non-finite results and wrong types are errors.
- `null` means no value. It differs from `false`, `0` and `""`.

## Variables and persistence

Scopes are `object`, `map` and `player` (the current character). `public` lets other objects on the map read an object variable. **On Variable changed** is queued after the write, so a handler that writes again does not recurse.

`persist` saves boolean, number, string, vector and list values to `<map>.state.json` next to the editor records, at most once a second and when the map is disposed. A crash or restart can lose the last second of changes. An unreadable file is kept and saving stops. Party maps keep values only for the current process. Changing a variable's type starts from its initial value and keeps the old entry. There is no other schema migration yet. Publishing the same object again keeps its persisted values. Object variables without `persist` start over. Rollback restores the layout, not the values.

**Take amount** and **Compare and set** check and change a variable in one step. A chain containing **Delay** is not a transaction.

## Positions, collision and areas

Positions are map tiles. Runtime position and collision changes are not saved. Only logic objects can be moved, changed or removed; players and base scenery cannot. Enabling collision or moving a solid object onto a player is refused. Spawned objects are never saved, leave with their owner and are limited to 16 per owner.

`area` is a rectangle in tiles centred on the object. Enter and exit fire once per change, including teleport and disconnect. After publication an area starts empty, so players inside enter again.

**On Removed** runs only for **Remove**, not when publication replaces an object. Delays and timers take 0.1 to 3,600 seconds.

## Limits

One object's logic file is limited to 3,000 bytes so it fits the editor connection. A map holds 256 logic objects. Editing logic needs **Bind**. Records containing logic use version 3, which earlier releases refuse to load.

## Not available yet

Canvas editing and preview for schema 2, game UI panels, records, object reference assignment in Inspect, and migration from Use v1. Use v1 and direct bindings keep working unchanged.

Tests: [runtime](/source/src/ts/tests/server/logic.spec.ts.txt) and [publication](/source/src/ts/tests/server/mapEditor.spec.ts.txt).
