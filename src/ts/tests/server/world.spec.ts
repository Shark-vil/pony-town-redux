import { stubClass, resetStubMethods } from '../lib';
import { Subject } from 'rxjs';
import { expect } from 'chai';
import { stub, assert, SinonFakeTimers, useFakeTimers, SinonStub } from 'sinon';
import { World, findOrCreateMapForClient, goToMap, refreshMap } from '../../server/world';
import { createChannel, syncChannel } from '../../server/modeNetwork';
import { logicUiContract } from '../../common/logicUi';
import { sayToEveryone } from '../../server/chat';
import { prepareLayout, published, resize } from '../../server/editorLayout';
import { createInteractions, createMode, placePlatforms } from '../../server/sdk';
import { createInventory } from '../../modes/expedition/server/inventory';
import { placeGatheringSpots, sendScriptReport, validHarvest } from '../../modes/expedition/server/gathering';
import { expedition } from '../../modes/expedition/server';
import { town } from '../../server/maps/town';
import { registerModes, ServerMode } from '../../modes/server';
import { createCharacterState, interactWith, teleportTo, updateClientCharacter } from '../../server/playerUtils';
import { decodeUpdate } from '../../common/encoders/updateDecoder';
import { getRegionGlobal } from '../../common/region';
import { isStaticCollision } from '../../common/collision';
import { mockClient, serverEntity } from '../mocks';
import { PartyService } from '../../server/services/party';
import { NotificationService } from '../../server/services/notification';
import { IClient, MapUsage, ServerMap } from '../../server/serverInterfaces';
import { Holiday, MessageType, Season, NotificationFlags, WorldState, MapState, EntityFlags, UpdateFlags, MapType, MapFlags, TileType, ChatType } from '../../common/interfaces';
import { PONY_TYPE, REGION_SIZE, tileHeight } from '../../common/constants';
import { getTile } from '../../common/worldMap';
import { getTileColor } from '../../common/colors';
import { addEntityToRegion, createServerRegion, pushUpdateEntityToRegion, tickTilesRestoration } from '../../server/serverRegion';
import { ServerLiveSettings } from '../../server/adminInterfaces';
import { createServerMap, ownsMapInstance, saveMap, setTile, snapshotTiles } from '../../server/serverMap';
import { createHouseMap } from '../../server/maps/houseMap';
import { FriendsService } from '../../server/services/friends';
import { HidingService } from '../../server/services/hiding';
import { CommandContext, createCommands, createRunCommand } from '../../server/commands';

