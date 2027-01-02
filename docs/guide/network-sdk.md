# Build a mode channel

Give Meadow a chest with one token. Two players can ask how much the chest holds and compete for the token. The server sends everyone in the instance the current stock. Each player sees only their own bag.

Use [a disposable Meadow server](./mode.md) through step 3. Stop the server group. Work from the game root. Keep the server registration and change the `garden` description to `One shared token. Progress resets on restart.` Create the following files under `src/ts/modes/meadow/`. These examples replace the server-only greeting.

## 1. Share one schema

Create `shared/messages.ts`. Each ID belongs to this mode. Direction, version and both readers travel together in the [contract source](/source/src/ts/common/modeNetwork.ts.txt). See the <a href="/engine/modules/common_modeNetwork.html" target="_self">shared helpers</a> for message and field types.

```ts
import { boolean, contract, integer, message, record, request, text } from '../../../common/modeNetwork';

const empty = record({});
const count = integer(8);
export const ready = message('meadow:ready', 1, 'command', empty);
export const notice = message('meadow:notice', 1, 'event', text(48));
export const room = request('meadow:room', 1, empty, count);
export const take = request('meadow:take', 1, record({ expected: count }), boolean);
export const bag = message('meadow:bag', 1, 'owner', count);
export const chest = message('meadow:chest', 1, 'instance', count);
export const schema = contract('meadow', ready, notice, room, take, bag, chest);
```

`integer(16, true)` accepts signed 16-bit values. The other widths are 8 and 32. Use `finite` for fractions, `boolean` for flags, `text(48)` for up to 48 UTF-16 units, `bytes(16)` for an array of up to 16 octets and `list(count, 8)` for up to eight counts. Records require exactly the declared keys. The limits are four nested containers, 16 fields per record, 128 list items, 512 text units, 24 messages and a 2,048-character signature. The 1,024-byte frame budget still applies, including the request envelope. Non-ASCII text can take more than one byte per character.

## 2. Own the transfer on the server

Replace `server/index.ts`. The <a href="/api/classes/ModeChannel.html" target="_self">server channel</a> lasts for this map. See [how the server checks a request](/source/src/ts/server/modeNetwork.ts.txt). The target comes from the server. Set a positive, finite `interactRange`. Passing the target to `on` makes the server check the live object and its range before running the handler. Use the actor for additional game permissions. Keep the check and commit synchronous.

```ts
import { createChannel, createMode, createSignWithText } from '../../../server/sdk';
import { bag, chest, notice, ready, room, schema, take } from '../shared/messages';

export const meadow = createMode('meadow', 16, 17, (_place, world, map) => {
	const target = world.addEntity(createSignWithText(16, 15, 'Token chest', 'Use Take by the sign.'), map);
	target.interactRange = 4;
	const net = createChannel(world, map, schema);
	const bags = new Map<string, number>();
	const owned = (id: string) => bags.get(id) || 0;
	const capacity = 1;
	let stock = capacity;
	net.state(bag, owned);
	net.state(chest, () => stock);
	net.on(ready, actor => { net.send(actor, actor, notice, 'Ready'); });
	net.on(room, () => capacity);
	net.on(take, (actor, { expected }) => {
		if (stock !== expected || stock === 0 || owned(actor.characterId)) return false;
		bags.set(actor.characterId, 1);
		stock--;
		net.send(actor, 'instance', notice, 'Token claimed');
		return true;
	}, target);
});
```

Try one line at a time inside the ready handler. Replace `actor` in the second argument with `[actor, actor]` for one deduplicated delivery, `'nearby'` for subscribers to the actor's region, `'instance'` for this map or `'world'` for ready sessions across maps in this world using the same contract object. To test a selected team, pass its server-owned client list. Lists stay on this instance. Hidden pairs and players in transit are excluded. Never take a sender or recipients from the payload.

## 3. Show the current values

Prefer built-in controls? Follow [Show a counter](./panel.md) and [Handle a button](./button.md) for the same server. Choose one client implementation.

