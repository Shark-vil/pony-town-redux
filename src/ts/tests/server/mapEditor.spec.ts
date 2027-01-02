import '../lib';
import { expect } from 'chai';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join as joinPath } from 'node:path';
import { LogicContext } from '../../common/logic';
import type { LogicGraph } from '../../common/logicGraph';
import { mapLogic } from '../../server/logic';
import { restoreEditor, saveEditor } from '../../server/editorStorage';
import { logger } from '../../server/consoleLogger';
import { createSandbox } from 'sinon';
import { barrel, bat, carrot3, carrotHeld, cat, CatAnimation, boxFruits, cliffS2, crystalHeld, crystalLantern, getEntityKeys, holly, lanternOn, pine, placeableEntities, tree, triggerBoat, woodenFencePole1, woodenFencePole5 } from '../../common/entities';
import { tileHeight, tileWidth } from '../../common/constants';
import { EntityFlags, getAnimationFromEntityState, Holiday, MapType, MessageType, SayData, Season, TileType, UpdateFlags } from '../../common/interfaces';
import { directUse, useGraph } from '../../common/blueprint';
import { contract, frame, integer, message, record, request, text } from '../../common/modeNetwork';
import { createInventory } from '../../modes/expedition/server/inventory';
import { installRewards, keyTrader, openChest } from '../../modes/expedition/server/rewards';
import { EditorCommand, EditorEdge, EditorResult, GraphBinding, ObjectLogic, UseBinding } from '../../common/mapEditor';
import { getMapHeightAt, getTile } from '../../common/worldMap';
import { isStaticCollision } from '../../common/collision';
import { obstruction } from '../../common/trace';
import { registerModes } from '../../modes/server';
import { expedition } from '../../modes/expedition/server';
import { RegisteredOperation, readSign } from '../../server/mapActions';
import { saySystem, sayTo, sayToEveryone } from '../../server/chat';
import { createChannel, receiveMode, syncChannel } from '../../server/modeNetwork';
import { createInteractions, privateNotice } from '../../server/sdk';
import { interactWith, updateClientCharacter } from '../../server/playerUtils';
import { createCoinAction } from './fixtures/coin';
import { EDITOR_HISTORY_LIMIT, HOUSE_ENTITY_LIMIT } from '../../server/constants';
import * as db from '../../server/db';
import { editorAccess, editorKey, manageEditor } from '../../server/mapEditor';
import { town } from '../../server/maps/town';
import { IClient, MapUsage, ServerMap } from '../../server/serverInterfaces';
import { createCaveMap } from '../../server/maps/caveMap';
import { createMainMap, updateMainMapSeason } from '../../server/maps/mainMap';
import { createHouseMap, defaultHouseSave } from '../../server/maps/houseMap';
import { createIslandMap, defaultIslandSave } from '../../server/maps/islandMap';
import { PlantController } from '../../server/controllers/plantController';
import { UpdateController } from '../../server/controllers/updateController';
import { findTrees, updateTreehidingEntities } from '../../server/controllers/flyingCritterController';
import { createSignWithText } from '../../server/controllerUtils';
import { addEditorScenery, addEditorSign, visibleScenery } from '../../server/editorScenery';
import { checkElevation, defaults, prepareLayout, published } from '../../server/editorLayout';
import { createServerMap, getMapInfo, loadMap, saveMap, setTile } from '../../server/serverMap';
import { findOrCreateMapForClient, World } from '../../server/world';
import { mockClient } from '../mocks';

