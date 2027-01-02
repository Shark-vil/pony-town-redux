import '../lib';
import { expect } from 'chai';
import { isStaticCollision, updatePosition } from '../../common/collision';
import { PARTY_LIMIT } from '../../common/constants';
import { barrel } from '../../common/entities';
import { isPonyFallen } from '../../common/entityUtils';
import { logicUiMessages } from '../../common/logicUi';
import { frame, Message } from '../../common/modeNetwork';
import { EntityFlags, EntityState } from '../../common/interfaces';
import { obstruction } from '../../common/trace';
import { distance } from '../../common/utils';
import { selectMode } from '../../modes/server';
import { makeArena } from '../../modes/survival/server/layout';
import { approaches } from '../../modes/survival/server/routes';
import { cordon, gates, sides } from '../../modes/survival/shared/district';
import { search } from '../../modes/survival/server/path';
import { rules, wavePlan, waves } from '../../modes/survival/server/rules';
import { startRun } from '../../modes/survival/server/run';
import { arms, equipment, fire, kit, maxAttackers, ready, roster, schema, shop, shot, strike, wave } from '../../modes/survival/shared/messages';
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
		return { c, read, send, values, vote(value = true) { return send(ready, { value, revision: read(roster).revision }); } };
	}

	function invite(a: IClient, b: IClient) {
		parties.invite(a, b);
		notices.acceptNotification(b, b.notifications[0].id);
		expect(b.party).equal(a.party).and.not.undefined;
	}

	for (const name of ['Blueprint practice', 'SDK practice']) {
		it(name + ' moves and shoots one owned target, ignores stale input and cancels on travel', () => {
			const { panel, event } = logicUiMessages(schema)!;
			const a = join(), b = join();
			const replies: string[] = [];
			a.c.update = (_off, _on, _data, _regions, lines) => replies.push(...lines.map(line => line[1]));
			const named = (label: string) => lobby.regions.flatMap(r => r.entities).find(e => e.name === label);
			const sign = named(name)!;
			const use = (player = a) => sign.interact!(sign, player.c);
			use();
			const target = named('Target')!;
			expect(target.y).equal(15);
			const { generation } = a.read(panel);
			expect(a.read(panel)).include({ title: name, button: 'Cancel' });
			use(b);
			expect(b.c.saysQueue.map(s => s[1])).eql(['No clear shot. Try again near the stand.']);
			b.read(roster);
			expect(b.values.get(panel.id)).not.ok;
			const cancel = { generation, value: '', element: 'button' };
			b.send(event, cancel);
			for (let i = 0; i < 12; i++) tick();
			expect(target.y).equal(16);
			a.send(event, cancel);
			expect(named('Target')).undefined;
			use();
			const current = a.read(panel).generation;
			expect(current).not.equal(generation);
			a.send(event, cancel);
			for (let i = 0; i < 20; i++) tick();
			expect(a.read(panel).generation).equal(current);
			expect(replies).empty;
			expect(a.values.has(shot.id)).false;
			const dummy = named('Target')!;
			for (let i = 0; i < 11; i++) tick();
			expect(named('Target')).undefined;
			expect(shot.data.read(JSON.parse(a.values.get(shot.id)!))).eql({
				player: a.c.pony.id, weapon: 'pistol', x: dummy.x, y: dummy.y, wall: false,
				hits: [{ target: dummy.id, x: dummy.x, y: dummy.y, lethal: true }],
			});
			expect(replies).eql(['Target down!']);
			a.read(roster);
			expect(a.values.get(panel.id)).not.ok;
			use();
			expect(named('Target')).ok;
			a.vote();
			tick();
			tick();
			tick(3100);
			expect(named('Target')).undefined;
			expect(a.read(kit)).include({ hp: 100, ammo: 12, credits: 40 });
			expect(replies).eql(['Target down!']);
		});
	}

	it('unblocks all parties waiting for the same disconnected invitee', () => {
		const a = join(), b = join(), c = join();
		parties.invite(a.c, c.c);
		parties.invite(b.c, c.c);
		expect(a.read(roster).pending).true;
		expect(b.read(roster).pending).true;
		c.c.offline = true;
		world.leaveClient(c.c);
		parties.clientDisconnected(c.c);
		expect(a.read(roster).pending).false;
		expect(b.read(roster).pending).false;
		expect(c.c.notifications).empty;
		expect(parties.parties).empty;
		a.vote();
		b.vote();
		expect(world.maps).length(3);
	});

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

	it('fits a full party with all five weapons and maximum-width IDs and angles in one snapshot', () => {
		const groups = ['bat', 'axe', 'pistol', 'rifle', 'piercer'].map(weapon => ({
			weapon, players: [] as number[], angles: [] as number[],
		}));
		for (let i = 0; i < PARTY_LIMIT; i++) {
			const group = groups[i % groups.length];
			group.players.push(0xffffffff - i);
			group.angles.push(255);
		}
		expect(frame(equipment.data.read(groups)).length).at.most(1024);
	});

	it('allocates distinct clear positions for a full roster and bounds concurrent spawns', () => {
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
		tick(waves[0].prepare);
		expect(players[0].read(wave).left).equal(4 + PARTY_LIMIT - 1);
		for (let i = 0; i < 80; i++) tick();
		expect(players[0].read(wave).targets.length).within(13, maxAttackers);
	});

	it('increases every wave and party size within the live, time and message limits', () => {
		expect(waves.map(w => w.prepare / 1000)).eql([40, 30, 30, 30, 30, 30, 40]);
		expect(waves.map(w => w.count)).eql([4, 6, 9, 12, 15, 21, 29]);
		for (let round = 1; round <= waves.length; round++) {
			for (let players = 1; players <= PARTY_LIMIT; players++) {
				const { count, limit, interval, duration } = wavePlan(round, players);
				if (players > 1) expect(count).greaterThan(wavePlan(round, players - 1).count);
				if (round > 1) expect(count).greaterThan(wavePlan(round - 1, players).count);
				expect(limit).at.most(maxAttackers);
				expect(count).at.most(255);
				expect(duration).within(count * (interval + 100) + 30000, 120000);
				expect(duration).greaterThan(Math.ceil(count / limit) * 15000);
			}
		}
	});

	it('keeps the four street routes and their lines of fire clear of scenery', () => {
		const { map } = makeArena(world, 'lanes');
		for (const side of sides) {
			const lane = approaches[side].map(([x, y]) => ({ x, y }));
			const [start] = lane;
			expect(Math.hypot(start.x - Math.max(cordon.left, Math.min(start.x, cordon.right)),
				start.y - Math.max(cordon.top, Math.min(start.y, cordon.bottom)))).at.least(5);
			let previous = start;
			for (const point of [...lane, gates[side], { x: 32, y: 24 }]) {
				expect(distance(previous, point), side).at.most(8);
				expect(obstruction(map, previous, point), side + ' ' + JSON.stringify(previous)).undefined;
				previous = point;
			}
		}
	});

	it('keeps enough revival positions that no defender can occupy two at once', () => {
		const { map } = makeArena(world, 'full');
		const spots = rules.spawns.cabin.map(([x, y]) => ({ x, y })).filter(p => !obstruction(map, p, p));
		expect(spots.length).at.least(PARTY_LIMIT);
		for (const at of spots) {
			const occupied = spots.filter(p => Math.abs(p.x - at.x) <= 1.6 && Math.abs(p.y - at.y) <= .8);
			expect(occupied).eql([at]);
		}
	});

	it('keeps flying defenders reachable on the same ground as the horde', () => {
		const { map } = makeArena(world, 'hover');
		const reachable = map.regions.flatMap(r => r.entities).filter(e =>
			e.x >= cordon.left && e.x < cordon.right && e.y >= cordon.top && e.y < cordon.bottom);
		expect(reachable.filter(e => e.colliders?.some(c => !c.tall))).empty;
		const lamp = { x: 30.55, y: 29.45 };
		expect(obstruction(map, lamp, lamp)).undefined;
	});

	it('keeps a prepaid kit until the buyer is beside a clear entrance and never charges twice', () => {
		const a = join();
		a.vote();
		for (let i = 0; i < 5; i++) tick();
		const buy = (item: string) => a.send(shop, { item, round: 1 });
		buy('open');
		buy('boards');
		expect(a.read(kit)).include({ boards: true, near: '', credits: 20, shopping: false });
		buy('west');
		expect(a.read(kit).reply).contain('closer');
		a.c.pony.x = gates.west.x;
		buy('west');
		expect(a.read(kit)).include({ boards: true, near: 'west', west: 'Move clear of the doorway.' });
		tick(1100);
		a.c.pony.x = gates.west.x + 2;
		buy('west');
		expect(a.read(kit)).include({ boards: false, credits: 20, reply: 'Built the west barricade.' });
		buy('east');
		expect(a.read(kit).credits).equal(20);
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
		const blocked = (client: IClient) => !!obstruction(client.map, { x: 24, y: 24 }, { x: 28, y: 24 });
		buy('open');
		expect(a.read(kit).shopping).true;
		b.c.pony.x = gates.west.x;
		buy('west');
		expect(a.read(kit).credits).equal(40);
		expect(a.read(kit).reply).contain('clear');
		expect(blocked(a.c)).false;
		b.c.pony.x = 32;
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
		a.c.pony.x = 24;
		buy('ammo');
		expect(a.read(kit)).include({ credits: 10, ammo: 20, reply: 'Move closer to the supply crate.' });
		expect(b.read(kit).ammo).equal(12);
	});

	it('resumes A* around the cabin, searches to exhaustion, then reopens a passage after a breach', () => {
		const { map, defenses } = makeArena(world, 'test');
		world.maps.push(map);
		const start = { x: 22.5, y: 24 }, goal = { x: 32, y: 24 };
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
		expect(path.some(p => p.y < gates.north.y || p.y > gates.south.y || p.x > gates.east.x)).true;
		path.forEach((p, i) => expect(obstruction(map, i ? path[i - 1] : start, p)).undefined);
		for (const side of ['east', 'north', 'south'] as const) expect(defenses.barricade(side)).undefined;
		expect(route()).null;
		const hit = obstruction(map, start, goal)!;
		for (let i = 0; i < 5; i++) expect(defenses.strike(hit)).true;
		expect(obstruction(map, start, goal)).undefined;
		expect(route()).not.empty;
		expect(defenses.strike(hit)).false;
		const prop = world.addEntity(barrel(24, 24), map);
		expect(defenses.barricade('west')).equal('The entrance is blocked.');
		expect(defenses.strike(obstruction(map, start, goal)!)).false;
		world.removeEntity(prop, map);
		const outside = { x: 33.5, y: 31 }, inside = { x: 33.5, y: 28.5 };
		const wall = obstruction(map, outside, inside)!;
		for (let i = 0; i < 3; i++) expect(defenses.strike(wall)).true;
		expect(obstruction(map, outside, inside)).undefined;
	});

	function defend(a: ReturnType<typeof join>, missEvery = 0, reaction = 0) {
		let hit, fired = 0, misses = 0;
		for (let i = 0; i < 500 && a.read(wave).phase === 'Defend'; i++) {
			tick();
			const { range, cooldownMs } = rules.weapons[a.read(kit).weapon];
			if (i % (Math.ceil(cooldownMs / 100) + reaction)) continue;
			// Match the panel's nearest visible target when several lanes reach the counter together.
			const target = a.read(wave).targets.map(id => world.getEntityById(id)!)
				.sort((l, r) => distance(a.c.pony, l) - distance(a.c.pony, r)).find(t =>
					t && distance(a.c.pony, t) <= range && !obstruction(a.c.map, a.c.pony, t, false));
			if (target) {
				const miss = missEvery && (fired + 1) % missEvery === 0;
				const result = a.send(fire, { weapon: a.read(kit).weapon, target: miss ? 0 : target.id,
					x: miss ? 38 : target.x, y: miss ? 19 : target.y });
				if ('data' in result) {
					fired++;
					hit = shot.data.read(JSON.parse(result.data));
					if (!hit.hits.length) misses++;
				}
			}
		}
		if (missEvery) expect(misses).at.least(5);
		return hit;
	}

	it('wins all seven waves with misses and reaction time, refuses early and stale purchases, and rejects another arena’s target', () => {
		const a = join(), b = join();
		a.vote();
		b.vote();
		tick();
		tick();
		tick();
		a.read(kit);
		a.send(shop, { item: 'open', round: 1 });
		a.send(shop, { item: 'rifle', round: 1 });
		expect(a.read(kit)).include({ weapon: 'pistol', credits: 40, reply: 'The rifle unlocks in wave 2.' });
		tick(waves[0].prepare - 1000);
		expect(a.read(wave)).include({ phase: 'Prepare', seconds: 1 });
		tick(1000);
		tick();
		expect(a.read(wave).targets).empty;
		expect(a.read(wave).left).equal(4);
		for (let i = 0; i < 17; i++) tick();
		const first = a.read(wave).targets[0], second = b.read(wave).targets[0];
		const shoot = (id: number) => {
			const target = world.getEntityById(id)!;
			a.send(fire, { weapon: 'pistol', target: id, x: target.x, y: target.y });
		};
		expect(first).not.equal(second);
		shoot(second);
		expect(a.read(kit).ammo).equal(12);
		expect(a.values.has(shot.id)).false;
		expect(a.c.map.state.environment!.pausedAt).greaterThan(20);
		expect(lobby.state.environment).undefined;
		const last = defend(a)!.hits[0];
		expect(last.lethal).true;
		const body = world.getEntityById(last.target)!;
		expect(isPonyFallen(body)).true;
		expect(body).include({ vx: 0, vy: 0, advance: undefined });
		expect(a.read(wave).targets).not.include(last.target);
		expect(a.read(wave)).include({ phase: 'Prepare', round: 2 });
		expect(a.c.map.state.environment!.pausedAt).lessThan(20);
		expect(a.read(kit)).include({ credits: 80, ammo: 12 });
		expect(b.read(kit).ammo).equal(12);
		expect(b.values.has(shot.id)).false;
		a.send(shop, { item: 'open', round: 2 });
		a.send(shop, { item: 'rifle', round: 1 });
		expect(a.read(kit).credits).equal(80);
		a.send(shop, { item: 'ammo', round: 2 });
		expect(a.read(kit).ammo).equal(20);
		a.send(shop, { item: 'rifle', round: 2 });
		expect(a.read(kit)).include({ credits: 30, weapon: 'rifle', ammo: 24 });
		expect(a.read(equipment).find(g => g.weapon === 'rifle')!.players).eql([a.c.pony.id]);
		tick(4100);
		expect(world.getEntityById(last.target)).undefined;
		tick(waves[1].prepare - 4100);
		expect(defend(a)!.hits[0].lethal).true;
		expect(a.read(wave)).include({ phase: 'Prepare', round: 3 });
		a.send(shop, { item: 'open', round: 3 });
		a.send(shop, { item: 'piercer', round: 3 });
		expect(a.read(kit)).include({ credits: 10, weapon: 'piercer', ammo: 30 });
		a.send(shop, { item: 'ammo', round: 3 });
		expect(a.read(kit)).include({ credits: 0, ammo: 38 });
		for (let round = 3; round <= waves.length; round++) {
			expect(a.read(wave)).include({ phase: 'Prepare', round });
			if (round > 3) {
				a.send(shop, { item: 'open', round });
				a.send(shop, { item: 'ammo', round });
			}
			tick(waves[round - 1].prepare);
			expect(a.read(wave).left).equal(waves[round - 1].count);
			if (round === waves.length) defend(a, 4, 2);
			else defend(a);
		}
		expect(a.read(wave).phase).equal('Victory');
		expect(a.c.map.state.environment!.pausedAt).lessThan(6);
		expect(a.read(kit).ammo).greaterThan(0);
		tick(5100);
		expect(a.c.map).equal(lobby);
		expect(a.read(roster).ready).empty;
	});

	it('keeps a free melee attack after every round in the pistol has been fired', () => {
		const a = join();
		a.vote();
		tick();
		tick();
		tick();
		tick(waves[0].prepare);
		for (let i = 0; i < 12; i++) {
			a.send(fire, { weapon: 'pistol', target: 0, x: 38, y: 19 });
			for (let j = 0; j < 5; j++) tick();
		}
		expect(a.read(kit)).include({ hp: 100, ammo: 0, weapon: 'pistol' });
		a.send(shop, { item: 'switch', round: 1 });
		expect(a.read(kit)).include({ weapon: 'bat', credits: 40, ammo: 0 });
		let hit = false;
		for (let i = 0; i < 150 && !hit; i++) {
			tick();
			const enemy = a.read(wave).targets.map(id => world.getEntityById(id)!).find(e => distance(a.c.pony, e) < 1.7);
			if (enemy) {
				const result = a.send(fire, { weapon: 'bat', target: enemy.id, x: enemy.x, y: enemy.y });
				hit = 'data' in result && shot.data.read(JSON.parse(result.data)).hits.length === 1;
			}
		}
		expect(hit).true;
		expect(a.read(kit)).include({ credits: 40, ammo: 0 });
	});

	it('shows strikes on a sealed doorway and bites only in the attacking arena', () => {
		const a = join(), b = join();
		a.vote();
		b.read(roster);
		tick();
		tick();
		tick();
		for (const item of ['open', 'west', 'east']) a.send(shop, { item, round: 1 });
		tick(waves[0].prepare);
		for (let i = 0; i < 160 && !a.values.has(strike.id); i++) tick();
		const wall = strike.data.read(JSON.parse(a.values.get(strike.id)!));
		expect(wall).include({ wall: true, broken: false });
		expect(a.read(wave).targets).include(wall.zombie);
		for (let i = 0; i < 100 && !JSON.parse(a.values.get(strike.id)!).broken; i++) tick();
		expect(JSON.parse(a.values.get(strike.id)!)).include({ wall: true, broken: true });
		for (let i = 0; i < 250 && a.read(kit).hp === 100; i++) tick();
		expect(a.read(kit).hp).lessThan(100);
		expect(strike.data.read(JSON.parse(a.values.get(strike.id)!))).include({ wall: false, x: a.c.pony.x, y: a.c.pony.y });
		expect(b.values.has(strike.id)).false;
	});

	it('shares the latest armed unicorn bearing only with visible teammates', () => {
		const a = join(), b = join();
		a.c.pony.canMagic = true;
		invite(a.c, b.c);
		a.vote();
		b.vote();
		tick();
		tick();
		tick();
		a.read(equipment);
		a.send(arms.aim, 64);
		const group = () => b.read(equipment).find(g => g.weapon === 'pistol')!;
		const angle = (c: IClient) => group().angles[group().players.indexOf(c.pony.id)];
		expect(angle(a.c)).equal(64);
		a.send(arms.aim, 200);
		a.send(arms.aim, 192);
		b.send(arms.aim, 127);
		tick(310);
		expect(angle(a.c)).equal(192);
		expect(angle(b.c)).equal(0);
		a.c.hides.add(b.c.accountId);
		expect(group().players).eql([b.c.pony.id]);
		expect(group().angles).eql([0]);
	});

	it('respawns a spectator on clear ground and scopes equipment and flashes to visible teammates', () => {
		const a = join(), b = join();
		invite(a.c, b.c);
		a.vote();
		b.vote();
		tick();
		tick();
		tick();
		expect(b.read(equipment).find(g => g.weapon === 'pistol')!.players).members([a.c.pony.id, b.c.pony.id]);
		// Stagger the two attacks so a survivor can finish the wave after the west side falls.
		for (const item of ['open', 'west', 'east']) b.send(shop, { item, round: 1 });
		expect(b.read(kit).credits).equal(0);
		a.c.hides.add(b.c.accountId);
		expect(b.read(equipment).find(g => g.weapon === 'pistol')!.players).eql([b.c.pony.id]);
		// The second player covers the first from the back of the shop.
		Object.assign(b.c.pony, { x: 32, y: 19 });
		tick(waves[0].prepare);
		for (let i = 0; i < 220 && a.read(kit).hp; i++) tick();
		expect(a.read(kit).hp).equal(0);
		expect(isPonyFallen(a.c.pony)).true;
		const enemy = b.read(wave).targets.map(id => world.getEntityById(id)!)
			.sort((left, right) => distance(b.c.pony, left) - distance(b.c.pony, right))[0];
		const channel = activeChannel(b.c.map)!;
		for (let i = 0; i < 8; i++) channel.send(b.c, b.c, strike, { zombie: enemy.id, x: 31, y: 24, wall: false, broken: false });
		expect(b.c.lastPacket).lessThan(world.now);
		const result = b.send(fire, { weapon: 'pistol', x: enemy.x, y: enemy.y, target: enemy.id });
		expect(b.c.lastPacket).equal(world.now);
		expect('data' in result && shot.data.read(JSON.parse(result.data)).hits[0].target).equal(enemy.id);
		expect(b.values.has(shot.id)).false;
		expect(a.values.has(shot.id)).false;
		a.c.hides.clear();
		defend(b);
		expect(a.values.has(shot.id)).true;
		expect(a.read(wave)).include({ phase: 'Prepare', round: 2 });
		expect(a.read(kit)).include({ hp: 100, credits: 75, ammo: 20, reply: 'Wave cleared · +40 credits, +8 rounds.' });
		expect(isPonyFallen(a.c.pony)).false;
		expect(obstruction(a.c.map, a.c.pony, a.c.pony)).undefined;
		expect(a.read(equipment).find(g => g.weapon === 'pistol')!.players).members([a.c.pony.id, b.c.pony.id]);
	});

	it('can reach the southern edge of the cabin past the rubble when both gates are boarded', () => {
		const a = join();
		a.vote();
		tick();
		tick();
		tick();
		for (const item of ['open', 'west', 'east']) a.send(shop, { item, round: 1 });
		expect(a.read(kit).credits).equal(0);
		Object.assign(a.c.pony, { x: 32, y: 28 });
		tick(waves[0].prepare);
		for (let i = 0; i < 450 && a.read(kit).hp === 100; i++) tick();
		expect(a.read(kit).hp).lessThan(100);
	});

	it('still breaches a sealed cabin when the target paces across a tile boundary', () => {
		const a = join();
		a.vote();
		tick();
		tick();
		tick();
		for (const item of ['open', 'west', 'east']) a.send(shop, { item, round: 1 });
		const blocked = (x: number) => obstruction(a.c.map, { x: x - 1, y: 24 }, { x: x + 1, y: 24 });
		expect(blocked(gates.west.x) && blocked(gates.east.x)).not.undefined;
		tick(waves[0].prepare);
		for (let i = 0; i < 250 && blocked(gates.west.x) && blocked(gates.east.x); i++) {
			a.c.pony.x = i % 2 ? 31.9 : 32.1;
			tick();
		}
		expect(blocked(gates.west.x) && blocked(gates.east.x)).undefined;
	});

	it('keeps walkers and flyers near the store, conceals the spawn and recovers an outside teleport', () => {
		const a = join();
		a.vote();
		tick();
		tick();
		tick();
		const { map, pony } = a.c;
		expect(map).include({ width: 64, height: 48 });
		for (const state of [0, EntityState.Flying]) {
			for (const side of sides) {
				const [x, y] = approaches[side][0];
				expect(isStaticCollision({ ...pony, x, y, state, flags: EntityFlags.CanCollide }, map)).true;
				const gate = gates[side];
				const dx = Math.sign(gate.x - 32), dy = Math.sign(gate.y - 24);
				const walker = { ...pony, x: gate.x + dx, y: gate.y + dy, state,
					vx: dx * 6, vy: dy * 6, flags: EntityFlags.CanCollide };
				updatePosition(walker, .95, map);
				expect(walker.x).within(cordon.left, cordon.right);
				expect(walker.y).within(cordon.top, cordon.bottom);
			}
		}
		Object.assign(pony, { x: 55, y: 24 });
		tick();
		expect(pony).include({ x: 32, y: 24 });
		tick(waves[0].prepare);
		tick();
		const zombie = map.regions.flatMap(r => r.entities).find(e => e.name === 'Zombie')!;
		expect([zombie.x, zombie.y]).eql(approaches.west[0]);
		expect(a.read(wave).targets).empty;
		a.send(fire, { weapon: 'pistol', target: zombie.id, x: zombie.x, y: zombie.y });
		expect(a.read(kit).ammo).equal(12);
		for (let i = 0; i < 25; i++) tick();
		expect(zombie.y).greaterThan(14);
		expect(a.read(wave).targets).include(zombie.id);
		world.removeEntity(zombie, map);
		tick();
		expect(a.read(wave).targets).not.include(zombie.id);
		expect(a.read(wave).left).equal(4);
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
		b.c.pony.x = 32;
		b.c.pony.y = 27;
		tick(waves[0].prepare);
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
		expect(b.c.map).equal(lobby);
		expect(b.c.pony.region).undefined;
		expect(b.c.regions).empty;
		expect(a.read(wave).phase).equal('Prepare');
		tick(waves[0].prepare + 1000);
		expect(a.read(wave).phase).equal('Defend');
		for (let i = 0; i < 350 && a.read(wave).phase === 'Defend'; i++) tick();
		expect(a.read(wave).phase).equal('Defeat');
		expect(isPonyFallen(a.c.pony)).true;
		a.c.selected = prop;
		tick(5100);
		expect(a.c.map).equal(lobby);
		expect(isPonyFallen(a.c.pony)).false;
		expect(a.c.selected).undefined;
		expect(a.read(roster).ready).empty;
		world.sparseUpdate(world.now);
		expect(world.maps).length(1);
		expect(activeChannel(first)).undefined;
		expect(world.getEntityById(prop.id)).undefined;
	});
});