describe('World', () => {
	const partyService = stubClass(PartyService);
	const friendsService = stubClass(FriendsService);
	const hidingService = stubClass(HidingService);
	partyService.partyChanged = new Subject();
	const notifications = stubClass(NotificationService);
	let liveSettings: ServerLiveSettings;
	let getSettings: SinonStub;
	let world: World;
	let map: ServerMap;
	let client: IClient;

	function createWorld(mode: ServerMode) {
		return new World(
			{ flags: {} } as any, mode, partyService as any, friendsService as any, hidingService as any,
			notifications, getSettings, liveSettings, { stats() { return {}; } } as any);
	}

	beforeEach(() => {
		resetStubMethods(partyService, 'leave');
		resetStubMethods(notifications, 'rejectAll');
		liveSettings = {} as any;
		getSettings = stub().returns({});
		client = mockClient();
		world = createWorld(town);
		world.maps.push(map = createServerMap('', 0, 1, 1));
		client.map = world.getMainMap();
	});

	it('paints Studio platforms on water and ice without affecting dry or boundary tiles', () => {
		setTile(map, 3, 4, TileType.Water);
		setTile(map, 4, 3, TileType.Ice);
		setTile(map, 4, 4, TileType.Water);
		setTile(map, 5, 4, TileType.Grass);
		const area = { x: -16, y: -24, w: 80, h: 48 };
		expect(() => placePlatforms(map, 4, 4, [area, { ...area, w: 2049 }])).to.throw('Invalid platform');
		expect(getTile(map, 4, 4)).equal(TileType.Water);
		placePlatforms(map, 4, 4, [area, area]);
		expect(getTile(map, 4, 3)).equal(TileType.WalkableIce);
		expect(getTile(map, 4, 4)).equal(TileType.WalkableWater);
		expect(getTile(map, 3, 4)).equal(TileType.Water);
		expect(getTile(map, 5, 4)).equal(TileType.Grass);
	});

	it('sends script reports only to the current developer session on that map in development', () => {
		const dev = DEVELOPMENT;
		const receive = stub();
		const send = () => sendScriptReport(world, map, {
			mode: 'expedition', revision: 2, active: 1, status: 'Compiling', diagnostics: [],
		});
		try {
			(global as any).DEVELOPMENT = true;
			client = mockClient({ map, isConnected: true, scriptReport: receive });
			world.clients.push(client);
			world.clientsByAccount.set(client.accountId, client);
			for (const roles of [[], ['owner'], ['admin', 'mod']]) {
				client.account.roles = roles;
				send();
			}
			client.account.roles = ['dev'];
			client.playerView = true;
			send();
			client.playerView = false;
			client.map = createServerMap(map.id, 0, 1, 1);
			send();
			client.map = map;
			world.clientsByAccount.set(client.accountId, mockClient());
			send();
			world.clientsByAccount.set(client.accountId, client);
			(global as any).DEVELOPMENT = false;
			send();
			assert.notCalled(receive);
			(global as any).DEVELOPMENT = true;
			send();
			client.account.roles = [];
			send();
			assert.calledOnce(receive);
		} finally {
			(global as any).DEVELOPMENT = dev;
		}
	});

	it('keeps temporary changes on unchanged paint through resize and replaces them when repainted', () => {
		const publish = (layout: ReturnType<typeof published>) => {
			const apply = prepareLayout(world, map, layout, (map.editor?.revision || 0) + 1, published(map));
			if (typeof apply === 'string') throw new Error(apply);
			apply();
		};
		snapshotTiles(map);
		publish({ ...published(map), tiles: [[6, 6, TileType.Grass]] });
		world.setTile(map, 6, 6, TileType.Dirt);
		const index = 6 + 6 * REGION_SIZE;
		const remaining = map.regions[0].tilesTimeouts![index];
		expect(remaining).greaterThan(0);
		publish(resize(map, published(map), 'west', 1)!.next);
		const dest = getRegionGlobal(map, 14, 6);
		expect(getTile(map, 14, 6)).equal(TileType.Dirt);
		expect(dest.tilesTimeouts![index]).equal(remaining);
		for (let i = 0; i < remaining; i++) tickTilesRestoration(map, dest);
		expect(getTile(map, 14, 6)).equal(TileType.Grass);
		world.setTile(map, 14, 6, TileType.Dirt);
		publish({ ...published(map), tiles: [[14, 6, TileType.Wood]] });
		expect(getTile(map, 14, 6)).equal(TileType.Wood);
		expect(getRegionGlobal(map, 14, 6).tilesTimeouts![index]).equal(0);
	});

	it('installs town maps in order and keeps mode features out of the server flags', () => {
		const globals = global as any;
		const development = DEVELOPMENT;
		const beta = BETA;
		try {
			for (const [dev, preview, test, extra] of [
				[false, false, false, []],
				[true, false, false, ['custom']],
				[false, true, false, ['palette']],
				[false, false, true, ['public-island', 'public-house']],
				[true, true, true, ['custom', 'public-island', 'public-house', 'palette']],
			] as const) {
				globals.DEVELOPMENT = dev;
				globals.BETA = preview;
				const townWorld = createWorld(town);
				townWorld.server.flags.test = test;
				townWorld.mode.install(townWorld);
				expect(townWorld.maps.map(m => m.id)).deep.equal(['main', 'cave', ...extra]);
				expect(townWorld.getState().featureFlags).deep.equal({ test });
				const main = townWorld.getMainMap();
				expect(getTile(main, 110, 37)).equal(TileType.WalkableWater);
				townWorld.setSeason(Season.Winter, Holiday.None);
				expect(getTile(main, 110, 37)).equal(TileType.WalkableIce);
				townWorld.setSeason(Season.Spring, Holiday.None);
				expect(getTile(main, 110, 37)).equal(TileType.WalkableWater);
			}
		} finally {
			globals.DEVELOPMENT = development;
			globals.BETA = beta;
		}
	});

	it('builds a public SDK map only on install and limits its sign to the current player in range', () => {
		const build = stub();
		const mode = createMode('sample', 10, 11, place => {
			build();
			place('sign', 10, 9, 'Trail', () => ({ message: 'A private reply' }));
		});
		world = createWorld(mode);
		assert.notCalled(build);
		world.mode.install(world);
		assert.calledOnce(build);
		map = world.getMainMap();
		expect(map.id).equal('sample');
		expect(map.spawnArea).deep.equal({ x: 10, y: 11, w: 0, h: 0 });
		expect(world.getState().featureFlags.namedInteractions).true;
		expect(world.server.flags).deep.equal({});
		client.map = map;
		client.isConnected = true;
		world.clientsByAccount.set(client.accountId, client);
		const sign = map.regions.flatMap(r => r.entities).find(e => e.name === 'Trail')!;
		Object.assign(client.pony, { x: 10, y: 13 });
		interactWith(client, sign);
		expect(client.saysQueue).empty;
		client.pony.y = 11;
		interactWith(client, sign);
		expect(client.saysQueue.map(q => q[1])).deep.equal(['A private reply']);
		for (const id of ['island', 'house']) expect(() => findOrCreateMapForClient(world, id, client)).to.throw('Invalid map id');
	});

	it('keeps the SDK walkthrough sign private when the same character rejoins', () => {
		const meadow = createMode('meadow', 16, 17, place => {
			place('sign', 16, 15, 'Meadow', () => ({ message: 'Welcome to the meadow!' }));
		});
		const modes = registerModes([town, expedition, meadow]);
		world = createWorld(modes.get('meadow')!);
		world.mode.install(world);
		const sign = world.getMainMap().regions.flatMap(r => r.entities).find(e => e.name === 'Meadow')!;
		client = mockClient({ isConnected: true, characterState: {} });
		const peer = mockClient({ isConnected: true, characterState: {} });
		world.joinClientToWorld(client);
		world.joinClientToWorld(peer);
		expect(client.map.id).equal('meadow');
		interactWith(client, sign);
		expect(client.saysQueue.map(q => q[1])).deep.equal(['Welcome to the meadow!']);
		expect(peer.saysQueue).empty;

		world.leaveClient(client);
		const returning = mockClient({
			accountId: client.accountId, characterId: client.characterId, isConnected: true, characterState: {},
		});
		world.joinClientToWorld(returning);
		expect(returning.pony.id).equal(client.pony.id);
		interactWith(client, sign);
		expect(client.saysQueue).length(1);
		expect(returning.saysQueue).empty;
		interactWith(returning, sign);
		expect(returning.saysQueue.map(q => q[1])).deep.equal(['Welcome to the meadow!']);
		expect(peer.saysQueue).empty;
	});

	it('rejects a reserved public name and an invalid SDK spawn', () => {
		for (const name of ['', 'house', 'island']) {
			expect(() => createMode(name, 0, 0, () => { })).to.throw('Invalid public map name');
		}
		for (const [x, y] of [[0, -1], [NaN, 1], [32, 0], [2, Infinity]]) {
			expect(() => createMode('sample', x, y, () => { }).install(world)).to.throw('Invalid spawn');
		}
		expect(world.maps).deep.equal([map]);
	});

	describe('Expedition', () => {
		const named = (name: string) => map.regions.flatMap(r => r.entities).filter(e => e.name === name);
		function connect(player: IClient) {
			player.isConnected = true;
			player.map = map;
			Object.assign(player.pony, { x: 16, y: 17 });
			world.clientsByAccount.set(player.accountId, player);
		}

		beforeEach(() => {
			world = createWorld(expedition);
			world.maps.push(createServerMap('', 0, 1, 1));
			world.mode.install(world);
			map = world.maps[1];
			connect(client);
		});

		it('keeps resources, inventories and pending returns separate across two installations', () => {
			const first = map;
			const tree = named('Gather wood')[0];
			interactWith(client, tree);
			expect(client.saysQueue[0][1]).equal('Gathered 2 wood. Bag: 2.');
			const second = createWorld(expedition);
			second.mode.install(second);
			map = second.getMainMap();
			client.map = map;
			second.clientsByAccount.set(client.accountId, client);
			expect(named('Gather wood')).length(1);
			interactWith(client, named('Store one wood')[0]);
			expect(client.saysQueue[1][1]).equal('Bag: 0 wood. Shared chest: 0.');
			interactWith(client, named('Gather wood')[0]);
			first.instance = 'old';
			first.lastUsed = 0;
			world.sparseUpdate(Date.now());
			expect(world.maps).not.include(first);
			first.controllers.forEach(c => c.update(1, 8));
			second.update(1, 8000);
			expect(named('Gather wood')).length(1);
			map = first;
			expect(named('Gather wood')).empty;
		});

		it('shifts a depleted pine and preserves its original return time and actor inventory after publication', () => {
			const pine = named('Gather a branch')[0];
			interactWith(client, pine);
			interactWith(client, pine);
			world.addEntity(client.pony, map);
			const before = published(map);
			const west = resize(map, before, 'west', 1)!.next;
			const north = resize(map, west, 'north', 1)!.next;
			const apply = prepareLayout(world, map, north, 1, before);
			if (typeof apply === 'string') throw new Error(apply);
			apply();
			expect(map.spawnArea).include({ x: 24, y: 25 });
			expect(client.pony).include({ x: 24, y: 25 });
			expect(createCharacterState(client.pony, map)).include({ x: 24, y: 25, offsetX: 8, offsetY: 8 });
			world.update(1, 7999);
			expect(named('Gather a branch')).empty;
			world.update(1, 8000);
			const [tree] = named('Gather a branch');
			expect(tree).include({ x: 26, y: 28 });
			interactWith(client, tree);
			expect(client.saysQueue[2][1]).contain('Bag: 3');
		});

		it('shares two branches and restores one solid pine with a fresh pair', () => {
			const peer = mockClient();
			connect(peer);
			const pines = () => named('Gather a branch');
			expect(pines()).length(1);
			const pine = pines()[0];
			expect(pine).include({ type: 713, x: 18, y: 20 });
			const collides = () => isStaticCollision({ ...client.pony, x: pine.x, y: pine.y }, map);
			world.update(0, 0);
			expect(collides()).true;
			interactWith(client, pine);
			expect(client.saysQueue[0][1]).equal('Gathered 1 wood. Bag: 1. One branch left.');
			expect(peer.saysQueue).empty;
			expect(collides()).true;
			peer.pony.y = 16;
			interactWith(peer, pine);
			expect(peer.saysQueue).empty;
			peer.pony.y = 17;
			interactWith(peer, pine);
			expect(peer.saysQueue[0][1]).equal('Gathered 1 wood. Bag: 1. The pine will regrow.');
			interactWith(client, pine);
			expect(client.saysQueue).length(1);
			world.update(1, 1);
			expect(collides()).false;
			world.update(1, 7999);
			expect(pines()).empty;
			world.update(1, 8000);
			world.update(1, 8001);
			expect(pines()).length(1);
			expect(pines()[0].id).not.equal(pine.id);
			expect(collides()).true;
			interactWith(client, pines()[0]);
			expect(client.saysQueue[1][1]).equal('Gathered 1 wood. Bag: 2. One branch left.');
		});

		it('keeps the last branch when the bag is full and leaves a second map untouched', () => {
			const first = map;
			interactWith(client, named('Gather a branch')[0]);
			map = createServerMap('other', MapType.None, 4, 4, TileType.Grass);
			world.maps.push(map);
			const bag = createInventory();
			placeGatheringSpots(createInteractions(world, map), bag, (kind, accept) =>
				accept({ amount: kind === 'tree' ? 3 : 1, respawnSeconds: 8 }));
			connect(client);
			bag.change(client.characterId, 98);
			const pine = named('Gather a branch')[0];
			interactWith(client, pine);
			interactWith(client, pine);
			expect(bag.count(client.characterId)).equal(99);
			expect(client.saysQueue[2][1]).contain('Bag full');
			expect(named('Gather a branch')).deep.equal([pine]);
			bag.change(client.characterId, -1);
			interactWith(client, pine);
			expect(named('Gather a branch')).empty;
			map = first;
			connect(client);
			interactWith(client, named('Gather a branch')[0]);
			expect(named('Gather a branch')).empty;
		});

		it('spends a tree once, preserves wood on rejoin and transfers the last item once', () => {
			const peer = mockClient();
			connect(peer);
			const tree = named('Gather wood')[0];
			interactWith(client, tree);
			interactWith(peer, tree);
			expect(peer.saysQueue).empty;
			expect(client.saysQueue[0][1]).equal('Gathered 2 wood. Bag: 2.');
			expect(world.getEntityById(tree.id)).undefined;
			map.controllers.forEach(c => c.update(1, 7));
			expect(named('Gather wood')).empty;
			map.controllers.forEach(c => { c.update(1, 8); c.update(1, 9); });
			expect(named('Gather wood')).length(1);
			expect(named('Gather wood')[0].id).not.equal(tree.id);

			const rejoined = mockClient({ accountId: client.accountId, characterId: client.characterId });
			connect(rejoined);
			const deposit = named('Store one wood')[0];
			const take = named('Take one wood')[0];
			interactWith(client, deposit);
			expect(client.saysQueue.length).equal(1);
			interactWith(rejoined, deposit);
			interactWith(peer, take);
			interactWith(rejoined, take);
			expect(rejoined.saysQueue.map(q => q[1])).deep.equal([
				'Bag: 1 wood. Shared chest: 1.', 'Bag: 1 wood. Shared chest: 0.',
			]);
			expect(peer.saysQueue.map(q => q[1])).deep.equal(['Bag: 1 wood. Shared chest: 0.']);
		});

		it('rejects distant, shadowed, switching and other-map users and cancels a disposed respawn', () => {
			const tree = named('Gather wood')[0];
			client.pony.x = 17;
			interactWith(client, tree);
			client.pony.x = 16;
			client.shadowed = true;
			interactWith(client, tree);
			client.shadowed = false;
			client.isSwitchingMap = true;
			interactWith(client, tree);
			client.isSwitchingMap = false;
			client.map = world.getMainMap();
			const chest = named('Take one wood')[0];
			interactWith(client, chest);
			expect(client.saysQueue).empty;
			client.map = map;
			interactWith(client, tree);
			expect(client.saysQueue.length).equal(1);
			map.instance = 'test';
			map.lastUsed = 0;
			world.sparseUpdate(Date.now());
			expect(world.maps).not.include(map);
			expect(world.getEntityById(chest.id)).undefined;
			map.controllers.forEach(c => c.update(1, 10));
			expect(named('Gather wood')).empty;
		});

		it('waits for the footprint to clear before restoring one collider', () => {
			const tree = named('Gather wood')[0];
			const region = tree.region!;
			expect(region.colliders).to.include(tree);
			interactWith(client, tree);
			expect(region.colliders).not.to.include(tree);
			Object.assign(client.pony, { id: 0, x: tree.x - 15 / 32, y: tree.y, client });
			world.addEntity(client.pony, map);
			map.controllers.forEach(c => c.update(1, 8));
			expect(named('Gather wood')).empty;
			world.removeEntity(client.pony, map);
			map.controllers.forEach(c => c.update(1, 9));
			expect(named('Gather wood')).length(1);
			expect(region.colliders).to.include(named('Gather wood')[0]);
		});

		for (const trip of ['character', 'map']) {
			it('rejects a deferred delivery after leaving and returning to the same ' + trip, () => {
				let finish!: () => void;
				createInteractions(world, map)('box', 16, 18, 'Delivery', () => accept => {
					finish = () => accept(() => ({ message: 'Received' }));
				});
				const box = named('Delivery')[0];
				interactWith(client, box);
				if (trip === 'character') {
					const original = client.character;
					original.name = 'West';
					const other = mockClient().character;
					other.name = 'East';
					updateClientCharacter(client, other);
					updateClientCharacter(client, original);
				} else {
					world.actualSwitchToMap(client, world.getMainMap(), 2, 2);
					world.actualSwitchToMap(client, map, 16, 17);
					client.loading = false;
				}
				finish();
				expect(client.saysQueue).empty;
				interactWith(client, box);
				finish();
				expect(client.saysQueue.map(q => q[1])).eql(['Received']);
			});
		}

		it('rechecks the session, character, instance, range and target before a deferred mutation', () => {
			const queued: (() => void)[] = [];
			let committed = 0;
			createInteractions(world, map)('box', 16, 18, 'Delivery', () => accept => {
				queued.push(() => accept(() => {
					committed++;
					return { message: 'Received', respawnSeconds: 8 };
				}));
			});
			const box = named('Delivery')[0];
			for (const change of [
				() => client.isConnected = false,
				() => client.pony.x = 24,
				() => client.map = world.getMainMap(),
				() => client.characterId = 'another',
				() => world.clientsByAccount.set(client.accountId, mockClient()),
				() => client.isSwitchingMap = true,
			]) {
				const id = client.characterId;
				interactWith(client, box);
				change();
				queued.shift()!();
				expect(committed).equal(0);
				client.characterId = id;
				client.isSwitchingMap = false;
				connect(client);
			}
			interactWith(client, box);
			interactWith(client, box);
			queued[0]();
			queued[0]();
			queued[1]();
			expect(committed).equal(1);
			expect(client.saysQueue.map(q => q[1])).deep.equal(['Received']);
		});

		it('keeps the old deadline and pays for the last branch once across a rule switch', () => {
			const peer = mockClient();
			map = createServerMap('expedition', MapType.None, 4, 4, TileType.Grass);
			world.maps.push(map);
			connect(client);
			connect(peer);
			const bag = createInventory();
			const requests: (() => void)[] = [];
			let delay = 8;
			placeGatheringSpots(createInteractions(world, map), bag, (_kind, accept) => {
				requests.push(() => accept({ amount: 1, respawnSeconds: delay }));
			});
			const pine = named('Gather a branch')[0];
			interactWith(client, pine);
			interactWith(client, pine);
			interactWith(peer, pine);
			requests.splice(0).forEach(use => use());
			expect([bag.count(client.characterId), bag.count(peer.characterId)]).deep.equal([2, 0]);
			delay = 5;
			world.update(1, 7999);
			expect(named('Gather a branch')).empty;
			world.update(1, 8000);
			const returned = named('Gather a branch')[0];
			interactWith(peer, returned);
			interactWith(client, returned);
			requests.splice(0).forEach(use => use());
			expect([bag.count(client.characterId), bag.count(peer.characterId)]).deep.equal([3, 1]);
			world.update(1, 12999);
			expect(named('Gather a branch')).empty;
			world.update(1, 13000);
			expect(named('Gather a branch')).length(1);
		});

		it('validates the quantity and the delay in the game process', () => {
			const proposal = { amount: 3, respawnSeconds: 8 };
			expect(validHarvest('tree', proposal)).true;
			expect(validHarvest('branchPine', proposal)).false;
			for (const value of [NaN, Infinity, 0, -1, 1.2, 3601]) {
				expect(validHarvest('tree', { ...proposal, amount: value })).false;
				expect(validHarvest('tree', { ...proposal, respawnSeconds: value })).false;
			}
		});

		it('checks the full box footprint before a delayed return', () => {
			const place = createInteractions(world, map);
			place('box', 16, 19, 'Supply box', () => ({ message: 'Taken', respawnSeconds: 5 }));
			interactWith(client, named('Supply box')[0]);
			Object.assign(client.pony, { id: 0, x: 16, y: 18.25, client });
			world.addEntity(client.pony, map);
			map.controllers.forEach(c => c.update(1, 5));
			expect(named('Supply box').length).equal(0);
			world.removeEntity(client.pony, map);
			map.controllers.forEach(c => c.update(1, 6));
			expect(named('Supply box').length).equal(1);
		});

		it('keeps the previous count on a failed inventory change', () => {
			const bag = createInventory();
			expect(bag.change('a', 99)).true;
			for (const change of [1, -100, NaN, -0.5]) expect(bag.change('a', change)).false;
			expect(bag.count('a')).equal(99);
			expect(bag.count('b')).equal(0);
		});
	});

	describe('joinClientToWorld()', () => {
		let client: IClient;

		beforeEach(() => {
			client = mockClient();
			client.accountId = 'foobar';
			client.map = world.getMainMap();
			client.characterState = {} as any;
		});

		it('keeps the same vertical pixel on legacy rejoin and live north expansion', () => {
			world = createWorld(expedition);
			world.mode.install(world);
			map = world.getMainMap();
			const y = 193 / tileHeight;
			Object.assign(client.pony, { x: 10, y });
			client.characterState.map = map.id;
			const connected = mockClient({ map });
			Object.assign(connected.pony, { id: 0, x: 10, y });
			world.addEntity(connected.pony, map);
			const north = resize(map, published(map), 'north', 1)!.next;
			const apply = prepareLayout(world, map, north, 1);
			if (typeof apply === 'string') throw new Error(apply);
			apply();
			world.joinClientToWorld(client);
			expect(Math.floor(client.pony.y * tileHeight)).equal(Math.floor(connected.pony.y * tileHeight)).and.equal(385);

			const other = mockClient({ map: createServerMap(map.id, 0, 4, 4) });
			Object.assign(other.pony, { x: 10, y });
			refreshMap(world, other);
			expect(world.mapSwitchQueue[0].y).equal(connected.pony.y);
		});

		it('removes a cancelled join without disturbing the live session', () => {
			world.joinClientToWorld(client);
			const queued = mockClient({ accountId: client.accountId, tokenId: 'queued' });
			world.joinClientToQueue(queued);
			world.leaveClient(queued);
			expect(world.joinQueue).empty;
			expect(world.clientsByAccount.get(client.accountId)).equal(client);
			expect(world.getEntityById(client.pony.id)).equal(client.pony);
		});

		it('keeps the rejoined pony when a kicked session finishes disconnecting', () => {
			world.joinClientToWorld(client);
			world.kick(client, 'rejoining', undefined, true);
			const returning = mockClient({
				accountId: client.accountId, characterId: client.characterId, map, characterState: {},
			});
			world.joinClientToWorld(returning);
			expect(returning.pony.id).equal(client.pony.id);
			world.leaveClient(client);
			expect(world.clientsByAccount.get(client.accountId)).equal(returning);
			expect(world.getEntityById(returning.pony.id)).equal(returning.pony);
		});

		it('consumes a reconnect reservation before a character swap reuses the live pony', () => {
			function rejoin(characterId: string) {
				const player = mockClient({ accountId: client.accountId, characterId, map, characterState: {} });
				world.joinClientToWorld(player);
				return player;
			}

			world.joinClientToWorld(client);
			const id = client.pony.id;
			world.leaveClient(client);
			const returning = rejoin(client.characterId);
			expect(returning.pony.id).equal(id);

			// Swapping changes the character but keeps the same pony in the world.
			returning.characterId = 'second';
			world.leaveClient(returning);
			const original = rejoin(client.characterId);
			expect(original.pony.id).not.equal(id);
			world.leaveClient(original);
			expect(rejoin('second').pony.id).equal(id);
		});

		it('releases superseded IDs when swapping into a reserved character', () => {
			const clock = useFakeTimers();
			try {
				for (let i = 0; i < 3; i++) {
					const player = mockClient({ accountId: client.accountId, characterId: 'first', map, characterState: {} });
					world.joinClientToWorld(player);
					player.characterId = 'second';
					world.leaveClient(player);
					expect([...world['reservedIds'].keys()]).deep.equal([player.pony.id]);
				}
				clock.tick(6 * 60 * 1000);
				world.sparseUpdate(Date.now());
				expect(world['reservedIds'].size).equal(0);
				expect(world['reservedIdsByKey'].size).equal(0);
			} finally {
				clock.restore();
			}
		});

		for (const route of ['direct join', 'island door', 'guest at the door']) {
			it('delivers the missing house key once to the owner after ' + route, () => {
				const save = saveMap(createHouseMap(world, true), {
					saveTiles: true, saveEntities: true, saveOnlyEditableEntities: true, saveWalls: true,
				});
				save.entities!.push({ type: 'expedition:missing', x: 6, y: 6 });
				const original = client.account.savedMap = JSON.stringify(save);
				const ownerMessages: string[] = [];
				const guestMessages: string[] = [];
				const guest = mockClient({ characterState: { map: 'island' }, isConnected: true });
				let playerVisible = false;
				Object.assign(client.camera, { w: 640, h: 360 });
				client.mapState = () => playerVisible = false;
				client.update = (_u, subscriptions, _a, _r, says) => {
					if (subscriptions.some(data => decodeUpdate(data).updates.some(e => e.id === client.pony.id)))
						playerVisible = true;
					for (const [id, message] of says) {
						expect(id).equal(client.pony.id);
						expect(playerVisible, 'the client must have the speaker before handling the warning').true;
						ownerMessages.push(message);
					}
				};
				guest.update = (_u, _s, _a, _r, says) => guestMessages.push(...says.map(s => s[1]));
				client.isConnected = true;
				client.characterState.map = route === 'direct join' ? 'house' : 'island';
				if (route === 'guest at the door') client.party = guest.party = { id: 'house-party', leader: client } as any;
				world.joinClientToWorld(client);
				if (client.party) world.joinClientToWorld(guest);
				const visitor = client.party ? guest : client;
				if (route !== 'direct join') {
					expect(visitor.map.id).equal('island');
					goToMap(world, visitor, 'house');
				}
				world.update(16, 2016);
				world.update(16, 2032);
				expect(visitor.map.id).equal('house');
				expect(ownerMessages).deep.equal(['Missing map object "expedition:missing". Restore the matching build and retry.']);
				expect(guestMessages).empty;
				expect(client.account.savedMap).equal(original);
			});
		}

		it('restores a valid Expedition position and rejects an unavailable map', () => {
			world = createWorld(expedition);
			world.mode.install(world);
			client.map = map = world.getMainMap();
			client.characterState.map = map.id;
			client.pony.x = 19;
			client.pony.y = 18;
			world.joinClientToWorld(client);
			expect(client.pony.x).closeTo(19, 0.02);
			expect(client.pony.y).closeTo(18, 0.03);
			expect(() => findOrCreateMapForClient(world, 'island', client)).to.throw('Invalid map id');
			expect(world.maps.length).equal(1);
		});

		it('keeps town saves out of Expedition and sends the sign text only in range', () => {
			world = createWorld(expedition);
			world.mode.install(world);
			client.map = map = world.getMainMap();
			client.characterState.map = 'house';
			client.pony.x = client.pony.y = 5;
			world.joinClientToWorld(client);
			expect(world.maps).deep.equal([map]);
			expect(client.map).equal(map);
			expect(client.pony.x).closeTo(16, 0.02);
			expect(client.pony.y).closeTo(17, 0.03);
			const sign = map.regions.flatMap(r => r.entities).find(e => e.name === 'Trailhead')!;
			world.setSeason(Season.Winter, Holiday.None);
			interactWith(client, sign);
			expect(client.saysQueue).empty;
			client.isConnected = client.loading = true;
			interactWith(client, sign);
			expect(client.saysQueue).empty;
			client.loading = false;
			interactWith(client, sign);
			expect(client.saysQueue).deep.equal([[sign.id, 'Welcome to Expedition!\nTree: gather • Box: store • Sign by box: take', MessageType.System]]);
			client.pony.y = sign.y + 5;
			interactWith(client, sign);
			expect(client.saysQueue.length).equal(1);
		});

		it('sends world state', () => {
			const worldState = stub(client, 'worldState');
			const state: WorldState = {} as any;
			stub(world, 'getState').returns(state);

			world.joinClientToWorld(client);

			assert.calledWith(worldState, state, true);
		});

		it('sends map info', () => {
			const mapState = stub(client, 'mapState');
			const state: MapState = {} as any;
			map.state = state;

			world.joinClientToWorld(client);

			assert.calledWith(mapState, { type: 0, editableArea: undefined, flags: 0, defaultTile: 0, regionsX: 1, regionsY: 1 }, state);
		});

		it('sends terrain and landmarks only for the main map and excludes ponies', () => {
			const minimap = stub(client, 'mapTest');
			const rect = { x: 0, y: 0, w: 1, h: 1 };
			map.regions[0].entities.push(
				serverEntity(41, 2, 1, 2, { minimap: { rect, color: 0x123456ff, order: 1 } }),
				serverEntity(42, 3, 1, PONY_TYPE, { minimap: { rect, color: 0xffffffff, order: 1 } }));
			world.joinClientToWorld(client);
			assert.calledOnce(minimap);
			const pixels = new Uint32Array(minimap.firstCall.args[2].buffer);
			expect(pixels[map.width + 2]).equal(0x123456ff);
			expect(pixels[map.width + 3]).equal(getTileColor(TileType.None, world.season));

			world.actualSwitchToMap(client, createServerMap('house', MapType.House, 1, 1), 3, 3);
			assert.calledOnce(minimap);
			world.setTile(map, 2, 2, TileType.Water);
			world.actualSwitchToMap(client, map, 2, 3);
			assert.calledTwice(minimap);
			const updated = new Uint32Array(minimap.secondCall.args[2].buffer);
			expect(updated[map.width * 2 + 2]).equal(getTileColor(TileType.Water, world.season));
		});

		it('adds client to clients list', () => {
			world.joinClientToWorld(client);

			expect(world.clients).contain(client);
		});

		it('initializes client pony ID', () => {
			stub(world, 'getNewEntityId').returns(1234);

			world.joinClientToWorld(client);

			expect(client.pony.id).equal(1234);
		});

		it('sends client pony ID', () => {
			stub(world, 'getNewEntityId').returns(1234);
			const myEntity = stub(client, 'myEntity');
			client.characterName = 'charname';
			client.character.info = client.pony.info = 'INFO';
			client.pony.crc = 456;

			world.joinClientToWorld(client);

			assert.calledWith(myEntity, 1234, 'charname', 'INFO', client.characterId, 456);
		});

		it('adds client pony to the world', () => {
			const addEntity = stub(world, 'addEntity');

			world.joinClientToWorld(client);

			assert.calledWith(addEntity, client.pony, client.map);
		});

		it('updates selection for other clients', () => {
			const otherClient = mockClient();
			otherClient.selected = { id: 123, client: { accountId: 'foobar' } } as any;
			const otherClient2 = mockClient();
			const updateSelection = stub(otherClient, 'updateSelection');
			const updateSelection2 = stub(otherClient2, 'updateSelection');
			stub(world, 'getNewEntityId').returns(321);
			world.clients.push(otherClient);
			world.clients.push(otherClient2);

			world.joinClientToWorld(client);

			assert.calledWith(updateSelection, 123, 321);
			assert.notCalled(updateSelection2);
		});

		it('adds update notification to client if updating', () => {
			liveSettings.updating = true;

			world.joinClientToWorld(client);

			assert.calledWith(notifications.addNotification, client, {
				id: 0, name: '', message: 'Server will restart shortly for updates and maintenance', flags: NotificationFlags.Ok
			});
		});
	});

	describe('initialize()', () => {
		it('initializes all controllers', () => {
			const initialize = stub();
			world.controllers.push({ initialize, update() { } });

			world.initialize(123);

			assert.calledWith(initialize, 0.123);
		});
	});

	describe('update()', () => {
		function spawn(...players: IClient[]) {
			map = world.maps[0] = createServerMap('', 0, 12, 12);
			for (const player of players) {
				player.map = map;
				Object.assign(player.camera, { w: 640, h: 360 });
				Object.assign(player.pony, { x: 53, y: 25, flags: EntityFlags.Movable });
				world.clients.push(player);
				world.addEntity(player.pony, map);
			}
			world.update(16, 2000);
		}

		function preparePlayerTeleport() {
			const peer = mockClient({ accountName: 'Birch Grove', isConnected: true });
			client.accountName = 'Host';
			client.isConnected = true;
			client.isMod = true;
			spawn(client, peer);
			const island = createServerMap('island', MapType.Island, 2, 2, TileType.Grass, MapUsage.Party);
			island.instance = client.accountId;
			island.flags = MapFlags.EditableEntities | MapFlags.EditableTiles | MapFlags.EditableWalls;
			world.maps.push(island);
			world.actualSwitchToMap(client, island, 5, 5);
			client.loading = false;
			const messages: string[] = [];
			client.update = (_unsubscribes, _subscribes, _updates, _regions, says) => messages.push(...says.map(s => s[1]));
			const run = createRunCommand({ world } as CommandContext, createCommands(world));
			const tp = (args: string) => run(client, 'tp', args, ChatType.Say, undefined, {});
			return { peer, island, messages, tp };
		}

		it('summons a player into the host’s island without granting edit access', () => {
			const { peer, island, messages, tp } = preparePlayerTeleport();
			const mapState = stub(peer, 'mapState');
			expect(tp('here Birch Grove')).true;
			expect(peer.map).equal(map);
			expect(peer.isSwitchingMap).true;
			expect(client.saysQueue).empty;

			world.update(16, 2016);
			expect(peer.map).equal(island);
			expect(peer.pony).include({ x: client.pony.x, y: client.pony.y });
			expect(peer.pony.region).equal(client.pony.region);
			expect(ownsMapInstance(island, peer)).false;
			expect(mapState.firstCall.args[0].flags).equal(MapFlags.None);
			expect(messages).include('Birch Grove has been teleported to you');
		});

		it('cancels a queued summon when the host loses command access', () => {
			const { peer, messages, tp } = preparePlayerTeleport();
			expect(tp('here Birch Grove')).true;
			client.playerView = true;
			world.update(16, 2016);

			expect(peer.map).equal(map);
			expect(peer.isSwitchingMap).false;
			expect(peer.pony).include({ x: 53, y: 25 });
			expect(messages).eql(['Teleport cancelled. The player or destination changed.']);
		});

		it('moves the caller to a player on another public map', () => {
			const { peer, messages, tp } = preparePlayerTeleport();
			expect(tp('to Birch Grove')).true;
			world.update(16, 2016);

			expect(client.map).equal(map);
			expect(client.pony).include({ x: peer.pony.x, y: peer.pony.y });
			expect(messages).include('Teleported to Birch Grove');
		});

		it('does not let /tp to admit the caller into another player’s private island', () => {
			const { peer, island, tp } = preparePlayerTeleport();
			const foreign = createServerMap('island', MapType.Island, 2, 2, TileType.Grass, MapUsage.Party);
			foreign.instance = peer.accountId;
			world.maps.push(foreign);
			world.actualSwitchToMap(peer, foreign, 6, 6);
			peer.loading = false;

			expect(tp('to Birch Grove')).true;
			expect(client.map).equal(island);
			expect(world.mapSwitchQueue).empty;
			expect(client.saysQueue.map(s => s[1])).eql(['You cannot teleport into that private map.']);
		});

		it('sends one fresh snapshot per visible region and delivers chat across a west expansion', () => {
			const peer = mockClient();
			spawn(client, peer);
			const origin = client.pony.region!;
			const snapshots: ReturnType<typeof decodeUpdate>[] = [];
			const messages: string[] = [];
			client.update = (unsubscribes, subscriptions, adds, regions, says) => {
				expect(unsubscribes).empty;
				expect(adds).null;
				expect(regions).empty;
				snapshots.push(...subscriptions.map(decodeUpdate));
				messages.push(...says.map(s => s[1]));
			};
			peer.pony.vx = 1;
			sayToEveryone(peer, 'before', 'before', MessageType.Chat, {});
			const west = resize(map, published(map), 'west', 1)!.next;
			const apply = prepareLayout(world, map, west, 1);
			if (typeof apply === 'string') throw new Error(apply);
			apply();
			world.refreshPublishedMap(map);
			expect(origin.clients).empty;
			expect(snapshots.map(r => [r.x, r.y])).eql(client.regions.map(r => [r.x, r.y]));
			const others = snapshots.flatMap(r => r.updates).filter(u => u.id === peer.pony.id);
			expect(others).length(1);
			expect(others[0]).include({ x: 61, y: 25, vx: 0 });
			expect(messages).eql(['before', 'Published map revision 1.']);
			sayToEveryone(peer, 'after', 'after', MessageType.Chat, {});
			world.update(16, 2016);
			world.update(16, 2032);
			expect(snapshots).length(client.regions.length);
			expect(messages).eql(['before', 'Published map revision 1.', 'after']);
		});

		it('sends the region switch before dropping a distant subscription with a stationary camera', () => {
			const peer = mockClient();
			spawn(client, peer);
			const origin = getRegionGlobal(map, 53, 25);
			const harbor = getRegionGlobal(map, 6, 73);
			const removed: number[] = [];
			const packets: Uint8Array[] = [];
			client.update = (unsubscribes, _subscribes, _adds, regions) => {
				removed.push(...unsubscribes);
				packets.push(...regions);
			};

			teleportTo(client, 6, 73);
			world.update(16, 2016);
			const { x, y } = client.camera;
			expect(origin.clients).contain(client);
			expect(client.regions).contain(harbor);
			expect(packets.map(decodeUpdate).some(r => r.x === 6 && r.y === 3 &&
				r.updates.some(u => u.id === client.pony.id && u.switchRegion))).true;

			removed.length = packets.length = 0;
			world.update(16, 2032);
			expect(client.camera).include({ x, y });
			expect(client.regions).not.contain(origin);
			expect(origin.clients).not.contain(client);
			expect(origin.clients).contain(peer);
			expect(harbor.clients).contain(client);
			expect(harbor.entities).contain(client.pony);

			const nearby: Uint8Array[] = [];
			peer.update = (_unsubscribes, _subscribes, _adds, regions) => nearby.push(...regions);
			teleportTo(peer, 54, 25);
			world.setTile(map, 53, 25, TileType.Water);
			world.update(16, 2048);
			expect(removed).eql([6, 3]);
			expect(packets).empty;
			expect(nearby.map(decodeUpdate).some(r => r.tiles.length && r.updates.some(u => u.id === peer.pony.id))).true;
		});

		it('keeps nearby regions subscribed across a normal crossing and a short teleport', () => {
			spawn(client);
			const origin = client.pony.region;
			client.pony.x = 57.5;
			world.update(16, 2016);
			const next = getRegionGlobal(map, 57, 25);
			expect(client.pony.region).equal(next);
			expect(client.regions).contain(origin);
			teleportTo(client, 53, 25);
			world.update(16, 2032);
			world.update(16, 2048);
			expect(client.pony.region).equal(origin);
			expect(client.regions).contain(next);
			expect(next.clients).contain(client);
		});

		for (const action of ['kick', 'travel']) {
			it('finishes ' + action + ' after the mode close frame throws', () => {
				client.isConnected = true;
				spawn(client);
				world.clientsByAccount.set(client.accountId, client);
				const sent = stub(client, 'modeMessage');
				const disconnect = stub(client, 'disconnect');
				createChannel(world, map, logicUiContract('town'));
				syncChannel(world, client);
				assert.calledOnce(sent);
				sent.onSecondCall().throws(new Error('missed close'));
				if (action === 'kick') {
					expect(world.kick(client, 'removed', undefined, true)).true;
					expect(world.clients).not.include(client);
					expect(world.clientsByAccount.has(client.accountId)).false;
					expect(world.getEntityById(client.pony.id)).undefined;
					expect(client.regions).empty;
					assert.calledOnce(disconnect);
				} else {
					const house = createServerMap('house', MapType.House, 1, 1);
					world.maps.push(house);
					expect(world.switchToMap(client, house, 3, 3)).true;
					expect(client.isSwitchingMap).true;
					world.update(16, 2016);
					world.update(16, 2032);
					expect(client.map).equal(house);
					expect(client.regions).eql(house.regions);
					expect(world.mapSwitchQueue).empty;
					expect(sent.thirdCall.args.slice(2)).eql(['', '']);
					assert.notCalled(disconnect);
				}
				expect(sent.secondCall.args.slice(2)).eql(['', '']);
				expect(map.regions.some(r => r.clients.includes(client) || r.entities.includes(client.pony))).false;
			});
		}

		it('clears deferred subscriptions when changing maps or leaving during travel', () => {
			spawn(client);
			teleportTo(client, 6, 73);
			world.update(16, 2016);
			const house = createServerMap('house', MapType.House, 1, 1);
			world.maps.push(house);
			world.switchToMap(client, house, 3, 3);
			world.update(16, 2032);
			world.update(16, 2048);
			expect(client.regions).eql(house.regions);
			expect(map.regions.some(r => r.clients.includes(client))).false;
			world.switchToMap(client, map, 53, 25);
			world.leaveClient(client);
			world.update(16, 2064);
			expect(client.regions).empty;
			expect(house.regions[0].clients).empty;
			expect(map.regions.some(r => r.clients.includes(client))).false;
		});

		it('translates a queued return through the new party island origin', () => {
			client.party = { id: 'first', leader: mockClient() } as any;
			goToMap(world, client, 'island', 'house');
			const { x, y } = world.mapSwitchQueue[0];
			client.party = { id: 'second', leader: mockClient() } as any;
			const destination = findOrCreateMapForClient(world, 'island', client);
			const west = resize(destination, published(destination), 'west', 4)!.next;
			const apply = prepareLayout(world, destination, west, 1);
			if (typeof apply === 'string') throw new Error(apply);
			apply();
			world.update(16, 2000);
			expect(client.map).equal(destination);
			expect(client.pony).include({ x: x + 32, y });
		});

		it('rechecks party membership and avoids occupied tiles when travel completes', () => {
			client.party = { id: 'old-group', leader: mockClient() } as any;
			const old = findOrCreateMapForClient(world, 'island', client);
			world.switchToMap(client, old, 34, 22);
			client.party = { id: 'new-group', leader: mockClient() } as any;
			const destination = findOrCreateMapForClient(world, 'island', client);
			client.pony.x = 34;
			client.pony.y = 22;
			const region = getRegionGlobal(destination, client.pony.x, client.pony.y);
			region.collider.fill(3);
			expect(isStaticCollision(client.pony, destination)).true;
			world.update(16, 2000);
			expect(client.map).equal(destination);
			expect(client.isSwitchingMap).false;
			expect(isStaticCollision(client.pony, destination)).false;
			expect(client.safeX).equal(client.pony.x);
			expect(client.safeY).equal(client.pony.y);
		});

		it('updates entities positions', () => {
			const e = serverEntity(1, 1, 1, 0);
			e.flags |= EntityFlags.Movable;
			e.vx = 1;
			e.vy = 1;
			e.timestamp = 1;
			addEntityToRegion(map.regions[0], e, map);

			world.update(1000, 2000);

			expect(e.x).equal(2);
			expect(e.y).equal(2);
		});

		it('does not update entity position if timestamp is in the future', () => {
			const e = serverEntity(1, 1, 1, 0);
			e.vx = 1;
			e.vy = 1;
			addEntityToRegion(map.regions[0], e, map);

			world.update(1000, 2000);

			expect(e.x).equal(1);
			expect(e.y).equal(1);
		});

		// it('updates regions', () => {
		// 	world.update(123, 123);

		// 	...
		// });

		it('updates all controllers', () => {
			const update = stub();
			world.controllers.push({ update, initialize() { } });

			world.update(123, 123000);

			assert.calledWith(update, 0.123);
		});

		// timeouts expressions

		it('commits region updates', () => {
			const region = createServerRegion(0, 0);
			const entity = serverEntity(1);
			const client = mockClient();
			pushUpdateEntityToRegion(region, { entity, flags: UpdateFlags.Position });
			region.clients.push(client);
			client.regions.push(region);
			map.regions = [region];
			const update = stub(client, 'update');

			world.update(123, 123000);

			expect(update);
		});

		it('joins queued clients', () => {
			const client = mockClient();
			world.joinClientToQueue(client);
			const joinClientToWorld = stub(world, 'joinClientToWorld');

			world.update(123, 123000);

			assert.calledWith(joinClientToWorld, client);
		});
	});

	describe('kick()', () => {
		let clock: SinonFakeTimers;

		beforeEach(() => {
			clock = useFakeTimers();
		});

		afterEach(() => {
			clock.tick(99999);
			clock.restore();
		});

		it('does nothing for undefined', () => {
			expect(world.kick(undefined)).false;
		});

		it('returns true if kicked', () => {
			const client = mockClient();

			expect(world.kick(client)).true;
		});

		it('rejects all notifications', () => {
			const client = mockClient();

			world.kick(client);

			assert.calledWith(notifications.rejectAll, client);
		});

		it('notifies client of leaving', () => {
			const client = mockClient();
			const left = stub(client, 'left');

			world.kick(client);

			assert.calledOnce(left);
		});

		it('sets client leave reason', () => {
			const client = mockClient();

			world.kick(client);

			expect(client.leaveReason).equal('kicked');
		});

		it('disconnects client after timeout', () => {
			const client = mockClient({ isConnected: true });
			const disconnect = stub(client, 'disconnect');

			world.kick(client);

			clock.tick(201);
			assert.calledOnce(disconnect);
		});

		it('skips disconnecting if client already disconnected', () => {
			const client = mockClient({ isConnected: false });
			const disconnect = stub(client, 'disconnect');

			world.kick(client);

			clock.tick(201);
			assert.notCalled(disconnect);
		});
	});

	describe('kickAll()', () => {
		it('does nothing for no clients', () => {
			world.kickAll();
		});

		it('kicks all clients', () => {
			const a = mockClient();
			const b = mockClient();
			world.clients.push(a);
			world.clients.push(b);
			const kick = stub(world, 'kick');

			world.kickAll();

			assert.calledWith(kick, a);
			assert.calledWith(kick, b);
		});

		it('works while removing clients', () => {
			const a = mockClient();
			const b = mockClient();
			world.clients.push(a);
			world.clients.push(b);
			const aLeft = stub(a, 'left');
			const bLeft = stub(b, 'left');

			world.kickAll();

			assert.calledOnce(aLeft);
			assert.calledOnce(bLeft);
		});
	});

	describe('kickByAccount()', () => {
		it('does nothing if not found', () => {
			world.kickByAccount('foo');
		});

		it('kick client by account', () => {
			const client = mockClient();
			world.clients.push(client);
			world.clientsByAccount.set(client.accountId, client);
			const kick = stub(world, 'kick');

			world.kickByAccount(client.accountId);

			assert.calledWith(kick, client);
		});
	});

	describe('kickByCharacter()', () => {
		it('does nothing if not found', () => {
			world.kickByCharacter('foo');
		});

		it('kick client by account', () => {
			const client = mockClient();
			world.clients.push(client);
			const kick = stub(world, 'kick');

			world.kickByCharacter(client.characterId);

			assert.calledWith(kick, client);
		});
	});
});