Create `client/index.ts`. The <a href="/engine/classes/client_modeNetwork.ClientChannel.html" target="_self">client channel</a> opens after the map loads. Its [source](/source/src/ts/client/modeNetwork.ts.txt) shows how the socket matches replies. Register listeners immediately. They receive the initial state and later changes. The view stays inside the game's normal hidden-UI container.

```ts
import type { ClientMode } from '../../../client/modeNetwork';
import { bag, chest, notice, ready, room, schema, take } from '../shared/messages';

export const meadowClient: ClientMode = {
	schema,
	open(net) {
		const bar = document.createElement('div');
		bar.className = 'position-absolute start-50 translate-middle-x bg-dark text-white p-1';
		Object.assign(bar.style, {
			top: 'calc(48px + env(safe-area-inset-top))', width: 'max-content', maxWidth: '90%', overflowWrap: 'anywhere',
		});
		const totals = document.createElement('span');
		const status = document.createElement('output');
		const button = document.createElement('button');
		button.className = 'btn btn-sm btn-primary mx-1';
		button.textContent = 'Take';
		bar.append(totals, button, status);
		document.querySelector('#app-game')!.append(bar);
		let mine: number | undefined;
		let stock: number | undefined;
		let capacity: number | undefined;
		let busy = false;
		function draw() {
			totals.textContent = 'Bag ' + (mine ?? '?') + ' · Chest ' + (stock ?? '?') + '/' + (capacity ?? '?');
			button.disabled = busy || stock === undefined;
		}
		net.on(bag, value => { mine = value; draw(); });
		net.on(chest, value => {
			stock = value;
			draw();
			if (value !== undefined) net.call(room, {}).then(limit => {
				capacity = limit;
				draw();
			}, () => status.textContent = 'Capacity unavailable');
		});
		net.on(notice, value => status.textContent = value);
		draw();
		try { net.send(ready, {}); } catch { status.textContent = 'Ready event skipped'; }
		button.onclick = async () => {
			if (busy || stock === undefined) return;
			const expected = stock;
			busy = true;
			draw();
			try {
				status.textContent = await net.call(take, { expected }) ? 'You won' : 'Empty or bag full';
			} catch (error) {
				status.textContent = String(error);
			} finally {
				busy = false;
				draw();
			}
		};
		return () => { button.onclick = null; bar.remove(); };
	},
};
```

In [modes/runtime.ts](/source/src/ts/modes/runtime.ts.txt), import `meadowClient` from `'./meadow/client'` and append it to the existing list as `export const clientModes: ClientMode[] = [survivalClient, townClient, meadowClient];`. Register sprite views and artwork checks in [modes/client.ts](/source/src/ts/modes/client.ts.txt). Sprite generation loads that catalogue before the asset revision manifest exists.

## 4. Test, diagnose and remove

