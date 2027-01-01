import '../lib';
import { expect } from 'chai';
import { randomUUID } from 'node:crypto';
import { boxLanterns, createEntity, lanternOn, letter, rose } from '../../common/entities';
import { entityInRange } from '../../common/entityUtils';
import { decodeUpdate } from '../../common/encoders/updateDecoder';
import { encodeRegionSimple } from '../updatePackets';
import { TileType } from '../../common/interfaces';
import { emptyGraph, LogicGraph } from '../../common/logicGraph';
import { SceneryObject } from '../../common/mapEditor';
import { placeChest } from '../../modes/expedition/server/chest';
import { placeGatheringSpots } from '../../modes/expedition/server/gathering';
import { createInventory } from '../../modes/expedition/server/inventory';
import { createExpedition, expedition } from '../../modes/expedition/server';
import { checkElevation, defaults, prepareLayout, published, resize, scene } from '../../server/editorLayout';
import { visibleScenery } from '../../server/editorScenery';
import { createMainMap } from '../../server/maps/mainMap';
import { createIslandMap } from '../../server/maps/islandMap';
import { interactWith } from '../../server/playerUtils';
import { createInteractions, mapLogic } from '../../server/sdk';
import { IClient, ServerMap } from '../../server/serverInterfaces';
import { createServerMap } from '../../server/serverMap';
import { World } from '../../server/world';
import { mockClient } from '../mocks';

