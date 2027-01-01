import '../lib';
import { expect } from 'chai';
import { PARTY_LIMIT } from '../../common/constants';
import { barrel } from '../../common/entities';
import { frame, Message } from '../../common/modeNetwork';
import { EntityFlags } from '../../common/interfaces';
import { obstruction } from '../../common/trace';
import { selectMode } from '../../modes/server';
import { makeArena } from '../../modes/survival/server/layout';
import { search } from '../../modes/survival/server/path';
import { startRun } from '../../modes/survival/server/run';
import { fire, kit, ready, roster, shop, wave } from '../../modes/survival/shared/messages';
import { activeChannel, receiveMode, syncChannel } from '../../server/modeNetwork';
import { IClient, ServerMap } from '../../server/serverInterfaces';
import { NotificationService } from '../../server/services/notification';
import { PartyService } from '../../server/services/party';
import { loadTerrain } from '../../server/terrain';
import { resolveDestination, World } from '../../server/world';
import { mockClient } from '../mocks';

describe('Zombie Survival', () => {
	let world: World;
	let lobby: ServerMap;
	let parties: PartyService;
	const notices = new NotificationService();

	before(() => loadTerrain());
	beforeEach(() => {
		const unused = {} as any;
		parties = new PartyService(notices, () => { });
		const server = { id: 'trial', mode: 'survival', flags: {} } as const;
		world = new World(server as any, selectMode(server), parties, unused, unused, notices, () => ({}), unused,
			{ stats: () => ({}) } as any);
		world.mode.install(world);
		world.initialize(1000);
		lobby = world.getMainMap();
	});
	afterEach(() => parties.dispose());

	function tick(ms = 100) {
		world.update(ms, world.now + ms);
		for (const c of world.clients) c.loading = false;
	}

	function join() {
		const c = mockClient({ map: lobby, isConnected: true, lastPacket: 1000 });
		Object.assign(c.pony, { id: 0, x: 16, y: 17, flags: EntityFlags.Movable });
		Object.assign(c.camera, { w: 600, h: 400 });
		world.clients.push(c);
		world.clientsByAccount.set(c.accountId, c);
		world.addEntity(c.pony, lobby);
		const values = new Map<string, string>();
		let ticket = '', sequence = 0;
		c.modeMessage = (token, seq, key, data) => {
			if (!seq || !key) values.clear();
			ticket = token;
			if (seq && key) values.set(key, data);
		};
		function read<T>(m: Message<'owner' | 'instance', T>) {
			syncChannel(world, c);
			const json = values.get(m.id);
			if (!json) throw new Error('Missing ' + m.id);
			return m.data.read(JSON.parse(json));
		}
		function send<T>(m: Message<'command' | 'request', T>, value: T) {
			return receiveMode(world, c, frame([ticket, ++sequence, m.id, m.version, value]), m.kind);
		}
		return { c, read, send, vote(value = true) { return send(ready, { value, revision: read(roster).revision }); } };
	}

	function invite(a: IClient, b: IClient) {
		parties.invite(a, b);
		notices.acceptNotification(b, b.notifications[0].id);
		expect(b.party).equal(a.party).and.not.undefined;
	}

	it('invalidates votes even when a party adds and removes a member between two ticks', () => {
		const a = join(), b = join(), c = join();
		invite(a.c, b.c);
		a.vote();
		expect(b.read(roster).ready).eql([a.c.pony.id]);
		expect(c.read(roster).ready).empty;
		const stale = a.read(roster).revision;
		invite(a.c, c.c);
		parties.leave(c.c);
		a.send(ready, { revision: stale, value: true });
		expect(b.read(roster).ready).empty;
		b.vote();
		b.vote(false);
		expect(a.read(roster).ready).empty;
		b.c.loading = true;
		a.vote();
		expect(a.read(roster).present).equal(1);
		expect(world.maps).length(1);
	});

	it('freezes two concurrent rosters and checks admission again when travel completes', () => {
		const a = join(), b = join(), c = join(), d = join();
		invite(a.c, b.c);
		invite(c.c, d.c);
		a.vote();
		c.vote();
		expect(world.mapSwitchQueue).empty;
		b.vote();
		d.vote();
		const [, first, second] = world.maps;
		expect(first.instance).not.equal(second.instance);
		expect(resolveDestination(world, first.id, c.c)).undefined;
		parties.leave(b.c);
		const outside = join();
		expect(world.switchToMap(outside.c, first, 16, 16)).false;
		d.c.shadowed = true;
		tick();
		expect(a.read(wave).phase).equal('Joining');
		tick();
		tick();
		tick();
		tick();
		expect(a.c.map).equal(first);
		expect(b.c.map).equal(first);
		expect(c.c.map).equal(second);
		expect(d.c.map).equal(lobby);
		expect(d.c.isSwitchingMap).false;
		expect(a.read(wave).players).equal(2);
		expect(c.read(wave).players).equal(1);
		expect(world.switchToMap(c.c, first, 16, 16)).false;
	});

	it('allocates distinct clear positions for a full roster and caps the first wave', () => {
		const players = Array.from({ length: PARTY_LIMIT }, join);
		startRun(world, lobby, players.map(p => p.c), 'full');
		const seats = new Set<string>();
		for (const { x, y, map } of world.mapSwitchQueue) {
			expect(obstruction(map, { x, y }, { x, y })).undefined;
			seats.add([x, y].join(','));
		}
		expect(seats.size).equal(PARTY_LIMIT);
		for (let i = 0; i <= PARTY_LIMIT; i++) tick();
		expect(players[0].read(wave)).include({ phase: 'Prepare', players: PARTY_LIMIT });
		tick(20000);
		expect(players[0].read(wave).left).equal(12);
	});

	it('charges the buyer only after both sections are clear and keeps the other instance untouched', () => {
		const a = join(), b = join(), c = join();
		invite(a.c, b.c);
		a.vote();
		b.vote();
		c.vote();
		for (let i = 0; i < 5; i++) tick();
		expect(a.read(kit)).include({ hp: 100, credits: 40, ammo: 12, weapon: 'pistol' });
		expect(b.read(kit).shopping).false;
		expect(c.read(kit).shopping).false;
		const buy = (item: string) => a.send(shop, { item, round: 1 });
		const blocked = (client: IClient) => !!obstruction(client.map, { x: 8, y: 16 }, { x: 12, y: 16 });
		buy('open');
		expect(a.read(kit).shopping).true;
		b.c.pony.x = 10;
		buy('west');
		expect(a.read(kit).credits).equal(40);
		expect(a.read(kit).reply).contain('clear');
		expect(blocked(a.c)).false;
		b.c.pony.x = 16;
		buy('west');
		buy('west');
		expect(a.read(kit).credits).equal(20);
		expect(a.read(kit).reply).contain('Already');
		expect(b.read(kit).credits).equal(40);
		expect(blocked(b.c)).true;
		expect(blocked(c.c)).false;
		tick(1100);
		buy('ammo');
		buy('east');
		expect(a.read(kit)).include({ credits: 10, ammo: 20, reply: 'Not enough credits.' });
		a.c.pony.x = 8;
		buy('ammo');
		expect(a.read(kit)).include({ credits: 10, ammo: 20, reply: 'Move closer to the supply crate.' });
		expect(b.read(kit).ammo).equal(12);
	});

	it('resumes A* around the cabin, searches to exhaustion, then reopens a passage after a breach', () => {
		const { map, defenses } = makeArena(world, 'test');
		world.maps.push(map);
		const start = { x: 6, y: 16 }, goal = { x: 16, y: 16 };
		const route = () => {
			const work = search(map, start, goal);
			for (let i = 0; i < 1500; i++) {
				const result = work.next();
				if (result.done) return result.value;
			}
			throw new Error('Unbounded search');
		};
		expect(defenses.barricade('west')).undefined;
		const path = route()!;
		expect(path.some(p => p.x > 22)).true;
		path.forEach((p, i) => expect(obstruction(map, i ? path[i - 1] : start, p)).undefined);
		expect(defenses.barricade('east')).undefined;
		expect(route()).null;
		const hit = obstruction(map, start, goal)!;
		for (let i = 0; i < 5; i++) expect(defenses.strike(hit)).true;
		expect(obstruction(map, start, goal)).undefined;
		expect(route()).not.empty;
		expect(defenses.strike(hit)).false;
		const prop = world.addEntity(barrel(10, 16), map);
		expect(defenses.barricade('west')).equal('The entrance is blocked.');
		expect(defenses.strike(obstruction(map, start, goal)!)).false;
		world.removeEntity(prop, map);
		const outside = { x: 14.5, y: 8 }, inside = { x: 14.5, y: 16 };
		const wall = obstruction(map, outside, inside)!;
		for (let i = 0; i < 3; i++) expect(defenses.strike(wall)).true;
		expect(obstruction(map, outside, inside)).undefined;
	});

	it('wins by firing through the real channel and rejects a different arena’s target', () => {
		const a = join(), b = join();
		a.vote();
		b.vote();
		tick();
		tick();
		tick();
		tick(20000);
		tick();
		const first = a.read(wave).targets[0], second = b.read(wave).targets[0];
		const shoot = (id: number) => {
			const target = world.getEntityById(id)!;
			a.send(fire, { weapon: 'pistol', target: id, x: target.x, y: target.y });
		};
		expect(first).not.equal(second);
		shoot(second);
		expect(a.read(kit).ammo).equal(12);
		for (let i = 0; i < 250 && a.read(wave).phase === 'Defend'; i++) {
			tick();
			const id = a.read(wave).targets[0];
			if (id && i % 6 === 0) shoot(id);
		}
		expect(a.read(wave).phase).equal('Victory');
		expect(a.read(kit).ammo).equal(6);
		expect(b.read(kit).ammo).equal(12);
		tick(5100);
		expect(a.c.map).equal(lobby);
		expect(a.read(roster).ready).empty;
	});

	it('breaches the first reachable barricade and charges the entire party once per death', () => {
		const a = join(), b = join();
		invite(a.c, b.c);
		a.vote();
		b.vote();
		tick();
		tick();
		tick();
		a.read(kit);
		for (const item of ['open', 'west', 'east']) a.send(shop, { item, round: 1 });
		expect(a.read(kit).credits).equal(0);
		b.c.pony.x = 18;
		b.c.pony.y = 19;
		tick(20000);
		expect(a.read(wave).phase).equal('Defend');
		for (let i = 0; i < 450 && a.read(kit).hp && b.read(kit).hp; i++) tick();
		const [dead, alive] = a.read(kit).hp ? [b, a] : [a, b];
		expect(dead.read(kit).hp).equal(0);
		expect(alive.read(kit).hp).greaterThan(0);
		expect(a.read(kit).credits).equal(0);
		expect(b.read(kit).credits).equal(35);
		expect(a.read(wave)).include({ phase: 'Defend', penalty: 5 });
		const target = world.getEntityById(dead.read(wave).targets[0])!;
		dead.send(fire, { target: target.id, x: target.x, y: target.y, weapon: 'pistol' });
		dead.send(shop, { item: 'open', round: 1 });
		expect(dead.read(kit)).include({ ammo: 12, shopping: false });
		for (let i = 0; i < 350 && alive.read(kit).hp; i++) tick();
		expect(b.read(kit).credits).equal(30);
		expect(alive.read(wave)).include({ phase: 'Defeat', left: 0 });
		expect(world.getEntityById(target.id)).undefined;
	});

	it('returns to an unready lobby and releases channels and entities, also on abandonment', () => {
		const a = join(), b = join();
		a.vote();
		b.vote();
		const [, first, second] = world.maps;
		const prop = first.regions.flatMap(r => r.entities)[0];
		world.sparseUpdate(world.now);
		expect(world.maps).length(3);
		tick();
		tick();
		world.leaveClient(b.c);
		world.sparseUpdate(world.now);
		expect(world.maps).not.include(second);
		expect(activeChannel(second)).undefined;
		expect(a.read(wave).phase).equal('Prepare');
		tick(21000);
		expect(a.read(wave).phase).equal('Defend');
		for (let i = 0; i < 350 && a.read(wave).phase === 'Defend'; i++) tick();
		expect(a.read(wave).phase).equal('Defeat');
		tick(5100);
		expect(a.c.map).equal(lobby);
		expect(a.read(roster).ready).empty;
		world.sparseUpdate(world.now);
		expect(world.maps).length(1);
		expect(activeChannel(first)).undefined;
		expect(world.getEntityById(prop.id)).undefined;
	});
});