1. Use the [build and launch commands](./mode.md#_4-build-and-play), then select Meadow through Play. Use the token checks here in place of the original greeting. Both players start with **Bag 0** and **Chest 1/1**. The first number is replicated stock. The second comes from a read-only capacity request on each stock change. Move more than four tiles away and press **Take**. Expect `refused` and unchanged counts. Return to the sign.
2. Press **Take** together. Expect one **Bag 1**, one **Bag 0** and both **Chest 0/1**. Swap characters. The old handle closes, the sign still has capacity one and the new character has its own bag. Rejoin using the same character. The latest values return. A one-time event does not replay. Restarting the process resets this example.
3. [Build the Native equivalent](./network-native.md) or compare [Native requests](./network-rpc.md) and [recipient paths](./network-state.md). Use [the focused fixtures](/source/src/ts/tests/server/modeNetwork.spec.ts.txt) for hidden players, another instance, stale calls and late replies.
4. Remove the Meadow client import and its array entry. Keep `survivalClient`. [Remove Meadow](./mode.md#_5-undo-the-example), rebuild and rejoin the original servers. Keep their IDs and database.

### Delivery and errors

Play checks the coordinated build stamp. On map entry the client compares the complete schema before opening the view. Increment the affected message version when its meaning changes. Rebuild and restart all processes and reload browsers for any contract, handler or registration edit. Rule reload does not change this API.

Commands and effects have no acknowledgement. The server accepts up to eight inbound messages per connection in each one-second window, four per ID, subject to the existing socket limits. Changing maps or characters closes the old view and rotates the ticket. The connection keeps its traffic limits across that change. The client reserves at most 2,048 bytes in a rolling second for mode traffic, including eight bytes per frame for overhead. Additional calls fail with `busy`. All traffic shares the Native 4,000-byte/s transfer limit. Heavy concurrent Native input can still disconnect the socket. It sends up to twelve state updates and events combined per second per client, with events allowed only in the first eight slots. Events can be dropped. State coalesces to the latest value. Keep state readers cheap and free of side effects. A failed reader clears its old display. If sending to one viewer throws, the next sync retries the opening, the latest state or its removal as the budget allows. A closing ticket stops accepting requests immediately. A missed close does not halt travel or player cleanup. Publication still drops a recipient whose connection fails. Transient events are never replayed.

A refusal can mean range, identity, invalid data or budget. A version error calls for a coordinated rebuild. A timeout after five seconds leaves the result unknown. Check current state before a retry. The server drops repeated and stale calls. Each client tracks the most recent sequence per message ID, so a later chest snapshot cannot suppress a bag update. A new call can still repeat the same operation. The example checks expected stock and never restocks. Use a durable operation ID for retryable persistent purchases. Four unresolved Native calls per socket cause `busy` until a reply or disconnect frees a slot. On travel or disconnect the channel rejects pending calls, clears observers and runs the view cleanup.

For a rule with a shorter lifetime than its map, keep the returned function. For example, replace the bag registration with `const stopBag = net.state(bag, owned);` and call `stopBag()` to clear the count. The same pattern removes `on` handlers on either side. Call `net.dispose()` on the server to close the entire map channel early. Map teardown does this automatically.

## Send an event from Blueprint

For this optional trial keep Meadow installed after step 3. Give map authors a hint they can send to the player using a particular copy. Keep the token and bag rules unchanged.

1. In `shared/messages.ts` add `export const hint = message('meadow:hint', 1, 'event', text(48));` before the schema. Append `hint` to the list in `contract`. In both `client/index.ts` and `server/index.ts` add `hint` to the import from `../shared/messages`.
2. After `net.on(notice, …)` in the client, add `net.on(hint, value => status.textContent = 'Hint · ' + value);`. Use a separate label for authored text. Never interpret it as HTML or as proof of a transfer.
3. In the server file import `mapLogic` and `privateNotice` from the SDK alongside `createMode`. Above the builder define `const tip = privateNotice('meadow.tip', 'Show a tip', hint);`. Change `export const meadow = createMode(` to `const base = createMode(`. After the builder add `export const meadow = { ...base, operations: [tip] };`.
4. To compare with TypeScript, paste this example just after `const net = createChannel(world, map, schema);` inside the builder.

```ts
const logic = mapLogic(world, map);
const guide = logic.add({ id: 'guide', sprite: 'barrel', label: 'Guide', x: 14.5, y: 18.5 }, {
	use(ctx) {
		ctx.run(tip.id, hint.version, 1, { value: 'Try the sign.' });
	},
});
logic.start([guide]);
```

Rebuild both sides. Join the new Meadow in two Play sessions. Use **Guide** from nearby. Expect **Hint · Try the sign.** on just that player's bar. With Edit, Bind and Publish, place a barrel at (17.5, 18.5). In **Blueprint**, connect the **Run** arrows of **On Use** and **Show a tip**, set **Text** to `Try the sign.`, choose **Use logic** and **Apply**. Publish, then have the other player use the new barrel. Only that player's bar should change. Neither bag nor stock changes. Direct Use and Use v1 offer the same registered operation. Roll back the publication before removing the mode.

[The factory](/source/src/ts/server/mapActions.ts.txt) accepts a text event and takes its version and maximum length, capped at 96 UTF-16 units. Keep the operation ID stable and increment the event version for a new reader or meaning. Supply nonblank text. The server filters links and swearing, checks the original player and range, and requires the same message in this map's open channel. A missing or replaced registration, closed session or full event budget can refuse the action. Like other events, a hint has no receipt. **Done** means the server accepted the action. Delivery can still fail after commit. Graphs cannot choose an audience or access other messages by name.
