# SDK and Blueprint

<script setup>
import { data } from './catalog.data'
const pins = values => values.map(p => p.name + ' (' + p.type + ')').join(', ')
</script>

Start with a [lever and door](./logic.md#build-a-lever-and-door) or a [locked chest](./blueprint.md). Use the [node reference](#node-reference) to look up a stable ID or find a code callback. In the editor, search for a title, an ID or a member such as `compareAndSet`.

## Use the same graph from code

In a mode under `src/ts/modes/meadow/index.ts`, put the imports at module scope and the remaining statements inside the builder that receives `world` and `map`. The helpers come from [the public SDK](/source/src/ts/server/sdk.ts.txt). Use a map with **Read sign** registered and free space at (5, 6). Call the installer once for each new map.

```ts
import { compileGraph, createLogicNode, logicCatalog, logicError, mapLogic } from '../../server/sdk'
import type { LogicGraph } from '../../server/sdk'

const operations = world.mode.operations
const id = 'use:core.readSign'
if (!logicCatalog(operations).some(entry => entry.id === id)) throw new Error('Register Read sign first')
const sign = createLogicNode('sign', id, operations)
sign.values = { value: 'The orchard is north.' }
const graph: LogicGraph = {
	schema: 2, types: 1, variables: [],
	nodes: [createLogicNode('click', 'event.use'), sign],
	execution: [['click.next', 'sign.in']], values: [],
}
const issue = logicError(graph, operations)
if (issue) throw new Error(issue.message)
const runtime = mapLogic(world, map)
const ref = runtime.add({ id: 'trail', sprite: 'barrel', x: 5, y: 6 }, compileGraph(graph, undefined, operations))
runtime.start([ref])
```

With a matching build, use the barrel in range. Only the actor sees the sign text. In Blueprint, connect the **Run** arrow on **On Use** to **Run** on **Read sign**. Enter the same line beside **Text**. [Try a wired text input](./logic.md#connect-an-event-to-an-action). These paths share the [registered operation](./logic.md#registered-use-operations). Edit and Bind are required to author a graph. Publish controls installation. A TypeScript builder is trusted startup code. A client cannot install one.

Export a complete schema 2 binding as `{ graph, key?, area? }`. Preserve its graph versions, placement ID, key and area when editing a copy. A direct Use or schema 1 binding can stay in its original format. Import it through the matching controls behind **Blueprint**. Keep the original file if a registration is missing. A compiled callback, closure, native class or arbitrary TypeScript function cannot be recovered as graph source.

## What has a counterpart

The following inventory covers the [SDK entry point](/source/src/ts/server/sdk.ts.txt) and the two exported classes. The generated list below covers every node in the opposite direction. Code-only items remain gaps even when an editor gesture or a narrower node covers part of the task.

| Public SDK | How to use it and what remains code-only |
| --- | --- |
| `createMode` | Installs a public map with a spawn and builder. Static mode registration, constructors, map admission and builder callbacks require code. |
| `createInteractions`, `Interactions`, `Place`, `group`, `GroupPlace`, `UseResult`, `PrepareUse` | Bind a map-local placement and return a private message, optional `respawnSeconds` or a deferred commit. Register a group to give each copy its own state and automatic returns. [Finish Use](./logic.md#return-a-used-object) shares the private reply and clear-spot return. The graph can delay authorized Use. The native placement factory, callback receiving a character ID, general deferred commit and delays outside the Logic limits require code. |
| `createSignWithText`, `placePlatforms` | Create an unplaced sign with an optional entity factory, or paint walkable platforms at build time. [Spawn sign](./logic.md#leave-a-sign) uses the standard sign and the same private read action, with filtered text, passable collision and an owner. The unplaced entity, custom factory and pixel-rectangle platform painter require code. |
| `MapOperation`, `RegisteredOperation` | Public ID, label, versions, argument, field, bounds, help and one-use flag feed all Use editors. Registration, `run` and `onClaim` remain server code. A graph may invoke only a registered operation on the current mode. |
| `mapLogic`, `MapLogic`, `LogicPlacement` | Get a runtime for a map. Its `constructor`, `map`, `add`, `addGraph`, `start`, `conflict`, `entity`, `panelsSize`, `clearAuthored`, `initialize`, `update`, `flush` and `dispose` are host operations. Use `addGraph` to install a schema 2 graph and offer its source as a local copy in the map inspector. Published objects share add and start. Spawn creates a decoration. Spawn sign creates an interactive child. Remove uses the same retirement path as `remove`. A graph cannot construct the runtime, inspect an engine entity or install arbitrary behavior. |
| `Behavior`, `Handler`, `LogicEvent`, `LogicContext`, `UiPanel` | `variables` supplies declarations. Named handlers and all context members appear below. Only relevant `actor`, `source` and `value` ports are available for new connections. Actors and owners expire. A graph receives execution outcomes from Use. The SDK can also examine the private reply. |
| `CombatDefinitions` | A map builder calls `registerCombat` once with starting health, spawn points, NPC appearances and weapons. Enter combat requires the actor’s Use on that object. Compare the [two running examples](./survival.md#try-the-practice-signs) and [authority and limits](./survival.md#register-combat-on-a-map). |
| `standardWeapons`, `Weapon` | Import the pistol, rifle and bat or extend the catalogue with typed definitions. Each mode chooses what to issue. See [adding a weapon](./survival.md#add-a-weapon-to-a-mode) for the attack and display paths. |
| `Value`, `Variable`, `Vector`, `ValueType`, `ScalarType`, `Scope` | Boolean, safe integer, finite number, short string, two-component vector, reference or list. Initial values use the declared type. Scope is object, map or player. Public reads require an object declaration. See [persistence and recovery](./logic.md#variables-and-persistence). |
| `LogicGraph`, `LogicNode`, `PortType`, `GraphIssue`, `Trace`, `logicCatalog`, `createLogicNode`, `logicError`, `compileGraph` | Inspect, create, validate and compile schema 2 in code. The canvas uses the same definitions. Graphs cannot compile or register other graphs. The code counterpart of a pure expression or a flow instruction without a context method is the compiled graph. There is no separate standalone SDK function for every expression. |
| `createChannel`, `ModeChannel`, `privateNotice` | Install the one registered map channel. [Expose a private text event](./network-sdk.md#send-an-event-from-blueprint) with `privateNotice`. The registered Use action calls `send` for its actor. The `schema`, `on`, `state` and `dispose` methods or settings still require code. Keep the unsubscribe callbacks. Custom commands, requests, replies, other events and audiences have no general node. Graphs can use the built-in private [panel pair](./logic.md#show-a-panel-to-a-player) and object messages. Session dispatch and the channel constructor are internal. |

The canvas alone supplies selection, layout, undo, draft files and keyboard editing. It adds no privileged server operation. The [engine index](./reference.md#change-the-engine-in-a-fork) separately covers world and map construction, clocks, entity registries, movement, travel, controllers, inventory modules, collision, sockets, visibility, chat, parties, account storage, admin and client rendering. These trusted implementations require deliberate adapters. A node cannot traverse native properties, execute code, or access an account, database or process.

## Node reference

Generated from the [same definitions](/source/src/ts/common/logicCatalog.ts.txt) as the inspector. Town registers **Read sign**. Expedition adds **Cut a key**, **Key trader** and **Open locked chest**. The mode builder controls availability. All live handlers execute on the server. An unregistered operation or incompatible version fails validation. Blank required fields in a new draft need author input.

The table uses the IDs from graph files. The [canvas](/source/src/ts/components/shared/map-editor/graphPin.ts.txt) labels the `next` output and the `in` input **Run**. Named paths such as `true`, `false`, `done` and `refused` keep their names. Registered operations label the `value` input with their argument name, such as **Text** or **Wood**.

Data inputs use the types shown below. A declared variable specializes a generic value port. A missing value is `null`. Find, reads and position queries may return it. Required arithmetic, list and text operations stop on a missing operand. Connect **Is missing** or **Exists** before dependent effects. A bad dynamic input stops the current handler and records its failing node. Committed effects stay committed. Use **Refused** when offered for a normal denial. See [budgets and order](./logic.md#execution), [areas and references](./logic.md#positions-collision-and-areas) and [ownership](./logic.md#show-a-panel-to-a-player).

<table>
<thead><tr><th>Node and version</th><th>Data and execution</th><th>Code and behavior</th></tr></thead>
<tbody>
<tr v-for="node in data" :key="node.id">
<td><strong>{{ node.title }}</strong><br><code>{{ node.id }}</code> v{{ node.version }}<br>{{ node.kind }}</td>
<td>
<div v-if="node.name">Name · {{ node.name }}</div>
<div v-if="node.defaults">Draft · <code>{{ JSON.stringify(node.defaults) }}</code></div>
<div v-if="node.inputs.length">In · {{ pins(node.inputs) }}</div>
<div v-if="node.outputs.length">Out · {{ pins(node.outputs) }}</div>
<div v-if="node.execution.length">Then · {{ node.execution.join(', ') }}</div>
</td>
<td><code>{{ node.member }}</code><br>{{ node.help }}</td>
</tr>
</tbody>
</table>