describe('Map editor', () => {
	const sandbox = createSandbox();
	const sprite = getEntityKeys()[placeableEntities[0].type];
	const coin: UseBinding = { event: 'entity.interact', operation: 'fixture.addCoinToPlayer', args: { amount: 1 } };
	const paint = { action: 'paint', x: 1, y: 2, tile: TileType.Wood, w: 2, h: 1 } as const;
	let world: World;
	let map: ServerMap;
	let admin: IClient;
	let player: IClient;
	let key: string;
	function join(name: string) {
		const client = mockClient({ map, characterName: name, isConnected: true });
		world.clients.push(client);
		world.clientsByAccount.set(client.accountId, client);
		return client;
	}
	function send(command: EditorCommand, client = admin, token = client.editorDraft?.token): Promise<EditorResult> {
		return manageEditor(world, client, { ...command, key, revision: map.editor?.revision || 0, token });
	}
	beforeEach(() => {
		const unused = {} as any;
		world = new World({ id: 'test', flags: {} } as any, town, { partyChanged: { subscribe() {} } } as any,
			unused, unused, unused, () => ({}), unused, { stats: () => ({}) } as any);
		world.maps.push(map = createServerMap('main', MapType.None, 2, 1, TileType.Grass));
		admin = join('Map owner');
		admin.account.roles = ['admin'];
		player = join('Visiting player');
		key = editorKey(world, map);
		sandbox.stub(db, 'findAccount').resolves(admin.account);
	});
	afterEach(() => sandbox.restore());

	it('shows registered Blueprint sources in the scene without making fixed placements editable', async () => {
		const graph: LogicGraph = {
			schema: 2, types: 1, nodes: [{ id: 'use', op: 'event.use', version: 1 }],
			variables: [], execution: [], values: [],
		};
		mapLogic(world, map).addGraph({ id: 'example', sprite: 'sign', x: 4.5, y: 4.5, range: 5 }, graph);
		const { scene, layout, token } = await send({ action: 'open' });
		const sign = scene?.scripts?.['script:example'];
		expect(sign).to.include({ sprite: 'sign', x: 4.5, y: 4.5, range: 5 });
		expect(sign?.logic?.graph).eql(graph);
		expect(scene?.scenery.filter(entry => entry[4] === 'script:example')).length(1);
		expect(layout?.objects).empty;
		for (const action of ['duplicate', 'remove'] as const) {
			expect((await send({ action, id: 'script:example' }, admin, token)).error).match(/Select an object/);
		}
		expect((await send({ action: 'change', object: { ...sign!, x: 6.5 } }, admin, token)).error).match(/Select an object/);
	});

	it('separates admin rights from developer, moderator, building, party and tools privileges', async () => {
		expect(editorAccess(world, map, admin)).include({ key, edit: true, bind: true, publish: true, manage: true });
		admin.account.roles = ['owner'];
		expect(editorAccess(world, map, admin)?.manage).true;
		admin.playerView = true;
		expect(editorAccess(world, map, admin)).null;
		player.isMod = true;
		player.account.roles = ['dev', 'mod'];
		map.usage = MapUsage.Party;
		map.instance = player.accountId;
		expect(editorAccess(world, map, player)).null;
		expect((await send({ action: 'open' }, player)).error).match(/access/);
		const privateKey = editorKey(world, map);
		admin.playerView = false;
		expect(editorAccess(world, map, admin)?.manage, 'admin visiting another private instance').true;
		map.instance = admin.accountId;
		expect(editorKey(world, map)).not.equal(privateKey).and.not.equal(key);
		expect(editorAccess(world, map, admin)?.manage).true;
	});
	it('updates a single grant, rejects other instances and drops the draft on revocation', async () => {
		const refresh = sandbox.spy(player, 'editorAccess');
		await send({ action: 'open' });
		const [{ id, name }] = (await send({ action: 'people' })).people!;
		expect(name).equal(player.characterName);
		expect(id).not.equal(player.accountId);
		const rights = { edit: true, bind: false, publish: false };
		expect((await send({ action: 'grant', id: admin.accountId, rights })).error).to.be.a('string');
		await send({ action: 'grant', id, rights });
		expect(refresh.firstCall.args[0]).include({ ...rights, manage: false });
		const grant = editorAccess(world, map, player)!;
		await send({ action: 'open' }, player);
		expect((await send({ action: 'people' }, player)).error).match(/access/);
		expect((await send({ action: 'grant', id, rights: { ...rights, bind: true } }, player)).error).match(/access/);
		const token = (await send(paint, player)).token!;
		expect(token).to.be.a('string');
		expect((await manageEditor(world, player, { ...grant, ...paint, token, key: 'different' })).error).match(/changed/);
		expect((await manageEditor(world, player, { ...grant, ...paint, token, revision: 1 })).error).match(/changed/);
		map.instance = 'different';
		expect(editorAccess(world, map, player)).null;
		map.instance = undefined;
		await send({ action: 'grant', id, rights: { ...rights, edit: false } });
		expect(player.editorDraft).undefined;
		expect(refresh.lastCall.args[0]).null;
		expect((await send(paint, player, token)).error).match(/access/);
		await send({ action: 'grant', id, rights: { ...rights, publish: true } });
		expect((await send(paint, player, token)).error).match(/changed/);
	});
	it('rejects a stale admin list after another admin revoked the grant', async () => {
		const peer = join('Second administrator');
		peer.account.roles = ['admin'];
		await send({ action: 'open' });
		await send({ action: 'open' }, peer);
		const [{ id }] = (await send({ action: 'people' })).people!;
		const rights = { edit: true, bind: false, publish: true };
		await send({ action: 'grant', id, rights });
		await send({ action: 'people' }, peer);
		await send({ action: 'grant', id, rights: { edit: false, bind: false, publish: false } });
		const stale = await send({ action: 'grant', id, rights: { ...rights, bind: true } }, peer);
		expect(stale.error).match(/Refresh players/);
		expect(editorAccess(world, map, player)).null;
		expect((await send({ action: 'people' }, peer)).people![0].edit).false;
	});

	it('remembers an unpublished draft after undo history drops the opening layout', async () => {
		await send({ action: 'open' });
		const place = { action: 'place', sprite, x: 1, y: 2 } as const;
		await send(place);
		expect((await send({ action: 'undo' })).dirty).false;
		for (let i = 0; i <= EDITOR_HISTORY_LIMIT; i++) await send(place);
		let result: EditorResult = {};
		for (let i = 0; i < EDITOR_HISTORY_LIMIT; i++) result = await send({ action: 'undo' });
		expect(result.layout!.objects).length(1);
		expect(result.undo).false;
		expect(result.dirty).true;
		expect((await send({ action: 'revert', confirm: false })).error).a('string');
		const reverted = await send({ action: 'revert', confirm: true });
		expect(reverted.layout).eql(published(map));
		expect(reverted.dirty).false;
		expect((await send({ action: 'undo' })).layout).eql(result.layout);
		expect((await send({ action: 'redo' })).dirty).false;
	});

	it('cancels an admin write across a character swap and return during the roles check', async () => {
		await send({ action: 'open' });
		await send(paint);
		const pending = send(publish);
		const original = admin.character;
		original.name = admin.characterName;
		player.character.name = player.characterName;
		updateClientCharacter(admin, player.character);
		updateClientCharacter(admin, original);
		expect((await pending).error).contain('changed');
		expect(map.editor).undefined;
		expect(await send(publish)).eql({});
	});

	it('rechecks identity, connection and admin role after the account read', async () => {
		const pending = send({ action: 'open' });
		admin.isConnected = false;
		expect((await pending).error).match(/changed/);
		admin.isConnected = true;
		const next = send({ action: 'open' });
		world.clientsByAccount.set(admin.accountId, player);
		expect((await next).error).match(/changed/);
		world.clientsByAccount.set(admin.accountId, admin);
		const valid = await send({ action: 'open' });
		expect(valid.token).to.be.a('string');
		(db.findAccount as any).resolves({ roles: [] });
		expect((await send(paint)).error).match(/access/);
		expect(admin.editorDraft).undefined;
	});
	it('keeps undo, redo, an isolated playtest and cancellation private to the session', async () => {
		const first = await send({ action: 'open' });
		expect(first.scene).include({ width: 16, height: 8 });
		const original = getTile(map, paint.x, paint.y);
		const second = await send(paint);
		expect(second.layout!.tiles).eql([[1, 2, paint.tile], [2, 2, paint.tile]]);
		expect((await send(paint, admin, first.token)).error).match(/changed/);
		const placed = await send({ action: 'place', sprite, x: 3.5, y: 4.5 });
		const object = placed.layout!.objects[0];
		expect(object.id).equal(placed.selected);
		const edited = { ...object, x: 5, label: 'Desk', range: 3, collision: 'pass' as const };
		await send({ action: 'change', object: edited });
		expect((await send({ action: 'undo' })).layout!.objects).eql([object]);
		expect((await send({ action: 'redo' })).layout!.objects).eql([edited]);
		expect((await send({ action: 'playtest' })).scene).eql(first.scene);
		expect((await send({ action: 'remove', id: object.id })).layout!.objects).empty;
		await send({ action: 'undo' });
		expect((await send(paint)).redo).false;
		await send({ action: 'close' });
		expect((await send({ action: 'open' })).layout).eql({ width: 16, height: 8, offsetX: 0, offsetY: 0, tiles: [], objects: [] });
		expect(getTile(map, paint.x, paint.y)).equal(original);
		expect(map.regions.every(r => r.entities.length === 0)).true;
		expect(player.editorDraft).undefined;
	});
	const raise = { action: 'elevate', version: 1, x: 9, y: 2, w: 1, h: 1, tool: 'raise' } as const;
	const publish = { action: 'publish', confirm: true } as const;
	const rollback = { action: 'rollback', confirm: true } as const;
	it('publishes an invisible wall as a solid editor tile and removes its collision on rollback', async () => {
		populate();
		await send({ action: 'open' });
		const sprite = 'collider-invisible-wall';
		const placed = await send({ action: 'place', sprite, x: 7.5, y: 3.5 });
		expect(placed.layout!.objects[0]).include({ sprite, collision: 'sprite' });
		const ray = () => obstruction(map, { x: 6, y: 3.5 }, { x: 9, y: 3.5 }, false);
		expect(ray()).undefined;
		expect(await send(publish)).eql({});
		expect(ray()).eql({ x: 7, y: 3.5 });
		expect(isStaticCollision({ ...admin.pony, x: 7.5, y: 3.5 }, map)).true;
		expect(isStaticCollision({ ...admin.pony, x: 8.1, y: 3.5 }, map)).false;
		admin.loading = player.loading = false;
		await send({ action: 'open' });
		expect(await send(rollback)).eql({});
		expect(ray()).undefined;
	});
	it('retargets a flying critter after a crown disappears and retires it safely without trees', () => {
		addEditorScenery(world, map, 'pine', pine(9, 3, 0));
		expect(visibleScenery(map, published(map)).size).equal(1);
		const [crown] = findTrees(map);
		const batEntity = world.addEntity(bat(1, 2), map);
		const active = [Object.assign(batEntity, { targetTree: tree(2, 2, 0)[2] })];
		const tick = () => updateTreehidingEntities(active, world, map, 1, 1, 1, bat, () => false);
		tick();
		expect(active[0].targetTree).equal(crown);
		const install = prepareLayout(world, map, { ...published(map), removedScenery: ['base:pine'] }, 1);
		if (typeof install === 'string') throw new Error(install);
		expect(install()).undefined;
		tick();
		expect(active).empty;
		expect(world.getEntityById(batEntity.id)).undefined;
	});

	function populate() {
		for (const c of [admin, player]) {
			Object.assign(c.pony, { x: 3, y: 5 });
			world.addEntity(c.pony, map);
			c.regions.push(c.pony.region!);
			c.pony.region!.clients.push(c);
		}
	}
	async function expand(edge: EditorEdge, regions = 1) {
		const preview = await send({ action: 'previewResize', edge, regions });
		expect(preview.impact?.blocked).eql([]);
		return send({ action: 'resize', edge, regions, confirm: true });
	}

	it('previews removals, requires the matching confirmation and checks players again at publication', async () => {
		populate();
		await send({ action: 'open' });
		await send({ ...paint, x: 10 });
		const item = await send({ action: 'place', x: 13, y: 3, sprite });
		const crop = { action: 'resize', regions: -1, edge: 'east', confirm: true } as const;
		expect((await send(crop)).error).match(/Preview/);
		const preview = await send({ ...crop, action: 'previewResize' });
		expect(preview.impact).include({ removedTiles: 64, removedPaint: 2 });
		expect(preview.impact!.removedObjects[0]).contain(item.selected!.slice(0, 6));
		expect((await send({ ...crop, confirm: false })).error).match(/confirm/);
		expect((await send({ ...crop, edge: 'west' })).error).match(/Preview/);
		expect((await send(crop)).layout).include({ width: 8, height: 8 });
		expect((await send({ action: 'undo' })).layout).eql(item.layout);
		expect((await send({ action: 'redo' })).layout!.tiles).empty;
		player.pony.x = 12;
		const original = map.regions;
		expect((await send(publish)).error).contain('player');
		expect(map.regions).equal(original);
		player.pony.x = 3;
		expect((await send({ ...publish, confirm: false })).error).to.be.a('string');
		world.mapSwitchQueue.push({ map, x: 10, y: 4, client: player });
		expect((await send(publish)).error).contain('changing maps');
		world.mapSwitchQueue.length = 0;
		expect(await send(publish)).eql({});
		expect(map.width).equal(8);
		expect(admin.editorDraft).undefined;
		expect(player.regions).eql([map.regions[0]]);
		expect(original[0].clients).empty;
	});

	it('moves from all four edges in region steps and keeps terrain and object IDs attached to the original coordinates', async () => {
		populate();
		await send({ action: 'open' });
		await send(paint);
		const { selected } = await send({ action: 'place', sprite, x: 6, y: 3 });
		for (const edge of ['north', 'east', 'south', 'west'] as const) await expand(edge);
		const layout = (await send({ action: 'playtest' })).layout!;
		expect(layout).include({ width: 32, height: 24, offsetX: 8, offsetY: 8 });
		expect(layout.tiles).eql([[9, 10, paint.tile], [10, 10, paint.tile]]);
		expect(layout.objects[0]).include({ id: selected, x: 14, y: 11 });
		expect(map.width).equal(16);
		const mini = sandbox.spy(player, 'mapTest');
		expect(await send(publish)).eql({});
		expect(map.spawnArea).include({ x: 8, y: 8 });
		expect(player.pony).include({ x: 11, y: 13 });
		expect(player.pony.region).equal(map.regions[5]);
		expect(mini.firstCall.args.slice(0, 2)).eql([32, 24]);
		expect(mini.firstCall.args[2]).length(32 * 24 * 4);
		expect(getTile(map, 9, 10)).equal(paint.tile);
		const copy = map.regions[5].entities.find(e => e.editorId === selected)!;
		expect(world.getEntityById(copy.id)).equal(copy);
		admin.loading = player.loading = false;
		await send({ action: 'open' });
		expect(await send(rollback)).eql({});
		expect(world.getEntityById(copy.id)).undefined;
		expect(player.pony).include({ x: 3, y: 5 });
		expect(map).include({ width: 16, height: 8 });
		expect(map.editor?.revision).equal(2);
		expect(getTile(map, 1, 2)).equal(TileType.Grass);
	});

	it('allows off-map bats and limits expensive publication checks to one per tick', async () => {
		populate();
		world.now = 1000;
		world.addEntity(bat(-1, 2), map);
		await send({ action: 'open' });
		await expand('north');
		const { layout } = await send({ action: 'place', sprite, x: .5, y: 8.5 });
		await send({ action: 'change', object: { ...layout!.objects[0], collision: 'block' } });
		expect((await send(publish)).error).contain('spawn');
		await send({ action: 'undo' });
		await send({ action: 'undo' });
		expect((await send(publish)).error).contain('tick');
		world.now += 100;
		expect(await send(publish)).eql({});
		expect(map.height).equal(16);
	});

	it('rejects crops of exits and new collisions at a spawn, trigger or occupied tile', async () => {
		populate();
		map.spawns.set('east', { x: 14, y: 5, w: 1, h: 1 });
		world.addEntity(triggerBoat(12, 3), map);
		await send({ action: 'open' });
		const crop = await send({ action: 'previewResize', edge: 'east', regions: -1 });
		expect(crop.impact?.blocked.join(',')).match(/Spawn east.*trigger/);
		const { layout } = await send({ action: 'place', x: 0, y: 0, sprite });
		for (const [x, y, reason] of [[0, 0, 'spawn'], [14, 5, 'east'], [12, 3, 'trigger'], [3, 5, 'player']] as const) {
			await send({ action: 'change', object: { ...layout!.objects[0], x, y, collision: 'block' } });
			expect((await send(publish)).error).contain(reason);
			expect(map.editor).undefined;
		}
		for (const n of [0, -2, 0.5, 130, NaN, Infinity]) {
			expect((await send({ action: 'previewResize', edge: 'east', regions: n })).error).to.be.a('string');
		}
	});

	it('protects spawns under furniture and doors hidden in an empty island slot across reloads', () => {
		function check(target: ServerMap, x: number, y: number, reason: string) {
			const item = {
				id: '11111111-1111-1111-1111-111111111111', sprite: 'barrel', x, y, label: '', collision: 'sprite' as const, range: 2,
			};
			expect(prepareLayout(world, target, { ...published(target), objects: [item] }, 1)).to.contain(reason);
		}
		const house = createHouseMap(world, true);
		world.addEntity(barrel(4.5, 14.5), house);
		check(house, 4.5, 14.5, 'spawn');
		check(createHouseMap(world, true), 4.5, 14.5, 'spawn');
		const island = createIslandMap(world, true);
		loadMap(world, island, {
			...defaultIslandSave!, entities: [], removedIslandScenery: [...island.islandScenery!.groups.keys()],
		}, { loadEntities: true, loadWalls: true, loadEntitiesAsEditable: true });
		check(island, 27.5, 22.5, 'trigger');
		check(createIslandMap(world, true), 27.5, 22.5, 'trigger');
	});

	it('keeps dormant island scenery clear before a reload can restore it', () => {
		const island = createIslandMap(world, true);
		loadMap(world, island, {
			...defaultIslandSave!, entities: [], removedIslandScenery: [...island.islandScenery!.groups.keys()],
		}, { loadEntities: true, loadWalls: true, loadEntitiesAsEditable: true });
		for (const target of [island, createIslandMap(world, true)]) {
			const layout = { ...published(target), raised: [20 + 20 * target.width] };
			expect(checkElevation(world, target, layout).error).contain('clear');
		}
	});

	it('reserves the Halloween attachments of a summer tree before a move, a duplication or a cliff', () => {
		world.season = Season.Summer;
		world.holiday = Holiday.None;
		const summer = createMainMap(world);
		const base = published(summer);
		const site = visibleScenery(summer, base).get('base:tree-y4k')!;
		const oak = { ...site, x: 112, y: 14, collision: 'pass' as const };
		const edge = { ...base, scenery: [{ ...oak, x: .5, y: 80 }] };
		const copies = { ...base, scenery: Array.from({ length: 31 }, () => ({ ...oak, id: randomUUID() })) };
		const overCliff = { ...base, scenery: [oak], raised: [110 + 14 * base.width] };
		expect(summer.editorScenery!.get(site.id)!.parts).length(3);
		world.season = Season.Autumn;
		world.holiday = Holiday.Halloween;
		const autumn = createMainMap(world);
		expect(autumn.editorScenery!.get(site.id)!.parts).length(5);
		for (const target of [autumn, summer]) {
			expect(prepareLayout(world, target, edge, 1)).a('string');
			expect(prepareLayout(world, target, base, 2, copies)).a('string');
			expect(prepareLayout(world, target, overCliff, 1)).a('function');
			expect(prepareLayout(world, target, { ...base, scenery: [oak] }, 1)).a('function');
		}
	});

	it('uses the winter base after a season change, reload and lowering', () => {
		const summer = createMainMap(world);
		updateMainMapSeason(world, summer, Season.Summer, Holiday.None);
		const n = 110 + 14 * summer.width;
		const location = { ...published(summer), raised: [n] };
		expect(getTile(summer, 110, 14)).equal(TileType.Water);
		const first = prepareLayout(world, summer, location, 1, published(summer));
		if (typeof first === 'string') throw new Error(first);
		expect(first()).undefined;
		world.season = Season.Winter;
		updateMainMapSeason(world, summer, Season.Winter, Holiday.Christmas);
		expect(getTile(summer, 110, 14)).equal(TileType.ElevatedDirt);
		expect(summer.editor!.baseTiles[n]).equal(TileType.Ice);
		const winter = createMainMap(world);
		updateMainMapSeason(world, winter, Season.Winter, Holiday.Christmas);
		const reopen = prepareLayout(world, winter, location, 1);
		if (typeof reopen === 'string') throw new Error(reopen);
		expect(reopen()).undefined;
		const lower = prepareLayout(world, winter, defaults(winter), 2, location);
		if (typeof lower === 'string') throw new Error(lower);
		expect(lower()).undefined;
		expect(getTile(winter, 110, 14)).equal(TileType.Ice);
	});

	it('protects the default house furniture layer after an empty private slot is loaded', () => {
		const house = createHouseMap(world, true);
		loadMap(world, house, { ...defaultHouseSave!, entities: [], walls: undefined }, { loadEntities: true, loadWalls: true, loadEntitiesAsEditable: true });
		const layout = { ...published(house), raised: [8 + 10 * house.width] };
		expect(checkElevation(world, house, layout).error).contain('clear');
	});

	for (const [width, step] of [[2, 0], [2, 1], [3, 1], [4, 1]]) {
		it('keeps walking room beside the corner at ' + step + ' of ' + width, () => {
			const layout = published(map);
			const start = 6 + 2 * map.width;
			const raised = Array.from({ length: 3 * width }, (_, i) => start + i % width + Math.floor(i / width) * map.width);
			const install = prepareLayout(world, map, { ...layout, raised, steps: [start + step] }, 1);
			if (typeof install === 'string') throw new Error(install);
			expect(install()).undefined;
			const corridor = Array.from({ length: 32 }, (_, x) => 6 + step + x / 32).filter(x => {
				for (let pixel = 36; pixel <= 60; pixel++) {
					if (isStaticCollision({ ...admin.pony, x, y: pixel / 24 }, map, true)) return false;
				}
				return true;
			});
			expect(corridor.length).at.least(3);
		});
	}

	it('keeps a north step away from a void tile', () => {
		const cave = createServerMap('cave', MapType.Cave, 1, 1, TileType.Stone);
		cave.regions[0].tiles[11] = TileType.None;
		const crossing = { ...published(cave), raised: [18, 19, 20], steps: [19] };
		expect(checkElevation(world, cave, crossing).error).contain('clear');
	});

	it('preserves future snowpony and donation sites in the summer terrain plan', () => {
		const main = createMainMap(world);
		for (const [x, y] of [[43, 57], [64, 79]]) {
			const layout = { ...published(main), raised: [x + y * main.width] };
			expect(checkElevation(world, main, layout).error, x + ',' + y).contain('clear');
		}
	});

	it('requires publish grants for both writes and rollback, closing concurrent drafts and rejecting their stale packets', async () => {
		populate();
		await send({ action: 'open' });
		const [{ id }] = (await send({ action: 'people' })).people!;
		const rights = { edit: true, bind: true, publish: false };
		await send({ action: 'grant', id, rights });
		await send({ action: 'open' }, player);
		await send(paint, player);
		expect((await send(publish, player)).error).match(/access/);
		expect((await send(rollback, player)).error).match(/access/);
		await send({ action: 'grant', id, rights: { ...rights, publish: true } });
		await send({ action: 'open' }, player);
		await send(paint, player);
		const token = (await send(paint)).token;
		expect(await send(publish, player)).eql({});
		expect(admin.editorDraft).undefined;
		admin.loading = player.loading = false;
		expect((await manageEditor(world, admin, { key, revision: 0, token, ...publish })).error).match(/changed/);
		expect(map.editor?.revision).equal(1);
	});

	describe('Use bindings', () => {
		const sign: UseBinding = { event: 'entity.interact', operation: 'core.readSign', args: { text: 'Trail ahead' } };
		let operations: RegisteredOperation[];
		beforeEach(() => {
			populate();
			operations = [readSign, createCoinAction()];
			Object.assign(world, { mode: { ...town, operations } });
		});

		function ready() {
			admin.loading = player.loading = false;
			world.now += 100;
		}
		function copies() {
			return map.regions.flatMap(r => r.entities).filter(e => e.editorId);
		}
		function captureChat(client: IClient) {
			const received: SayData[] = [];
			client.update = (_removed, _snapshots, _adds, _updates, says) => received.push(...says);
			return received;
		}
		async function place(binding: UseBinding | GraphBinding = coin, x = 4.5) {
			const placed = await send({ action: 'place', sprite: 'barrel', x, y: 5.5 });
			const object = { ...placed.layout!.objects.find(o => o.id === placed.selected)!, binding };
			const result = await send({ action: 'change', object });
			expect(result.error).undefined;
			return object;
		}

		it('duplicates decorative copies within the shared limit near the right border', async () => {
			await send({ action: 'open' });
			const [guest] = (await send({ action: 'people' })).people!;
			await send({ action: 'grant', id: guest.id, rights: { edit: true, publish: false, bind: false } });
			await send({ action: 'open' }, player);
			const placed = await send({ action: 'place', sprite, x: map.width - .5, y: 1.5 }, player);
			const command = { action: 'duplicate', id: placed.selected! } as const;
			for (let i = 1; i < HOUSE_ENTITY_LIMIT; i++) {
				const result = await send(command, player);
				expect(result.error).undefined;
				expect(result.layout!.objects[i].x).equal(map.width - 2.5);
			}
			expect((await send(command, player)).error).contain('limit');
			expect((await send(publish, player)).error).contain('access');
			expect(copies()).empty;
		});

		for (const path of ['direct Use', 'Use v1']) {
			it('duplicates ' + path + ' with a fresh claim, preserving the original and requiring Bind', async () => {
				await send({ action: 'open' });
				const binding: GraphBinding | UseBinding = path === 'direct Use' ? directUse(operations[1], 1) :
					{ event: coin.event, graph: useGraph('original-id', operations[1]), args: coin.args };
				const original = await place(binding);
				expect(await send(publish)).eql({});
				ready();
				interactWith(player, copies()[0]);
				expect(map.editor!.claimed.size).equal(1);
				await send({ action: 'open' });
				const [guest] = (await send({ action: 'people' })).people!;
				await send({ action: 'grant', id: guest.id, rights: { edit: true, publish: true, bind: false } });
				await send({ action: 'open' }, player);
				const command = { action: 'duplicate', id: original.id } as const;
				expect((await send(command, player)).error).contain('Bind');
				operations[1].version = 2;
				expect((await send(command)).error).contain('version');
				operations[1].version = 1;
				const result = await send(command);
				expect(result.error).undefined;
				const copy = result.layout!.objects[1];
				expect(copy.id).equal(result.selected).and.not.equal(original.id);
				expect(copy).eql({ ...original, x: 6.5, id: copy.id, binding: binding.graph ?
					{ ...binding, graph: useGraph(copy.id, operations[1]) } : binding });
				if (binding.graph) expect(binding.graph.id).equal('original-id');
				expect((await send({ action: 'undo' })).layout!.objects).eql([original]);
				expect((await send({ action: 'redo' })).layout!.objects).eql([original, copy]);
				expect(copies()).length(1);
				expect(await send(publish)).eql({});
				ready();
				interactWith(admin, copies().find(o => o.editorId === original.id)!);
				expect(admin.saysQueue).empty;
				const target = copies().find(o => o.editorId === copy.id)!;
				interactWith(player, target);
				expect(map.editor!.claimed.size).equal(1);
				world.now += 500;
				interactWith(player, target);
				expect(player.saysQueue.map(s => s[1])).include('Coin +1 · Your balance is 2.');
				expect(map.editor!.claimed.size).equal(2);
			});
		}

		it('compiles only a complete typed Use graph and never runs a parallel direct binding', async () => {
			await send({ action: 'open' });
			const graph = useGraph('once', operations[1]);
			const binding: GraphBinding = { event: coin.event, graph, args: coin.args };
			const object = await place(binding);
			for (const bad of [
				{ ...binding, operation: coin.operation }, { ...binding, args: { amount: 2 } },
				...[{ schema: 2 }, { requires: { module: 'fixture', version: 2 } }, { code: 'callback' }, { delay: 11 }, { nodes: Array(5000).fill(graph.nodes[0]) },
					{ nodes: graph.nodes.map(n => ({ ...n, version: 2 })) }, { execution: [['action.next', 'action.exec']] },
					{ values: graph.values.map(([from, to]) => [from === 'use.actor' ? 'use.target' : from, to]) },
				].map(change => ({ ...binding, graph: { ...graph, ...change } })),
			]) {
				const result = await send({ action: 'change', object: { ...object, binding: bad } } as EditorCommand);
				expect(result.error).contain('Use');
			}
			expect(await send(publish)).eql({});
			ready();
			const [target] = copies();
			interactWith(player, target);
			interactWith(admin, target);
			expect(player.saysQueue.map(s => s[1])).include('Coin +1 · Your balance is 1.');
			expect(admin.saysQueue).empty;
			expect(map.editor!.claimed.size).equal(1);
		});

		it('pins a private event to its text schema and delivers direct and Use v1 replies after commit', async () => {
			const event = message('town:hint', 3, 'event', text(18));
			const op = privateNotice('town.tip', 'Private tip', event);
			operations.push(op);
			expect(() => registerModes([{ ...town, operations }])).not.to.throw();
			for (const change of [{ version: 1 }, { maxLength: 20 }, { replyEvent: { ...event, id: 'other:hint' } }]) {
				expect(() => registerModes([{ ...town, operations: [{ ...op, ...change }] }])).to.throw('operation');
			}
			for (const bad of [message('town:bad', 1, 'command', text(18)), message('town:bad', 1, 'event', integer(8))]) {
				expect(() => privateNotice('town.bad', 'Bad', bad as any)).to.throw('text event');
			}
			const channel = createChannel(world, map, contract(town.id, event));
			const catalog = (await send({ action: 'open' })).operations![2];
			expect(catalog).include({ id: op.id, version: 3, maxLength: 18, type: 'text' });
			expect(catalog).not.have.property('replyEvent');
			const direct = await place(directUse(op, 'North'));
			const old = { ...direct, binding: { ...directUse(op, 'North'), operationVersion: 1 } };
			expect((await send({ action: 'change', object: old })).error).contain('version');
			await place({ event: coin.event, graph: useGraph('note', op), args: { text: 'South' } }, 5.5);
			expect(await send(publish)).eql({});
			ready();
			const feedback: [string, number][] = [];
			const other: string[] = [];
			player.modeMessage = (_ticket, _seq, id, data) => {
				if (id === event.id) feedback.push([JSON.parse(data), player.nextMapAction! - world.now]);
			};
			admin.modeMessage = (_ticket, _seq, id) => { if (id === event.id) other.push(id); };
			syncChannel(world, player);
			syncChannel(world, admin);
			const [north, south] = copies();
			interactWith(player, north);
			world.now += 500;
			interactWith(player, south);
			expect(feedback).eql([['North', 500], ['South', 500]]);
			expect(other).empty;
			expect(player.saysQueue).empty;
			channel.dispose();
			world.now += 500;
			interactWith(player, north);
			expect(feedback).length(2);
			expect(player.nextMapAction).equal(world.now);
		});

		it('pins direct versions across draft and publication, including old unversioned v1 bindings', async () => {
			await send({ action: 'open' });
			const old = await place(coin);
			const op = operations[1];
			op.moduleVersion = 2;
			expect((await send(publish)).error).contains('version');
			const binding = directUse(op, 1);
			const change = (value: UseBinding) => send({ action: 'change', object: { ...old, binding: value } });
			for (const patch of [{ operationVersion: 2 }, { moduleVersion: undefined }, { moduleVersion: 1 }, { script: 'run' }]) {
				expect((await change({ ...binding, ...patch })).error).contains('Use');
			}
			expect((await change(binding)).error).undefined;
			op.version = 3;
			expect((await send(publish)).error).contains('version');
			expect(map.editor).undefined;
			expect((await change(directUse(op, 1))).error).undefined;
			expect(await send(publish)).eql({});
			expect(map.editor!.layout.objects[0].binding).include({ operationVersion: 3, moduleVersion: 2 });
		});

		it('requires each binding and its arguments to survive a plain JSON round trip', async () => {
			await send({ action: 'open' });
			const original = await place();
			const graph = useGraph('once', operations[1]);
			const inherited = (base: object, fields: object) => Object.assign(Object.create(base), fields);
			for (const object of [
				inherited(original, { id: original.id }),
				{ ...original, binding: inherited({ graph }, coin) },
				{ ...original, binding: { ...coin, args: inherited({ other: 1 }, coin.args) } },
				{ ...original, binding: { event: coin.event, graph: inherited({ other: 1 }, graph), args: coin.args } },
			]) {
				expect((await send({ action: 'change', object })).error).a('string');
			}
			expect(await send(publish)).eql({});
			expect(map.editor!.layout.objects).eql([original]);
		});

		it('allows only one wait and rechecks eligibility, registration and replacement after delay', async () => {
			await send({ action: 'open' });
			await place({ event: coin.event, graph: useGraph('wait', operations[1], 1), args: coin.args });
			await send(publish);
			ready();
			const [target] = copies();
			function wait() {
				interactWith(player, target);
				const pending = player.pendingMapAction!;
				expect(pending.due).equal(world.now + 1000);
				interactWith(player, target);
				expect(player.pendingMapAction).equal(pending);
				world.now += 1000;
				player.pendingMapAction = undefined;
				return pending;
			}
			const first = wait();
			player.pony.x = 14;
			first.run();
			player.pony.x = 3;
			const second = wait();
			const op = operations.pop()!;
			second.run();
			operations.push(op);
			const third = wait();
			player.isConnected = false;
			third.run();
			player.isConnected = true;
			interactWith(player, target);
			expect(player.pendingMapAction).not.undefined;
			await send({ action: 'open' });
			await send(paint);
			await send(publish);
			expect(player.pendingMapAction).undefined;
			expect(map.editor!.claimed.size).equal(0);
		});

		it('cancels both halves of a character swap and releases a throwing wait before the next click', async () => {
			const log = sandbox.stub(console, 'error');
			const op = operations[1];
			const run = sandbox.stub(op, 'run').throws(new Error('Rejected reward'));
			await send({ action: 'open' });
			await place({ event: coin.event, graph: useGraph('wait', op, 1), args: coin.args });
			await send(publish);
			ready();
			const [target] = copies();
			const original = player.character;
			original.name = player.characterName;
			admin.character.name = admin.characterName;
			interactWith(player, target);
			expect(player.pendingMapAction).not.undefined;
			updateClientCharacter(player, admin.character);
			updateClientCharacter(player, original);
			expect(player.pendingMapAction).undefined;
			interactWith(player, target);
			const { due } = player.pendingMapAction!;
			world.update(100, due - 1);
			expect(run.called).false;
			world.update(1, due);
			expect(run.calledOnce).true;
			expect(log.firstCall.args[0]).contains('Use · action · ' + op.id);
			expect(player.pendingMapAction).undefined;
			expect(map.editor!.claimed.size).equal(0);
			interactWith(player, target);
			expect(player.pendingMapAction).not.undefined;
		});

		it('refuses a placement ID already owned by a mode before saving a publication', async () => {
			await send({ action: 'open' });
			const item = (await send({ action: 'place', sprite, x: 3, y: 4 })).layout!.objects[0];
			const logic: ObjectLogic = { graph: { schema: 2, variables: [], nodes: [], execution: [], values: [] } };
			expect((await send({ action: 'change', object: { ...item, logic } })).error).undefined;
			const runtime = mapLogic(world, map);
			const owned = runtime.add({ id: item.id, sprite, x: 6, y: 6 });
			expect(prepareLayout(world, map, { ...published(map), objects: [{ ...item, logic }] }, 1)).to.match(/ID.*mode/);
			expect((await send(publish)).error).to.match(/ID.*mode/);
			expect(runtime.entity(owned)).not.undefined;
			expect(published(map).objects).empty;
		});

		it('detects an ambiguous mode variable address before saving a publication', async () => {
			await send({ action: 'open' });
			const item = (await send({ action: 'place', sprite, x: 3, y: 4 })).layout!.objects[0];
			const logic: ObjectLogic = { graph: {
				schema: 2, variables: [{ name: 'door', type: 'list:int', scope: 'object', initial: [], persist: true }],
				nodes: [], execution: [], values: [],
			} };
			expect((await send({ action: 'change', object: { ...item, logic } })).error).undefined;
			mapLogic(world, map).add({ id: item.id + ':door', sprite, x: 6, y: 6 }, {
				variables: [{ name: 'list', type: 'int', scope: 'object', initial: 1, persist: true }],
			});
			expect((await send(publish)).error).to.match(/address/);
			expect(published(map).objects).empty;
		});

		it('publishes schema 2 logic, runs it for two players and retires it on rollback', async () => {
			const directory = world.editorDirectory = mkdtempSync(joinPath(tmpdir(), 'redux-logic-'));
			await send({ action: 'open' });
			const logic: ObjectLogic = { graph: {
				schema: 2, variables: [{ name: 'stock', type: 'int', scope: 'map', initial: 1 }],
				nodes: [{ id: 'use', op: 'event.use', version: 1 }, { id: 'take', op: 'var.take', version: 1, name: 'stock', values: { amount: 1 } },
					{ id: 'say', op: 'player.say', version: 1, values: { text: 'Taken' } }],
				execution: [['use.next', 'take.in'], ['take.taken', 'say.in']],
				values: [['use.actor', 'say.player']],
			} };
			const item = (await send({ action: 'place', sprite, x: 3, y: 4 })).layout!.objects[0];
			expect((await send({ action: 'change', object: { ...item, logic } })).error).undefined;
			expect(await send(publish)).eql({});
			ready();
			const [box] = copies();
			expect(box.editorId).equal(item.id);
			interactWith(player, box);
			interactWith(admin, box);
			expect(player.saysQueue.filter(s => s[1] === 'Taken')).length(1);
			expect(admin.saysQueue.filter(s => s[1] === 'Taken')).length(0);
			const restarted = createServerMap('main', MapType.None, 2, 1, TileType.Grass);
			restoreEditor(world, restarted);
			expect(restarted.editorIssue).undefined;
			expect(restarted.editor!.layout.objects[0].logic).eql(logic);
			expect((await send({ action: 'open' })).error).undefined;
			expect(await send({ action: 'rollback', confirm: true })).eql({});
			expect(copies()).length(0);
			expect(world.getEntityById(box.id)).undefined;
			rmSync(directory, { recursive: true, force: true });
		});

		for (const path of ['direct TypeScript', 'Blueprint', 'Logic']) {
			it('keeps key, capacity and last reward atomic through ' + path, async () => {
				const inventory = createInventory();
				installRewards(map, inventory);
				if (path === 'Logic') operations.push({ ...openChest, id: 'fixture.other', onClaim: { ...openChest.onClaim!, label: 'Wrong' } });
				operations.push(openChest);
				const args = { wood: 3 };
				await send({ action: 'open' });
				const copy = await place(path === 'Blueprint' ? { event: coin.event, graph: useGraph('reward', openChest), args } :
					{ event: coin.event, operation: openChest.id, args });
				if (path === 'Logic') {
					const logic: ObjectLogic = { graph: {
						schema: 2, variables: [], values: [], execution: [['use.next', 'open.in']],
						nodes: [{ id: 'use', op: 'event.use', version: 1 },
							{ id: 'unused', op: 'use:fixture.other', version: 1, moduleVersion: 1, values: { value: 1 } },
							{ id: 'open', op: 'use:' + openChest.id, version: 1, moduleVersion: 1, values: { value: 3 } }],
					} };
					const object = { ...copy, binding: undefined, logic };
					expect((await send({ action: 'change', object })).error).undefined;
				}
				expect(await send(publish)).eql({});
				ready();
				const [chest] = copies();
				const effect = sandbox.spy(player, 'buildSound');
				const nearby = sandbox.spy(admin, 'buildSound');
				const hidden = join('Hidden');
				hidden.hides.add(player.accountId);
				const remote = join('Other instance');
				remote.map = createServerMap(map.id, MapType.None, 1, 1);
				const excluded = [hidden, remote].map(c => sandbox.spy(c, 'buildSound'));
				chest.region!.clients.push(hidden, remote);
				interactWith(player, chest);
				expect(player.saysQueue.at(-1)![1]).equal('You need a key.');
				for (const actor of [player, admin]) {
					inventory.change(actor.characterId, 1);
					expect(inventory.cutKey(actor.characterId)).true;
				}
				inventory.change(player.characterId, 99);
				if (path === 'Logic') world.now += 250;
				interactWith(player, chest);
				expect(inventory.hasKey(player.characterId)).true;
				expect(inventory.count(player.characterId)).equal(99);
				expect(map.editor!.claimed.size).equal(0);
				expect(effect.called).false;
				inventory.change(player.characterId, -99);
				if (path === 'Logic') world.now += 250;
				await Promise.all([player, admin].map(actor => Promise.resolve().then(() => interactWith(actor, chest))));
				expect(inventory.hasKey(player.characterId)).false;
				expect(inventory.hasKey(admin.characterId)).true;
				expect(inventory.count(player.characterId)).equal(3);
				expect(inventory.count(admin.characterId)).equal(0);
				expect(map.editor!.claimed.has(copy.id)).true;
				expect(effect.calledOnce).true;
				expect(admin.saysQueue.some(s => s[1].includes('Bag:'))).false;
				expect(admin.saysQueue.at(-1)![1]).equal('This chest is already open.');
				expect(chest.name).equal('Open chest');
				expect(chest.region!.entityUpdates.find(u => u.entity === chest)!.flags & UpdateFlags.Name).equal(UpdateFlags.Name);
				expect(nearby.calledOnce).true;
				expect(excluded.every(spy => !spy.called)).true;
				expect(hidden.saysQueue.concat(remote.saysQueue)).empty;
				await send({ action: 'open' });
				await send(paint);
				expect(await send(publish)).eql({});
				expect(copies()[0].name).equal('Open chest');
				ready();
				hidden.loading = false;
				await send({ action: 'open' });
				expect(await send(rollback)).eql({});
				expect(copies()[0].name).equal('Open chest');
				if (path === 'Logic') {
					ready();
					hidden.loading = false;
					await send({ action: 'open' });
					const logic: ObjectLogic = { graph: {
						schema: 2, variables: [], values: [], execution: [['use.next', 'read.in']],
						nodes: [{ id: 'use', op: 'event.use', version: 1 },
							{ id: 'read', op: 'use:core.readSign', version: 1, moduleVersion: 1, values: { value: 'North' } }],
					} };
					const object = { ...map.editor!.layout.objects[0], label: 'Trail', logic };
					expect((await send({ action: 'change', object })).error).undefined;
					expect(await send(publish)).eql({});
					expect(copies()[0].name).equal('Trail');
					ready();
					hidden.loading = false;
					await send({ action: 'open' });
					expect(await send(rollback)).eql({});
					expect(copies()[0].name).equal('Open chest');
				}
			});
		}

		it('keeps trader stock with its copy through overrides and rollback and spends only on success', async () => {
			const inventory = createInventory();
			installRewards(map, inventory);
			operations.push(keyTrader);
			const args = { offer: { dialogue: 'Welcome', stock: 1 } };
			await send({ action: 'open' });
			const first = await place({ event: coin.event, operation: keyTrader.id, args });
			const second = await place({ event: coin.event, graph: useGraph('merchant', keyTrader), args }, 5.5);
			for (const offer of [{ ...args.offer, stock: 0 }, { ...args.offer, stock: 1.5 }, { ...args.offer, stock: 100 },
				{ ...args.offer, dialogue: '\n' }, { ...args.offer, code: 'sell()' }, { stock: 1 }]) {
				const object = { ...first, binding: { ...first.binding!, args: { offer } } };
				expect((await send({ action: 'change', object } as EditorCommand)).error).contain('Use');
			}
			expect(await send(publish)).eql({});
			ready();
			const target = (id: string) => copies().find(c => c.editorId === id)!;
			interactWith(player, target(first.id));
			expect(map.editor!.exchanges.size).equal(0);
			for (const actor of [player, admin]) inventory.change(actor.characterId, 1);
			for (const actor of [player, admin]) interactWith(actor, target(first.id));
			expect(player.saysQueue.at(-1)![1]).equal('Welcome · Key ready.');
			expect(admin.saysQueue.at(-1)![1]).equal('Sold out.');
			expect(inventory.count(admin.characterId)).equal(1);
			expect(map.editor!.exchanges.get(first.id)).equal(1);
			await send({ action: 'open' });
			const override = { offer: { stock: 2, dialogue: 'Evening' } };
			await send({ action: 'change', object: { ...second, binding: { ...second.binding!, args: override } } });
			expect(await send(publish)).eql({});
			ready();
			expect(map.editor!.layout.objects[0]).eql(first);
			interactWith(admin, target(second.id));
			expect(admin.saysQueue.at(-1)![1]).equal('Evening · Key ready.');
			expect(inventory.hasKey(admin.characterId)).true;
			await send({ action: 'open' });
			expect(await send(rollback)).eql({});
			expect(map.editor!.layout.objects[1]).eql(second);
			expect([...map.editor!.exchanges]).eql([[first.id, 1], [second.id, 1]]);
		});

		it('checks the operation catalog and sends typed fields only to binders', async () => {
			expect(town.operations.map(op => op.id)).eql(['core.readSign']);
			expect(expedition.operations.map(op => op.id)).eql(['core.readSign', 'expedition.cutKey', 'expedition.tryOpenChest', 'expedition.keyTrader']);
			for (const bad of [readSign, { ...readSign, field: 'actor', id: 'bad.actor' }, { ...readSign, id: 'bad id' },
				{ ...readSign, id: 'bad.effect', onClaim: openChest.onClaim },
				{ ...openChest, onClaim: { ...openChest.onClaim!, repeat: '' } },
				{ ...readSign, maxLength: 2048, id: 'bad.limit' }, { ...readSign, id: 'bad.name', name: ' ' }]) {
				expect(() => registerModes([{ ...town, operations: [readSign, bad] }])).to.throw('operation');
			}
			operations[1] = Object.assign({}, operations[1], { staffNotes: ['Keep private'] });
			operations.push(openChest);
			const opened = await send({ action: 'open' });
			expect(opened.operations![2]).not.have.property('onClaim');
			expect(opened.operations![2]).not.have.property('run');
			expect(opened.operations![1]).eql({
				id: coin.operation, name: 'AddCoinToPlayer', type: 'integer', field: 'amount', min: 1, max: 1, once: true,
			});
			expect((await send({ action: 'open' }, player)).operations).undefined;
			const [{ id }] = (await send({ action: 'people' })).people!;
			const rights = { edit: true, bind: true, publish: false };
			await send({ action: 'grant', id, rights });
			expect((await send({ action: 'open' }, player)).operations).eql(opened.operations);
			const placed = await send({ action: 'place', sprite: 'barrel', x: 5, y: 5 }, player);
			const object = { ...placed.layout!.objects[0], binding: coin };
			const bound = await send({ action: 'change', object }, player);
			expect(bound.layout!.objects[0]).eql(object);
			expect((await send(publish, player)).error).contain('access');
			await send({ action: 'grant', id, rights: { ...rights, bind: false, publish: true } });
			expect((await send(publish, player, bound.token)).error).contain('changed');
			expect((await send({ action: 'open' }, player)).operations).undefined;
			expect(map.editor).undefined;
		});

		it('checks fields and rejects arbitrary methods, code, actors, targets and amounts without losing the draft', async () => {
			await send({ action: 'open' });
			const object = await place();
			const token = admin.editorDraft!.token;
			for (const bad of [
				{ operation: 'missing' }, { operation: 'constructor' }, { event: 'click' }, { code: 'return 1' },
				{ args: { actor: 'another', amount: 1 } }, { args: { target: 'other' } }, { args: { text: '1' } },
				{ args: [] }, { args: null },
				...[0, 2, -1, 1.5, '1', true, null, {}, [1], NaN, Infinity].map(amount => ({ args: { amount } })),
			]) {
				const result = await send({ action: 'change', object: { ...object, binding: { ...coin, ...bad } } } as EditorCommand);
				expect(result.error).contain(object.id.slice(0, 6)).and.match(/Use/);
				expect(admin.editorDraft!.token).equal(token);
			}
			for (const text of [1, '', '  ', 'bad\ntext', 'x'.repeat(97)]) {
				const result = await send({ action: 'change', object: { ...object, binding: { ...sign, args: { text } } } });
				expect(result.error).contain('text');
			}
			expect(await send(publish)).eql({});
			expect(map.editor!.layout.objects[0].binding).eql(coin);
		});

		it('protects bound copies from removal, crop and rollback by an editor with Publish only', async () => {
			await send({ action: 'open' });
			const [{ id }] = (await send({ action: 'people' })).people!;
			const rights = { edit: true, bind: false, publish: true };
			await send({ action: 'grant', id, rights });
			const bound = await place(coin, 13.5);
			await send(publish);
			ready();
			await send({ action: 'open' }, player);
			for (const edit of [{ action: 'remove', id: bound.id }, { action: 'change', object: { ...bound, range: 5 } },
				{ action: 'change', object: { ...bound, binding: undefined } }, { action: 'defaults', confirm: true }, rollback] as const) {
				expect((await send(edit, player)).error).contain('Bind');
			}
			const crop = { action: 'resize', edge: 'east', regions: -1, confirm: true } as const;
			await send({ ...crop, action: 'previewResize' }, player);
			expect((await send(crop, player)).error).contain('Bind');
			const shifted = { ...crop, edge: 'north', regions: 1 } as const;
			await send({ ...shifted, action: 'previewResize' }, player);
			expect((await send(shifted, player)).error).undefined;
			await send({ action: 'undo' }, player);
			await send({ action: 'redo' }, player);
			const placed = await send({ action: 'place', sprite: 'barrel', x: 10, y: 2 }, player);
			const object = { ...placed.layout!.objects[1], binding: coin };
			expect((await send({ action: 'change', object }, player)).error).contain('Bind');
			expect(await send(publish, player)).eql({});
			expect(map.editor!.layout.objects[0]).eql({ ...bound, y: 13.5 });
			expect(map.editor!.layout.objects[1].binding).undefined;
		});

		it('allows origin-only rollback for fractional copies but requires Bind for a one-pixel move', async () => {
			await send({ action: 'open' });
			const [{ id }] = (await send({ action: 'people' })).people!;
			await send({ action: 'grant', id, rights: { edit: true, bind: false, publish: true } });
			const object = { ...await place(coin, 5.1), y: 5.1 };
			expect((await send({ action: 'change', object })).error).undefined;
			expect(await send(publish)).eql({});
			ready();
			await send({ action: 'open' }, player);
			for (const edge of ['north', 'west'] as const) {
				await send({ action: 'previewResize', edge, regions: 1 }, player);
				expect((await send({ action: 'resize', edge, regions: 1, confirm: true }, player)).error).undefined;
			}
			expect(await send(publish, player)).eql({});
			ready();
			await send({ action: 'open' }, player);
			expect(await send(rollback, player)).eql({});
			expect(map.editor!.layout.objects[0]).eql(object);
			ready();
			await send({ action: 'open' });
			await send({ action: 'change', object: { ...object, x: object.x + 1 / tileWidth } });
			expect(await send(publish)).eql({});
			ready();
			await send({ action: 'open' }, player);
			expect((await send(rollback, player)).error).contain('Bind');
		});

		it('delivers local chat immediately after publishing to visible neighbors only', async () => {
			const hidden = join('Hidden');
			hidden.hides.add(player.accountId);
			Object.assign(hidden.pony, { x: 3, y: 5 });
			world.addEntity(hidden.pony, map);
			await send({ action: 'open' });
			await send(paint);
			expect(await send(publish)).eql({});
			sayToEveryone(player, 'after', 'after', MessageType.Chat, {});
			const chat = (c: IClient) => c.saysQueue.filter(([, , type]) => type === MessageType.Chat);
			const line = [player.pony.id, 'after', MessageType.Chat];
			expect(chat(player)).eql([line]);
			expect(chat(admin)).eql([line]);
			expect(chat(hidden)).empty;
		});

		it('preserves chat order, channels and speakers through publication and rollback in the same tick', async () => {
			const otherMap = createServerMap('other', MapType.None, 1, 1);
			world.maps.push(otherMap);
			const remote = join('Remote');
			remote.map = otherMap;
			world.addEntity(remote.pony, otherMap);
			const signpost = world.addEntity(barrel(8, 6), map);
			for (const change of [publish, rollback]) {
				const received = captureChat(player);
				const own = captureChat(admin);
				await send({ action: 'open' });
				if (change === publish) await send(paint);
				sayTo(player, remote.pony, 'ping', MessageType.Whisper);
				sayTo(remote, player.pony, 'ping', MessageType.WhisperTo);
				sayTo(player, admin.pony, 'party', MessageType.Party);
				sayTo(player, player.pony, 'local', MessageType.Chat);
				sayTo(player, signpost, 'still here', MessageType.System);
				expect(await send(change)).eql({});
				const notice = [player.pony.id, 'Published map revision ' + map.editor!.revision + '.', MessageType.System];
				expect(received).eql([
					[remote.pony.id, 'ping', MessageType.Whisper],
					[admin.pony.id, 'party', MessageType.Party],
					[player.pony.id, 'local', MessageType.Chat],
					[signpost.id, 'still here', MessageType.System], notice,
				]);
				expect(remote.saysQueue).eql([[player.pony.id, 'ping', MessageType.WhisperTo]]);
				expect(own).eql([[admin.pony.id, notice[1], MessageType.System]]);
				expect(player.saysQueue).empty;
				expect(admin.saysQueue).empty;
				remote.saysQueue.length = 0;
				ready();
			}
		});

		it('checks actor, exact target, range and live instance before paying once, even across revisions', async () => {
			await send({ action: 'open' });
			const object = await place();
			await send({ action: 'place', sprite: 'barrel', x: 1.5, y: 5.5 });
			expect((await send({ action: 'playtest' })).error).undefined;
			expect(copies()).empty;
			expect(await send(publish)).eql({});
			const [one, two] = copies();
			expect(one.editorId).equal(object.id);
			expect(one.type).equal(two.type);
			expect(one.flags & EntityFlags.Interactive).not.equal(0);
			expect(two.flags & EntityFlags.Interactive).equal(0);
			expect(two.interact).undefined;
			expect(one.options!.editor).eql({ collision: 'sprite', range: 4, use: true });
			interactWith(player, one);
			ready();
			one.interact!(two, player);
			interactWith(player, two);
			one.interact!(one, { ...player });
			for (const key of ['shadowed', 'offline', 'isSwitchingMap', 'loading', 'isConnected'] as const) {
				const previous = player[key];
				Object.assign(player, { [key]: !previous });
				one.interact!(one, player);
				Object.assign(player, { [key]: previous });
			}
			player.map = createServerMap('main', MapType.None, 2, 1);
			one.interact!(one, player);
			player.map = map;
			player.pony.x = 12;
			one.interact!(one, player);
			player.pony.x = 3;
			const sent = new Map([[admin, captureChat(admin)], [player, captureChat(player)]]);
			const rewards = (c: IClient) => sent.get(c)!.concat(c.saysQueue).filter(([, line]) => line.startsWith('Coin +'));
			expect(rewards(player)).empty;
			await Promise.all([player, admin].map(actor => Promise.resolve().then(() => interactWith(actor, one))));
			expect(rewards(player)).length(1);
			expect(rewards(admin)).empty;
			await send({ action: 'open' });
			await send(paint);
			expect(await send(publish)).eql({});
			expect(rewards(player)).length(1);
			expect(sent.get(player)![0]).eql([player.pony.id, 'Coin +1 · Your balance is 1.', MessageType.System]);
			expect(player.saysQueue).empty;
			expect(rewards(admin)).empty;
			ready();
			one.interact!(one, admin);
			interactWith(admin, copies()[0]);
			expect(rewards(admin)).empty;
			await send({ action: 'open' });
			await send({ action: 'remove', id: object.id });
			expect(await send(publish)).eql({});
			ready();
			await send({ action: 'open' });
			expect(await send(rollback)).eql({});
			ready();
			interactWith(admin, copies()[0]);
			expect(rewards(admin)).empty;
		});

		it('keeps replies private, enforces cooldown and leaves an unbound copy decorative', async () => {
			await send({ action: 'open' });
			const object = await place(sign);
			expect(await send(publish)).eql({});
			ready();
			const [signpost] = copies();
			const count = (c: IClient) => c.saysQueue.filter(([, text]) => text === 'Sign · Trail ahead').length;
			interactWith(player, signpost);
			interactWith(player, signpost);
			expect(count(player)).equal(1);
			expect(count(admin)).equal(0);
			world.now += 500;
			interactWith(player, signpost);
			expect(count(player)).equal(2);
			await send({ action: 'open' });
			await send({ action: 'change', object: { ...object, binding: undefined } });
			expect(await send(publish)).eql({});
			ready();
			interactWith(admin, signpost);
			interactWith(admin, copies()[0]);
			expect(count(admin)).equal(0);
			expect(copies()[0].flags & EntityFlags.Interactive).equal(0);
		});

		it('rejects an operation removed between change and publication, keeping the working sign', async () => {
			await send({ action: 'open' });
			const object = await place(sign);
			expect(await send(publish)).eql({});
			ready();
			const [original] = copies();
			await send({ action: 'open' });
			await send({ action: 'change', object: { ...object, binding: coin } });
			operations.pop();
			expect((await send(publish)).error).contain(object.id.slice(0, 6)).and.contain('unavailable');
			expect(copies()[0]).equal(original);
			interactWith(player, original);
			expect(player.saysQueue.some(([, line]) => line.includes('Trail ahead'))).true;
			expect(map.editor!.revision).equal(1);
		});
	});

	describe('saved revisions', () => {
		let directory: string;
		let file: string;
		beforeEach(() => {
			populate();
			world.editorDirectory = directory = mkdtempSync(joinPath(tmpdir(), 'redux-maps-'));
			file = joinPath(directory, key + '.json');
		});
		afterEach(() => rmSync(directory, { recursive: true, force: true }));

		function visit(target: ServerMap) {
			world.maps.push(map = target);
			for (const c of [admin, player]) {
				c.map = map;
				c.regions.length = 0;
				c.loading = false;
			}
			key = editorKey(world, map);
			file = joinPath(directory, key + '.json');
		}

		function partsOf(id: string, target = map) {
			return target.regions.flatMap(r => r.entities).filter(e => e.editorSceneryId === id);
		}

		it('keeps spawn and exit cells clear when On Created closes a door on publication and restore', async () => {
			const routes = (target: ServerMap) => {
				target.spawns.set('east', { x: 14, y: 5, w: 1, h: 1 });
				world.addEntity(triggerBoat(12, 3), target);
			};
			routes(map);
			const logic: ObjectLogic = { graph: {
				schema: 2, variables: [], nodes: [
					{ id: 'init', op: 'event.init', version: 1 }, { id: 'self', op: 'object.self', version: 1 },
					{ id: 'close', op: 'object.setCollision', version: 1, values: { solid: true } },
				], execution: [['init.next', 'close.in']], values: [['self.result', 'close.target']],
			} };
			await send({ action: 'open' });
			for (const [x, y] of [[0, 0], [14, 5], [10, 3], [5, 2]]) {
				const placed = await send({ action: 'place', sprite, x, y });
				const item = placed.layout!.objects.find(o => o.id === placed.selected)!;
				expect((await send({ action: 'change', object: { ...item, collision: 'pass', logic } })).error).undefined;
			}
			expect(await send(publish)).eql({});
			const fresh = createServerMap('main', MapType.None, 2, 1, TileType.Grass);
			routes(fresh);
			restoreEditor(world, fresh);
			for (const target of [map, fresh]) {
				expect(target.editorIssue).undefined;
				const entities = target.regions.flatMap(r => r.entities);
				const doors = target.editor!.layout.objects.map(o => entities.find(e => e.editorId === o.id)!);
				expect(doors.map(e => e.options!.editor!.collision)).eql(['pass', 'pass', 'pass', 'block']);
			}
		});

		it('keeps startup Logic terrain, keys and crop bounds after movement, removal and resize', async () => {
			const gate = { id: 'door', key: 'gate', sprite: 'barrel', x: 10, y: 2, collision: 'block' } as const;
			const runtime = mapLogic(world, map);
			let door!: LogicContext;
			const ref = runtime.add(gate, { init: ctx => { door = ctx; } });
			runtime.start([ref]);
			restoreEditor(world, map);
			const layout = defaults(map);
			const raised = { ...layout, raised: [10 + 2 * map.width] };
			const crop = { ...layout, width: 8 };
			const fresh = createServerMap('main', MapType.None, 2, 1, TileType.Grass);
			mapLogic(world, fresh).add(gate);
			restoreEditor(world, fresh);
			expect(door.setPosition(ref, [2, 6])).true;
			for (const target of [fresh, map]) {
				expect(prepareLayout(world, target, raised, 1)).to.match(/clear of objects/);
				expect(prepareLayout(world, target, crop, 1)).to.match(/Cannot crop/);
			}
			expect(door.remove(ref)).true;
			expect(runtime.conflict(['gate'])).to.match(/key.*mode/);
			expect(runtime.conflict([undefined], ['door'])).to.match(/ID.*mode/);
			const temporary = runtime.add({ ...gate, id: 'extra', key: 'temporary', x: 4, y: 1 });
			runtime.remove(temporary);
			expect(runtime.conflict(['temporary'], ['extra'])).undefined;
			expect(checkElevation(world, map, { ...layout, raised: [4 + map.width] }).error).empty;
			await send({ action: 'open' });
			await expand('west');
			expect(await send(publish)).eql({});
			const next = published(map);
			expect(checkElevation(world, map, { ...next, raised: [18 + next.width * 2] }).error).contain('clear of objects');
			expect(checkElevation(world, map, { ...next, raised: [10 + next.width * 2] }).error).empty;
			const restored = createServerMap('main', MapType.None, 2, 1, TileType.Grass);
			mapLogic(world, restored).add(gate);
			restoreEditor(world, restored);
			expect(restored.editorIssue).undefined;
			expect(published(restored)).eql(next);
		});

		it('keeps the unclipped startup collider on the other side of a south expansion', () => {
			for (const remove of [false, true]) {
				const target = createServerMap('main', MapType.None, 2, 1, TileType.Grass);
				const runtime = mapLogic(world, target);
				const ref = runtime.add({ id: 'barrel', sprite: 'barrel', collision: 'block', x: 4, y: 7.875 });
				const sign = runtime.add({ id: 'notice', sprite: 'sign', x: 9, y: 1 }, { use: () => {} });
				restoreEditor(world, target);
				if (remove) {
					runtime.remove(ref);
					runtime.remove(sign);
				}
				expect(checkElevation(world, target, { ...defaults(target), raised: [9 + target.width] }).error).contain('clear of objects');
				const next = { ...defaults(target), height: 16, raised: [4 + 8 * target.width] };
				expect(prepareLayout(world, target, next, 1)).to.match(/clear of objects/);
			}
		});

		it('keeps a removed startup Logic collider clear of the return boat on a cold replay', () => {
			for (const remove of [false, true]) {
				const island = createIslandMap(world, true);
				const runtime = mapLogic(world, island);
				const ref = runtime.add({ id: 'crate', sprite: 'barrel', collision: 'block', x: 45.5, y: 14.8 });
				restoreEditor(world, island);
				if (remove) runtime.remove(ref);
				const layout = defaults(island);
				const pier = visibleScenery(island, layout).get('base:return-pier')!;
				const moved = { ...layout, scenery: [{ ...pier, y: pier.y - 10 }] };
				expect(prepareLayout(world, island, moved, 1)).equal('Keep the boat trigger clear.');
			}
		});

		it('checks delayed solid moves against current dock arrivals, triggers and a hidden island door', async () => {
			visit(createIslandMap(world, true));
			loadMap(world, map, {
				...defaultIslandSave!, entities: [], removedIslandScenery: [...map.islandScenery!.groups.keys()],
			}, { loadEntities: true, loadWalls: true, loadEntitiesAsEditable: true });
			const pier = visibleScenery(map, defaults(map)).get('base:return-pier')!;
			const logic = mapLogic(world, map);
			const moved: boolean[] = [];
			const ref = logic.add({ id: 'gate', sprite, x: 10, y: 10, collision: 'block' }, {
				init: ctx => ctx.after(1, () => {
					moved.push(ctx.setPosition(ctx.self, [map.spawnArea.x, map.spawnArea.y]));
					moved.push(ctx.setPosition(ctx.self, [45.5, 14.8]));
					moved.push(ctx.setPosition(ctx.self, [27.5, 22.5]));
					moved.push(ctx.setPosition(ctx.self, [45.5, 24.8]));
				}),
			});
			logic.start([ref]);
			await send({ action: 'open' });
			expect((await send({ action: 'change', object: { ...pier, y: pier.y - 10 } })).error).undefined;
			expect(await send(publish)).eql({});
			logic.update(0, world.now / 1000 + 1);
			expect(moved).eql([false, false, false, true]);
		});

		it('moves a return pier and all its parts after a durable save, then restores travel across a restart and rollback', async () => {
			const mainland = map;
			visit(createIslandMap(world, true));
			const id = 'base:return-pier', extra = 'base:pier-barrel';
			const before = partsOf(id), barrel = partsOf(extra)[0];
			const original = visibleScenery(map, defaults(map)).get(id)!;
			const opened = await send({ action: 'open' });
			expect(opened.scene!.docks!.find(d => d.id === id)).eql({ id, route: 'Town', attachment: extra });
			const change = { action: 'change', object: { ...original, x: original.x + .1, y: original.y - 10.1, label: 'Home' } } as const;
			const moved = await send(change);
			expect(moved.error).undefined;
			expect(moved.scene).to.exist;
			expect(moved.layout!.scenery![0]).include({ x: original.x, y: original.y - 10 });
			expect((await send({ action: 'undo' })).scene!.tiles).equal(opened.scene!.tiles);
			expect((await send({ action: 'redo' })).scene!.tiles).equal(moved.scene!.tiles);
			expect(getTile(map, 45, 24)).equal(TileType.Boat);
			expect(getTile(map, 45, 14)).equal(TileType.Water);
			const initial = { ...map.spawnArea };
			writeFileSync(file + '.tmp', 'busy');
			expect((await send(publish)).error).contain('storage');
			expect(map.spawnArea).eql(initial);
			expect(before.every(e => world.getEntityById(e.id) === e)).true;
			expect(partsOf(id)).length(before.length);
			unlinkSync(file + '.tmp');
			expect(await send(publish)).eql({});
			expect(before.every(e => !world.getEntityById(e.id))).true;
			expect(world.getEntityById(barrel.id)).undefined;
			const travel = sandbox.stub(world, 'switchToMap');
			for (const target of [map, createIslandMap(world, true)]) {
				if (target !== map) restoreEditor(world, target);
				expect(target.editorIssue).undefined;
				const parts = partsOf(id, target);
				expect(parts).length(before.length);
				expect(partsOf(extra, target)[0].y * tileHeight).equal(barrel.y * tileHeight - 10 * tileHeight);
				expect(parts.some(e => e.name === 'Home')).true;
				expect(parts.some(e => e.interact && e.name === 'Return to land')).true;
				expect(target.spawnArea).eql({ ...initial, y: initial.y - 10 });
				expect(getMapInfo(target).woodenDecks).deep.include({ x: 40, y: 8, w: 8, h: 4 });
				expect(getMapInfo(target).woodenDecks).not.deep.include({ x: 40, y: 18, w: 8, h: 4 });
				expect(getTile(target, 45, 24)).equal(TileType.Water);
				expect(getTile(target, 45, 14)).equal(TileType.Boat);
				expect(isStaticCollision({ ...admin.pony, x: 43.5, y: 18.5 }, target, true)).false;
				expect(isStaticCollision({ ...admin.pony, x: 43.5, y: 8.5 }, target, true)).true;
				const trigger = parts.find(e => e.trigger)!;
				expect(trigger.y * tileHeight).equal((before.find(e => e.trigger)!.y * tileHeight) - 10 * tileHeight);
				admin.map = target;
				Object.assign(admin.pony, { x: trigger.x, y: trigger.y + 10 });
				interactWith(admin, trigger);
				expect(travel.called).false;
				admin.pony.y = trigger.y;
				interactWith(admin, trigger);
				expect(travel.calledOnceWith(admin, mainland)).true;
				travel.resetHistory();
			}
			admin.map = map;
			admin.loading = player.loading = false;
			await send({ action: 'open' });
			expect(await send(rollback)).eql({});
			expect(map.spawnArea).eql(initial);
			expect(partsOf(id).find(e => e.trigger)!.y).equal(before.find(e => e.trigger)!.y);
			expect(partsOf(extra)[0].y).equal(barrel.y);
			expect(getTile(map, 45, 24)).equal(TileType.Boat);
			expect(getTile(map, 45, 14)).equal(TileType.Water);
		});

		it('requires Bind for routes, supports alternate island arrivals and retires the original trigger and hull', async () => {
			visit(createIslandMap(world, true));
			const id = 'base:return-pier';
			const original = visibleScenery(map, defaults(map)).get(id)!;
			const remove = { action: 'remove', id } as const;
			await send({ action: 'open' });
			const [guest] = (await send({ action: 'people' })).people!;
			await send({ action: 'grant', id: guest.id, rights: { edit: true, publish: true, bind: false } });
			await send({ action: 'open' }, player);
			expect((await send({ action: 'duplicate', id }, player)).error).contain('Bind');
			expect((await send(remove, player)).error).contain('Bind');
			expect((await send({ action: 'change', object: { ...original, disabled: true } }, player)).error).contain('Bind');
			expect((await send({ action: 'change', object: { ...original, collision: 'pass' } })).error).contain('collision');
			expect((await send({ action: 'change', object: { ...original, x: 26 } })).error).contain('private');
			expect((await send({ ...paint, x: 45, y: 24 })).error).contain('dock');
			expect((await send(remove)).error).undefined;
			expect((await send(publish)).error).contain('return pier');
			await send({ action: 'undo' });
			const duplicate = await send({ action: 'duplicate', id });
			expect(duplicate.error).undefined;
			const copy = duplicate.layout!.scenery![0];
			const shift = copy.y - original.y, spawn = map.spawnArea.y;
			expect(shift).not.equal(0);
			expect((await send({ action: 'change', object: { ...copy, y: original.y } })).error).contain('clear');
			await send(remove);
			expect(await send(publish)).eql({});
			expect(map.spawnArea.y).equal(spawn + shift);
			expect(partsOf(id)).empty;
			expect(partsOf('base:pier-barrel')).empty;
			expect(partsOf(copy.id).filter(e => e.type === barrel.type)).length(1);
			expect(map.regions.flatMap(r => r.entities).filter(e => e.type === triggerBoat.type).map(e => e.editorSceneryId)).eql([copy.id]);
			admin.loading = player.loading = false;
			await send({ action: 'open' }, player);
			expect((await send({ action: 'defaults', confirm: true }, player)).error).contain('Bind');
			expect((await send({ action: 'restore', id, confirm: true }, player)).error).contain('Bind');
			expect((await send(rollback, player)).error).contain('Bind');
		});

		it('moves the lone boat independently of return travel and replays a private slot below its surface', async () => {
			visit(createIslandMap(world, true));
			const id = 'base:lone-boat';
			const original = visibleScenery(map, defaults(map)).get(id)!;
			const trigger = partsOf('base:return-pier').find(e => e.trigger)!;
			await send({ action: 'open' });
			expect((await send({ action: 'change', object: { ...original, disabled: true } })).error).contain('route');
			expect((await send({ action: 'change', object: { ...original, y: 50 } })).error).undefined;
			expect(await send(publish)).eql({});
			loadMap(world, map, defaultIslandSave!, { loadEntities: true, loadEntitiesAsEditable: true });
			expect(world.getEntityById(trigger.id)).equal(trigger);
			expect(getTile(map, 27, 42)).equal(TileType.Water);
			expect(getTile(map, 27, 50)).equal(TileType.Boat);
			expect(getMapInfo(map).woodenDecks).deep.include({ x: 27, y: 48, w: 1, h: 2 });
			expect(partsOf(id).every(e => !e.trigger)).true;
		});

		it('keeps new paint off a returning river bridge and lets an author clear just that patch', async () => {
			visit(createMainMap(world));
			updateMainMapSeason(world, map, Season.Summer, Holiday.None);
			const id = 'base:river-bridge';
			const bridge = visibleScenery(map, (await send({ action: 'open' })).layout!).get(id)!;
			const action = { action: 'restore', id, confirm: true } as const;
			const patch = { x: 110, y: 37, w: 3, h: 2 };
			await send(paint);
			await send({ action: 'remove', id });
			const water = await send({ action: 'paint', ...patch, tile: TileType.Water });
			expect(water.layout!.tiles).length(8);
			expect((await send(action)).error).contain('Clear paint');
			expect((await send({ action: 'unpaint', x: 0, y: 2, w: 145, h: 1 })).error).equal('Invalid map edit.');
			const cleared = await send({ action: 'unpaint', ...patch });
			expect(cleared.layout!.tiles).eql([[1, 2, paint.tile], [2, 2, paint.tile]]);
			expect((await send({ action: 'undo' })).layout!.tiles).length(8);
			expect((await send({ action: 'redo' })).layout!.tiles).eql(cleared.layout!.tiles);
			expect((await send(action)).error).undefined;
			await send({ action: 'change', object: { ...bridge, x: bridge.x + 3, y: bridge.y - 8 } });
			await send({ action: 'paint', ...patch, tile: TileType.Water });
			expect((await send({ action: 'change', object: bridge })).error).contain('Clear paint');
			expect((await send({ action: 'unpaint', ...patch })).error).undefined;
			expect((await send({ action: 'change', object: bridge })).error).undefined;
			expect(await send(publish)).eql({});
			expect(getTile(map, 111, 38)).equal(TileType.WalkableWater);
		});

		it('keeps old terrain paint when removing the river bridge and rolling back', async () => {
			visit(createMainMap(world));
			const previous = defaults(map);
			const legacy = JSON.stringify({
				version: 1, key, revision: 1, grantRevision: 0, grants: [], baseWidth: map.width, baseHeight: map.height,
				previous, current: { ...previous, tiles: [[111, 38, TileType.Wood]] },
			});
			writeFileSync(file, legacy);
			restoreEditor(world, map);
			expect(map.editorIssue).undefined;
			expect(readFileSync(file, 'utf8')).equal(legacy);
			const id = 'base:river-bridge';
			expect(getTile(map, 111, 38)).equal(TileType.Wood);
			await send({ action: 'open' });
			const copy = await send({ action: 'duplicate', id });
			expect(copy.error).undefined;
			await send({ action: 'undo' });
			expect((await send({ action: 'remove', id })).error).undefined;
			expect(await send(publish)).eql({});
			expect(partsOf(id)).empty;
			expect(getTile(map, 111, 38)).equal(TileType.Wood);
			expect(getMapInfo(map).woodenDecks).not.deep.include({ x: 110, y: 37, w: 3, h: 3 });
			admin.loading = player.loading = false;
			await send({ action: 'open' });
			expect(await send(rollback)).eql({});
			expect(partsOf(id)).length(14);
			expect(getTile(map, 111, 38)).equal(TileType.Wood);
			expect(getMapInfo(map).woodenDecks).deep.include({ x: 110, y: 37, w: 3, h: 3 });
		});

		it('moves the river bridge deck with both railings and restores winter ice under the old span', async () => {
			visit(createMainMap(world));
			updateMainMapSeason(world, map, Season.Summer, Holiday.None);
			const id = 'base:river-bridge';
			const before = partsOf(id);
			expect(before).length(14);
			const opened = await send({ action: 'open' });
			const bridge = visibleScenery(map, opened.layout!).get(id)!;
			expect(bridge.sprite).equal('pier-leg');
			const post = { ...bridge, x: bridge.x + 3, y: bridge.y - 8 };
			const landing = { ...map.spawns.get('bridge')! };
			const blocked = (target: ServerMap, x: number, y: number) => isStaticCollision({ ...admin.pony, x, y }, target, true);
			expect((await send({ action: 'change', object: { ...bridge, disabled: true } })).error).contain('route');
			expect((await send({ action: 'change', object: { ...bridge, x: 80 } })).error).contain('water');
			expect((await send({ action: 'change', object: { ...bridge, x: bridge.x + 1, y: bridge.y - 4 } })).error).contain('water');
			expect((await send({ action: 'change', object: { ...bridge, x: bridge.x + 1, y: bridge.y - 3 } })).error).contain('rocks');
			// The rock at (113.28, 28.17) reaches a grounded pony in the row above the rail.
			expect((await send({ action: 'change', object: { ...bridge, x: 113.4375, y: 27.5 } })).error).contain('rocks');
			const draft = await send({ action: 'change', object: post });
			expect(draft.error).undefined;
			expect(draft.scene!.scenery.filter(entry => entry[4] === id)).length(14);
			expect(getTile(map, 114, 30)).equal(TileType.Water);
			const copy = await send({ action: 'duplicate', id });
			expect(copy.error).undefined;
			const other = copy.layout!.scenery!.find(o => o.id === copy.selected)!;
			expect((await send({ action: 'change', object: { ...other, x: bridge.x + 1, y: bridge.y - 14 } })).error).undefined;
			expect((await send({ action: 'remove', id: copy.selected! })).error).undefined;
			await send({ action: 'undo' });
			expect(await send(publish)).eql({});
			expect(before.every(e => !world.getEntityById(e.id))).true;
			for (const target of [map, createMainMap(world)]) {
				if (target !== map) restoreEditor(world, target);
				expect(target.editorIssue).undefined;
				expect(partsOf(id, target)).length(14);
				expect(partsOf(copy.selected!, target)).length(14);
				expect(target.spawns.get('bridge')).eql(landing);
				expect(getMapInfo(target).woodenDecks).deep.include({ x: 113, y: 29, w: 3, h: 3 });
				expect(getMapInfo(target).woodenDecks).not.deep.include({ x: 110, y: 37, w: 3, h: 3 });
				expect(getTile(target, 111, 38)).equal(TileType.Water);
				expect(getTile(target, 114, 30)).equal(TileType.WalkableWater);
				expect(blocked(target, 114, 28.5)).true;
				expect(blocked(target, 114, 30)).false;
				expect(blocked(target, 114, 31.5)).true;
				expect(blocked(target, 112, 39.5)).false;
				updateMainMapSeason(world, target, Season.Winter, Holiday.Christmas);
				expect(getTile(target, 111, 38)).equal(TileType.Ice);
				expect(getTile(target, 114, 30)).equal(TileType.WalkableIce);
				expect(getTile(target, 114, 28)).equal(TileType.Ice);
			}
			admin.loading = player.loading = false;
			await send({ action: 'open' });
			expect(await send(rollback)).eql({});
			expect(partsOf(copy.selected!)).empty;
			expect(getTile(map, 111, 38)).equal(TileType.WalkableIce);
			expect(getTile(map, 114, 30)).equal(TileType.Ice);
			expect(blocked(map, 112, 39.5)).true;
			expect(blocked(map, 114, 28.5)).false;
		});

		it('keeps moved harbor floors through winter, north expansion and route shutdown', async () => {
			visit(createMainMap(world));
			updateMainMapSeason(world, map, Season.Summer, Holiday.None);
			const id = 'base:harbor-pier';
			const original = visibleScenery(map, defaults(map)).get(id)!;
			const arrival = { ...map.spawns.get('harbor')! };
			await send({ action: 'open' });
			const moved = { ...original, x: original.x + 124, y: original.y - 13 };
			expect((await send({ action: 'change', object: { ...original, x: 27 } })).error).contain('water');
			expect((await send({ action: 'change', object: moved })).error).undefined;
			expect((await expand('north')).error).undefined;
			expect(await send(publish)).eql({});
			expect(map.spawns.get('harbor')).eql({ ...arrival, x: arrival.x + 124, y: arrival.y - 5 });
			expect(getMapInfo(map).woodenDecks).deep.include({ x: 128, y: 66, w: 9, h: 3 });
			expect(getMapInfo(map).woodenDecks).deep.include({ x: 110, y: 45, w: 3, h: 3 });
			expect(getTile(map, 132, 67)).equal(TileType.WalkableWater);
			updateMainMapSeason(world, map, Season.Winter, Holiday.Christmas);
			expect(getTile(map, 132, 67)).equal(TileType.WalkableIce);
			expect(getTile(map, 131, 65)).equal(TileType.Boat);
			expect(getTile(map, 7, 78)).equal(TileType.Water);
			const boat = partsOf(id).find(e => e.trigger)!;
			expect(boat.x).equal(131.5);
			admin.loading = player.loading = false;
			const scene = await send({ action: 'open' });
			const [pier] = scene.layout!.scenery!;
			expect((await send({ action: 'change', object: { ...pier, disabled: true } })).error).undefined;
			expect(await send(publish)).eql({});
			expect(partsOf(id).some(e => e.trigger || e.interact)).false;
			expect(map.spawns.has('harbor')).false;
			expect(world.getEntityById(boat.id)).undefined;
			expect(getTile(map, 131, 65)).equal(TileType.Boat);
			expect(getTile(map, 132, 67)).equal(TileType.WalkableIce);
			const fresh = createMainMap(world);
			updateMainMapSeason(world, fresh, Season.Summer, Holiday.None);
			restoreEditor(world, fresh);
			expect(fresh.editorIssue).undefined;
			expect(fresh.spawns.has('harbor')).false;
			expect(getTile(fresh, 132, 67)).equal(TileType.WalkableWater);
			expect(partsOf(id, fresh).some(e => e.trigger || e.interact)).false;
		});

		it('removes the entire harbor and its surface without reviving or moving a detached barrel', async () => {
			visit(createMainMap(world));
			const id = 'base:harbor-pier', extra = 'base:harbor-barrel-boat';
			const before = partsOf(id);
			const barrel = visibleScenery(map, defaults(map)).get(extra)!;
			await send({ action: 'open' });
			expect((await send({ action: 'change', object: { ...barrel, x: 17 } })).error).undefined;
			expect((await send({ action: 'remove', id })).error).undefined;
			expect((await send({ action: 'restore', id: extra, confirm: true })).error).contain('pier');
			expect(await send(publish)).eql({});
			expect(before.every(e => !world.getEntityById(e.id))).true;
			expect(partsOf(extra)[0].x).equal(17);
			expect(partsOf(id)).empty;
			expect(getTile(map, 7, 70)).equal(TileType.Water);
			expect(getMapInfo(map).woodenDecks).eql([{ x: 110, y: 37, w: 3, h: 3 }]);
			expect(map.spawns.has('harbor')).false;
			expect(isStaticCollision({ ...admin.pony, x: 4.5, y: 72.5 }, map, true)).false;
		});

		it('checks a relocated dock against retained scenery just as on a fresh install', async () => {
			visit(createIslandMap(world, true));
			const originals = visibleScenery(map, defaults(map));
			const barrel = originals.get('base:pier-barrel')!;
			const pier = originals.get('base:return-pier')!;
			const object = { ...barrel, x: 45, y: 11, collision: 'block' as const };
			await send({ action: 'open' });
			expect((await send({ action: 'change', object })).error).undefined;
			expect(await send(publish)).eql({});
			const saved = readFileSync(file, 'utf8');
			const live = partsOf(barrel.id)[0];
			admin.loading = player.loading = false;
			await send({ action: 'open' });
			const change = await send({ action: 'change', object: { ...pier, y: 14 } });
			expect(change.error).undefined;
			const fresh = createIslandMap(world, true);
			expect(prepareLayout(world, fresh, change.layout!, 2, published(map))).equal('Keep dock arrivals clear.');
			expect((await send(publish)).error).equal('Keep dock arrivals clear.');
			expect(readFileSync(file, 'utf8')).equal(saved);
			expect(world.getEntityById(live.id)).equal(live);
			expect((await send({ action: 'change', object: { ...pier, y: 34 } })).error).undefined;
			expect(await send(publish)).eql({});
			expect(world.getEntityById(live.id)).equal(live);
			restoreEditor(world, fresh);
			expect(fresh.editorIssue).undefined;
			expect(fresh.spawnArea).eql(map.spawnArea);
		});

		it('keeps new cliffs and paint over a removed harbor across a season change', async () => {
			visit(createMainMap(world));
			await send({ action: 'open' });
			await send({ action: 'remove', id: 'base:harbor-pier' });
			expect((await send({ ...paint, x: 5, y: 71 })).error).undefined;
			expect((await send({ action: 'elevate', tool: 'raise', version: 1, x: 6, y: 72, w: 1, h: 1 })).error).undefined;
			expect(await send(publish)).eql({});
			for (const season of [Season.Winter, Season.Summer]) {
				updateMainMapSeason(world, map, season, Holiday.None);
				expect(getTile(map, 5, 71)).equal(TileType.Wood);
				expect(getTile(map, 6, 72)).equal(TileType.ElevatedDirt);
				expect(getTile(map, 8, 72)).equal(TileType.Water);
			}
		});

		it('keeps a summer harbor above snow-covered ice available as a live or rollback revision', () => {
			const summer = createMainMap(world);
			updateMainMapSeason(world, summer, Season.Summer, Holiday.None);
			const defaultsOnly = defaults(summer);
			const ship = visibleScenery(summer, defaultsOnly).get('base:harbor-pier')!;
			const harbor = { ...defaultsOnly, scenery: [{ ...ship, x: 123, y: ship.y - 13 }] };
			for (const [season, holiday] of [[Season.Summer, Holiday.None], [Season.Winter, Holiday.Christmas]] as const) {
				const target = createMainMap(world);
				updateMainMapSeason(world, target, season, holiday);
				for (const [current, previous] of [[harbor, defaultsOnly], [defaultsOnly, harbor]]) {
					const install = prepareLayout(world, target, current, 1, previous);
					if (typeof install === 'string') throw new Error(install);
					expect(install()).undefined;
					if (current === harbor) expect(getTile(target, 122, 60)).equal(
						season === Season.Winter ? TileType.WalkableIce : TileType.WalkableWater);
				}
			}
		});

		it('checks dock moves against the island template and keeps private slot floors recoverable', async () => {
			visit(createIslandMap(world, true));
			const ship = visibleScenery(map, defaults(map)).get('base:lone-boat')!;
			world.setTile(map, 27, 39, TileType.Water);
			const illegal = { ...defaults(map), scenery: [{ ...ship, y: 41 }] };
			expect(prepareLayout(world, map, illegal, 1)).equal('Place the deck and boat over open water.');
			world.setTile(map, 27, 50, TileType.Wood);
			const slot = saveMap(map, { saveTiles: true, saveOnlyEditableEntities: true });
			await send({ action: 'open' });
			expect((await send({ action: 'change', object: { ...ship, y: 50 } })).error).undefined;
			expect(await send(publish)).eql({});
			const fresh = createIslandMap(world, true);
			restoreEditor(world, fresh);
			expect(fresh.editorIssue).undefined;
			for (const target of [map, fresh]) {
				loadMap(world, target, slot, { loadEntitiesAsEditable: true });
				expect(getTile(target, 27, 50)).equal(TileType.Boat);
				expect(saveMap(target, { saveTiles: true, saveOnlyEditableEntities: true })).eql(slot);
				const restore = prepareLayout(world, target, defaults(target), 2, published(target));
				if (typeof restore === 'string') throw new Error(restore);
				expect(restore()).undefined;
				expect(getTile(target, 27, 50)).equal(TileType.Wood);
			}
		});

		it('keeps new return triggers clear of rocks that a private island slot can restore', () => {
			const island = createIslandMap(world, true);
			const removedIslandScenery = ['water-rock-:6.41,15.92', 'water-rock-:6.06,16.33'];
			loadMap(world, island, { ...defaultIslandSave!, removedIslandScenery }, { loadEntities: true, loadEntitiesAsEditable: true });
			for (const key of removedIslandScenery) {
				const group = island.islandScenery!.groups.get(key)!;
				expect(group.entities.every(e => world.getEntityById(e.id) !== e)).true;
			}
			const pier = visibleScenery(island, defaults(island)).get('base:return-pier')!;
			const moved = { ...defaults(island), scenery: [{ ...pier, x: pier.x - 40, y: 15 }] };
			for (const target of [createIslandMap(world, true), island])
				expect(prepareLayout(world, target, moved, 1)).equal('Keep the boat trigger clear.');
		});

		it('keeps the crystal cart pickup on the load and retires it with the cart body', async () => {
			visit(createCaveMap(world));
			const id = 'base:crystal-cart-west';
			const opened = await send({ action: 'open' });
			const cart = visibleScenery(map, opened.layout!).get(id)!;
			expect(cart).include({ x: 31.5, y: 46, range: 3, signKind: 'item' });
			expect(opened.scene!.scenery.filter(p => p[4] === id).map(p => getEntityKeys()[p[0]]))
				.eql(['crystals-cart-pile', 'mine-cart']);
			const [guest] = (await send({ action: 'people' })).people!;
			await send({ action: 'grant', id: guest.id, rights: { edit: true, publish: true, bind: false } });
			await send({ action: 'open' }, player);
			expect((await send({ action: 'duplicate', id }, player)).error).contain('Bind');
			const copy = (await send({ action: 'duplicate', id })).layout!.scenery![0];
			const object = { ...copy, label: 'Spares', x: 27.5, range: 1 };
			expect((await send({ action: 'change', object: { ...object, range: 4 } })).error).contain('range');
			expect((await send({ action: 'change', object })).error).undefined;
			expect(await send(publish)).eql({});
			admin.loading = player.loading = false;
			const [load, body] = partsOf(copy.id);
			expect(load).include({ name: 'Spares', x: 27.5, y: 46, interactRange: 1 });
			expect(body).include({ x: load.x, y: load.y });
			expect(body.colliders).eql(partsOf(id)[1].colliders).and.not.empty;
			expect(body.interact).undefined;
			expect(body.interactRange).undefined;
			expect(body.options?.nativeRange).undefined;
			Object.assign(player.pony, { x: 26.5, y: 46, client: player, options: {} });
			interactWith(player, load);
			expect(player.pony.options!.hold).undefined;
			player.pony.x += 1 / tileWidth;
			interactWith(player, load);
			expect(player.pony.options!.hold).equal(crystalHeld.type);
			await send({ action: 'open' });
			expect(await send(rollback)).eql({});
			expect(partsOf(copy.id)).empty;
			player.loading = false;
			interactWith(player, load);
			expect(player.pony.options!.hold).equal(crystalHeld.type);
			player.pony.x = 30;
			interactWith(player, partsOf(id)[0]);
			expect(player.pony.options!.hold).not.equal(crystalHeld.type);
		});

		it('moves both empty cart pieces and keeps the original entrances to each cart', async () => {
			visit(createCaveMap(world));
			const id = 'base:cart-siding';
			const opened = await send({ action: 'open' });
			const carts = [...visibleScenery(map, opened.layout!).values()].filter(o => o.sprite === 'mine-cart-front');
			expect(carts).length(7);
			const original = partsOf(id);
			const object = { ...carts.find(o => o.id === id)!, x: 28.5, y: 44 };
			expect((await send({ action: 'change', object })).error).undefined;
			expect(await send(publish)).eql({});
			const fresh = createCaveMap(world);
			restoreEditor(world, fresh);
			expect(fresh.editorIssue).undefined;
			for (const target of [map, fresh]) {
				const parts = partsOf(id, target);
				expect(parts).length(2);
				for (const part of parts) {
					const old = original.find(e => e.type === part.type)!;
					expect(part.colliders).eql(old.colliders);
					expect(part.x).equal(object.x);
					expect(part.y).closeTo(object.y + old.y - original[0].y, 1e-8);
				}
			}
		});

		it('keeps the Cave lantern recipe behind Bind on both copies and after a cold load', async () => {
			visit(createCaveMap(world));
			const id = 'base:crystal-lanterns';
			const opened = await send({ action: 'open' });
			const original = visibleScenery(map, opened.layout!).get(id)!;
			expect(original).include({ range: 4, signKind: 'item' });
			const [guest] = (await send({ action: 'people' })).people!;
			await send({ action: 'grant', id: guest.id, rights: { edit: true, publish: true, bind: false } });
			await send({ action: 'open' }, player);
			expect((await send({ action: 'remove', id }, player)).error).contain('Bind');
			expect((await send({ action: 'duplicate', id }, player)).error).contain('Bind');
			expect((await send({ action: 'change', object: { ...original, range: 1 } }, player)).error).contain('Bind');
			const copy = (await send({ action: 'duplicate', id })).layout!.scenery![0];
			expect((await send({ action: 'change', object: { ...copy, range: 2, label: 'Cut crystals' } })).error).undefined;
			expect(await send(publish)).eql({});
			for (const target of [map, createCaveMap(world)]) {
				if (target !== map) {
					world.maps.push(target);
					restoreEditor(world, target);
				}
				expect(target.editorIssue).undefined;
				const box = partsOf(copy.id, target)[0];
				expect(box).include({ name: 'Cut crystals', interactRange: 2 });
				player.loading = false;
				player.map = target;
				for (const key of [copy.id, id, 'base:upper-lanterns', 'base:supply-lanterns']) {
					const item = partsOf(key, target)[0];
					Object.assign(player.pony, { x: item.x - 1, y: item.y, client: player });
					player.pony.options = { hold: crystalHeld.type };
					interactWith(player, item);
					expect(player.pony.options.hold).equal(key === id || key === copy.id ? crystalLantern.type : lanternOn.type);
				}
			}
		});

		it('keeps sign messages private and protects their action across edits, publication and reload', async () => {
			const register = (target: ServerMap) => addEditorSign(world, target, 'guide',
				createSignWithText(6, 2, 'Guide', 'Original'), 'text');
			const id = 'base:guide';
			register(map);
			const opened = await send({ action: 'open' });
			const before = partsOf(id)[0];
			expect(opened.scene?.signs).eql({ [id]: { name: 'Guide', kind: 'text' } });
			const [guest] = (await send({ action: 'people' })).people!;
			await send({ action: 'grant', id: guest.id, rights: { edit: true, publish: true, bind: false } });
			await send({ action: 'open' }, player);
			const original = visibleScenery(map, defaults(map)).get(id)!;
			expect(original).include({ signKind: 'text', range: 5 });
			const item = { ...original, x: 8, range: 2, signText: 'See 127.0.0.1' };
			const change = { action: 'change', object: item } as const;
			for (const bad of [{ signKind: 'item' as const }, { range: 6 }, { signText: ' ' }, { signText: 'x'.repeat(97) },
				{ collision: 'pass' as const }]) expect((await send({ action: 'change', object: { ...item, ...bad } })).error).a('string');
			expect((await send(change, player)).error).contain('Bind');
			expect((await send({ action: 'remove', id }, player)).error).contain('Bind');
			expect((await send({ action: 'duplicate', id }, player)).error).contain('Bind');
			expect((await send(change)).error).undefined;
			Object.assign(player.pony, { x: 7, y: 2 });
			interactWith(player, before);
			expect(player.saysQueue.pop()!.slice(0, 2)).eql([before.id, 'Original']);
			expect(await send(publish)).eql({});
			admin.loading = player.loading = false;
			const live = partsOf(id)[0];
			expect(live).include({ x: 8, y: 2, interactRange: 2, name: 'Guide' });
			before.interact!(before, player);
			player.pony.x = 6;
			interactWith(player, live);
			expect(player.saysQueue).empty;
			player.pony.x = 7;
			interactWith(player, live);
			expect(player.saysQueue.pop()!.slice(0, 2)).eql([live.id, 'See [LINK]']);
			expect(admin.saysQueue).empty;
			await send({ action: 'open' }, player);
			expect((await send(rollback, player)).error).contain('Bind');
			expect((await send({ action: 'defaults', confirm: true }, player)).error).contain('Bind');
			const record = readFileSync(file, 'utf8');
			const changed = createServerMap('main', 0, 2, 1);
			addEditorSign(world, changed, 'guide', createSignWithText(6, 2, 'Guide', 'New'), 'item');
			restoreEditor(world, changed);
			expect(changed.editorIssue).to.exist;
			expect(readFileSync(file, 'utf8')).equal(record);
			const fresh = createServerMap('main', 0, 2, 1);
			register(fresh);
			world.maps.push(fresh);
			restoreEditor(world, fresh);
			expect(fresh.editorIssue).undefined;
			const restored = partsOf(id, fresh)[0];
			player.map = fresh;
			interactWith(player, restored);
			expect(player.saysQueue.pop()!.slice(0, 2)).eql([restored.id, 'See [LINK]']);
		});

		it('protects native groups with Bind through edits, rollback and defaults and round-trips the site', async () => {
			const register = (target: ServerMap) => {
				createInteractions(world, target).group('shelf', () => ({ n: 0 }), add => {
					add('box', 6, 2, 'Supply', (_, state) => ({ message: 'Count ' + ++state.n }));
				});
			};
			const id = 'base:shelf';
			register(map);
			await send({ action: 'open' });
			const [guest] = (await send({ action: 'people' })).people!;
			await send({ action: 'grant', id: guest.id, rights: { edit: true, publish: true, bind: false } });
			await send({ action: 'open' }, player);
			const original = visibleScenery(map, defaults(map)).get(id)!;
			const change = { action: 'change', object: { ...original, x: 8, range: 3 } } as const;
			expect((await send(change, player)).error).contain('Bind');
			expect((await send({ action: 'remove', id }, player)).error).contain('Bind');
			expect((await send({ action: 'duplicate', id }, player)).error).contain('Bind');
			expect((await send(change)).error).undefined;
			expect(await send(publish)).eql({});
			admin.loading = player.loading = false;
			await send({ action: 'open' }, player);
			expect((await send(rollback, player)).error).contain('Bind');
			expect((await send({ action: 'defaults', confirm: true }, player)).error).contain('Bind');
			expect((await send({ action: 'restore', id, confirm: true }, player)).error).contain('Bind');
			const live = partsOf(id)[0];
			Object.assign(player.pony, { x: 7, y: 2 });
			interactWith(player, live);
			interactWith(player, live);
			expect(player.saysQueue.at(-1)![1]).equal('Count 2');
			const record = readFileSync(file, 'utf8');
			const missing = createServerMap('main', 0, 2, 1);
			restoreEditor(world, missing);
			expect(missing.editorIssue).to.exist;
			expect(readFileSync(file, 'utf8')).equal(record);
			const fresh = createServerMap('main', 0, 2, 1);
			register(fresh);
			world.maps.push(fresh);
			restoreEditor(world, fresh);
			expect(fresh.editorIssue).undefined;
			const restored = partsOf(id, fresh)[0];
			expect(restored).include({ x: 8, y: 2, name: 'Supply', interactRange: 3 });
			player.map = fresh;
			interactWith(player, restored);
			expect(player.saysQueue.at(-1)![1]).equal('Count 1');
			expect(partsOf(id)[0]).equal(live);
		});

		it('keeps older panel literals behind connected pins in both saved revisions', async () => {
			await send({ action: 'open' });
			const item = (await send({ action: 'place', sprite, x: 3, y: 4 })).layout!.objects[0];
			const logic: ObjectLogic = { graph: {
				schema: 2, variables: [], nodes: [
					{ id: 'use', op: 'event.use', version: 1 }, { id: 'short', op: 'const.string', version: 1, values: { value: 'Short' } },
					{ id: 'show', op: 'ui.show', version: 1, name: 'main', values: { title: 'a'.repeat(49), button: 'b'.repeat(25) } },
				],
				execution: [['use.next', 'show.in']], values: [['use.actor', 'show.player'], ['short.value', 'show.title'], ['short.value', 'show.button']],
			} };
			for (const label of ['First', 'Second']) {
				expect((await send({ action: 'change', object: { ...item, logic, label } })).error).undefined;
				expect(await send(publish)).eql({});
				admin.loading = player.loading = false;
				expect((await send({ action: 'open' })).error).undefined;
			}
			const fresh = createServerMap('main', MapType.None, 2, 1, TileType.Grass);
			restoreEditor(world, fresh);
			expect(fresh.editorIssue).undefined;
			expect(fresh.editor!.layout.objects[0].logic).eql(logic);
			expect(fresh.editor!.previous!.objects[0].logic).eql(logic);
		});

		it('restores a dynamic schema 2 list in both revisions and retains the explicit new type version', async () => {
			await send({ action: 'open' });
			const item = (await send({ action: 'place', sprite, x: 3, y: 4 })).layout!.objects[0];
			const old: ObjectLogic = { graph: {
				schema: 2, variables: [{ name: 'bag', type: 'list:number', scope: 'object', initial: [] }],
				nodes: [{ id: 'use', op: 'event.use', version: 1 }, { id: 'set', op: 'var.set', version: 1, name: 'bag' },
					{ id: 'pick', op: 'logic.select', version: 1, values: { condition: true, then: [1, 2], else: [3, 4] } }],
				execution: [['use.next', 'set.in']], values: [['pick.result', 'set.value']],
			} };
			for (const logic of [old, { graph: { ...old.graph, types: 1 as const } }]) {
				expect((await send({ action: 'change', object: { ...item, logic } })).error).undefined;
				expect(await send(publish)).eql({});
				const fresh = createServerMap('main', MapType.None, 2, 1, TileType.Grass);
				restoreEditor(world, fresh);
				expect(fresh.editorIssue).undefined;
				expect(fresh.editor!.layout.objects[0].logic).eql(logic);
				if (logic !== old) expect(fresh.editor!.previous!.objects[0].logic).eql(old);
				admin.loading = player.loading = false;
				expect((await send({ action: 'open' })).error).undefined;
			}
			const record = JSON.parse(readFileSync(file, 'utf8'));
			record.previous.objects[0].logic.graph.types = 999;
			const raw = JSON.stringify(record);
			writeFileSync(file, raw);
			const invalid = createServerMap('main', MapType.None, 2, 1, TileType.Grass);
			restoreEditor(world, invalid);
			expect(invalid.editorIssue).not.undefined;
			expect(readFileSync(file, 'utf8')).equal(raw);
		});

		it('keeps the v4 terrace below a noncolliding crown after tree registration', () => {
			const source = createMainMap(world);
			const legacy = { ...published(source), raised: [28 + 23 * source.width] };
			expect(saveEditor(world, source, key, legacy)).undefined;
			expect(JSON.parse(readFileSync(file, 'utf8')).version).equal(4);
			const target = createMainMap(world);
			restoreEditor(world, target);
			expect(target.editorIssue).undefined;
			expect(getTile(target, 28, 23)).equal(TileType.ElevatedDirt);
			expect(published(target)).eql(legacy);
		});

		it('moves the registered carrot plot with its crop but starts a duplicate empty', async () => {
			world.season = Season.Summer;
			visit(createMainMap(world));
			const id = 'base:carrot-field';
			const farm = map.controllers.find(c => c instanceof PlantController)!;
			const plants = (key = id) => map.regions.flatMap(r => r.entities).filter(e => e.plant?.id === key);
			const now = sandbox.stub(Date, 'now').returns(100000);
			const grow = () => {
				// This spot and the one a tile east are Dirt. The same offset two tiles south is grass.
				const rng = sandbox.stub(Math, 'random').returns(.25);
				farm.sparseUpdate();
				rng.restore();
			};
			grow();
			const [sprout] = plants();
			expect(sprout).include({ x: 118.125, y: 16.583333333333332 });
			const opened = await send({ action: 'open' });
			const field = visibleScenery(map, opened.layout!).get(id)!;
			expect(opened.scene!.plants![id]).length(1);
			expect(opened.scene!.crops![id].name).equal('carrots');
			const [guest] = (await send({ action: 'people' })).people!;
			await send({ action: 'grant', id: guest.id, rights: { edit: true, publish: true, bind: false } });
			await send({ action: 'open' }, player);
			expect((await send({ action: 'duplicate', id }, player)).error).contain('Bind');
			expect((await send({ action: 'remove', id }, player)).error).contain('Bind');
			expect((await send({ action: 'change', object: { ...field, fallow: true } }, player)).error).contain('Bind');
			const moved = { ...field, x: field.x + 1 };
			expect((await send({ action: 'change', object: moved })).error).undefined;
			const copy = (await send({ action: 'duplicate', id })).layout!.scenery![1];
			expect((await send({ action: 'duplicate', id })).error).contain('parts');
			writeFileSync(file + '.tmp', 'busy');
			expect((await send(publish)).error).contain('storage');
			expect(plants()[0]).equal(sprout);
			expect(sprout.x).equal(118.125);
			unlinkSync(file + '.tmp');
			expect(await send(publish)).eql({});
			expect(plants()[0]).equal(sprout);
			expect(sprout.x).equal(119.125);
			expect(plants(copy.id)).empty;
			now.returns(140001);
			grow();
			expect(world.getEntityById(sprout.id)).undefined;
			expect(plants().some(e => e.type === carrot3.type && e.x === 119.125)).true;
			now.returns(180002);
			grow();
			expect(plants(copy.id)).length(1);
			expect(plants(copy.id)[0].x).equal(121.125);
			now.returns(220003);
			grow();
			const ripe = plants().find(e => e.interact)!;
			expect(ripe.x).equal(119.125);
			admin.loading = player.loading = false;
			Object.assign(player.pony, { x: ripe.x + 2, y: ripe.y, client: player });
			interactWith(player, ripe);
			expect(world.getEntityById(ripe.id)).equal(ripe);
			player.pony.x = ripe.x;
			interactWith(player, ripe);
			expect(player.pony.options!.hold).equal(carrotHeld.type);
			expect(world.getEntityById(ripe.id)).undefined;
			await send({ action: 'open' });
			await send({ action: 'remove', id });
			await send({ action: 'change', object: { ...copy, fallow: true } });
			expect(await send(publish)).eql({});
			expect(plants()).empty;
			expect(plants(copy.id)).empty;
			now.returns(270004);
			grow();
			expect(plants().concat(plants(copy.id))).empty;
			admin.loading = player.loading = false;
			await send({ action: 'open' });
			expect(await send(rollback)).eql({});
			grow();
			expect(plants().concat(plants(copy.id))).length(1);
			const fresh = createMainMap(world);
			restoreEditor(world, fresh);
			expect(fresh.editorIssue).undefined;
			const restarted = fresh.controllers.find(c => c instanceof PlantController)!;
			const rng = sandbox.stub(Math, 'random').returns(.25);
			restarted.sparseUpdate();
			rng.restore();
			expect(fresh.regions.flatMap(r => r.entities).find(e => e.plant?.id === id)).include({ x: 119.125 });
		});

		it('uses authored planting soil whichever region is visited first during transplant and rollback', async () => {
			world.season = Season.Summer;
			visit(createMainMap(world));
			const farm = map.controllers.find(c => c instanceof PlantController)!;
			const rng = sandbox.stub(Math, 'random').returns(.25);
			farm.sparseUpdate();
			rng.restore();
			const id = 'base:carrot-field';
			const plant = map.regions.flatMap(r => r.entities).find(e => e.plant?.id === id)!;
			const opened = await send({ action: 'open' });
			const field = visibleScenery(map, opened.layout!).get(id)!;
			expect(getTile(map, 120, 16)).equal(TileType.Dirt);
			setTile(map, 120, 16, TileType.Grass);
			await send({ action: 'change', object: { ...field, x: field.x + 2 } });
			expect(await send(publish)).eql({});
			expect(getTile(map, 120, 16)).equal(TileType.Grass);
			expect(plant.x).equal(120.125);
			admin.loading = player.loading = false;
			setTile(map, 118, 16, TileType.Grass);
			await send({ action: 'open' });
			expect(await send(rollback)).eql({});
			expect(getTile(map, 118, 16)).equal(TileType.Grass);
			expect(!!world.getEntityById(plant.id)).true;
			expect(plant.x).equal(118.125);
		});

		it('keeps planting offsets through north and west expansion and stops an interrupted controller', async () => {
			world.season = Season.Summer;
			visit(createMainMap(world));
			const farm = map.controllers.find(c => c instanceof PlantController)!;
			const plants = () => map.regions.flatMap(r => r.entities).filter(e => e.plant);
			const now = sandbox.stub(Date, 'now').returns(100000);
			const grow = () => {
				const rng = sandbox.stub(Math, 'random').returns(.25);
				farm.sparseUpdate();
				rng.restore();
			};
			grow();
			await send({ action: 'open' });
			await expand('north');
			const preview = await expand('west');
			const [sprout] = plants();
			expect(preview.scene!.plants!['base:carrot-field'][0]).include({ x: sprout.x + 8, y: sprout.y + 8 });
			expect(await send(publish)).eql({});
			expect(plants()[0]).equal(sprout);
			for (let i = 1; i < 4; i++) {
				now.returns(100000 + 41000 * i);
				grow();
			}
			expect(plants()).length(4);
			for (const e of plants()) expect(e).include({ x: 126.125, y: 24 + 14 / 24 });
			const ripe = plants().find(e => e.interact)!;
			admin.loading = player.loading = false;
			await send({ action: 'open' });
			await send({ action: 'remove', id: 'base:carrot-field' });
			sandbox.stub(logger, 'error');
			sandbox.stub(world, 'removeEntity').throws('interrupted');
			expect((await send(publish)).error).contain('saved but not fully installed');
			expect(map.editorInterrupted).true;
			Object.assign(player.pony, { x: ripe.x, y: ripe.y, client: player });
			ripe.interact!(ripe, player);
			expect(player.pony.options?.hold).not.equal(carrotHeld.type);
			now.returns(310000);
			grow();
			expect(plants()).length(4);
		});

		it('shares the planting cap and retires only transplants that miss Dirt', async () => {
			world.season = Season.Summer;
			visit(createMainMap(world));
			const farm = map.controllers.find(c => c instanceof PlantController)!;
			const id = 'base:carrot-field';
			const opened = await send({ action: 'open' });
			const sites = visibleScenery(map, opened.layout!);
			const field = sites.get(id)!;
			const wall = sites.get('base:fence-barrels')!;
			expect((await send({ action: 'change', object: { ...wall, fallow: true } })).error).contain('no crop');
			const copy = (await send({ action: 'duplicate', id })).layout!.scenery![0];
			expect(await send(publish)).eql({});
			const now = sandbox.stub(Date, 'now');
			const rng = sandbox.stub(Math, 'random').returns(.25);
			for (let i = 1; i <= 105; i++) {
				now.returns(i * 41000);
				farm.sparseUpdate();
			}
			rng.restore();
			const plants = (key: string) => map.regions.flatMap(r => r.entities).filter(e => e.plant?.id === key);
			expect(plants(id)).length(50);
			expect(plants(copy.id)).length(50);
			const ripe = plants(id)[0];
			admin.loading = player.loading = false;
			await send({ action: 'open' });
			await send({ action: 'paint', x: 118, y: 16, w: 1, h: 1, tile: TileType.Grass });
			await send({ action: 'change', object: { ...field, label: 'South' } });
			expect(await send(publish)).eql({});
			expect(plants(id)[0]).equal(ripe);
			expect(getTile(map, ripe.x, ripe.y)).equal(TileType.Grass);
			admin.loading = player.loading = false;
			await send({ action: 'open' });
			await send({ action: 'paint', x: 118, y: 18, w: 1, h: 1, tile: TileType.Grass });
			await send({ action: 'change', object: { ...field, y: field.y + 2 } });
			expect(await send(publish)).eql({});
			expect(plants(id)).empty;
			expect(plants(copy.id)).length(50);
			player.loading = false;
			Object.assign(player.pony, { x: ripe.x, y: ripe.y, client: player });
			ripe.interact!(ripe, player);
			expect(player.pony.options?.hold).not.equal(carrotHeld.type);
			world.season = Season.Winter;
			now.returns(110 * 41000);
			farm.sparseUpdate();
			expect(plants(id)).empty;
			expect(plants(copy.id)).length(50);
		});

		it('keeps a boop on a failed write and suppresses retired cats after interrupted activation', async () => {
			visit(createMainMap(world));
			const updates = map.controllers.find(c => c instanceof UpdateController)!;
			updates.initialize();
			const pet = partsOf('base:fence-cat').find(e => e.type === cat.type)!;
			const ready = () => {
				updates.update(5.1, 6);
				updates.update(31, 37);
				pet.boop!(player);
			};
			Object.assign(player.camera, { x: 65 * tileWidth, actualY: 69 * tileHeight, w: 300, h: 240 });
			pet.region!.clients.push(player);
			await send({ action: 'open' });
			await send({ action: 'remove', id: 'base:fence-cat' });
			await send({ action: 'remove', id: 'base:wall-graveyard' });
			ready();
			writeFileSync(file + '.tmp', 'busy');
			expect((await send(publish)).error).contain('storage');
			unlinkSync(file + '.tmp');
			updates.update(.51, 37.51);
			expect(player.saysQueue).eql([[pet.id, '😠', MessageType.Thinking]]);
			updates.update(11, 48.51);
			player.saysQueue.length = 0;
			pet.boop!(player);
			sandbox.stub(logger, 'error');
			const remove = world.removeEntity.bind(world);
			sandbox.stub(world, 'removeEntity').callsFake((e, target) => {
				if (!world.getEntityById(pet.id)) throw new Error('forced stop after first cat');
				return remove(e, target);
			});
			expect((await send(publish)).error).contain('saved but not fully installed');
			expect(map.editorInterrupted).true;
			expect(world.getEntityById(pet.id)).undefined;
			updates.update(.51, 49.02);
			expect(player.saysQueue).empty;
		});

		it('keeps seasonal holly passable on a solid fence in Play, on reload and in the draft', async () => {
			world.season = Season.Summer;
			world.holiday = Holiday.None;
			visit(createMainMap(world));
			const id = 'base:fence-center-west';
			const opened = await send({ action: 'open' });
			const item = visibleScenery(map, opened.layout!).get(id)!;
			expect(item.holly).true;
			const solid = { ...item, x: 61, y: 25, collision: 'block' as const };
			expect((await send({ action: 'change', object: solid })).error).undefined;
			expect(await send(publish)).eql({});
			const inspect = (target: ServerMap) => {
				const parts = partsOf(id, target);
				expect(parts).length(5);
				expect(parts.filter(e => e.colliders)).length(1);
				expect(parts.filter(e => e.type === holly.type && e.colliders)).empty;
			};
			world.season = Season.Winter;
			world.holiday = Holiday.Christmas;
			updateMainMapSeason(world, map, world.season, world.holiday);
			const fresh = createMainMap(world);
			restoreEditor(world, fresh);
			expect(fresh.editorIssue).undefined;
			inspect(fresh);
			inspect(map);
			admin.loading = player.loading = false;
			const draft = await send({ action: 'open' });
			expect(draft.scene!.holly![id]).length(4);
			const plain = { ...solid };
			delete plain.holly;
			await send({ action: 'change', object: plain });
			expect(await send(publish)).eql({});
			expect(partsOf(id)).length(1);
			expect(partsOf(id)[0].colliders).not.empty;
			admin.loading = player.loading = false;
			await send({ action: 'open' });
			expect(await send(rollback)).eql({});
			inspect(map);
		});

		it('loads a 150-part version 5 fence layout and charges for optional holly before Christmas', async () => {
			world.season = Season.Summer;
			world.holiday = Holiday.None;
			visit(createMainMap(world));
			const layout = published(map);
			const sites = visibleScenery(map, layout);
			const field = { ...sites.get('base:fence-pumpkins')!, id: randomUUID() };
			delete field.holly;
			const barrel = sites.get('base:barrel-k2s')!;
			const copies = Array.from({ length: 36 }, () => ({ ...barrel, id: randomUUID() }));
			expect(saveEditor(world, map, key, { ...layout, scenery: [field, ...copies] })).undefined;
			const raw = readFileSync(file, 'utf8');
			expect(JSON.parse(raw).version).equal(5);
			for (const holiday of [Holiday.Christmas, Holiday.None]) {
				world.holiday = holiday;
				world.season = holiday === Holiday.None ? Season.Summer : Season.Winter;
				visit(createMainMap(world));
				restoreEditor(world, map);
				expect(map.editorIssue).undefined;
				expect(partsOf(field.id)).length(114);
				expect(readFileSync(file, 'utf8')).equal(raw);
				await send({ action: 'open' });
				expect((await send({ action: 'change', object: { ...field, holly: true } })).error).contain('parts');
				expect((await send({ action: 'change', object: { ...barrel, holly: true } })).error).contain('holly');
				await send({ action: 'close' });
			}
		});

		it('keeps mounted holly with the right fence across season changes, removal and cold restore', async () => {
			world.season = Season.Summer;
			world.holiday = Holiday.None;
			visit(createMainMap(world));
			const id = 'base:fence-cat', other = 'base:fence-center-west';
			const opened = await send({ action: 'open' });
			const current = visibleScenery(map, opened.layout!).get(id)!;
			await send({ action: 'change', object: { ...current, y: 74 } });
			const copy = (await send({ action: 'duplicate', id })).layout!.scenery![1];
			await send({ action: 'remove', id: other });
			expect(await send(publish)).eql({});
			const trim = (target: ServerMap) => target.regions.flatMap(r => r.entities).filter(e => e.type === holly.type);
			const check = (target: ServerMap) => {
				const decorations = trim(target);
				expect(decorations.filter(e => !e.editorSceneryId)).empty;
				expect(decorations).length(51);
				expect(decorations.filter(e => e.editorSceneryId === other)).empty;
				const positions = (key: string) => decorations.filter(e => e.editorSceneryId === key).map(e => [e.x, e.y]).sort();
				expect(positions(id)).eql([[62.1875, 74 + 1 / tileHeight], [66, 74 + 1 / tileHeight]]);
				expect(positions(copy.id)).eql([[64.1875, 74 + 1 / tileHeight], [68, 74 + 1 / tileHeight]]);
			};
			expect(trim(map)).empty;
			updateMainMapSeason(world, map, Season.Winter, Holiday.Christmas);
			check(map);
			updateMainMapSeason(world, map, Season.Winter, Holiday.Christmas);
			check(map);
			world.season = Season.Winter;
			world.holiday = Holiday.Christmas;
			const fresh = createMainMap(world);
			restoreEditor(world, fresh);
			expect(fresh.editorIssue).undefined;
			check(fresh);
			admin.loading = player.loading = false;
			await send({ action: 'open' });
			expect(await send(rollback)).eql({});
			expect(trim(map)).length(53);
			expect(trim(map).filter(e => e.editorSceneryId === id)[0].y).equal(71 + 1 / tileHeight);
			expect(partsOf(copy.id)).empty;
			updateMainMapSeason(world, map, Season.Spring, Holiday.None);
			expect(trim(map)).empty;
		});

		it('keeps only installed fence cats on the update list and cancels a retired reaction', async () => {
			visit(createMainMap(world));
			const updates = map.controllers.find(c => c instanceof UpdateController)!;
			updates.initialize();
			const id = 'base:fence-cat', wall = 'base:wall-graveyard';
			const pet = (key: string, scene = map) => partsOf(key, scene).find(e => e.type === cat.type)!;
			const original = pet(id), neighbour = pet(wall);
			expect(original).include({ boopY: -0.1 });
			expect(neighbour.boop).a('function');
			const opened = await send({ action: 'open' });
			const fence = visibleScenery(map, opened.layout!).get(id)!;
			const [guest] = (await send({ action: 'people' })).people!;
			await send({ action: 'grant', id: guest.id, rights: { edit: true, publish: true, bind: false } });
			await send({ action: 'open' }, player);
			expect((await send({ action: 'remove', id }, player)).error).contain('Bind');
			expect((await send({ action: 'duplicate', id: wall }, player)).error).contain('Bind');
			expect((await send({ action: 'change', object: { ...fence, x: fence.x + 5 } }, player)).error).contain('Bind');
			const copy = (await send({ action: 'duplicate', id })).layout!.scenery![0];
			await send({ action: 'change', object: { ...copy, x: 70, collision: 'pass' } });
			const moved = { ...fence, y: 74 };
			await send({ action: 'change', object: moved });
			writeFileSync(file + '.tmp', 'busy');
			expect((await send(publish)).error).contain('storage');
			expect(pet(id)).equal(original);
			expect(pet(copy.id)).undefined;
			updates.update(5.1, 6);
			expect(getAnimationFromEntityState(original.state)).equal(CatAnimation.Exit);
			unlinkSync(file + '.tmp');
			expect(await send(publish)).eql({});
			const installed = pet(id), other = pet(copy.id);
			expect(pet(wall)).equal(neighbour);
			expect(world.getEntityById(original.id)).undefined;
			expect(installed.y).equal(original.y + 3);
			expect(other.x).equal(original.x + 5);
			expect(other.boop).a('function').and.not.equal(installed.boop);
			updates.update(5.1, 12);
			updates.update(31, 43);
			expect(getAnimationFromEntityState(original.state)).equal(CatAnimation.Exit);
			expect(getAnimationFromEntityState(installed.state)).equal(CatAnimation.Enter);
			expect(getAnimationFromEntityState(other.state)).equal(CatAnimation.Enter);
			installed.boop!(player);
			other.boop!(player);
			admin.loading = player.loading = false;
			await send({ action: 'open' });
			await send({ action: 'remove', id });
			await send({ action: 'remove', id: wall });
			expect(await send(publish)).eql({});
			expect(pet(id)).undefined;
			expect(pet(wall)).undefined;
			expect(pet(copy.id)).equal(other);
			const retiredTick = installed.serverUpdate = sandbox.spy(installed.serverUpdate!);
			Object.assign(player.camera, { x: 69 * tileWidth, actualY: 69 * tileHeight, w: 300, h: 240 });
			other.region!.clients.push(player);
			player.saysQueue.length = 0;
			updates.update(.4, 43.4);
			expect(player.saysQueue).empty;
			updates.update(.11, 43.51);
			expect(retiredTick.called).false;
			expect(player.saysQueue).eql([[other.id, '😠', MessageType.Thinking]]);
			const fresh = createMainMap(world);
			restoreEditor(world, fresh);
			expect(fresh.editorIssue).undefined;
			expect(pet(copy.id, fresh).boop).a('function');
			expect(pet(id, fresh)).undefined;
			admin.loading = player.loading = false;
			await send({ action: 'open' });
			expect(await send(rollback)).eql({});
			expect(pet(id).boop).a('function').and.not.equal(installed.boop);
			expect(pet(wall).boop).a('function');
		});

		it('keeps rails, shared posts and the four wall lanterns with the right Town group', async () => {
			visit(createMainMap(world));
			const wood = 'base:fence-barrels', stone = 'base:wall-north-west', field = 'base:fence-pumpkins';
			const opened = await send({ action: 'open' });
			const sites = visibleScenery(map, opened.layout!);
			const fence = sites.get(wood)!, wall = sites.get(stone)!;
			expect(fence.sprite).equal('wooden-fence-pole-1');
			const wrong = { ...fence, sprite: 'wooden-fence-beam-h-1' };
			expect(prepareLayout(world, map, { ...opened.layout!, scenery: [wrong] }, 1)).a('string');
			const geometry = (id: string, target = map) => partsOf(id, target)
				.map(e => [getEntityKeys()[e.type].replace(/-\d$/, ''), e.x, e.y, !!e.colliders]).sort();
			const panels = geometry(wood);
			expect(panels).length(51);
			expect(panels.every(p => p[3])).true;
			const original = geometry(stone);
			expect(original).length(29);
			expect(original.filter(p => p[0] === 'lantern-on-wall')).length(4);
			expect((await send({ action: 'change', object: { ...wall, x: map.width - 3 } })).error).contain('inside');
			const moved = { ...fence, x: fence.x + 2 };
			await send({ action: 'change', object: moved });
			const duplicated = await send({ action: 'duplicate', id: stone });
			const copy = duplicated.layout!.scenery!.find(e => e.id === duplicated.selected)!;
			await send({ action: 'change', object: { ...copy, collision: 'pass' } });
			await send({ action: 'remove', id: stone });
			expect(geometry(stone)).eql(original);
			expect(await send(publish)).eql({});
			expect(geometry(stone)).empty;
			expect(geometry(copy.id)).eql(original.map(([key, x, y]) => [key, Number(x) + 2, y, false]).sort());
			expect(geometry(wood)).eql(panels.map(([key, x, y, solid]) => [key, Number(x) + 2, y, solid]).sort());
			const fresh = createMainMap(world);
			// A different random post on the next boot has exactly the same footprint.
			const anchor = fresh.editorScenery!.get(wood)!.parts[0];
			anchor.type = anchor.type === woodenFencePole5.type ? woodenFencePole1.type : woodenFencePole5.type;
			restoreEditor(world, fresh);
			expect(fresh.editorIssue).undefined;
			expect(geometry(wood, fresh)).eql(geometry(wood));
			expect(geometry(stone, fresh)).empty;
			expect(geometry(copy.id, fresh)).eql(geometry(copy.id));
			admin.loading = player.loading = false;
			await send({ action: 'open' });
			expect((await send({ action: 'duplicate', id: field })).error).undefined;
			expect((await send({ action: 'duplicate', id: field })).error).contain('parts');
			expect(await send(rollback)).eql({});
			expect(geometry(stone)).eql(original);
			expect(geometry(wood)).eql(panels);
			expect(geometry(copy.id)).empty;
		});

		it('keeps every Town bench together, including the two mirrored pairs at the south path', async () => {
			visit(createMainMap(world));
			const id = 'base:bench-south-east';
			const west = 'base:bench-south-west';
			const groups = [...map.editorScenery!].filter(([key]) => key.startsWith('base:bench-'));
			expect(groups).length(27);
			expect(groups.filter(([, group]) => group.parts.length === 2)).length(9);
			const shape = (key: string, target = map) => partsOf(key, target)
				.map(e => [getEntityKeys()[e.type], e.x, Math.round(e.y * tileHeight), !!e.colliders]).sort();
			const original = shape(id), neighbour = shape(west);
			const blocked = (x: number) => isStaticCollision({ ...admin.pony, x, y: 152.5 }, map, true);
			expect(original).eql([['bench-back-h2', 137.15625, 3695, true], ['bench-seat-h', 136.625, 3630, false]]);
			expect(neighbour).eql([['bench-back-h', 128.84375, 3695, true], ['bench-seat-h', 129.3125, 3630, false]]);
			const opened = await send({ action: 'open' });
			const item = visibleScenery(map, opened.layout!).get(id)!;
			expect(opened.scene!.scenery.filter(e => e[4] === id)).length(2);
			expect((await send({ action: 'change', object: { ...item, y: 1 } })).error).contain('inside');
			const moved = { ...item, x: item.x - 2, label: 'Lookout' };
			expect((await send({ action: 'change', object: moved })).layout!.scenery).eql([moved]);
			const duplicate = await send({ action: 'duplicate', id });
			const copy = duplicate.layout!.scenery!.find(e => e.id === duplicate.selected)!;
			await send({ action: 'change', object: { ...copy, collision: 'pass' } });
			expect(shape(id)).eql(original);
			expect(await send(publish)).eql({});
			const shifted = original.map(([key, x, y, solid]) => [key, Number(x) - 2, y, solid]);
			expect(shape(id)).eql(shifted);
			expect(blocked(moved.x)).true;
			expect(blocked(copy.x)).false;
			expect(shape(copy.id)).eql(original.map(([key, x, y]) => [key, x, y, false]));
			expect(shape(west)).eql(neighbour);

			admin.loading = player.loading = false;
			await send({ action: 'open' });
			await send({ action: 'remove', id });
			expect(await send(publish)).eql({});
			expect(partsOf(id)).empty;
			expect(blocked(moved.x)).false;
			world.season = Season.Winter;
			const fresh = createMainMap(world);
			restoreEditor(world, fresh);
			expect(fresh.editorIssue).undefined;
			expect(partsOf(id, fresh)).empty;
			expect(shape(copy.id, fresh)).eql(shape(copy.id));
			expect(shape(west, fresh)).eql(neighbour);
			admin.loading = player.loading = false;
			await send({ action: 'open' });
			expect(await send(rollback)).eql({});
			expect(shape(id)).eql(shifted);
			expect(blocked(moved.x)).true;
		});

		it('registers loose stumps and all sapling variants without changing old terrace clearances', async () => {
			visit(createMainMap(world));
			const loose = [...map.editorScenery!].filter(([id]) => /^base:(stump|sapling)-/.test(id));
			expect(loose).length(89);
			const opened = await send({ action: 'open' });
			const sites = visibleScenery(map, opened.layout!);
			const pine = sites.get('base:sapling-west')!;
			const stump = sites.get('base:stump-north')!;
			expect(pine.sprite).equal('pine1');
			const raised = [110 + 14 * map.width];
			const over = { ...pine, x: 110.5, y: 14.5 };
			expect(checkElevation(world, map, { ...opened.layout!, raised, scenery: [over] }).error).empty;
			expect(checkElevation(world, map, { ...opened.layout!, raised, scenery: [{ ...over, collision: 'block' }] }).error).not.empty;
			await send({ action: 'remove', id: stump.id });
			await send({ action: 'change', object: over });
			expect(await send(publish)).eql({});
			expect(partsOf(stump.id)).empty;
			expect(partsOf(pine.id)[0]).include({ x: over.x, y: over.y });
		});

		it('moves a webbed tree, duplicates it independently and removes every owned part on publication', async () => {
			const id = 'base:grove';
			const parts = tree(5.5, 3.25, 0, true, true);
			const members = (target: ServerMap, key: string) => target.regions.flatMap(r => r.entities)
				.filter(e => e.editorSceneryId === key).sort((a, b) => a.type - b.type);
			const blocked = (target: ServerMap, x: number) => isStaticCollision({ ...admin.pony, x, y: 3.25 }, target, true);
			addEditorScenery(world, map, 'grove', parts);
			const opened = await send({ action: 'open' });
			const preview = opened.scene!.scenery.filter(e => e[4] === id);
			expect(preview).length(5);
			expect(preview[4][3]).to.have.keys('height', 'time');
			const original = visibleScenery(map, opened.layout!).get(id)!;
			const moved = { ...original, x: 9.5, label: 'Oak' };
			expect((await send({ action: 'change', object: moved })).layout!.scenery).eql([moved]);
			const duplicated = await send({ action: 'duplicate', id });
			const duplicate = duplicated.layout!.scenery![1];
			expect(duplicate.id).equal(duplicated.selected).and.not.equal(id);
			expect(duplicate.source).equal(id);
			expect(duplicate.x).equal(11.5);
			await send({ action: 'change', object: { ...duplicate, collision: 'pass', label: 'Shade' } });
			expect(members(map, id)).length(5);
			expect(members(map, duplicate.id)).empty;
			writeFileSync(file + '.tmp', 'busy');
			expect((await send(publish)).error).contain('storage');
			expect(parts.every(e => world.getEntityById(e.id) === e)).true;
			expect(findTrees(map)).length(1);
			unlinkSync(file + '.tmp');
			expect(await send(publish)).eql({});
			expect(JSON.parse(readFileSync(file, 'utf8')).version).equal(5);
			expect(parts.every(e => !world.getEntityById(e.id))).true;
			const active = members(map, id);
			expect(active.map(e => [e.type, e.x, e.y, e.name])).eql(parts.slice().sort((a, b) => a.type - b.type)
				.map(e => [e.type, e.x + 4, e.y, 'Oak']));
			expect(blocked(map, 5.5)).false;
			expect(blocked(map, 9.5)).true;
			expect(blocked(map, 11.5)).false;
			const independent = members(map, duplicate.id);
			expect(independent).length(5);
			expect(independent.every(e => e.name === 'Shade' && !e.colliders)).true;
			expect(findTrees(map)).length(2);

			admin.loading = player.loading = false;
			await send({ action: 'open' });
			await send({ action: 'remove', id });
			expect((await send({ action: 'undo' })).layout!.scenery![0]).eql(moved);
			await send({ action: 'redo' });
			expect(await send(publish)).eql({});
			expect(members(map, id)).empty;
			expect(blocked(map, 9.5)).false;
			expect(findTrees(map)).length(1);
			expect(independent.every(e => world.getEntityById(e.id) === e)).true;
			const fresh = createServerMap('main', MapType.None, 2, 1, TileType.Grass);
			addEditorScenery(world, fresh, 'grove', tree(5.5, 3.25, 0, true, true));
			restoreEditor(world, fresh);
			expect(fresh.editorIssue).undefined;
			expect(members(fresh, duplicate.id)).length(5);
			expect(members(fresh, id)).empty;
			admin.loading = player.loading = false;
			await send({ action: 'open' });
			expect(await send(rollback)).eql({});
			expect(members(map, id)).length(5);
			expect(blocked(map, 9.5)).true;
		});

		it('rejects forged changes and protects the full attachment footprint through resizing and restore', async () => {
			addEditorScenery(world, map, 'grove', tree(7.5, 3, 0, true, true));
			addEditorScenery(world, map, 'box', barrel(4, 3));
			const opened = await send({ action: 'open' });
			const id = 'base:grove';
			const item = visibleScenery(map, opened.layout!).get(id)!;
			for (const change of [{ source: 'base:box' }, { version: 2 }, { sprite: 'barrel' }, { trigger: {} }, { binding: coin },
				{ x: 0.5 }, { y: 7 }, { label: 'bad\nname' }, { collision: 'block' }] as const) {
				expect((await send({ action: 'change', object: { ...item, ...change } })).error).a('string');
				expect(admin.editorDraft!.token).equal(opened.token);
			}
			const moved = { ...item, x: 8.5 };
			await send({ action: 'change', object: moved });
			expect((await send({ action: 'previewResize', edge: 'east', regions: -1 })).impact!.blocked.join()).contain('grove');
			const shifted = await expand('north');
			expect(shifted.layout!.scenery![0]).eql({ ...moved, y: 11 });
			const restored = await send({ action: 'restore', id, confirm: true });
			expect(restored.layout!.scenery).undefined;
			expect(restored.scene!.scenery.find(e => e[4] === id)!.slice(1, 3)).eql([7.5, 11]);
			expect((await send({ action: 'undo' })).layout!.scenery).eql(shifted.layout!.scenery);
			const collision = { ...shifted.layout!, raised: [8 + 11 * 16] };
			expect(checkElevation(world, map, collision).error).contain('clear');
			expect(await send(publish)).eql({});
			const raw = readFileSync(file, 'utf8');
			for (const mismatch of [{ version: 4 }, { current: { ...collision, scenery: [{ ...moved, version: 9 }] } },
				{ previous: { ...opened.layout, scenery: [{ ...item, source: 'base:other' }] } }]) {
				const invalid = JSON.stringify({ ...JSON.parse(raw), ...mismatch });
				writeFileSync(file, invalid);
				const fresh = createServerMap('main', MapType.None, 2, 1, TileType.Grass);
				addEditorScenery(world, fresh, 'grove', tree(7.5, 3, 0, true, true));
				restoreEditor(world, fresh);
				expect(fresh.editorIssue).a('string');
				expect(fresh.editor).undefined;
				expect(readFileSync(file, 'utf8')).equal(invalid);
			}
		});

		it('restores a hidden site only inside the draft and keeps it reversible after cropping', async () => {
			addEditorScenery(world, map, 'east', barrel(10.5, 5.5));
			const restore = { action: 'restore', id: 'base:east', confirm: true } as const;
			const initial = await send({ action: 'open' });
			expect((await send(restore)).error).contain('removed');
			await send({ action: 'remove', id: restore.id });
			expect((await send({ ...restore, confirm: false })).error).a('string');
			expect((await send({ ...restore, id: 'base:other' })).error).contain('removed');
			await expand('east', -1);
			expect((await send(restore)).error).contain('Expand');
			await send({ action: 'undo' });
			const restored = await send(restore);
			expect(restored.layout).eql(initial.layout);
			expect(restored.dirty).false;
			expect(restored.selected).equal(restore.id);
			expect((await send({ action: 'undo' })).layout!.removedScenery).eql([restore.id]);
			expect((await send({ action: 'redo' })).dirty).false;
		});

		it('previews the mode defaults, preserves grants and restores the edited publication on rollback', async () => {
			addEditorScenery(world, map, 'east', barrel(10.5, 5.5));
			const original = (await send({ action: 'open' })).layout!;
			const [{ id }] = (await send({ action: 'people' })).people!;
			await send({ action: 'grant', id, rights: { edit: true, publish: false, bind: false } });
			await send({ action: 'remove', id: 'base:east' });
			await send(paint);
			await send({ action: 'place', x: 12, y: 3, sprite: 'barrel' });
			const changed = (await expand('west')).layout!;
			expect(await send(publish)).eql({});
			admin.loading = player.loading = false;
			const restore = { action: 'defaults', confirm: true } as const;
			await send({ action: 'open' }, player);
			expect((await send(restore, player)).layout).eql(original);
			expect((await send(publish, player)).error).contain('access');
			expect((await send({ action: 'open' })).scene).include({ baseWidth: 16, baseHeight: 8, width: 24 });
			expect((await send({ ...restore, confirm: false })).error).a('string');
			const saved = readFileSync(file, 'utf8');
			const reset = await send(restore);
			expect(reset.layout).eql(original);
			expect(reset.dirty).true;
			expect(reset.scene!.scenery.some(e => e[4] === 'base:east')).true;
			expect((await send({ action: 'undo' })).layout).eql(changed);
			expect((await send({ action: 'redo' })).layout).eql(original);
			expect((await send({ action: 'revert', confirm: true })).layout).eql(changed);
			await send({ action: 'undo' });
			expect(published(map)).eql(changed);
			expect(getTile(map, 9, 2)).equal(TileType.Wood);
			expect(readFileSync(file, 'utf8')).equal(saved);
			expect(await send(publish)).eql({});
			expect(getTile(map, 1, 2)).equal(TileType.Grass);
			expect(published(map)).eql(original);
			expect(map.editor!.previous).eql(changed);
			expect(map.editorGrants![0].id).equal(id);
			const fresh = createServerMap('main', MapType.None, 2, 1, TileType.Dirt);
			addEditorScenery(world, fresh, 'east', barrel(10.5, 5.5));
			restoreEditor(world, fresh);
			expect(fresh.editorIssue).undefined;
			expect(getTile(fresh, 1, 2)).equal(TileType.Dirt);
			expect(fresh.editor!.previous).eql(changed);
			expect(fresh.editorGrants).eql(map.editorGrants);
			admin.loading = player.loading = false;
			await send({ action: 'open' });
			expect(await send(rollback)).eql({});
			expect(published(map)).eql(changed);
			expect(getTile(map, 9, 2)).equal(TileType.Wood);
		});

		it('round-trips base scenery overrides by permanent identity and rolls them back', async () => {
			const eligible = barrel(9.5, 5.5);
			const other = barrel(9.5, 5.5);
			expect(() => addEditorScenery(world, map, 'protected', boxFruits(9.5, 5.5))).to.throw('Invalid removable scenery');
			addEditorScenery(world, map, 'test-barrel', eligible);
			world.addEntity(other, map);
			const remove = { action: 'remove', id: 'base:test-barrel' } as const;
			expect((await send(remove, player)).error).match(/access/);
			const initial = await send({ action: 'open' });
			expect(initial.scene!.scenery.filter(e => e[4]).map(e => e[4])).eql([remove.id]);
			expect((await send({ action: 'remove', id: 'base:unknown' })).error).match(/Select an object/);
			expect((await send(remove)).layout!.removedScenery).eql([remove.id]);
			expect((await send({ action: 'undo' })).layout!.removedScenery).undefined;
			expect((await send({ action: 'redo' })).layout!.removedScenery).eql([remove.id]);
			expect((await send({ action: 'playtest' })).layout!.removedScenery).eql([remove.id]);
			expect(world.getEntityById(eligible.id)).equal(eligible);
			await send({ action: 'close' });
			expect((await send({ action: 'open' })).layout!.removedScenery).undefined;
			await send(remove);
			expect(await send(publish)).eql({});
			expect(world.getEntityById(eligible.id)).undefined;
			expect(world.getEntityById(other.id)).equal(other);
			const raw = readFileSync(file, 'utf8');
			expect(JSON.parse(raw)).include({ version: 2, revision: 1 });

			const restored = createServerMap('main', MapType.None, 2, 1, TileType.Grass);
			const newBarrel = barrel(8.5, 4.5);
			addEditorScenery(world, restored, 'test-barrel', newBarrel);
			restoreEditor(world, restored);
			expect(published(restored).removedScenery).eql([remove.id]);
			expect(world.getEntityById(newBarrel.id)).undefined;
			expect(prepareLayout(world, restored, { ...published(restored), removedScenery: ['base:unknown'] }, 2)).match(/unavailable/);

			admin.loading = player.loading = false;
			await send({ action: 'open' });
			expect(await send({ action: 'rollback', confirm: true })).eql({});
			const restoredOriginal = map.regions.flatMap(r => r.entities).find(e => e.editorSceneryId === remove.id)!;
			expect(world.getEntityById(restoredOriginal.id)).equal(restoredOriginal);
			expect(restoredOriginal.colliders).eql(eligible.colliders);
			expect(published(map).removedScenery).undefined;
		});

		it('keeps a legacy private house save and its separate published layer on recreation', () => {
			const starter = createHouseMap(world, true);
			starter.instance = admin.accountId;
			const houseKey = editorKey(world, starter);
			const high = { ...published(starter), raised: [5 + 9 * starter.width] };
			const install = prepareLayout(world, starter, high, 1, published(starter));
			if (typeof install === 'string') throw new Error(install);
			expect(install(() => saveEditor(world, starter, houseKey, high))).undefined;
			const original = admin.account.savedMap = JSON.stringify({
				...defaultHouseSave!, entities: [{ type: 'barrel', x: 5.5, y: 10.5 }],
			});
			const restored = findOrCreateMapForClient(world, 'house', admin);
			expect(restored.editorIssue).undefined;
			expect(getTile(restored, 5, 9)).equal(TileType.ElevatedDirt);
			expect(restored.regions.flatMap(r => r.entities).some(e => e.type === barrel.type && e.x === 5.5 && e.y === 10.5)).true;
			expect(admin.account.savedMap).equal(original);
			expect(checkElevation(world, restored, high).error).contain('clear');
			expect(typeof prepareLayout(world, restored, restored.editor!.previous!, 2)).equal('function');
		});

		it('keeps a stroke private, then installs one connected layer with a walkable step and no internal seam', async () => {
			await send({ action: 'open' });
			const under = (await send({ ...paint, x: 8, y: 3 })).layout!;
			const left = (await send({ ...raise, x: 6, y: 1, w: 3, h: 3 })).layout!;
			const high = (await send({ ...raise, x: 9, y: 1, w: 4, h: 3 })).layout!;
			expect(high.raised!).length(21);
			expect((await send({ action: 'undo' })).layout).eql(left);
			expect((await send({ action: 'undo' })).layout).eql(under);
			await send({ action: 'redo' });
			expect((await send({ action: 'redo' })).layout).eql(high);
			expect((await send({ ...paint, x: 8, y: 3 })).error).contain('Lower');
			expect((await send({ action: 'place', sprite: 'barrel', x: 8.5, y: 5.5 })).error).contain('clear');
			expect((await send({ ...raise, x: 8, y: 1, tool: 'step' })).layout!.steps).eql([24]);
			expect(getTile(map, 8, 3)).equal(TileType.Grass);
			expect(map.regions.flatMap(r => r.entities).some(e => e.editorId)).false;
			expect(await send(publish)).eql({});
			const ground = (x: number, y: number) => isStaticCollision({ ...admin.pony, x, y }, map, true);
			expect(getMapHeightAt(map, 8.5, 2.5, 0)).equal(.5);
			for (let y = .5; y < 3; y += 1 / 24) expect(ground(8.5, y), 'step ' + y).false;
			for (let x = 7; x < 12; x += 1 / 32) expect(ground(x, 2.5), 'seam ' + x).false;
			expect(ground(10.5, 1.1)).true;
			expect(ground(6, 2.5)).true;
			expect(ground(13, 2.5)).true;
			expect(ground(8.5, 6.5)).true;
			const walls = (m: ServerMap) => m.regions.flatMap(r => r.entities).filter(e => e.editorId?.startsWith('cliff:'));
			const old = walls(map);
			expect(old).length(15);
			const record = JSON.parse(readFileSync(file, 'utf8'));
			expect(record.version).equal(4);
			const reload = createServerMap('main', MapType.None, 2, 1, TileType.Grass);
			world.season = Season.Winter;
			restoreEditor(world, reload);
			expect(reload.editorIssue).undefined;
			expect(walls(reload).map(e => e.editorId)).eql(old.map(e => e.editorId));
			expect(getMapHeightAt(reload, 8.5, 2.5, 0)).equal(.5);
			admin.loading = player.loading = false;
			const reopened = await send({ action: 'open' });
			expect(reopened.scene!.scenery).empty;
			await send({ ...raise, tool: 'lower', x: 6, y: 1, w: 7, h: 3 });
			expect(await send(publish)).eql({});
			expect(getTile(map, 8, 3)).equal(TileType.Wood);
			expect(getTile(map, 8, 2)).equal(TileType.Grass);
			expect(ground(8.5, 5)).false;
			expect(walls(map)).empty;
			for (const e of old) expect(world.getEntityById(e.id)).undefined;
			expect(JSON.parse(readFileSync(file, 'utf8')).version).equal(4);
			admin.loading = player.loading = false;
			await send({ action: 'open' });
			expect(await send(rollback)).eql({});
			expect(walls(map)).length(15);
		});

		it('reprojects elevations across a north and west shift and crops only the requested cells', async () => {
			await send({ action: 'open' });
			await send({ ...raise, x: 6, y: 2, w: 5, h: 2 });
			await send({ ...raise, x: 7, y: 2, tool: 'step' });
			await expand('north');
			const shifted = (await expand('west')).layout!;
			expect(shifted.raised![0]).equal(14 + 10 * 24);
			expect(shifted.steps).eql([15 + 10 * 24]);
			const crop = await send({ action: 'previewResize', edge: 'east', regions: -1 });
			expect(crop.impact!.removedPaint).equal(6);
			const small = (await send({ action: 'resize', edge: 'east', regions: -1, confirm: true })).layout!;
			expect(small.raised!).length(4);
			expect((await send({ action: 'undo' })).layout).eql(shifted);
			expect(await send(publish)).eql({});
			expect(getTile(map, 14, 10)).equal(TileType.ElevatedDirt);
			expect(map.regions.flatMap(r => r.entities).filter(e => e.editorId).every(e => e.x >= 14 && e.y >= 10)).true;
		});

		it('refuses occupied approaches and still checks moving players and new triggers at publication', async () => {
			const sign = triggerBoat(12, 4);
			world.addEntity(sign, map);
			world.addEntity(barrel(5.5, 5.5), map);
			map.spawns.set('landing', { x: 7.5, y: 5, w: 0, h: 0 });
			map.lockedTiles.add(24);
			await send({ action: 'open' });
			for (const x of [5, 7, 8, 12]) expect((await send({ ...raise, x, y: 1, h: 2 })).error, 'at ' + x).contain('clear');
			expect((await send({ ...raise, x: 2, y: 1, w: 3, h: 2 })).error).undefined;
			expect((await send(publish)).error).contain('player');
			expect(map.editor).undefined;
			expect((await send({ action: 'undo' })).layout!.raised).undefined;
			expect((await send({ ...raise, x: 9, y: 2, h: 1 })).error).undefined;
			world.addEntity(triggerBoat(9, 4), map);
			expect((await send(publish)).error).contain('clear');
			expect(map.editor).undefined;
		});

		it('keeps incompatible and malformed height masks out of the active and rollback layout', async () => {
			await send({ action: 'open' });
			for (const patch of [{ x: -1 }, { y: 8 }, { tool: 'height' }, { version: 0 }, { h: 0 }, { h: NaN }, { w: 144 }]) {
				expect((await send({ ...raise, ...patch } as EditorCommand)).error).to.be.a('string');
			}
			expect(admin.editorDraft!.cursor).equal(0);
			expect((await send(raise)).error).undefined;
			expect(await send(publish)).eql({});
			const valid = JSON.parse(readFileSync(file, 'utf8'));
			for (const patch of [{ version: 3 }, { version: 5 }, { current: { ...valid.current, steps: [4] } },
				{ previous: { ...valid.previous, raised: [129] } }, { current: { ...valid.current, raised: [42, 42] } }]) {
				const raw = JSON.stringify({ ...valid, ...patch });
				writeFileSync(file, raw);
				const fresh = createServerMap('main', MapType.None, 2, 1, TileType.Grass);
				restoreEditor(world, fresh);
				expect(fresh.editorIssue).to.be.a('string');
				expect(fresh.editor).undefined;
				expect(readFileSync(file, 'utf8')).equal(raw);
			}
		});

		it('publishes elevated dirt and registered cliff colliders without changing the house palette', async () => {
			map.woodenDecks = [{ x: 2, y: 3, w: 1, h: 1 }];
			await send({ action: 'open' });
			const x = 9.5, y = 5;
			const key = getEntityKeys()[cliffS2.type];
			expect(placeableEntities.some(entry => entry.type === cliffS2.type)).false;
			expect((await send({ action: 'paint', tile: TileType.ElevatedDirt, x: 9, y: 4, w: 1, h: 1 })).error).undefined;
			expect((await send({ action: 'place', sprite: key, x, y })).error).undefined;
			await send({ action: 'previewResize', edge: 'west', regions: 1 });
			expect((await send({ action: 'resize', edge: 'west', regions: 1 })).error).undefined;
			expect(await send(publish)).eql({});
			expect(getTile(map, 17, 4)).equal(TileType.ElevatedDirt);
			expect(getMapInfo(map).woodenDecks).eql([{ x: 10, y: 3, w: 1, h: 1 }]);
			const face = map.regions.flatMap(region => region.entities).find(entity => entity.type === cliffS2.type);
			expect(face).include({ x: x + 8, y });
			expect(face!.colliders).deep.equal(cliffS2(x, y).colliders);
		});

		it('rolls back staged registrations before a write failure or a failed second registration', async () => {
			await send({ action: 'open' });
			await send(paint);
			expect(await send(publish)).eql({});
			admin.loading = player.loading = false;
			const regions = map.regions;
			const raw = readFileSync(file, 'utf8');
			await send({ action: 'open' });
			for (const x of [4.5, 7.5]) await send({ action: 'place', sprite: 'barrel', x, y: 5.5 });
			const register = sandbox.stub(world, 'registerEntity').callThrough();
			const log = sandbox.stub(logger, 'error');
			register.onSecondCall().throws(new Error('failed registration'));
			expect((await send(publish)).error).contain('objects');
			expect(world.getEntityById(register.firstCall.args[0].id)).undefined;
			expect(register.callCount).equal(2);
			expect(log.calledOnceWith('Failed to stage map objects')).true;
			writeFileSync(file + '.tmp', 'another writer');
			expect((await send(publish)).error).contain('storage');
			expect(readFileSync(file + '.tmp', 'utf8')).equal('another writer');
			for (const call of register.getCalls()) expect(world.getEntityById(call.args[0].id)).undefined;
			expect(map.regions).equal(regions);
			expect(map.editor!.revision).equal(1);
			expect(admin.editorDraft).not.undefined;
			expect(readFileSync(file, 'utf8')).equal(raw);
			unlinkSync(file + '.tmp');
			expect(await send(publish)).eql({});
			expect(map.editor!.revision).equal(2);
		});

		it('keeps both revisions and blocks stale writes when activation stops after a durable replacement', async () => {
			await send({ action: 'open' });
			await send({ action: 'place', sprite: 'barrel', x: 4.5, y: 5.5 });
			expect(await send(publish)).eql({});
			admin.loading = player.loading = false;
			const first = readFileSync(file, 'utf8');
			const other = createServerMap('main', MapType.None, 2, 1, TileType.Grass);
			restoreEditor(world, other);
			await send({ action: 'open' });
			await send(paint);
			const staged = sandbox.spy(world, 'registerEntity');
			const remove = sandbox.stub(world, 'removeEntity').callThrough();
			const log = sandbox.stub(logger, 'error');
			remove.onFirstCall().throws(new Error('activation stopped'));
			expect((await send(publish)).error).contain('saved but not fully installed');
			expect(admin.editorDraft).undefined;
			expect(map.editorIssue).contain('Restart');
			expect(log.calledOnceWith('Failed to finish map publication')).true;
			expect(world.getEntityById(staged.firstCall.args[0].id)).undefined;
			remove.restore();
			const saved = readFileSync(file, 'utf8');
			expect(JSON.parse(saved).previous).eql(JSON.parse(first).current);
			expect(saveEditor(world, map, key, published(map))).equal(map.editorIssue);
			expect(saveEditor(world, other, key, published(other))).contain('changed on disk');
			expect(readFileSync(file, 'utf8')).equal(saved);
			const fresh = createServerMap('main', MapType.None, 2, 1, TileType.Grass);
			restoreEditor(world, fresh);
			expect(fresh.editor!.revision).equal(2);
			expect(getTile(fresh, 1, 2)).equal(TileType.Wood);
			expect(fresh.editor!.previous).eql(JSON.parse(first).current);
			expect(readFileSync(file, 'utf8')).equal(saved);
		});

		it('keeps base actions and the mode channel available if an invalid file never started activation', () => {
			const use = sandbox.stub().returns({ message: 'Welcome' });
			createInteractions(world, map)('sign', 2, 5, 'Directions', use);
			const sign = map.regions[0].entities.find(e => e.name === 'Directions')!;
			const room = request('town:room', 1, record({}), integer(8));
			createChannel(world, map, contract('town', room)).on(room, () => 1);
			writeFileSync(file, 'broken');
			restoreEditor(world, map);
			expect(map.editorIssue).contain('Publishing disabled');
			interactWith(player, sign);
			expect(use.calledOnce).true;
			const messages = sandbox.spy(player, 'modeMessage');
			syncChannel(world, player);
			const ticket = messages.firstCall.args[0];
			expect(receiveMode(world, player, frame([ticket, 1, room.id, 1, {}]), 'request')).eql({ data: '1' });
			expect(readFileSync(file, 'utf8')).equal('broken');
		});

		for (const saved of [false, true]) {
			it('runs pending Logic only if publication stopped before the write, saved = ' + saved, async () => {
				const variables = [{ name: 'score', type: 'int', scope: 'map', initial: 0, persist: true }] as const;
				const logic: ObjectLogic = { graph: {
					schema: 2, variables: [...variables], nodes: [
						{ id: 'init', op: 'event.init', version: 1 },
						{ id: 'wait', op: 'flow.delay', version: 1, values: { seconds: 1 } },
						{ id: 'set', op: 'var.set', version: 1, name: 'score', values: { value: 5 } },
					], execution: [['init.next', 'wait.in'], ['wait.next', 'set.in']], values: [],
				} };
				await send({ action: 'open' });
				for (const x of [6, 8]) {
					const placed = await send({ action: 'place', sprite, x, y: 3 });
					const item = placed.layout!.objects.find(o => o.id === placed.selected)!;
					expect((await send({ action: 'change', object: { ...item, logic } })).error).undefined;
				}
				expect(await send(publish)).eql({});
				admin.loading = player.loading = false;
				const runtime = mapLogic(world, map);
				const place = { id: 'counter', sprite, x: 4, y: 3 };
				let stale!: LogicContext;
				const timer = sandbox.stub();
				const ref = runtime.add(place, {
					variables: [...variables], init: ctx => {
						stale = ctx;
						ctx.set('score', 2);
						ctx.startTimer('test', 1);
					}, timer: { test: timer },
				});
				runtime.start([ref]);
				if (saved) {
					await send({ action: 'open' });
					expect((await send({ action: 'defaults', confirm: true })).error).undefined;
					sandbox.stub(logger, 'error');
					sandbox.stub(world, 'removeEntity').callThrough().onFirstCall().throws(new Error('interrupted'));
					expect((await send(publish)).error).contain('saved but not fully installed');
				} else {
					const install = prepareLayout(world, map, defaults(map), 2, published(map));
					if (typeof install === 'string') throw new Error(install);
					expect(install(() => 'write failed')).equal('write failed');
				}
				runtime.update(0, world.now / 1000 + 1.5);
				const fresh = createServerMap('main', MapType.None, 2, 1, TileType.Grass);
				const reader = mapLogic(world, fresh);
				const observed: unknown[] = [];
				reader.start([reader.add(place, { variables: [...variables], init: ctx => observed.push(ctx.get('score')) })]);
				expect(observed).eql([saved ? 2 : 5]);
				expect(timer.called).equal(!saved);
				if (saved) {
					stale.set('score', 7);
					expect(stale.get('score')).null;
					expect(stale.setPosition(ref, [6, 5])).false;
					expect(stale.spawn(sprite, [5, 6])).null;
					expect(runtime.entity(ref)).undefined;
					expect(() => runtime.add({ ...place, id: 'later' })).to.throw('interrupted');
					runtime.start([ref]);
					runtime.update(0, world.now / 1000 + 3);
					expect(timer.called).false;
				}
			});
		}

		it('revokes deferred deliveries and tickets when the durable layout fails to activate', async () => {
			let finish!: () => void;
			const commit = sandbox.stub().returns({ message: 'Delivered' });
			createInteractions(world, map)('sign', 2, 5, 'Delivery', () => accept => {
				finish = () => accept(commit);
			});
			const sign = map.regions[0].entities.find(e => e.name === 'Delivery')!;
			await send({ action: 'open' });
			await send({ action: 'place', sprite: 'barrel', x: 7.5, y: 5.5 });
			expect(await send(publish)).eql({});
			admin.loading = player.loading = false;
			const room = request('town:room', 1, record({}), integer(8));
			createChannel(world, map, contract('town', room)).on(room, () => 1);
			const messages = sandbox.spy(player, 'modeMessage');
			syncChannel(world, player);
			syncChannel(world, admin);
			const ticket = messages.firstCall.args[0];
			const read = (seq: number) => receiveMode(world, player, frame([ticket, seq, room.id, 1, {}]), 'request');
			expect(read(1)).eql({ data: '1' });
			interactWith(player, sign);
			expect(finish).to.be.a('function');
			await send({ action: 'open' });
			await send(paint);
			const log = sandbox.stub(logger, 'error');
			sandbox.stub(admin, 'modeMessage').throws(new Error('cannot close first ticket'));
			sandbox.stub(world, 'removeEntity').callThrough().onFirstCall().throws(new Error('activation stopped'));
			expect((await send(publish)).error).contain('saved but not fully installed');
			finish();
			expect(commit.called).false;
			const stale = finish;
			interactWith(player, sign);
			expect(finish).equal(stale);
			expect(read(2)).eql({ error: 'refused' });
			expect(messages.lastCall.args.slice(2)).eql(['', '']);
			expect(log.calledWith('Failed to finish map publication')).true;
			syncChannel(world, player);
			expect(messages.callCount).equal(2);
			expect(world.clients).eql([player]);
			expect(admin.offline).true;
		});

		for (const phase of ['mapState', 'update'] as const) {
			it('finishes publication for the second client after a broken ' + phase + ' callback', async () => {
				await send({ action: 'open' });
				await send(paint);
				const log = sandbox.stub(logger, 'error');
				const drop = sandbox.stub(admin, 'disconnect');
				if (phase === 'update') drop.throws(new Error('already closed'));
				const updates = sandbox.spy(player, 'update');
				sandbox.stub(admin, phase).throws(new Error('recipient gone'));
				expect(await send(publish)).eql({});
				expect(drop.calledOnce).true;
				expect(log.firstCall.args[0]).equal('Failed to send published map');
				expect(log.callCount).equal(phase === 'update' ? 2 : 1);
				expect(admin.regions).empty;
				expect(admin.editorDraft).undefined;
				expect(updates.calledOnce).true;
				expect(player.regions).not.empty;
				expect(player.regions.every(r => map.regions.includes(r))).true;
				const fresh = createServerMap('main', MapType.None, 2, 1, TileType.Grass);
				restoreEditor(world, fresh);
				expect(fresh.editor!.revision).equal(1);
				expect(getTile(fresh, 1, 2)).equal(TileType.Wood);
				expect(fresh.editor!.previous!.tiles).empty;
				player.loading = false;
				saySystem(player, 'next');
				world.update(100, 100);
				expect(updates.calledTwice).true;
				expect(world.clients).eql([player]);
				expect(world.clientsByAccount.has(admin.accountId)).false;
				expect(world.getEntityById(admin.pony.id)).undefined;
				expect(admin.saysQueue).empty;
				expect(admin.subscribes).empty;
				expect(admin.offline).true;
				world.leaveClient(admin);
				player.account.roles = ['admin'];
				await send({ action: 'open' }, player);
				expect(await send(rollback, player)).eql({});
				expect(map.editor!.revision).equal(2);
				expect(getTile(map, 1, 2)).equal(TileType.Grass);
				expect(updates.calledThrice).true;
			});
		}

		it('round-trips a named object, grants and the last good revision without touching a neighbor', async () => {
			await send({ action: 'open' });
			const [{ id }] = (await send({ action: 'people' })).people!;
			const rights = { edit: true, bind: false, publish: true };
			await send({ action: 'grant', id, rights });
			await expand('west');
			const placed = await send({ action: 'place', sprite, x: 1.5, y: 3.5 });
			const object = { ...placed.layout!.objects[0], label: 'Named place', collision: 'pass' as const, range: 2 };
			await send({ action: 'change', object });
			await send(paint);
			expect(await send(publish)).eql({});
			const fresh = createServerMap('main', MapType.None, 2, 1, TileType.Grass);
			restoreEditor(world, fresh);
			expect(fresh.editorIssue).undefined;
			expect(fresh.editor!.layout.objects).eql([object]);
			expect(fresh.editor!.previous).include({ width: 16, height: 8, offsetX: 0 });
			expect(fresh.regions[0].entities[0]).include({ name: object.label, editorId: object.id, interactRange: object.range });
			expect(getTile(fresh, 1, 2)).equal(TileType.Wood);
			expect(editorAccess(world, fresh, player)).include({ revision: 1, ...rights });
			const other = createServerMap('main', MapType.None, 2, 1, TileType.Grass);
			other.instance = 'other';
			restoreEditor(world, other);
			expect(other.width).equal(16);
			expect(editorAccess(world, other, player)).null;
		});

		it('duplicates Logic without cloning its lookup key or saved object values', async () => {
			const logic: ObjectLogic = { key: 'vault', area: { w: 2, h: 3 }, graph: {
				schema: 2, types: 1, variables: [{ name: 'stock', type: 'int', scope: 'object', initial: 1, persist: true }],
				nodes: [{ id: 'use', op: 'event.use', version: 1 }, { id: 'find', op: 'object.find', version: 1, values: { key: 'vault' } },
					{ id: 'take', op: 'var.take', version: 1, name: 'stock', values: { amount: 1 } },
					{ id: 'say', op: 'player.say', version: 1, values: { text: 'Taken' } }],
				execution: [['use.next', 'take.in'], ['take.taken', 'say.in']], values: [['use.actor', 'say.player']],
			} };
			await send({ action: 'open' });
			const placed = await send({ action: 'place', sprite: 'barrel', x: 4.5, y: 5.5 });
			const original = { ...placed.layout!.objects[0], logic };
			expect((await send({ action: 'change', object: original })).error).undefined;
			expect(await send(publish)).eql({});
			function take(id: string) {
				admin.loading = player.loading = false;
				world.now += 1000;
				interactWith(player, map.regions.flatMap(r => r.entities).find(e => e.editorId === id)!);
				return player.saysQueue.splice(0).filter(s => s[1] === 'Taken').length;
			}
			expect(take(original.id)).equal(1);
			mapLogic(world, map).flush();
			await send({ action: 'open' });
			const result = await send({ action: 'duplicate', id: original.id });
			expect(result.error).undefined;
			const copy = result.layout!.objects[1];
			expect(copy.logic).eql({ graph: logic.graph, area: logic.area });
			expect(original.logic.key).equal('vault');
			expect(await send(publish)).eql({});
			visit(createServerMap('main', MapType.None, 2, 1, TileType.Grass));
			restoreEditor(world, map);
			expect(map.editorIssue).undefined;
			expect(map.editor!.layout.objects).eql([original, copy]);
			expect(take(original.id)).equal(0);
			expect(take(copy.id)).equal(1);
			expect(take(copy.id)).equal(0);
			await send({ action: 'open' });
			expect(await send({ action: 'rollback', confirm: true })).eql({});
			expect(map.editor!.layout.objects).eql([original]);
			expect(take(original.id)).equal(0);
		});

		it('restores graph data with fresh claims and preserves the file on a version mismatch', async () => {
			const operations = [readSign, createCoinAction()];
			Object.assign(world, { mode: { ...town, operations } });
			await send({ action: 'open' });
			const placed = await send({ action: 'place', sprite: 'barrel', x: 4.5, y: 5.5 });
			const binding: GraphBinding = { event: coin.event, args: coin.args, graph: useGraph('coin', operations[1]) };
			const object = { ...placed.layout!.objects[0], binding };
			const inherited = Object.assign(Object.create({ operation: coin.operation }), binding);
			expect((await send({ action: 'change', object: { ...object, binding: inherited } })).error).contain('Use');
			expect((await send({ action: 'change', object })).error).undefined;
			expect(await send(publish)).eql({});
			const raw = readFileSync(file, 'utf8');
			const fresh = createServerMap('main', MapType.None, 2, 1, TileType.Grass);
			restoreEditor(world, fresh);
			expect(fresh.editor!.layout.objects).eql([object]);
			expect(fresh.editor!.claimed.size).equal(0);
			operations[1].version = 2;
			const incompatible = createServerMap('main', MapType.None, 2, 1, TileType.Grass);
			restoreEditor(world, incompatible);
			expect(incompatible.editorIssue).contain('version');
			expect(incompatible.editor).undefined;
			expect(readFileSync(file, 'utf8')).equal(raw);
			operations[1].version = 1;
			admin.loading = player.loading = false;
			await send({ action: 'open' });
			await send({ action: 'change', object: { ...object, binding: undefined } });
			expect(await send(publish)).eql({});
			const before = readFileSync(file, 'utf8');
			operations[1].version = 2;
			const decorative = createServerMap('main', MapType.None, 2, 1, TileType.Grass);
			restoreEditor(world, decorative);
			expect(decorative.editorIssue).undefined;
			expect(saveEditor(world, decorative, key, defaults(decorative))).contain('version');
			expect(readFileSync(file, 'utf8')).equal(before);
		});

		it('resolves the saved copy against the installed operations without losing an unavailable revision', async () => {
			const operations = [readSign, createCoinAction()];
			Object.assign(world, { mode: { ...town, operations } });
			await send({ action: 'open' });
			const placed = await send({ action: 'place', sprite: 'barrel', x: 4.5, y: 5.5 });
			const object = { ...placed.layout!.objects[0], binding: coin };
			await send({ action: 'change', object });
			expect(await send(publish)).eql({});
			const raw = readFileSync(file, 'utf8');
			expect(JSON.parse(raw).current.objects).eql([object]);
			function restore() {
				const fresh = createServerMap('main', MapType.None, 2, 1, TileType.Grass);
				restoreEditor(world, fresh);
				return fresh;
			}
			operations.pop();
			for (const problem of ['unavailable', 'amount']) {
				const fresh = restore();
				expect(fresh.editorIssue).contain(object.id.slice(0, 6)).and.contain(problem);
				expect(fresh.editor).undefined;
				expect(saveEditor(world, fresh, key)).equal(fresh.editorIssue);
				expect(readFileSync(file, 'utf8')).equal(raw);
				const action = createCoinAction();
				if (action.type === 'integer') action.min = action.max = 2;
				operations[1] = action;
			}
			operations[1] = createCoinAction();
			const fresh = restore();
			expect(fresh.editorIssue).undefined;
			expect(fresh.editor!.layout.objects).eql([object]);
			const copy = fresh.regions[0].entities[0];
			expect(copy.editorId).equal(object.id);
			world.maps.push(fresh);
			player.loading = false;
			player.map = fresh;
			interactWith(player, copy);
			expect(player.saysQueue.filter(([, line]) => line.startsWith('Coin +'))).length(1);

			admin.loading = false;
			await send({ action: 'open' });
			await send({ action: 'change', object: { ...object, binding: undefined } });
			expect(await send(publish)).eql({});
			operations.pop();
			const decorative = restore();
			expect(decorative.editorIssue).undefined;
			expect(decorative.regions[0].entities[0].interact).undefined;
			expect(prepareLayout(world, decorative, decorative.editor!.previous!, 3)).contain('unavailable');
			const before = readFileSync(file, 'utf8');
			admin.loading = false;
			world.maps.push(decorative);
			admin.map = decorative;
			await send({ action: 'open' });
			const reset = await send({ action: 'defaults', confirm: true });
			expect(reset.dirty).true;
			expect((await send(publish)).error).contain('unavailable');
			expect(readFileSync(file, 'utf8')).equal(before);
			expect(admin.editorDraft!.token).equal(reset.token);
			expect(decorative.editor!.previous!.objects).eql([object]);
			expect(decorative.editor!.layout.objects[0].binding).undefined;
			operations[1] = createCoinAction();
			expect(await send(publish)).eql({});
		});

		for (const collision of ['key', 'ID', 'address']) {
			it('preserves an incompatible rollback across a mode ' + collision + ' conflict and grant update', async () => {
				await send({ action: 'open' });
				const item = (await send({ action: 'place', sprite, x: 3, y: 4 })).layout!.objects[0];
				const logic: ObjectLogic = { key: 'door', graph: {
					schema: 2, variables: [{ name: 'door', type: 'list:int', scope: 'object', initial: [], persist: true }],
					nodes: [], execution: [], values: [],
				} };
				expect((await send({ action: 'change', object: { ...item, logic } })).error).undefined;
				expect(await send(publish)).eql({});
				admin.loading = player.loading = false;
				await send({ action: 'open' });
				expect((await send({ action: 'change', object: item })).error).undefined;
				expect(await send(publish)).eql({});

				visit(createServerMap('main', MapType.None, 2, 1, TileType.Grass));
				const runtime = mapLogic(world, map);
				const owned = runtime.add({
					id: collision === 'ID' ? item.id : item.id + ':door', key: collision === 'key' ? 'door' : undefined,
					sprite, x: 6, y: 6,
				}, collision === 'address' ? { variables: [{ name: 'list', type: 'int', scope: 'object', initial: 1, persist: true }] } : {});
				restoreEditor(world, map);
				expect(map.editorIssue).undefined;
				expect(map.editor!.layout.objects).eql([item]);
				await send({ action: 'open' });
				expect((await send({ action: 'rollback', confirm: true })).error).contain(collision);
				const [{ id }] = (await send({ action: 'people' })).people!;
				expect((await send({ action: 'grant', id, rights: { edit: true, bind: false, publish: false } })).error).undefined;
				const before = readFileSync(file, 'utf8');
				expect(JSON.parse(before).grants[0].id).equal(id);
				expect(JSON.parse(before).previous.objects[0].logic).eql(logic);
				const draft = await send(paint);
				expect((await send(publish)).error).contain(collision);
				expect(readFileSync(file, 'utf8')).equal(before);
				expect(admin.editorDraft!.token).equal(draft.token);
				expect(map.editor!.revision).equal(2);
				runtime.remove(owned);
				expect((await send(publish)).error).contain(collision);
				expect(readFileSync(file, 'utf8')).equal(before);
				// Only a new mode template without the conflicting placement releases the old ID and key.
				visit(createServerMap('main', MapType.None, 2, 1, TileType.Grass));
				restoreEditor(world, map);
				await send({ action: 'open' });
				await send(paint);
				expect(await send(publish)).eql({});
				expect(map.editor!.revision).equal(3);
			});
		}

		it('keeps the file, live region objects and draft intact on lock, conflicting write or malformed load', async () => {
			await send({ action: 'open' });
			await send(paint);
			writeFileSync(file + '.tmp', 'another writer');
			const regions = map.regions;
			expect((await send(publish)).error).contain('storage');
			expect(readFileSync(file + '.tmp', 'utf8')).equal('another writer');
			unlinkSync(file + '.tmp');
			writeFileSync(file, 'broken');
			expect((await send(publish)).error).contain('changed on disk');
			expect(readFileSync(file, 'utf8')).equal('broken');
			expect(map.regions).equal(regions);
			expect(map.editor).undefined;
			unlinkSync(file);
			expect(await send(publish)).eql({});
			const valid = JSON.parse(readFileSync(file, 'utf8'));
			for (const patch of [
				{ version: 4 }, { key: 'other' }, { baseWidth: 24 }, { revision: -1 }, { grants: [{ edit: true, id: 'bad' }] },
				{ current: { ...valid.current, removedScenery: ['base:unknown'] } },
				{ version: 2, current: { ...valid.current, removedScenery: ['base:unknown'] } },
				{ current: { ...valid.current, width: 1e9 } }, { current: { ...valid.current, tiles: [[0, 0, 9], [0, 0, 9]] } },
				{ current: { ...valid.current, objects: [{ sprite: 'missing' }] } }, { previous: { ...valid.previous, offsetY: 7 } },
			]) {
				const invalid = JSON.stringify({ ...valid, ...patch });
				writeFileSync(file, invalid);
				const fresh = createServerMap('main', MapType.None, 2, 1, TileType.Grass);
				restoreEditor(world, fresh);
				expect(fresh.editorIssue).to.be.a('string');
				expect(fresh.editor).undefined;
				expect(fresh.editorGrants).undefined;
				expect(getTile(fresh, 1, 2)).equal(TileType.Grass);
				expect(saveEditor(world, fresh, key)).equal(fresh.editorIssue);
				expect(readFileSync(file, 'utf8')).equal(invalid);
			}
		});
	});

	it('validates untrusted command fields and bounds the draft history', async () => {
		await send({ action: 'open' });
		for (const command of [{ ...paint, x: -.1 }, { ...paint, h: 9 }, { ...paint, tile: 999 },
			{ action: 'place', sprite: 'pony', x: 1, y: 1 }, { action: 'place', sprite, x: NaN, y: 0 },
			{ action: 'place', sprite, x: 16, y: 0 }, { action: 'eval' }]) {
			expect((await send(command as EditorCommand)).error).to.be.a('string');
		}
		const result = await send({ action: 'place', sprite, x: 1, y: 1 });
		const item = result.layout!.objects[0];
		for (const bad of [{ range: Infinity }, { range: 0 }, { collision: 'other' }, { label: 'a'.repeat(49) },
			{ id: 'another' }, { code: 'unregistered' }]) {
			expect((await send({ action: 'change', object: { ...item, ...bad } } as EditorCommand)).error).to.be.a('string');
		}
		for (let i = 0; i < EDITOR_HISTORY_LIMIT + 2; i++) await send(paint);
		expect(admin.editorDraft!.history).length(EDITOR_HISTORY_LIMIT + 1);
	});
});
