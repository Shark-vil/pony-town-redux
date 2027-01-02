# Build the token chest with Native methods

This exercise is for a fork that owns both ends of the game socket. Use the same sign, one token and two players as [the mode channel](./network-sdk.md). Here you will add three permanent request IDs and two callback IDs to a disposable build. The development report keeps its original slot. Keep your original build, server IDs and saves.

## 1. Extend the game contracts

Start from a clean [game build](./index.md#start-expedition) in a disposable copy. Follow [Meadow setup](./mode.md) for its server registration, login entry and fresh server ID. Use the map below. Start with the shipped client registrations. You do not need Meadow's SDK messages or view for this version.

Append inside `GameServer` in [common/serverContracts.ts](/source/src/ts/common/serverContracts.ts.txt), after `modeRequest`.

```ts
	@Method({ rateLimit: '2/s', serverRateLimit: '4/s', binary: [] })
	meadowReady!: () => void;
	@Method({ promise: true, rateLimit: '2/s', serverRateLimit: '4/s', binary: [] })
	meadowRoom!: () => Promise<number>;
	@Method({ promise: true, rateLimit: '2/s', serverRateLimit: '4/s', binary: [Bin.Str, Bin.U8] })
	meadowTake!: (ticket: string, expected: number) => Promise<boolean>;
```

Insert inside `GameClient` in [common/clientContracts.ts](/source/src/ts/common/clientContracts.ts.txt), after `modeMessage`.

```ts
	meadowTotals!: (ticket: string, mine: number, stock: number) => void;
	meadowNotice!: (line: string) => void;
```

In the same file insert the following lines directly after the `Method` call that registers `modeMessage`. This appends the two new callback IDs after every existing callback in both builds. Decorating the two declarations inside the class would shift the existing IDs.

```ts
Method({ binary: [Bin.Str, Bin.U8, Bin.U8] })(GameClient.prototype, 'meadowTotals');
Method({ binary: [Bin.Str] })(GameClient.prototype, 'meadowNotice');
```

Add `meadowTotals() { },` and `meadowNotice() { },` alongside `modeMessage` in [the fake client](/source/src/ts/server/controllers/fakeClientController.ts.txt). Leave the admin contracts alone.

## 2. Keep the stock on the map

Create `src/ts/server/meadow.ts`. This small example has one sign per instance. A view remembers the exact connection, character and last values sent. A lost view gets a fresh snapshot on the next valid tick.

```ts
import { randomUUID } from 'crypto';
import { canUseObject } from './entityUtils';
import { isHiddenBy } from './playerVisibility';
import type { IClient, ServerEntity, ServerMap } from './serverInterfaces';
import type { World } from './world';

interface Chest {
	target: ServerEntity;
	bags: Set<string>;
	stock: number;
	capacity: number;
}

const chests = new WeakMap<ServerMap, Chest>();
export const views = new WeakMap<IClient, { chest: Chest; character: string; ticket: string; mine: number; stock: number }>();

export function registerChest(map: ServerMap, target: ServerEntity) {
	const capacity = 1;
	chests.set(map, { target, bags: new Set(), stock: capacity, capacity });
}

function current(world: World, actor: IClient) {
	if (actor.isConnected && !actor.loading && !actor.offline && !actor.isSwitchingMap && !actor.shadowed &&
		world.clientsByAccount.get(actor.accountId) === actor && actor.pony.client === actor && world.maps.includes(actor.map))
		return chests.get(actor.map);
	return undefined;
}

export function syncMeadow(world: World, actor: IClient) {
	const chest = current(world, actor);
	const prev = views.get(actor);
	if (!chest) {
		if (prev) {
			views.delete(actor);
			if (actor.isConnected) actor.meadowTotals('', 0, 0);
		}
		return;
	}
	const character = actor.characterId;
	const mine = chest.bags.has(character) ? 1 : 0;
	const same = prev?.chest === chest && prev.character === character;
	if (same && prev.mine === mine && prev.stock === chest.stock) return;
	const ticket = same ? prev.ticket : randomUUID();
	views.set(actor, { chest, character, ticket, mine, stock: chest.stock });
	actor.meadowTotals(ticket, mine, chest.stock);
}

export function room(world: World, actor: IClient) {
	return current(world, actor)?.capacity ?? -1;
}

export function take(world: World, actor: IClient, ticket: string, expected: number) {
	const chest = current(world, actor);
	const view = views.get(actor);
	if (!chest || view?.chest !== chest || view.character !== actor.characterId || view.ticket !== ticket ||
		!chest.stock || chest.stock !== expected || chest.bags.has(actor.characterId) ||
		!canUseObject(world, actor.map, actor, chest.target)) return false;
	chest.bags.add(actor.characterId);
	chest.stock = 0;
	for (const viewer of world.clients) {
		if (current(world, viewer) === chest && !isHiddenBy(viewer, actor)) viewer.meadowNotice('Token claimed');
	}
	return true;
}
```

Use this for `src/ts/modes/meadow/server/index.ts`.

```ts
import { createMode, createSignWithText } from '../../../server/sdk';
import { registerChest } from '../../../server/meadow';

export const meadow = createMode('meadow', 16, 17, (_place, world, map) => {
	const sign = world.addEntity(createSignWithText(16, 15, 'Token chest', 'Use Take by the sign.'), map);
	sign.interactRange = 4;
	registerChest(map, sign);
});
```

In [server/world.ts](/source/src/ts/server/world.ts.txt) import `{ syncMeadow }` from `'./meadow'`. Add `syncMeadow(this, client);` just after `syncChannel(this, client);`. In [server/playerUtils.ts](/source/src/ts/server/playerUtils.ts.txt) import `{ views }` from `'./meadow'`. In `cancelInteractions` add `views.delete(client);` just after `client.pendingMapAction = undefined;`. Keep the channel close and its publication check. This clears the snapshot on travel, publication, departure and character swaps, even a switch away and back within one tick. This illustration checks one small record per player per tick. Larger modes need a measured budget.

In [server/serverActions.ts](/source/src/ts/server/serverActions.ts.txt) import `{ room, take }` from `'./meadow'`. Add these methods inside `ServerActions`. The connection supplies the actor. A capacity reply describes a moment in time and never reserves the token.

```ts
	meadowReady() {
		if (room(this.world, this.client) >= 0) this.client.meadowNotice('Ready');
	}
	async meadowRoom() {
		return room(this.world, this.client);
	}
	async meadowTake(ticket: string, expected: number) {
		return take(this.world, this.client, ticket, expected);
	}
```

## 3. Display a private pair of totals

In [client/clientActions.ts](/source/src/ts/client/clientActions.ts.txt), add these fields and methods inside `ClientActions`. Each connection receives its own bag count alongside the common stock. The server changes the ticket when the character or instance changes. An empty ticket removes the view when eligibility ends. A ticket identifies a particular view on this connection. The connection still supplies the sender.

```ts
	private meadowCharacter?: string;
	private counter?: { bar: HTMLElement; totals: HTMLElement; status: HTMLElement; ticket: string; stock: number };

	private forgetMeadow() {
		this.counter?.bar.remove();
		this.counter = undefined;
	}

	meadowNotice(line: string) {
		if (this.game.socket?.client === this && this.counter) this.counter.status.textContent = line;
	}

	meadowTotals(ticket: string, mine: number, stock: number) {
		const socket = this.game.socket;
		if (socket?.client !== this || !socket.isConnected) return;
		if (this.counter?.ticket !== ticket) this.forgetMeadow();
		if (!ticket) return;
		if (!this.counter) {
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
			const view = this.counter = { bar, totals, status, ticket, stock };
			socket.server.meadowReady();
			button.onclick = async () => {
				if (button.disabled || this.counter !== view) return;
				button.disabled = true;
				const expected = view.stock;
				try {
					status.textContent = (await socket.server.meadowTake(ticket, expected)) === true ? 'You won' : 'Claim refused';
				} catch {
					status.textContent = 'Check your totals before retrying';
				} finally {
					button.disabled = false;
				}
			};
		}
		const view = this.counter;
		view.stock = stock;
		const label = 'Bag ' + mine + ' · Chest ' + stock + '/';
		view.totals.textContent = label + '?';
		socket.server.meadowRoom().then(limit => {
			if (this.counter !== view || view.stock !== stock) return;
			if (Number.isInteger(limit) && limit >= 0 && limit <= 255) view.totals.textContent = label + limit;
			else view.status.textContent = 'Capacity unavailable';
		}, () => view.status.textContent = 'Capacity unavailable');
	}
```

Call `this.forgetMeadow();` first in `disconnected`, `mapSwitching` and `mapState`. At the start of `myEntity`, add `if (this.meadowCharacter !== characterId) this.forgetMeadow();` followed by `this.meadowCharacter = characterId;`. The server checks the current character and ticket even if a previous click is already on its way. An old promise can finish against a detached element without changing the new view.

## 4. Check the wire and play

In [protocolCompatibility.spec.ts](/source/src/ts/tests/server/protocolCompatibility.spec.ts.txt), append these expectations right after the `modeMessage` expectation, after the development block. Keep all original fixtures.

```ts
		expected.ServerActions.methods.push(['meadowReady', { rateLimit: '2/s', serverRateLimit: '4/s', binary: [] }]);
		expected.ServerActions.methods.push(['meadowRoom', { promise: true, rateLimit: '2/s', serverRateLimit: '4/s', binary: [] }]);
		expected.ServerActions.methods.push(['meadowTake', { promise: true, rateLimit: '2/s', serverRateLimit: '4/s', binary: [9, 1] }]);
		expected.ClientActions.methods.push(['meadowTotals', { binary: [9, 1, 1] }]);
		expected.ClientActions.methods.push(['meadowNotice', { binary: [9] }]);
```

1. Run `npm run build-sprites` and `npm test`. Follow [build and play](./mode.md#_4-build-and-play) to launch login and both games from that build. Reload both browsers. Old clients need to update.
2. Both players select Meadow and see **Ready**, **Bag 0** and **Chest 1/1**. The denominator is the server's answer to the capacity query. Walk over four tiles away from the sign, press **Take** and confirm that both totals stay put. Walk back.
3. Press **Take** together. One player sees **Bag 1**, the other **Bag 0**. Both see **Chest 0/1**. A later claim is refused. The temporary **Token claimed** notice can be replaced by a request result. Compare the [other Native audiences](./network.md#choose-who-receives-an-update).
4. Leave, rejoin with the same character and check for the same counts. Switch to town. The counter disappears. Restart the Meadow process to reset its in-memory stock. For a stale-click check, insert `await new Promise(resolve => setTimeout(resolve, 5000));` before the call to `meadowTake` in the button handler, rebuild and reload both clients and switch characters immediately after clicking. The old ticket must fail. Verify both characters still have **Bag 0** and that **Chest 1/1** remains. Remove the delay and rebuild. The one-way events do not restore totals.
5. Stop the test processes. Remove the extra files, imports, registration, server entry, clock, character and disconnect hooks, methods and fixture additions together. Rebuild the original checkout, restart the original servers and refresh both pages. Check town and Expedition through Play.

The Native socket correlates replies by message number. Requests must reach the server in the order the socket sends them. To simulate latency before a request, delay the call in the handler. To test replies arriving in reverse order, delay a server result after receiving the request. This fork adds one busy button and uses the socket's rate limits. If a reply never arrives, reconnect and read the next snapshot. The [mode channel](./network-sdk.md#delivery-and-errors) supplies a five-second timeout, map-bound handles and schema checks. Neither example promises a durable save.
