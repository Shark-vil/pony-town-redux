# Object logic

Object logic gives a placed object variables and event handlers. You write it as a TypeScript [Behavior](/source/src/ts/common/logic.ts.txt) or as a schema 2 [Blueprint graph](/source/src/ts/common/logicGraph.ts.txt). A graph compiles to a `Behavior`, and both act through the same `LogicContext` on the server.

Select an object in **Map editor** and choose **Object logic** to open the Logic canvas. It adds events, actions, variables and typed wires with the same catalog, names and limits as the TypeScript SDK. **Save draft** downloads `logic.json`; **Load draft** checks a file and keeps your work on error. Both preserve the binding's `key` and `area`, including through Undo and Redo. The complete binding must fit the 3,000-byte limit before it can be applied or exported. **Use logic → Apply → Publish** keeps the existing draft and live map boundaries. The separate [Blueprint](./blueprint.md) canvas edits Use v1; one object carries either a Use binding or object logic.

## Build a lever and door

1. In **Map editor**, place two barrels. You need **Edit**, **Bind** and **Publish**.
2. Select the door, choose **Object logic**, load `door.json` with **Load draft**, check it on the canvas and choose **Use logic → Apply**.
3. Select the lever, load `lever.json` the same way and choose **Apply**. Then **Publish**. The two files below are the same graphs the canvas saves.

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

## Registered Use operations

Use the current mode's public operation descriptions. The server checks its own registry on edit, publication, restore and Use. Town offers **Read sign**. Expedition adds **Cut a key**, **Open locked chest** and **Key trader**. A node stores `use:` followed by the stable operation ID, its version and the module version. Both versions default to 1 in the registration and must be explicit on the node. Older builds reject unknown nodes. Keep backup copies of the map directory and matching code together.

These two handlers perform the same operation in a TypeScript mode. Place either with `mapLogic(world, map).add` as in the lever example. Import `Behavior` and `compileGraph` from the server SDK.

```ts
const direct: Behavior = {
    use(ctx) { ctx.run('core.readSign', 1, 1, { value: 'Trail ahead' }) },
}
const compiled = compileGraph({
    schema: 2, variables: [], values: [],
    nodes: [
        { id: 'click', op: 'event.use', version: 1 },
        { id: 'sign', op: 'use:core.readSign', version: 1, moduleVersion: 1,
          values: { value: 'Trail ahead' } },
    ],
    execution: [['click.next', 'sign.in']],
}, undefined, world.mode.operations)
```

The actor sees the sign. Use `value` for text or an integer in the registered range. Offers take `dialogue` (1–64 characters) and `stock` (1–99). Invalid data stops the handler. An operation can run once per actual Use, directly or after Delay. Messages, area events, timers and UI events cannot authorize it. A new Use, replacement, travel, a different character or walking out of range can invalidate a pending call. The normal Logic click cooldown is 250 ms. A successful operation sets a 500 ms cooldown.

The operation runs synchronously. An SDK caller gets the private string or null. A graph receives only **done** or **refused**. The server sends any reply directly to the actor. A claim can also update a name and notify eligible observers. Claims and sales belong to the copy for this map load. They survive republication and rollback while the copy remains in either saved layout. A mode-created object's ledger lasts until removal. Keep the key, capacity check and reward in the registered operation. Separate variable nodes do not make a transaction.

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

## Show a panel to a player

`showUi(player, name, panel)` and `hideUi(player, name)` show one panel to one connected player. The panel has a title and optional text, progress from 0 to 100, an input placeholder and a button label. Labels are plain text: the client renders them as text, never as HTML. A newer panel with the same name replaces the old one. An owner can use at most 4 panel names, and each player sees at most one panel.

In a graph, add **Show panel** or **Hide panel** with a panel name, then **On UI button or input** with `button` or `input`. The handler receives the player as `actor`. The graph shows a title, text, progress and a button label; an input field and the submitted text are available to TypeScript handlers only.

```ts
const panel = { title: 'Counter', text: 'Zero', progress: 40, input: 'Name', button: 'Add' };
let viewer: string | null = null;
logic.add({ id: 'box', sprite: 'barrel', x: 5, y: 6 }, {
    use: (ctx, event) => { viewer = event.actor; ctx.showUi(viewer, 'main', panel); },
    ui: {
        button: ctx => { ctx.showUi(viewer, 'main', { ...panel, text: 'One', progress: 100 }); },
    },
});
```

The server sends the panel on the built-in `mode` channel as `uiPanel` state and receives `uiEvent` commands. A mode that installs no channel of its own gets this channel automatically; a mode with its own channel does not, and the panel calls return false there. Before running a handler the server checks that the panel still exists, belongs to a live owner, is enabled and has that element. The client sends only a button press or the typed input; the server decides what changes. Closing the map, removing the owner, changing character, changing map or disconnecting clears the panel on the next tick. The panel sits below the top-right buttons, hides with the hidden-UI setting and does not take keyboard focus until the player selects the field or button.

## Limits

One object's logic file is limited to 3,000 bytes so it fits the editor connection. A map holds 256 logic objects. Editing logic needs **Bind**. Records containing logic use version 3, which earlier releases refuse to load.

## Not available yet

Preview for schema 2, records, object reference assignment in Inspect, UI lists, input fields from a graph, and migration from Use v1. A vector or list constant is entered in the JSON file, not on the canvas. Use v1 and direct bindings keep working unchanged.

Tests: [runtime](/source/src/ts/tests/server/logic.spec.ts.txt) and [publication](/source/src/ts/tests/server/mapEditor.spec.ts.txt).
