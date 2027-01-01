import '../lib';
import { expect } from 'chai';
import { stub, useFakeTimers } from 'sinon';
import { ClientChannel, ModeConnection } from '../../client/modeNetwork';
import { boolean, bytes, contract, finite, frame, integer, list, message, ModeReply, record, request, text } from '../../common/modeNetwork';
import { GameServer } from '../../common/serverContracts';
import { MapType } from '../../common/interfaces';
import { box } from '../../common/entities';
import { createServerMap } from '../../server/serverMap';
import { closeChannel, createChannel, receiveMode, syncChannel } from '../../server/modeNetwork';
import { IClient, ServerEntity } from '../../server/serverInterfaces';
import { updateClientCharacter } from '../../server/playerUtils';
import { World } from '../../server/world';
import { mockClient } from '../mocks';

const empty = record({});
const ready = message('meadow:ready', 1, 'command', empty);
const effect = message('meadow:effect', 1, 'event', text(20));
const count = integer(8);
const bag = message('meadow:bag', 1, 'owner', count);
const chest = message('meadow:chest', 1, 'instance', count);
const capacity = request('meadow:capacity', 1, empty, count);
const take = request('meadow:take', 1, record({ revision: integer(32) }), boolean);
const schema = contract('meadow', ready, effect, bag, chest, capacity, take);

function setup() {
	const unused = {} as any;
	const world = new World({ id: 'garden', flags: {} } as any, { id: 'meadow', install() {} },
		{ partyChanged: { subscribe() {} } } as any, unused, unused, unused, () => ({}), unused, unused);
	world.now = 1000;
	const map = createServerMap('house', MapType.None, 2, 2);
	const other = createServerMap('house', MapType.None, 2, 2);
	world.maps.push(map, other);
	const channel = createChannel(world, map, schema);
	createChannel(world, other, schema);
	function join(instance = map) {
		const frames: Parameters<IClient['modeMessage']>[] = [];
		const actor = mockClient({ map: instance, isConnected: true });
		actor.modeMessage = (...args) => frames.push(args);
		world.clients.push(actor);
		world.clientsByAccount.set(actor.accountId, actor);
		actor.pony.region = instance.regions[0];
		instance.regions[0].clients.push(actor);
		actor.regions.push(instance.regions[0]);
		const tick = () => syncChannel(world, actor);
		tick();
		const ticket = frames[0][0];
		const call = (seq: number, id: string, value: unknown, version = 1) =>
			receiveMode(world, actor, frame([ticket, seq, id, version, value]), 'request');
		return { actor, frames, ticket, call, tick };
	}
	return { world, map, channel, a: join(), b: join(), outside: join(other) };
}

