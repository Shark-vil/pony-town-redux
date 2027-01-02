import '../lib';
import { expect } from 'chai';
import { collider } from '../../common/colliders';
import { barrel } from '../../common/entities';
import { MapType, TileType } from '../../common/interfaces';
import { createDefaultPony } from '../../common/ponyInfo';
import { updateTileIndices } from '../../common/terrain';
import { obstruction } from '../../common/trace';
import { armory, arms, equip } from '../../common/townWeapons';
import { standardWeapons } from '../../common/weapons';
import { isInWaterAt } from '../../common/worldMap';
import { Combat } from '../../server/combat';
import { town } from '../../server/maps/town';
import { installTownWeapons } from '../../server/maps/townWeapons';
import { activeChannel, syncChannel } from '../../server/modeNetwork';
import { cancelInteractions } from '../../server/playerUtils';
import { CombatDefinitions, compileGraph, LogicContext, LogicGraph, mapLogic } from '../../server/sdk';
import { createServerMap, setTile } from '../../server/serverMap';
import type { IClient, ServerMap } from '../../server/serverInterfaces';
import { loadTerrain } from '../../server/terrain';
import { World } from '../../server/world';
import { mockClient } from '../mocks';

describe('Map combat', () => {
	let world: World;
	let map: ServerMap;
	let client: IClient;
	const defs: CombatDefinitions = {
		health: 100, spawns: { home: [[3, 5], [4, 5]] },
		weapons: { bow: { damage: 20, range: 6, rounds: 2, cooldownMs: 400 } },
		npcs: { scout: { name: 'Scout', appearance: createDefaultPony(), speed: 2, health: 40 } },
	};
	function join(x: number) {
		const c = mockClient({ map, isConnected: true });
		Object.assign(c.pony, { id: 0, x, y: 3.5 });
		world.clients.push(c);
		world.clientsByAccount.set(c.accountId, c);
		world.addEntity(c.pony, map);
		return c;
	}
	function fence(x = 7) {
		const e = barrel(x, 3.5);
		e.colliders = [collider(0, -12, 1, 24, true, true)];
		e.collidersBounds = e.colliders[0];
		return world.addEntity(e, map);
	}
	beforeEach(() => {
		const unused = {} as any;
		world = new World({ id: 'test', flags: {} } as any, town, { partyChanged: { subscribe() {} } } as any,
			unused, unused, unused, () => ({}), unused, { stats: () => ({}) } as any);
		world.maps.push(map = createServerMap('main', MapType.None, 2, 2, TileType.Grass));
		client = join(5);
	});

	it('rejects invalid definitions, unsafe spawns, movement through terrain and late obstacles', () => {
		expect(() => new Combat(world, map, { ...defs, health: Infinity })).to.throw();
		const combat = new Combat(world, map, defs);
		setTile(map, 6, 3, TileType.Water);
		expect(combat.spawnNpc('scout', [5, 3.5], () => {})).null;
		expect(combat.spawnNpc('scout', [6, 3.5], () => {})).null;
		expect(combat.spawnNpc('unknown', [8, 3.5], () => {})).null;
		const ref = combat.spawnNpc('scout', [8, 3.5], () => {})!;
		const { body } = combat.get(ref)!;
		expect(combat.moveNpc(ref, [5, 3.5])).false;
		expect(combat.moveNpc(ref, [7, 3.5])).true;
		body.advance!(10);
		expect(body.x).closeTo(7.6, .001);
		fence(7.5);
		body.advance!(.2);
		expect(body.x).closeTo(7.6, .001);
		expect(body.vx).equal(0);
		expect(combat.moveNpc(ref, [7, 3.5])).false;
		world.now += 120001;
		combat.update();
		expect(world.getEntityById(body.id)).undefined;
	});

	it('slows a swimming NPC in water and still stops at a solid pixel', () => {
		loadTerrain();
		const combat = new Combat(world, map, { ...defs, npcs: { swimmer: { ...defs.npcs.scout, swims: true } } });
		for (let x = 5; x < 8; x++) for (let y = 2; y < 5; y++) setTile(map, x, y, TileType.Water);
		map.regions.forEach(region => updateTileIndices(region, map));
		expect(combat.spawnNpc('swimmer', [6, 3.5], () => {})).null;
		const npc = combat.spawnNpc('swimmer', [8, 3.5], () => {})!;
		const { body } = combat.get(npc)!;
		expect(combat.moveNpc(npc, [4, 3.5])).true;
		for (let i = 0; i < 6; i++) body.advance!(.2);
		expect(isInWaterAt(map, body.x, body.y)).true;
		const x = body.x;
		body.advance!(.2);
		expect(body.x).closeTo(x - .2, .001);
		fence(6);
		expect(combat.moveNpc(npc, [4, 3.5])).false;
	});

	it('only lets an active town admin preview base weapons and revokes them on role or character changes', () => {
		installTownWeapons(world);
		const net = activeChannel(map)!;
		const shot = { weapon: 'pistol', x: 8, y: 3.5, target: 0 };
		let state: ReturnType<typeof armory.data.read> | undefined;
		client.modeMessage = (_ticket, _seq, id, data) => {
			if (id === armory.id) state = armory.data.read(JSON.parse(data));
		};
		function read() {
			syncChannel(world, client);
			return state;
		}
		client.account.roles = ['mod'];
		net.dispatch(client, equip, 'pistol');
		expect(read()).eql({ weapon: '', ammo: 0, allowed: false });
		expect(net.dispatch(client, arms.fire, shot)).eql({ error: 'refused' });
		client.account.roles = ['admin'];
		net.dispatch(client, equip, 'axe');
		expect(read()).eql({ weapon: '', ammo: 0, allowed: true });
		net.dispatch(client, equip, 'pistol');
		expect(read()).include({ weapon: 'pistol', ammo: 12 });
		expect(net.dispatch(client, arms.fire, { ...shot, target: join(7).pony.id })).eql({ error: 'refused' });
		expect(net.dispatch(client, arms.fire, shot)).to.have.property('data');
		expect(read()).include({ ammo: 11 });
		client.playerView = true;
		expect(read()).eql({ weapon: '', ammo: 0, allowed: false });
		client.playerView = false;
		net.dispatch(client, equip, 'rifle');
		cancelInteractions(client);
		expect(read()).include({ weapon: '' });
		net.dispatch(client, equip, 'bat');
		client.account.roles = [];
		expect(net.dispatch(client, arms.fire, { ...shot, weapon: 'bat' })).eql({ error: 'refused' });
		expect(read()).include({ weapon: '', allowed: false });
	});

	it('fires into space, stops at cover, and only hits live NPCs along the ray in order', () => {
		const combat = new Combat(world, map, { ...defs, weapons: { beam: { ...standardWeapons.rifle, hits: 2 } } });
		const player = combat.join(client, () => {})!;
		const other = combat.join(join(6), () => {})!;
		const enemies = [11, 9, 8].map(x => combat.spawnNpc('scout', [x, 3.5], () => {})!);
		const fire = (x: number, y: number) => combat.attack(player, 'beam', [x, y], [other, ...enemies]);
		expect(fire(7, 3.5)).undefined;
		combat.equip(player, 'beam');
		expect(fire(NaN, 0)).undefined;
		expect(fire(5, 3.5)).undefined;
		expect(fire(-500, 3.5)).include({ x: 0, wall: false });
		expect(fire(7, 3.5)).undefined;
		expect(combat.get(player)!.ammo).equal(11);
		world.now += 640;
		const wall = fence();
		const blocked = fire(14, 3.5)!;
		expect(blocked).include({ x: 7, wall: true });
		expect(blocked.hits).empty;
		world.removeEntity(wall, map);
		world.now += 640;
		expect(fire(6, 3.5)!.hits.map(h => h.x)).eql([8, 9]);
		expect(combat.get(other)!.health).equal(100);
		expect(combat.get(enemies[0])!.health).equal(40);
		expect(combat.get(player)!.ammo).equal(9);
	});

	it('swings in a forward arc, sharing cooldown and preserving ammunition across switches', () => {
		const combat = new Combat(world, map, { ...defs, weapons: standardWeapons });
		const player = combat.join(client, () => {})!;
		const enemies = [[4, 3.5], [6, 4], [7, 3.5]].map(([x, y]) => combat.spawnNpc('scout', [x, y], () => {})!);
		combat.equip(player, 'pistol');
		combat.attack(player, 'pistol', [5, 8], enemies);
		combat.equip(player, 'bat');
		const swing = () => combat.attack(player, 'bat', [10, 3.5], enemies);
		expect(swing()).undefined;
		world.now += 480;
		expect(swing()!.hits.map(h => h.x)).eql([6]);
		expect(combat.get(enemies[1])!.health).equal(15);
		combat.equip(player, 'pistol');
		expect(combat.get(player)!.ammo).equal(11);
		expect(combat.attack(player, 'pistol', [10, 3.5], enemies)).undefined;
	});

	it('sweeps both directions across a one-pixel obstacle and debits precisely one round per accepted hit', () => {
		const combat = new Combat(world, map, defs);
		const deaths: string[] = [];
		const a = combat.join(client, id => deaths.push(id))!;
		const b = combat.spawnNpc('scout', [10, 3.5], id => deaths.push(id))!;
		const { body } = combat.get(b)!;
		expect(combat.shoot(a, 'bow', b, [10, 3.5])).false;
		expect(combat.equip(a, 'bow')).true;
		expect(combat.equip(a, 'other')).false;
		const wall = fence();
		expect(obstruction(map, body, client.pony)?.x).equal(7);
		expect(combat.shoot(a, 'bow', b, [10, 3.5])).false;
		world.removeEntity(wall, map);
		expect(combat.shoot(a, 'other', b, [10, 3.5])).false;
		expect(combat.shoot(a, 'bow', b, [NaN, 3.5])).false;
		expect(combat.shoot(a, 'bow', b, [10, 5])).false;
		client.pony.x = 2;
		expect(combat.shoot(a, 'bow', b, [10, 3.5])).false;
		client.pony.x = 5;
		expect(combat.get(a)?.ammo).equal(2);
		expect(combat.shoot(a, 'bow', b, [10, 3.5])).true;
		expect(combat.shoot(a, 'bow', b, [10, 3.5])).false;
		expect(combat.get(b)?.health).equal(20);
		world.now += 400;
		expect(combat.shoot(a, 'bow', b, [10, 3.5])).true;
		expect(combat.damage(b, 1)).false;
		expect(deaths).eql([b]);
		expect(world.getEntityById(body.id)).undefined;
		const c = combat.spawnNpc('scout', [10, 3.5], () => {})!;
		world.now += 400;
		expect(combat.shoot(a, 'bow', c, [10, 3.5])).false;
		expect(combat.get(a)?.ammo).equal(0);
		expect(combat.refill(a, 2)).true;
		expect(combat.refill(a, -2)).false;
		expect(combat.damage(a, 40)).true;
		expect(combat.heal(a, -1)).false;
		expect(combat.heal(c, 25)).false;
		expect(combat.heal(a, 25)).true;
		expect(combat.get(a)?.health).equal(85);
		expect(combat.heal(a, 25)).true;
		expect(combat.get(a)?.health).equal(100);
		expect(combat.damage(a, 100)).true;
		expect(combat.damage(a, 100)).false;
		expect(combat.heal(a, 25)).false;
		expect(combat.shoot(a, 'bow', c, [10, 3.5])).false;
		expect(deaths).eql([b, a]);
		setTile(map, 3, 5, TileType.None);
		const blocker = world.addEntity(barrel(4, 5), map);
		expect(combat.respawn(a, 'home')).false;
		world.removeEntity(blocker, map);
		expect(combat.respawn(a, 'home')).true;
		expect(client.pony).include({ x: 4, y: 5 });
		expect(combat.get(a)?.health).equal(100);
		expect(combat.respawn(a, 'home')).false;
		client.map = createServerMap('main', MapType.None, 2, 2, TileType.Grass);
		expect(combat.shoot(a, 'bow', c, [10, 3.5])).false;
		client.map = map;
		cancelInteractions(client);
		expect(combat.shoot(a, 'bow', c, [10, 3.5])).false;
	});

	for (const graph of [false, true]) {
		it('delivers the same one-shot death event and refusal through ' + (graph ? 'schema 2' : 'the SDK'), () => {
			const logic = mapLogic(world, map);
			logic.registerCombat(defs);
			const source: LogicGraph = {
				schema: 2, types: 1, variables: [],
				nodes: [
					{ id: 'use', op: 'event.use', version: 1 },
					{ id: 'join', op: 'player.enterCombat', version: 1 },
					{ id: 'hit', op: 'player.damage', version: 1, values: { amount: 100 } },
					{ id: 'end', op: 'event.death', version: 1 },
					{ id: 'tell', op: 'player.say', version: 1, values: { text: 'Down' } },
					{ id: 'no', op: 'player.say', version: 1, values: { text: 'Refused' } },
				],
				execution: [['use.next', 'join.in'], ['join.done', 'hit.in'], ['hit.refused', 'no.in'], ['end.next', 'tell.in']],
				values: [['use.actor', 'join.player'], ['use.actor', 'hit.target'], ['end.actor', 'tell.player'], ['use.actor', 'no.player']],
			};
			const ref = logic.add({ id: 'test', sprite: 'barrel', x: 5, y: 4 }, graph ? compileGraph(source) : {
				use(ctx, { actor }) {
					if (ctx.enterCombat(actor) && !ctx.damage(actor, 100)) ctx.say(actor, 'Refused');
				},
				death(ctx, { actor }) { ctx.say(actor, 'Down'); },
			});
			const e = logic.entity(ref)!;
			e.interact!(e, client);
			world.now += 300;
			e.interact!(e, client);
			expect(client.saysQueue.map(s => s[1])).eql(['Down', 'Refused']);
		});
	}

	it('limits NPC references to the original owner, player session and map', () => {
		const logic = mapLogic(world, map);
		logic.registerCombat(defs);
		const other = join(4);
		const users: { ctx: LogicContext; player: string; npc: string | null }[] = [];
		const ref = logic.add({ id: 'first', sprite: 'barrel', x: 5, y: 4 }, {
			use(ctx, { actor }) {
				if (actor && ctx.enterCombat(actor)) users.push({ ctx, player: actor, npc: ctx.spawnNpc('scout', [8 + users.length, 3.5]) });
			},
		});
		const e = logic.entity(ref)!;
		e.interact!(e, client);
		e.interact!(e, other);
		const [a, b] = users;
		expect(a.ctx.exists(a.npc)).true;
		expect(b.ctx.position(a.npc)).null;
		expect(a.ctx.equip(a.player, 'bow')).true;
		expect(a.ctx.damage(b.npc, 10)).false;
		expect(a.ctx.shoot(a.player, 'bow', b.npc, [9, 3.5])).false;
		expect(b.ctx.remove(a.npc)).false;
		expect(b.ctx.health(a.player)).null;
		expect(b.ctx.moveNpc(a.npc, [9, 4])).false;
		expect(a.ctx.shoot(a.player, 'bow', a.npc, [8, 3.5])).true;
		expect(a.ctx.ammo(a.player)).equal(1);
		expect(a.ctx.leaveCombat(a.player)).true;
		world.now += 350;
		e.interact!(e, client);
		expect(users[2].ctx.health(users[2].player)).equal(100);
		expect(a.ctx.damage(a.player, 50)).false;
		cancelInteractions(client);
		expect(users[2].ctx.damage(users[2].player, 50)).false;
		expect(a.ctx.refill(a.player, 10)).false;
		expect(a.ctx.health(a.npc)).null;
		logic.update(0, 0);
		expect(b.ctx.health(b.npc)).equal(40);
		logic.remove(ref);
		expect(b.ctx.health(b.npc)).null;
		expect(map.regions.flatMap(r => r.entities)).length(2);
	});

	it('keeps a queued death handler from changing a replacement session', () => {
		const logic = mapLogic(world, map);
		logic.registerCombat(defs);
		let read: () => number | null;
		const sign = logic.add({ id: 'target', sprite: 'barrel', x: 5, y: 4 }, {
			use(ctx, { actor }) {
				if (ctx.health(actor)) {
					ctx.damage(actor, 100);
					ctx.leaveCombat(actor);
				}
				ctx.enterCombat(actor);
				read = () => ctx.health(actor);
			},
			death(ctx, { actor }) {
				ctx.damage(actor, 10);
				ctx.send(ctx.self, 'afterDeath');
			},
			message: { afterDeath(ctx, { actor }) { ctx.damage(actor, 20); } },
		});
		const e = logic.entity(sign)!;
		e.interact!(e, client);
		world.now += 300;
		e.interact!(e, client);
		expect(read!()).equal(100);
	});

	it('keeps combat ownership across a delayed reply through a second object', () => {
		const logic = mapLogic(world, map);
		logic.registerCombat(defs);
		let read: () => number | null;
		const relay = logic.add({ id: 'relay', sprite: 'barrel', x: 7, y: 4 }, {
			message: {
				wait(ctx, { source }) { ctx.after(1, () => ctx.send(source, 'reply')); },
			},
		});
		const sign = logic.add({ id: 'target', sprite: 'barrel', x: 5, y: 4 }, {
			use(ctx, { actor }) {
				ctx.leaveCombat(actor);
				ctx.enterCombat(actor);
				ctx.damage(ctx.spawnNpc('scout', [8, 3.5]), 40);
				read = () => ctx.health(actor);
			},
			death(ctx) { ctx.send(relay, 'wait'); },
			message: { reply(ctx, { actor }) { ctx.damage(actor, 10); } },
		});
		const e = logic.entity(sign)!;
		e.interact!(e, client);
		world.now += 300;
		e.interact!(e, client);
		world.now += 750;
		logic.update(0, world.now / 1000);
		expect(read!()).equal(100);
		world.now += 300;
		logic.update(0, world.now / 1000);
		expect(read!()).equal(90);
	});

	it('runs delays after NPC death only while the original combat session is active', () => {
		const logic = mapLogic(world, map);
		logic.registerCombat(defs);
		let calls = 0;
		const sign = logic.add({ id: 'target', sprite: 'barrel', x: 5, y: 4 }, {
			use(ctx, { actor }) {
				ctx.leaveCombat(actor);
				ctx.enterCombat(actor);
				ctx.damage(ctx.spawnNpc('scout', [8, 3.5]), 40);
			},
			death(ctx, { source }) {
				if (source) ctx.after(1, () => calls++);
			},
		});
		const e = logic.entity(sign)!;
		e.interact!(e, client);
		world.now += 300;
		e.interact!(e, client);
		world.now += 750;
		logic.update(0, world.now / 1000);
		expect(calls).equal(0);
		world.now += 300;
		logic.update(0, world.now / 1000);
		expect(calls).equal(1);
	});

	it('reserves a distant respawn position immediately for the next revival in the same tick', () => {
		world.maps.push(map = createServerMap('large', MapType.None, 4, 2, TileType.Grass));
		const a = join(27), b = join(28);
		const combat = new Combat(world, map, defs);
		const refs = [a, b].map(c => combat.join(c, () => {})!);
		for (const ref of refs) expect(combat.damage(ref, 100)).true;
		for (const ref of refs) expect(combat.respawn(ref, 'home')).true;
		expect([a.pony.x, b.pony.x]).eql([3, 4]);
		expect(a.pony.region).equal(map.regions[0]);
	});
});
