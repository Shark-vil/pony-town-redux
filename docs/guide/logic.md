# Object logic

Object logic gives a placed object variables and event handlers. You write it as a TypeScript [Behavior](/source/src/ts/common/logic.ts.txt) or as a schema 2 [Blueprint graph](/source/src/ts/common/logicGraph.ts.txt). A graph compiles to a `Behavior`, and both act through the same `LogicContext` on the server.

In **Map editor**, select a decorative copy and choose **Blueprint**. The Logic canvas edits schema 2. A copy with direct Use or a schema 1 graph opens the [Use v1 editor](./blueprint.md) instead. You can also choose **Use v1 recipes** on a new, empty canvas. Opening either editor leaves the binding alone.

## Connect an event to an action

1. Add **On Use** and **Read sign**. Connect the white **Run** arrow on the right of **On Use** to the white **Run** arrow on the left of **Read sign**. Each event starts its own path. **Done** continues after success and **Refused** handles a denial.
2. Enter `The orchard is north.` beside the pink **Text** circle. The blue **Actor** circle supplies the player who clicked. **Read sign** already knows who clicked, so leave **Actor** free.
3. To supply text from another node, add **Constant string**. Enter a line and connect its right **Value** circle to **Text**. The wire takes the place of the field. Disconnect it to recover the earlier text.

Select a pin to see its type in the status bar and highlight compatible pins. An outline marks an open pin. A filled arrow or circle has a wire. Connect from either end by dragging, tapping both pins or focusing each with Tab and pressing Enter.

Drag a pin to empty canvas or select a pin and choose **Add connected node**. The picker offers matching nodes from this mode, with the first compatible pin in declaration order shown on the right. Search by name or operation ID. Use Up, Down and Enter or tap a result. The picker supports both directions on execution and value wires. **Undo** removes the new node and wire together. Escape cancels the picker or connection. A failed drop leaves the old connection intact.