describe('Mode network', () => {
	it('counts a live mode command as player activity without counting sync, invalid frames or replays', () => {
		const { channel, world, a } = setup();
		channel.on(ready, () => {});
		a.actor.lastPacket = 100;
		a.tick();
		const send = (seq: number, body: unknown) =>
			receiveMode(world, a.actor, frame([a.ticket, seq, ready.id, ready.version, body]), 'command');
		send(1, { extra: true });
		expect(a.actor.lastPacket).equal(100);
		send(2, {});
		expect(a.actor.lastPacket).equal(world.now);
		world.now += 1000;
		send(2, {});
		expect(a.actor.lastPacket).equal(world.now - 1000);
	});

	it('uses strict readers for bounded typed values', () => {
		const signed = integer(8, true);
		const data = record({ n: signed, f: finite, l: list(boolean, 2), t: text(2), b: bytes(3) });
		const valid = { n: -128, f: 1.5, l: [false], t: 'я', b: [0, 255] };
		expect(data.read(valid)).deep.equal(valid);
		for (const change of [{ n: -129 }, { n: 128 }, { n: 1.1 }, { f: Infinity }, { l: [0] }, { l: [true, false, true] },
			{ b: [256] }, { b: [0, 1, 2, 3] }, { t: 'foo' }, { actor: 'forged' }]) {
			expect(() => data.read({ ...valid, ...change })).to.throw();
		}
		expect(() => record({ a: record({ b: record({ c: record({ d: data }) }) }) })).to.throw();
		expect(() => contract('meadow', ready, ready)).to.throw();
		expect(() => contract('town', ready)).to.throw();
		expect(() => frame('雪'.repeat(342))).to.throw();
	});
	it('uses the Native UTF-8 byte size for non-BMP text at the frame limit', () => {
		const atLimit = '🌲'.repeat(255) + 'xx';
		expect(frame(atLimit)).equal(JSON.stringify(atLimit));
		expect(() => frame(atLimit + 'a')).to.throw();
	});
	it('filters one, list, instance, nearby and world using current membership and visibility', () => {
		const { channel, a, b, outside } = setup();
		const foreign = setup().a;
		channel.send(a.actor, a.actor, effect, 'private');
		channel.send(a.actor, [a.actor, b.actor, b.actor, outside.actor, foreign.actor], effect, 'team');
		channel.send(a.actor, 'nearby', effect, 'near');
		b.actor.regions.length = 0;
		channel.send(a.actor, 'nearby', effect, 'moved');
		channel.send(a.actor, 'instance', effect, 'here');
		channel.send(a.actor, 'world', effect, 'all');
		b.actor.hides.add(a.actor.accountId);
		outside.actor.isSwitchingMap = true;
		channel.send(a.actor, 'world', effect, 'hidden');
		const received = (who: typeof a) => who.frames.slice(1).map(f => JSON.parse(f[3]));
		expect(received(a)).deep.equal(['private', 'team', 'near', 'moved', 'here', 'all', 'hidden']);
		expect(received(b)).deep.equal(['team', 'near', 'here', 'all']);
		expect(received(outside)).deep.equal(['all']);
		expect(received(foreign)).empty;
	});
	it('revokes a ticket even if the close fails and retries the close before a new handshake', () => {
		const { channel, a, b } = setup();
		channel.on(capacity, () => 1);
		expect(a.call(1, capacity.id, {})).eql({ data: '1' });
		const broken = stub(a.actor, 'modeMessage').throws(new Error('missed close'));
		a.actor.loading = true;
		a.tick();
		a.actor.loading = false;
		expect(a.call(2, capacity.id, {})).eql({ error: 'refused' });
		channel.send(b.actor, a.actor, effect, 'flash');
		expect(broken.calledOnce).true;
		broken.restore();
		a.tick();
		expect(a.frames[1]).eql([a.ticket, 2, '', '']);
		expect(a.frames[2][0]).not.equal(a.ticket);
		expect(a.frames[2].slice(1)).eql([0, 'meadow', schema.signature]);
	});
	it('drops a failed effect only for its recipient and closes other sessions after a failed disposal frame', () => {
		const { channel, a, b } = setup();
		const original = a.actor.modeMessage;
		a.actor.modeMessage = () => { throw new Error('unreachable'); };
		channel.send(b.actor, 'instance', effect, 'flash');
		expect(b.frames.at(-1)!.slice(2)).eql([effect.id, '"flash"']);
		channel.dispose();
		expect(b.frames.at(-1)!.slice(2)).eql(['', '']);
		a.actor.modeMessage = original;
		a.tick();
		expect(a.frames.slice(1).map(f => f.slice(2))).eql([['', '']]);
	});

	it('revokes the old ticket and clears owner state on a character round trip between ticks', () => {
		const { channel, a, b } = setup();
		const original = a.actor.character;
		original.name = a.actor.characterName;
		b.actor.character.name = b.actor.characterName;
		channel.on(capacity, () => 1);
		channel.state(bag, id => id === original._id.toString() ? 7 : 1);
		a.tick();
		updateClientCharacter(a.actor, b.actor.character);
		updateClientCharacter(a.actor, original);
		expect(a.call(1, capacity.id, {})).deep.equal({ error: 'refused' });
		expect(a.frames.slice(1)).deep.equal([[a.ticket, 1, bag.id, '7'], [a.ticket, 2, '', '']]);
		a.tick();
		const ticket = a.frames[3][0];
		expect(ticket).not.equal(a.ticket);
		expect(a.frames[4]).deep.equal([ticket, 1, bag.id, '7']);
		expect(a.call(2, capacity.id, {})).deep.equal({ error: 'refused' });
	});
	it('keeps per-connection inbound, per-ID and delivery budgets across a new ticket', () => {
		const { world, a, channel } = setup();
		channel.on(ready, () => undefined);
		channel.on(capacity, () => 1);
		channel.on(take, () => true);
		const command = (ticket: string, n: number) =>
			receiveMode(world, a.actor, frame([ticket, n, ready.id, 1, {}]), 'command');
		for (let n = 1; n <= 4; n++) expect(command(a.ticket, n)).deep.equal({ data: '' });
		for (let n = 0; n < 8; n++) channel.send(a.actor, a.actor, effect, 'ok');
		closeChannel(a.actor);
		a.tick();
		const ticket = a.frames.at(-1)![0];
		expect(ticket).not.equal(a.ticket);
		expect(command(ticket, 1)).deep.equal({ error: 'refused' });
		const call = (n: number, id = capacity.id, input = {}) =>
			receiveMode(world, a.actor, frame([ticket, n, id, 1, input]), 'request');
		for (let n = 2; n <= 4; n++) expect(call(n)).deep.equal({ data: '1' });
		expect(call(5, take.id, { revision: 1 })).deep.equal({ error: 'refused' });
		for (let n = 0; n < 8; n++) channel.send(a.actor, a.actor, effect, 'over');
		expect(a.frames.filter(f => f[2] === effect.id)).length(8);
		world.now += 1000;
		expect(command(ticket, 6)).deep.equal({ data: '' });
		expect(call(7, take.id, { revision: 1 })).deep.equal({ data: 'true' });
		channel.send(a.actor, a.actor, effect, 'again');
		expect(a.frames.at(-1)![3]).equal('"again"');
	});
	it('uses the connection as sender, rejects replays, wrong directions, versions, bad frames and stale tickets', () => {
		const { world, a, channel } = setup();
		let calls = 0;
		const off = channel.on(ready, actor => { expect(actor).equal(a.actor); calls++; });
		const send = (seq: number) => receiveMode(world, a.actor, frame([a.ticket, seq, ready.id, 1, {}]), 'command');
		expect(send(1)).deep.equal({ data: '' });
		expect(send(1)).deep.equal({ error: 'refused' });
		expect(a.call(2, ready.id, {})).deep.equal({ error: 'refused' });
		expect(a.call(3, 'constructor', {})).deep.equal({ error: 'refused' });
		expect(a.call(4, capacity.id, {}, 2)).deep.equal({ error: 'version' });
		for (const data of ['[', 'x'.repeat(1025), frame([a.ticket, 5, ready.id, 1, { sender: 2 }])])
			expect(receiveMode(world, a.actor, data, 'command')).deep.equal({ error: 'refused' });
		expect(send(6)).deep.equal({ error: 'refused' });
		world.now += 1000;
		off();
		expect(send(7)).deep.equal({ error: 'refused' });
		channel.on(ready, () => { calls++; });
		closeChannel(a.actor);
		a.tick();
		expect(send(8)).deep.equal({ error: 'refused' });
		expect(calls).equal(1);
	});
	it('requires a positive finite range for every targeted request', () => {
		const { world, map, a, b, channel } = setup();
		const target = world.addEntity(box(1, 1), map);
		channel.on(capacity, () => 1, target);
		for (const [i, range] of [undefined, 0, NaN, Infinity].entries()) {
			target.interactRange = range;
			expect(a.call(i + 1, capacity.id, {})).deep.equal({ error: 'refused' });
		}
		target.interactRange = -1;
		expect(b.call(1, capacity.id, {})).deep.equal({ error: 'refused' });
		target.interactRange = 4;
		expect(b.call(2, capacity.id, {})).deep.equal({ data: '1' });
	});
	it('does not add tick work when a map channel is replaced', () => {
		const { world, map, channel } = setup();
		channel.dispose();
		const controllers = map.controllers.length;
		for (let i = 0; i < 20; i++) createChannel(world, map, schema).dispose();
		expect(map.controllers.length).equal(controllers);
	});
	it('commits once in range, snapshots only the owner, clears on loss and resynchronizes on return', () => {
		const { world, map, a, b, outside, channel } = setup();
		const target = box(1, 1) as ServerEntity;
		target.interactRange = 4;
		world.addEntity(target, map);
		const limit = 1;
		let stock = limit;
		const balances = new Map<string, number>();
		const off = channel.state(bag, id => balances.get(id) || 0);
		channel.state(chest, () => stock);
		channel.on(capacity, () => limit);
		channel.on(take, (actor, { revision }) => {
			if (revision !== 1 || !stock) return false;
			balances.set(actor.characterId, 1);
			stock--;
			return true;
		}, target);
		a.tick(); b.tick(); outside.tick();
		for (const player of [a, b]) expect(player.call(1, capacity.id, {})).deep.equal({ data: '1' });
		expect(a.call(2, take.id, { revision: 1 })).deep.equal({ data: 'true' });
		expect(b.call(2, take.id, { revision: 1 })).deep.equal({ data: 'false' });
		for (const player of [a, b]) expect(player.call(3, capacity.id, {})).deep.equal({ data: '1' });
		a.tick(); b.tick(); outside.tick();
		expect(a.frames.slice(1).map(f => f.slice(2))).deep.equal([[bag.id, '0'], [chest.id, '1'], [bag.id, '1'], [chest.id, '0']]);
		expect(b.frames.slice(1).map(f => f.slice(2))).deep.equal([[bag.id, '0'], [chest.id, '1'], [chest.id, '0']]);
		expect(outside.frames).length(1);
		a.actor.pony.x = 10;
		expect(a.call(4, take.id, { revision: 1 })).deep.equal({ error: 'refused' });
		a.actor.shadowed = true;
		a.tick();
		expect(a.frames.at(-1)!.slice(2)).deep.equal(['', '']);
		a.actor.shadowed = false;
		a.tick();
		expect(a.frames.at(-2)!.slice(2)).deep.equal([bag.id, '1']);
		off(); a.tick();
		expect(a.frames.at(-1)!.slice(2)).deep.equal([bag.id, '']);
		channel.dispose();
		expect(a.frames.at(-1)!.slice(2)).deep.equal(['', '']);
	});
	it('rejects changed schemas and disposes the view and listeners once per map', () => {
		let closed = 0;
		const seen: (number | undefined)[] = [];
		const connection = new ModeConnection([{ schema, open(channel) {
			channel.on(bag, n => seen.push(n));
			return () => closed++;
		} }]);
		const deliver = (n: number, id: string, data: string) => connection.receive({} as GameServer, 't', n, id, data);
		expect(deliver(0, 'meadow', 'wrong')).false;
		for (let i = 0; i < 20; i++) {
			deliver(0, 'meadow', schema.signature);
			deliver(2, bag.id, '4');
			deliver(1, bag.id, '5');
			connection.close();
			connection.close();
		}
		expect(closed).equal(20);
		expect(seen).deep.equal(Array(20).fill([4, undefined]).flat());
	});
	it('ignores stale snapshots per field without discarding another field in flight', () => {
		const seen: (number | undefined)[] = [];
		const c = new ClientChannel(schema, 'test', {} as GameServer, new Set(), []);
		c.on(chest, n => seen.push(n));
		c.on(bag, n => seen.push(n));
		c.receive(4, chest.id, '0');
		c.receive(3, bag.id, '1');
		c.receive(2, chest.id, '2');
		c.receive(5, bag.id, '');
		c.receive(3, bag.id, '1');
		expect(seen).deep.equal([0, 1, undefined]);
		c.close();
	});
	it('rotates changing state over the send budget and clears removed readers first', () => {
		const { world, map, channel, a } = setup();
		channel.dispose();
		const fields = Array.from({ length: 13 }, (_, i) => message('meadow:v' + i, 1, 'owner', count));
		const net = createChannel(world, map, contract('meadow', ...fields));
		const remove = fields.map(m => net.state(m, () => world.now / 1000));
		a.tick();
		world.now += 1000;
		a.tick();
		expect(a.frames.some(f => f[2] === fields[12].id && f[3] === '2')).true;
		remove[12]();
		world.now += 1000;
		const first = a.frames.length;
		a.tick();
		expect(a.frames[first].slice(2)).deep.equal([fields[12].id, '']);
	});
	it('cleans every observer and the view even after callback errors', () => {
		const error = stub(console, 'error');
		try {
			let cleared = 0;
			const connection = new ModeConnection([{ schema, open(c) {
				c.on(bag, () => { throw new Error('private data'); });
				c.on(chest, () => cleared++);
				return () => { cleared++; throw new Error('private data'); };
			} }]);
			connection.receive({} as GameServer, 't', 0, schema.mode, schema.signature);
			connection.close();
			connection.close();
			expect(cleared).equal(2);
			expect(error.callCount).equal(2);
			expect(JSON.stringify(error.args)).not.contain('private data');
		} finally { error.restore(); }
	});
	it('shares a byte budget across map changes', () => {
		const large = message('meadow:big', 1, 'command', record({ x: text(512), y: text(512) }));
		const shared = contract('meadow', large);
		let channel: ClientChannel;
		const c = new ModeConnection([{ schema: shared, open(net) { channel = net; return () => {}; } }]);
		const send = () => {
			c.receive(Object.assign(new GameServer(), { modeCommand() {} }), 't'.repeat(36), 0, shared.mode, shared.signature);
			channel.send(large, { x: 'a'.repeat(470), y: 'b'.repeat(470) });
		};
		send(); send();
		expect(send).to.throw('busy');
	});
	it('closes invalid Native replies as version errors without retaining pending work', async () => {
		const clock = useFakeTimers();
		try {
			const outstanding = new Set<Promise<unknown>>();
			for (const result of [{ error: '' }, { error: 'unexpected' }, { data: '1', error: 'refused' },
				{ data: '2', other: 0 }, { data: -1 }, [], null, 1]) {
				const server = { modeCommand() {}, modeRequest: async () => result as ModeReply };
				const c = new ClientChannel(schema, 't', server, outstanding, []);
				await expect(c.call(capacity, {})).rejectedWith('version');
				expect(outstanding.size).equal(0);
				expect(clock.countTimers()).equal(0);
			}
		} finally { clock.restore(); }
	});
	it('matches reversed results, bounds unfinished Native calls and ignores late replies', async () => {
		const clock = useFakeTimers();
		try {
			const replies: ((result: ModeReply) => void)[] = [];
			const server = { modeCommand() {}, modeRequest: () => new Promise<ModeReply>(resolve => replies.push(resolve)) };
			const outstanding = new Set<Promise<unknown>>();
			const c = new ClientChannel(schema, 't', server, outstanding, []);
			const first = c.call(capacity, {}), second = c.call(capacity, {});
			replies[1]({ data: '2' }); replies[0]({ data: '1' });
			expect(await Promise.all([first, second])).deep.equal([1, 2]);
			const timed = c.call(capacity, {});
			clock.tick(5001);
			await expect(timed).rejectedWith('timeout');
			const rest = [c.call(capacity, {}), c.call(capacity, {}), c.call(capacity, {})];
			await expect(c.call(capacity, {})).rejectedWith('busy');
			c.close();
			for (const p of rest) await expect(p).rejectedWith('disconnect');
			for (const reply of replies) reply({ data: '3' });
			await Promise.resolve();
			expect(outstanding.size).equal(0);
			expect(clock.countTimers()).equal(0);
		} finally { clock.restore(); }
	});
});