describe('Native interaction sites', () => {
	let world: World, map: ServerMap, owner: IClient, other: IClient;
	function join() {
		const client = mockClient({ map, isConnected: true });
		world.clients.push(client);
		world.clientsByAccount.set(client.accountId, client);
		return client;
	}
	function site(id: string) {
		return visibleScenery(map, published(map)).get(id)!;
	}
	function live(id: string) {
		return map.regions.flatMap(r => r.entities).filter(e => e.editorSceneryId === id);
	}
	function act(client: IClient, id: string, part = 0, distance = 1) {
		const entity = live(id).sort((a, b) => a.y - b.y)[part];
		Object.assign(client.pony, { x: entity.x - distance, y: entity.y });
		interactWith(client, entity);
	}
	function tick(now: number) {
		world.now = now * 1000;
		for (const c of map.controllers) c.update(1, now);
	}
	function apply(layout = defaults(map), error?: string) {
		const install = prepareLayout(world, map, layout, (map.editor?.revision || 0) + 1, published(map));
		if (typeof install === 'string') throw new Error(install);
		expect(install(() => error)).equal(error);
	}
	function edit(scenery: SceneryObject[], removedScenery?: string[]) {
		return { ...published(map), scenery: scenery.length ? scenery : undefined, removedScenery };
	}
	beforeEach(() => {
		const unused = {} as any;
		world = new World({ id: 'test', flags: {} } as any, expedition, { partyChanged: { subscribe() {} } } as any,
			unused, unused, unused, () => ({}), unused, { stats: () => ({}) } as any);
		world.maps.push(map = createServerMap('expedition', 0, 4, 4, TileType.Grass));
		owner = join();
		other = join();
	});

	for (const source of ['trailhead', 'wood-chest', 'branch-pine', 'market-lanterns']) {
		it('keeps the published ' + source + ' range and pick bounds on the client', () => {
			world.maps.push(map = source === 'market-lanterns' ? createMainMap(world) : createExpedition(world));
			owner = join();
			const id = 'base:' + source;
			const sign = source === 'trailhead' ? { signText: 'Private reply' } : {};
			apply(edit([{ ...site(id), ...sign, range: 1 }]));
			const parts = live(id);
			expect(parts).not.empty;
			for (const part of parts) {
				const packet = decodeUpdate(encodeRegionSimple(part.region!, owner));
				const update = packet.updates.find(e => e.id === part.id)!;
				expect(JSON.stringify(packet)).not.contain('Private reply');
				const copy = createEntity(update.type!, part.id, update.x!, update.y!, update.options || {}, world);
				expect(copy.interactBounds).eql(part.interactBounds);
				for (const d of [1.25, 0.75]) {
					Object.assign(owner.pony, { x: part.x - d, y: part.y });
					expect(entityInRange(part, owner.pony)).equal(d < 1);
					expect(entityInRange(copy, owner.pony)).equal(d < 1);
				}
			}
		});
	}

	it('registers all Expedition templates and keeps independent sign messages through move, copy and restore', () => {
		world.maps.push(map = createExpedition(world));
		owner = join();
		other = join();
		expect(map.regions.flatMap(r => r.entities).every(e => e.editorSceneryId && map.editorScenery?.has(e.editorSceneryId))).true;
		expect(site('base:trail-small-rock').sprite).equal('rock-2');
		const id = 'base:trailhead';
		const copy = { ...site(id), id: randomUUID(), x: 12, signText: 'Copy' };
		apply(edit([copy]));
		act(owner, copy.id);
		const sign = live(id)[0];
		apply(edit([copy, { ...site(id), signText: 'East' }]));
		expect(live(id)[0]).not.equal(sign);
		act(owner, id);
		apply(edit([{ ...copy, x: 25 }], [id]));
		expect(live(id)).empty;
		act(other, copy.id);
		expect(owner.saysQueue.map(s => s[1])).eql(['Copy', 'East']);
		expect(other.saysQueue.map(s => s[1])).eql(['Copy']);
		apply();
		expect(live(copy.id)).empty;
		act(owner, id);
		expect(owner.saysQueue.at(-1)![1]).contain('Welcome to Expedition!');
	});

	it('moves all lantern boxes with the same item toggle and retires stale clicks', () => {
		world.maps.push(map = createMainMap(world));
		owner = join();
		other = join();
		const id = 'base:market-lanterns';
		const boxes = map.regions.flatMap(r => r.entities).filter(e => e.type === boxLanterns.type && e.interact);
		expect(boxes).length(13);
		for (const box of boxes) {
			expect(box.editorSceneryId).a('string');
			expect(site(box.editorSceneryId!)).include({ signKind: 'item', range: 4 });
			if (box.editorSceneryId !== id) expect(box.name).undefined;
		}
		const first = live(id)[0];
		expect(first.name).equal('Box of lanterns');
		const moved = { ...site(id), x: 68, y: 58, label: 'Night lights', range: 1 };
		const copy = { ...moved, id: randomUUID(), x: 71, range: 3 };
		for (const patch of [{ range: 5 }, { signKind: 'text' as const }, { signText: 'Not a sign' }, { collision: 'pass' as const }]) {
			expect(prepareLayout(world, map, edit([{ ...copy, ...patch }]), 1)).a('string');
		}
		apply(edit([moved, copy]));
		expect(live(id)[0].name).equal('Night lights');
		Object.assign(owner.pony, { x: first.x, y: first.y });
		interactWith(owner, first);
		expect(owner.pony.options?.hold).undefined;
		act(owner, id);
		expect(owner.pony.options?.hold).undefined;
		act(owner, id, 0, .75);
		expect(owner.pony.options?.hold).equal(lanternOn.type);
		const duplicate = live(copy.id)[0];
		act(other, copy.id, 0, 2);
		expect(other.pony.options?.hold).equal(lanternOn.type);
		act(owner, id, 0, .75);
		expect(owner.pony.options?.hold).undefined;
		apply();
		interactWith(other, duplicate);
		expect(other.pony.options?.hold).equal(lanternOn.type);
		expect(live(copy.id)).empty;
		act(other, id);
		expect(other.pony.options?.hold).undefined;
	});

	it('preserves the fixed item sign action on a duplicate and retires the original', () => {
		world.maps.push(map = createMainMap(world));
		owner = join();
		other = join();
		const id = 'base:letter-sign', original = live(id)[0];
		const copy = { ...site(id), id: randomUUID(), x: 60 };
		expect(prepareLayout(world, map, edit([{ ...copy, signText: 'Something else' }]), 1)).a('string');
		expect(prepareLayout(world, map, edit([{ ...copy, signKind: 'text', signText: 'Something else' }]), 1)).a('string');
		apply(edit([copy], [id]));
		expect(live(id)).empty;
		Object.assign(owner.pony, { x: 69, y: 61 });
		interactWith(owner, original);
		expect(owner.pony.options?.hold).undefined;
		act(owner, copy.id);
		expect(owner.pony.options?.hold).equal(letter.type);
		act(owner, copy.id);
		expect(owner.pony.options?.hold).undefined;
		act(other, 'base:rose-sign');
		expect(other.pony.options?.hold).equal(rose.type);
		expect(owner.saysQueue.map(s => s[1])).eql(["Here's your letter!"]);
		expect(other.saysQueue.map(s => s[1])).eql(["Here's your rose!"]);
	});

	it('preserves both chest controls and contents on a move while duplicates have independent state', () => {
		const inventory = createInventory();
		placeChest(createInteractions(world, map), inventory);
		const id = 'base:wood-chest';
		const next = { ...site(id), x: 21, range: 2, label: 'Store here' };
		const copy = { ...next, id: randomUUID(), x: 25 };
		const original = live(id);
		inventory.change(owner.characterId, 3);
		act(owner, id);
		expect(inventory.count(owner.characterId)).equal(2);
		const draft = edit([next, copy]);
		expect(scene(world, map, owner, draft).sites).eql({ [id]: ['Store one wood', 'Take one wood'] });
		apply(draft, 'no space');
		expect(live(id)).eql(original);
		expect(live(copy.id)).empty;
		expect(map.controllers).length(2);
		apply(draft);
		expect(original.every(e => world.getEntityById(e.id) === undefined)).true;
		expect(live(id).map(e => [e.name, e.x, e.y, e.interactRange])).eql([['Store here', 21, 17, 2], ['Take one wood', 21, 19, 2]]);
		expect(map.controllers).length(4);
		act(other, copy.id, 1);
		expect(inventory.count(other.characterId)).equal(0);
		act(other, id, 1, 2);
		expect(other.saysQueue).length(1);
		act(other, id, 1);
		expect(inventory.count(other.characterId)).equal(1);
		expect(owner.saysQueue.map(s => s[1])).eql(['Bag: 2 wood. Shared chest: 1.']);
		act(owner, copy.id);
		apply(edit([next]));
		expect(live(copy.id)).empty;
		expect(map.controllers).length(2);
		apply(map.editor!.previous);
		act(other, copy.id, 1);
		expect(inventory.count(other.characterId)).equal(2);
		apply();
		apply({ ...published(map), tiles: [[2, 1, TileType.Dirt]] });
		expect(map.placementStates!.has(copy.id)).false;
		expect(map.controllers).length(2);
		expect(live(id).find(e => e.name === 'Store one wood')!.x).equal(19);
	});

	it('keeps elapsed time and the other branch through a move, removal, rollback and blocked return', () => {
		const bag = createInventory();
		placeGatheringSpots(createInteractions(world, map), bag, (_, accept) => accept({ amount: 1, respawnSeconds: 8 }));
		const id = 'base:branch-pine', tree = 'base:wood-tree';
		const original = site(id);
		const controllers = () => map.controllers.filter(c => c.placement?.site === id);
		const old = controllers()[0];
		const gather = live(tree)[0];
		act(owner, id);
		tick(2);
		apply(edit([{ ...original, x: 22 }]));
		expect(live(tree)[0]).equal(gather);
		expect(controllers()).length(1);
		act(other, id);
		expect(live(id)).empty;
		const moved = edit([{ ...original, x: 24 }]);
		tick(4);
		apply(moved, 'failed');
		expect(controllers()[0].placement!.x).equal(22);
		apply(moved);
		expect(live(id)).empty;
		expect(controllers()[0].placement!.x).equal(24);
		const west = resize(map, published(map), 'west', 1)!;
		expect(west.impact.blocked).empty;
		apply(west.next);
		expect(controllers()[0].placement!.x).equal(32);
		apply(edit([], [id]));
		expect(controllers()).empty;
		old.update(1, 20);
		tick(8);
		expect(live(id)).empty;
		apply(map.editor!.previous);
		expect(controllers()).length(1);
		tick(9);
		expect(live(id)).empty;
		Object.assign(owner.pony, { x: 32, y: 20 });
		world.addEntity(owner.pony, map);
		tick(10);
		expect(live(id)).empty;
		world.removeEntity(owner.pony, map);
		tick(11);
		expect(live(id)).length(1);
		expect(live(id)[0].x).equal(32);
		act(owner, id);
		expect(live(id)).length(1);
		expect(bag.count(owner.characterId)).equal(2);
		expect(bag.count(other.characterId)).equal(1);
	});

	it('invalidates delayed actions only on successful publication, even after undoing the move', () => {
		const id = 'base:store';
		const requests: (() => void)[] = [];
		let commits = 0;
		const place = createInteractions(world, map);
		place.group('store', () => ({}), add => {
			add('box', 12, 12, 'Store', () => accept => {
				requests.push(() => accept(() => ({ message: String(++commits) })));
			});
		});
		act(owner, id);
		const original = live(id)[0];
		const target = edit([{ ...site(id), x: 14 }]);
		apply(target, 'not saved');
		requests[0]();
		expect(commits).equal(1);
		act(owner, id);
		expect(requests).length(2);
		apply(target);
		apply(map.editor!.previous);
		requests[1]();
		interactWith(owner, original);
		expect(requests).length(2);
		expect(commits).equal(1);
		act(owner, id);
		expect(requests).length(3);
		map.controllers[0].dispose!();
		requests[2]();
		expect(commits).equal(1);
	});

	it('keeps the same elevation footprint while a mode box waits for a clear spot', () => {
		const logic = mapLogic(world, map);
		const ref = logic.add({ id: 'supply', sprite: 'box', x: 5.625, y: 6, collision: 'sprite' }, {
			use: ctx => { ctx.finishUse({ message: 'Taken', respawnSeconds: 2 }); },
		});
		const raised = { ...published(map), raised: [4 + 2 * map.width] };
		const reserved = () => scene(world, map, owner, raised).reserved;
		expect(checkElevation(world, map, raised).error).equal('');
		const before = reserved();
		Object.assign(owner.pony, { x: 5, y: 5 });
		interactWith(owner, logic.entity(ref)!);
		expect(logic.entity(ref)).undefined;
		expect(checkElevation(world, map, raised).error).equal('');
		expect(reserved()).equal(before);
		apply(raised);
		tick(2);
		expect(reserved()).equal(before);
	});

	it('translates a hidden mode copy once and protects its future collision through a resize', () => {
		const logic = mapLogic(world, map);
		map.spawnArea.x = 16;
		const ref = logic.add({ id: 'supply', sprite: 'box', x: 5, y: 6, collision: 'sprite' }, {
			use: ctx => { ctx.finishUse({ message: 'Taken', respawnSeconds: 2 }); },
		});
		Object.assign(owner.pony, { x: 5, y: 5 });
		interactWith(owner, logic.entity(ref)!);
		expect(logic.entity(ref)).undefined;
		expect(resize(map, published(map), 'west', -1)!.impact.blocked.join()).include('Script placement');
		const raised = { ...published(map), raised: [5 + 6 * map.width] };
		expect(checkElevation(world, map, raised).error).contain('clear');
		const grow = resize(map, published(map), 'west', 1)!;
		apply(grow.next, 'write failed');
		apply(grow.next);
		tick(2);
		expect(logic.entity(ref)).include({ x: 13, y: 6 });
		expect(map.logicReturns?.size).equal(0);
		owner.pony.x = 13;
		interactWith(owner, logic.entity(ref)!);
		expect(map.logicReturns?.size).equal(1);
		logic.dispose();
		expect(map.logicReturns?.size).equal(0);
		tick(10);
		expect(map.regions.flatMap(r => r.entities)).empty;
	});

	it('preserves a graph return after a refused write and cancels it on publication', () => {
		const graph: LogicGraph = {
			...emptyGraph(), nodes: [
				{ id: 'use', op: 'event.use', version: 1 },
				{ id: 'finish', op: 'object.finishUse', version: 1, values: { message: 'Taken', seconds: 2 } },
			], execution: [['use.next', 'finish.in']],
		};
		const id = randomUUID();
		const visible = () => map.regions.flatMap(r => r.entities).filter(e => e.editorId === id);
		apply({ ...published(map), objects: [{ id, sprite: 'box', x: 5, y: 6, range: 3, label: 'Box', collision: 'sprite', logic: { graph } }] });
		Object.assign(owner.pony, { x: 5, y: 5 });
		interactWith(owner, visible()[0]);
		expect(visible()).empty;
		apply(defaults(map), 'write failed');
		tick(2);
		expect(visible()).length(1);
		interactWith(owner, visible()[0]);
		expect(visible()).empty;
		apply();
		tick(8);
		expect(visible()).empty;
		apply(map.editor!.previous);
		expect(visible()).length(1);
	});

	it('keeps unchanged harvest sites clear of relocated boats even before their return', () => {
		world.maps.push(map = createIslandMap(world, true));
		owner = join();
		createInteractions(world, map).group('driftwood', () => ({}), add => {
			add('tree', 5, 7, 'Harvest', () => ({ message: 'Taken', respawnSeconds: 15 }));
		});
		const dock = { ...site('base:return-pier'), x: 5.03125, y: 6 };
		const probe = () => prepareLayout(world, map, edit([dock]), 1);
		expect(probe()).equal('Keep the boat trigger clear.');
		act(owner, 'base:driftwood');
		expect(live('base:driftwood')).empty;
		expect(probe()).equal('Keep the boat trigger clear.');
		apply(edit([dock, { ...site('base:driftwood'), x: 9 }]));
		tick(16);
		expect(live('base:driftwood')[0].x).equal(9);
	});

	it('stops future returns if retiring another part of the site fails after persistence', () => {
		const id = 'base:stock';
		createInteractions(world, map).group('stock', () => ({}), add => {
			add('box', 5, 6, 'Box', () => ({ message: 'Taken', respawnSeconds: 2 }));
			add('sign', 5, 8, 'Sale', () => ({ message: 'Hello' }));
		});
		act(owner, id);
		expect(live(id)).length(1);
		world.removeEntity = () => { throw new Error('interrupted'); };
		expect(() => apply(edit([], [id]))).to.throw('interrupted');
		expect(map.editorInterrupted).true;
		tick(3);
		expect(live(id)).length(1);
	});

	it('does not let a nested registration overwrite live parts under the same key', () => {
		const place = createInteractions(world, map);
		expect(() => place.group('twice', () => ({}), add => {
			place.group('twice', () => ({}), inner => inner('box', 4, 4, 'Inner', () => ({ message: 'OK' })));
			add('sign', 5, 5, 'Outer', () => ({ message: 'OK' }));
		})).to.throw(/site/);
		expect(live('base:twice').map(e => e.name)).eql(['Inner']);
		expect(map.controllers).length(1);
	});

	it('protects site identities, all parts and future returns, including during crop and reload', () => {
		const id = 'base:stock';
		const place = createInteractions(world, map);
		place.group('stock', () => ({}), add => {
			add('box', 5, 6, 'Box', () => ({ message: 'Taken', respawnSeconds: 30 }));
			add('sign', 5, 8, 'Sale', () => ({ message: 'Hello' }));
		});
		expect(() => place.group('stock', () => ({}), () => {})).to.throw(/site/);
		expect(() => place.group('bad key', () => ({}), () => {})).to.throw(/site/);
		const original = site(id);
		expect(prepareLayout(world, map, edit([{ ...original, y: 30 }]), 1)).a('string');
		expect(prepareLayout(world, map, edit([{ ...original, range: 5 }]), 1)).a('string');
		expect(prepareLayout(world, map, edit([{ ...original, collision: 'pass' }]), 1)).a('string');
		act(owner, id);
		expect(live(id)).length(1);
		const raised = { ...published(map), raised: [5 + 6 * map.width] };
		expect(checkElevation(world, map, raised).error).contain('clear');
		const moved = edit([{ ...original, x: 18 }]);
		expect(checkElevation(world, map, { ...moved, raised: raised.raised }).error).equal('');
		map.spawnArea.x = 16;
		expect(resize(map, published(map), 'west', -1)!.impact.blocked).not.empty;
		const crop = resize(map, moved, 'west', -1)!;
		expect(crop.impact.blocked).empty;
		apply(crop.next);
		expect(live(id)).length(1);
		tick(30);
		expect(live(id)).length(2);
		expect(live(id).every(e => e.x === 10)).true;
	});
});