A data input takes one wire and an execution output has one destination. Use **Sequence** for several actions. **Disconnect pin** or Alt+click breaks the wires on one pin. Right-click empty space for the picker or right-drag to pan. A white execution wire links events and actions. Pure values run when read. The picker uses variable and list declarations, allows an integer where a number is needed and checks for cycles. A dynamic message payload still needs a runtime type check. Use **Is missing** and **Branch** before using a nullable result. These controls adapt the [UE 5.6 connection gestures](https://dev.epicgames.com/documentation/en-us/unreal-engine/connecting-nodes-in-unreal-engine?application_version=5.6) to the browser.

New Logic graphs declare `types: 1` for inferred wire types. Original schema 2 files keep their dynamic generic pins and runtime type checks when opened and saved. Old graphs can still construct temporary nested lists. Append and Replace stop at 512 expanded entries across all levels. New graphs accept scalars and vectors as list elements. Neither version permits an unregistered operation. The picker excludes paths known to start only at an event other than **On Use** for a registered action or Finish Use. The server independently checks authority. Before downgrading, restore the previous map and matching state backup because older servers cannot load the new type marker.

**Save draft** downloads `logic.json`. **Load draft** checks the file and keeps your work on error. Both preserve the binding's key and area through Undo and Redo. A complete binding must fit 3,000 bytes. **Use logic** returns it to Inspect. **Apply** updates the private map draft. **Publish** changes the live map.

## Edit a group

Ctrl or Shift+click headers or enable **Select multiple** and tap the headers. Use **Frame** or Home to see the selection. Arrow keys move the group when a header has focus. Dragging a selected header moves the same group. **Fit** frames everything.

Choose **Copy** and **Paste** or **Duplicate** to create new IDs. Only wires between selected nodes are copied. The graph clipboard lasts until you leave the canvas. Ctrl+C and Ctrl+V use it when the graph has focus. Fields keep native text selection and clipboard commands. A second handler for the same event is refused. **Delete selected**, Undo and Redo cover the group as a single edit. The inspector can still remove one node.

Focus the graph and hold B, D, S or F while clicking empty space to add Branch, Delay, Sequence or **For each**. Choose **For** in the catalog for an indexed loop. Use **Get** or **Set** under a variable, or drag its name with Ctrl or Alt respectively. Renaming retargets this graph's variable nodes and Changed event. Update other graphs explicitly. Saved values stay under the old name. See the [versioned gesture reference](https://dev.epicgames.com/documentation/en-us/unreal-engine/blueprint-editor-cheat-sheet-in-unreal-engine?application_version=5.6).

**Back** leaves the inspector fields intact. Reopen **Blueprint** to resume even an unfinished graph, or choose **Discard Blueprint edits**. This local copy lasts only while Map editor stays open. It keeps graph data. Node positions, search and clipboard reset on return. Save a complete draft to a file before leaving the game.

## Enter values and find another object

1. Place a barrel, open **Blueprint**, expand **Object key and area** in the inspector and enter `gate`. Enable **Trigger area** to set width and height in tiles, each above zero and at most 16. **On Enter area** and **On Exit area** use that footprint. Choose **Use logic → Apply**.
2. On another copy add **Find by key**. Choose the gate in **Choose object** or enter a key on the node. Feed the result to **Exists** and branch before reading a property or changing a missing target. A key is unique on this map. The server resolves it at execution. Use **Self** for the current copy and the **Actor** pin for a player.
3. Search for `list vector` and choose **Constant list:vector**. In the inspector use **Add item** and enter X and Y. Add a second point. Connect the output to the list input on **For each** and its item to **Split vector**. The first index is 0. Use **For** with a count when you only need an index.
4. Add a variable and choose its scope and type. **Set Initial** supplies an initial value when missing. **Clear Initial** restores the missing value. The same fields edit typed constants and generic inputs. A list has up to 32 entries. **Append**, **Replace item** and **Remove item** return new values. Use **Set variable** to store one. Lists of references use wired values from the server.

## Build a lever and door

1. In **Map editor**, place two barrels. You need **Edit**, **Bind** and **Publish**.
2. Select the door, choose **Blueprint**, load `door.json` with **Load draft**, check it on the canvas and choose **Use logic → Apply**.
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

Collision is not saved. **On Created** restores it from the saved `open` variable. The live server refuses to close or move a solid object over a player, spawn, dock arrival or exit trigger. It checks the bounding box with room for a pony and a pixel of vertical clearance for rounding at region edges. Wire **Refused** to handle a blocked door.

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

The [SDK and Blueprint catalog](./sdk-and-blueprint.md#node-reference) lists the versions, inputs, execution paths and code counterparts.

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

The actor sees the sign. On the canvas, **Read sign** takes **Text** and the key cutter and chest take **Wood**. The graph file stores each of these inputs as `value`. Offers take **Dialogue** (1–64 characters) and **Stock** (1–99). Invalid data stops the handler. An operation can run once per actual Use, directly or after Delay. Messages, area events, timers and UI events cannot authorize it. A new Use, replacement, travel, a different character or walking out of range can invalidate a pending call. The normal Logic click cooldown is 250 ms. A successful operation sets a 500 ms cooldown.

The operation runs synchronously. An SDK caller gets the private string or null. A graph receives only **Done** or **Refused**. The server sends any reply directly to the actor. A claim can also update a name and notify eligible observers. Claims and sales belong to the copy for this map load. They survive republication and rollback while the copy remains in either saved layout. A mode-created object's ledger lasts until removal. Keep the key, capacity check and reward in the registered operation. Separate variable nodes do not make a transaction.

## Return a used object

1. Place a **Box** and choose **Blueprint**. Connect **On Use → Finish Use**. Set **Message** to `Taken` and **Seconds** to 5. Preview assumes a free return spot.
2. Apply and publish on a test map. Have one player click the box. Both players see it leave. Only the player who clicked receives the filtered message.
3. Stand on the spot for five seconds. The box waits until the spot is clear, checking once a second. Move away and use it again.

The matching TypeScript handler calls `ctx.finishUse({ message: 'Taken', respawnSeconds: 5 })`. It shares [completion and return checks](/source/src/ts/server/placement.ts.txt) with a native placement that returns the same result. Use zero seconds or omit `respawnSeconds` in code for a reply without removal. Logic accepts a nonblank message of up to 96 characters and a delay of zero or 0.1 to 3,600 seconds. The server rechecks the initiating player, range, copy and map revision, including after **Delay**. Finish Use and registered actions share one attempt per click. A second attempt takes **Refused**. Missing values on either required wire stop the handler. A blank message or an out-of-range time from a wire uses the attempt and takes **Refused**. Put dependent changes after **Done**. For inventory and one-use rewards, keep the transaction in a registered action.

An absent box keeps its reference, variables, messages, delays and timers. **Exists** remains true. Position and collision return null and cannot be changed until the box returns. The area starts empty on return. No Created or Removed event runs for temporary absence. Explicit removal or a new publication cancels the old copy's return. Reloading the map starts from the published placement. A mode-created box survives editor publication and moves with the map on resize.

The server checks the placements present when the mode finishes building the map. Moving or removing one during play keeps its startup ID, lookup key and variable addresses reserved. Leave room for its original position, collision and Use site when cropping, raising terrain or moving a boat. The mode rebuilds those objects before loading the published layout on restart. A temporary object created later releases its site on removal.

## Preview one object

Open **Blueprint** on a placed copy. Add **On Use**, **Delay** and a registered operation, then connect the execution pins in order. With Expedition's **Open locked chest**, set the value to 3. Choose **Preview**, start at On Use, set **Break at** to the chest and select **Run**. The inspector stops on that node after the simulated delay. Choose **Step** to see a bag with four wood in the first example. Choose **Reset** and try the example without a key. The refusal leaves the test bag unchanged.

The [local preview](/source/src/ts/client/logicPreview.ts.txt) compiles a copy and records at most 512 trace entries, including follow-up events. Run and Step move through the trace. An action shows its input state before its effects. A pure node shows the value it returned. Watch the current node, output pins, elapsed seconds, variables and most recent result. Set a breakpoint on a repeated node and use Run again to reach its next visit. A failing instruction stops the trace and identifies the node. **End preview**, an edit, Undo, Redo or leaving Blueprint drops the trace. Reset starts the same scenario from its initial values.

This is an isolated example. A single test player starts at the copy. A message or UI input can supply test text. Self messages, variable changes, timers and delays run locally. Other named draft objects expose their positions, collision choices and initial public values. Their event handlers do not run. Only registered examples such as the locked chest evaluate a mode rule. For other Use actions, choose whether to assume a refusal. Preview never calls a server handler or writes a save.

Objects use the installed pixel position in Preview and in Play. X rounds down to 1/32 tile and Y to 1/24 tile. Preview assumes free space, including at spawns and exits. The test copy can own 16 simultaneous spawns, 16 delayed continuations, 16 named timers and four panel names. Preview stops at 64 pending jobs. Test a publication in a disposable map for multiplayer, tick timing, map-wide limits, real permissions, inventory, terrain and occupied positions.

## Execution

- Events wait in one queue per map. A handler never runs inside another handler. At most 64 events run per pump and 256 can wait; extra events are dropped and logged.
- Execution follows one wire from each output. **Sequence** runs `first`, `second`, `third` in order.
- Data is pulled when a node needs it. Pure nodes are recomputed on every pull. AND, OR and Select evaluate only the inputs they need.
- Wires cannot form cycles. **For** and **For each** allow 64 iterations. **For each** keeps the list it started with. **Break** ends the closest loop and **Return** ends the handler.
- One event can run 512 steps. **Delay** continues the same handler later and is not allowed inside a loop. Removing or republishing the owner drops its delays and timers.
- An error stops the handler and logs the node ID. Changes made before the error stay. Missing values, division by zero, non-finite results and wrong types are errors.
- `null` means no value. It differs from `false`, `0` and `""`.

## Variables and persistence

Scopes are `object`, `map` and `player` (the current character). `public` lets other objects on the map read an object variable. **On Variable changed** is queued after the write, so a handler that writes again does not recurse. A map write also reaches other objects that declare a map variable with the same name, type and persistence. In TypeScript, declare that variable in `variables` alongside the change handler. Object and player changes notify only the writing object.

`persist` saves boolean, number, string, vector and list values to `<map>.state.json` next to the editor records, at most once a second and when the map is disposed. A crash or restart can lose the last second of changes. State uses the original version 1 addresses, up to 4,096 variables and 256 KiB. Invalid saved variables, malformed files or a conflicting change on disk stop saving and preserve the original. Back up the map and its state together. Check the log, recover the matching records and restart. An unfinished `.tmp` blocks a write. Inspect and back it up before moving it aside. A later flush retries. The SDK stores read-only snapshots of lists and vectors. Change a copy and call Set to publish a new value. Object IDs may contain colons. Avoid combining a list on one object with a variable named `list` on another whose ID extends the first. If two declarations would use the same address, the server refuses the placement before publication. Version 1 has no owner field for a saved `null`. After a cold start the first matching declaration claims an ambiguous address. Keep the original declarations when recovering such a file. Party maps keep values only for the current process. Changing a variable's type starts from its initial value and keeps the old entry. There is no other schema migration yet. Publishing the same object again keeps its persisted values. Object variables without `persist` start over. Rollback restores the layout, not the values.

**Take amount** and **Compare and set** check and change a variable in one step. Take needs a positive amount and enough stock. Integer variables require whole amounts. If rounding leaves the balance unchanged, the node follows **Refused**. For exact counts use integers. A chain containing **Delay** is not a transaction.

## Positions, collision and areas

Use **Get position** for a logic object and **Player position** for a player. Both call `ctx.position(ref)`. **Self**, **Find by key**, **Spawn** and event pins supply runtime references. Keep them opaque. A reference expires when the object leaves, even if a replacement uses its permanent ID. Player references end with travel, a character change or a disconnect. Stale or foreign references cannot address a new occupant. A position lookup returns null. A write to a player variable needs a current player. Persistent object and player values keep their original placement and character addresses.

Mode code should pass the reference returned by `add` to `start`. Its older `o:<placement ID>` form remains available for starting a placement. In graph literals replace hand-written IDs with **Find by key** or event pins. The reader retains old strings, but a raw ID does not grant access to an object or another player. Timers belong to the owner. **Delay** also rechecks the original event's player and sender and drops the continuation if either has left.

Live references work in reference variables, lists and messages between objects. **Format value** displays only `player` or `object`, even inside a list. A panel reply, text literal or character ID cannot select a player. Connect a player pin from the event or keep the reference in a nonpersistent player-typed variable. Scripted messages can carry the actual reference. Older saved reference strings remain readable as data and do not resolve to a new session. Trusted TypeScript callbacks retain their current-actor character ID alias. A graph cannot use that alias.

Positions are map tiles. Runtime position and collision changes are not saved. Only logic objects can be moved, changed or removed; players and base scenery cannot. Enabling collision or moving a solid object onto a player is refused. Spawned objects are never saved, leave with their owner and are limited to 16 per owner.

### Leave a sign

For a fixed sign, choose **Objects → Sign**, then bind **Read sign** on the copy. For a temporary sign, put **On Created → Spawn sign** on a different object. Set **Position** to an in-bounds tile vector, **Label** to `Orchard` and **Text** to `Apples are east.` Keep the **Created** reference in an object variable to move or remove it later. The same effect in an SDK handler is `ctx.spawnSign([12, 9], 'Orchard', 'Apples are east.')`.

The temporary sign is passable. Its label is public. Each visitor closer than five tiles can click for their own copy of the message. Use information intended for every visitor. The label and message are filtered and must be nonblank, at most 48 and 96 characters respectively. Invalid literal fields prevent publication. Null inputs, blank text, a long label, an out-of-bounds position or full capacity take **Refused** and return null at runtime. A wrong type from a generic wire stops the handler. All spawned objects share the same 16 places per owner. The sign leaves when the owner leaves. Preview tests creation and references locally. Check reading and range in Play.

### Areas and timers

`area` is a rectangle in tiles centred on the object. Enter and exit fire once per change, including teleport and disconnect. After publication an area starts empty, so players inside enter again.

Mode placements and published Logic objects must have distinct permanent IDs and keys. An object handle cannot fill a player variable or vice versa, including through a message or list. A default with the opposite kind reads and resets to `null`. Removing the owner invalidates retained contexts. Reads return `null`, atomic updates fail and pending delays lose their slots on the next tick if their sender or player has left.

**On Removed** runs only for **Remove**, not when publication replaces an object. Delays and timers take 0.1 to 3,600 seconds.

## Show a panel to a player

`showUi(player, name, panel)` and `hideUi(player, name)` show one panel to one connected player. The panel has a title and optional text, progress from 0 to 100, an input placeholder and a button label. Labels are plain text: the client renders them as text, never as HTML. A newer panel with the same name replaces the old one. An owner can use at most 4 panel names, and each player sees at most one panel.

In a graph, add **Show panel** or **Hide panel** with a panel name, then **On UI button or input** with `button` or `input`. The **Actor** pin supplies the player. **Show panel** accepts a title (48 characters), text (96), progress, a button label (24), an input placeholder (48) and **Enabled**. Leave an optional label empty to hide that control. Enabled defaults to true. A disabled panel cannot submit an action. On input, the event's **Value** pin supplies up to 96 characters. An unwired progress value hides the bar. Oversized dynamic values take the **Refused** output.

**Panel name** starts with a lowercase English letter. Use up to 32 letters, digits, underscores or hyphens, for example `quest-counter`. Use the same name on both nodes. Show panel version 3 and Hide panel version 2 use the SDK name check. The panel messages on the network remain at version 2.

Earlier graph versions keep their names and behavior. For example, `Counter` still takes **Refused**. The inspector warns about it. Renaming a panel node selects its current version. Check the matching node and try Preview before applying. Show panel version 1 keeps its saved literals until upgraded. From version 2 onward the editor checks active label lengths before publication. Use Undo to restore the previous node.

```ts
const panel = { title: 'Counter', text: 'Zero', progress: 40, input: 'Name', button: 'Add' };
logic.add({ id: 'box', sprite: 'barrel', x: 5, y: 6 }, {
    use: (ctx, event) => { ctx.showUi(event.actor, 'main', panel); },
    ui: {
        button: (ctx, event) => { ctx.showUi(event.actor, 'main', { ...panel, text: 'One', progress: 100 }); },
    },
});
```

The server sends the panel as owner state `uiPanel` and accepts `uiEvent` commands on the mode channel. Both messages use version 2. A submission must carry the generation of the panel that displayed its controls. An old input cannot answer a new question, even with identical labels. Upgrade the client and server together. A mismatched signature cannot open a channel. The built-in channel opens automatically when a mode has none. For a custom channel include both `uiPanelMessage(mode)` and `uiEventMessage(mode)` from [the shared contract](/source/src/ts/common/logicUi.ts.txt) alongside your messages on both sides. Register [uiClientMode](/source/src/ts/client/logicUiMode.ts.txt) with that schema and the callback that opens your other views. Leave the two panel subscriptions to the runtime. Incompatible channels decline panels. Disposal removes the runtime's subscriptions and keeps unrelated custom registrations.

Before delivery and on a command the server checks the original viewer and the live panel owner. An invalid label, progress value or oversized encoded frame returns false and keeps the previous panel. Only an enabled element on the viewer's delivered panel can trigger a handler. Reconnecting with the same character or returning to the same map requires a new panel. The panel sits below the top-right controls and takes keyboard focus when the player selects it. Escape leaves its field.

## Limits

One object's logic file is limited to 3,000 bytes so it fits the editor connection. A map holds 256 logic objects. Editing logic needs **Bind**. Logic requires at least version 3 of the map record. A raised area requires version 4. Scenery overrides require version 5. The server picks the highest version needed by either the current layout or its rollback. Back up both before upgrading.

## Not available yet

Records, UI lists and automatic migration from Use v1 remain open. Use v1 and direct bindings keep working unchanged.

Tests: [runtime](/source/src/ts/tests/server/logic.spec.ts.txt) and [publication](/source/src/ts/tests/server/mapEditor.spec.ts.txt).
