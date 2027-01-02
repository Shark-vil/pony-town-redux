import '../lib';
import { town } from '../../server/maps/town';
import { expect } from 'chai';
import { stub, assert, spy } from 'sinon';
import { flatMap } from 'lodash';
import { Action, BuildSound, ChatType, TileType, MapFlags, EntityState, Season } from '../../common/interfaces';
import { encodeRegionSimple } from '../updatePackets';
import { floorId, floorMaterials, plainWood, wallMaterials } from '../../common/buildMaterials';
import { WallController } from '../../server/controllers/wallController';
import { decodeUpdate } from '../../common/encoders/updateDecoder';
import { getTile } from '../../common/worldMap';
import { getRegionGlobal } from '../../common/region';
import { hammer, broom, shovel, saw, placeableEntities, fencePieces, stoneWallBeamH1, stoneWallBeamV1, house, barrel, pony } from '../../common/entities';
import { isStaticCollision, updatePosition } from '../../common/collision';
import { compareEntities } from '../../common/entityUtils';
import { REGION_SIZE, tileWidth, tileHeight } from '../../common/constants';
import { createIslandMap } from '../../server/maps/islandMap';
import { createHouseMap } from '../../server/maps/houseMap';
import { generateTileIndicesAndColliders } from '../../server/mapUtils';
import { createServerMap, getMapInfo, saveMap, loadMap, parseSavedMap } from '../../server/serverMap';
import { commitRegionUpdates } from '../../server/regionUtils';
import { prepareLayout, published, resize } from '../../server/editorLayout';
import { createCommands } from '../../server/commands';
import { Account } from '../../server/db';
import { ServerActions } from '../../server/serverActions';
import { IClient } from '../../server/serverInterfaces';
import { findOrCreateMapForClient, World } from '../../server/world';
import { mockClient } from '../mocks';

describe('Player building', () => {
	let world: World;
	let client: IClient;
	let serverActions: ServerActions;
	let partyChanged: (client: IClient) => void;
	const objects = () => flatMap(client.map.regions, r => r.entities)
		.filter(e => (e.state & EntityState.Editable) && !e.islandSceneryKey);

	function actionsFor(builder: IClient) {
		const unused = {} as any;
		return new ServerActions(builder, world, unused, unused, unused, () => ({}), unused, unused,
			unused, unused, unused, unused, unused, unused, unused);
	}

	beforeEach(() => {
		client = mockClient();
		const unused = {} as any;
		world = new World({ flags: {} } as any, town, { partyChanged: { subscribe(fn: typeof partyChanged) { partyChanged = fn; } } } as any,
			unused, unused, unused, () => ({}), unused, unused);
		world.maps.push(createServerMap('', 0, 1, 1));
		serverActions = actionsFor(client);
	});

	it('only accepts builder equipment commands on the fast tool channel', () => {
		const map = client.map = createIslandMap(world, true);
		map.instance = client.accountId;
		for (const action of [Action.SwitchToSaw, Action.SwitchToTileTool, Action.SwitchToSaw, Action.SwitchToTileTool])
			serverActions.equipBuildTool(action);
		expect(client.pony.options!.hold).equal(shovel.type);
		serverActions.equipBuildTool(Action.SwitchTool);
		expect(client.pony.options!.hold).equal(shovel.type);
		client.isSwitchingMap = true;
		serverActions.equipBuildTool(Action.SwitchToSaw);
		expect(client.pony.options!.hold).equal(shovel.type);
	});

	it('rejects tools and edits on both public test maps for players and preview owners', () => {
		const snapshot = () => saveMap(client.map, { saveTiles: true, saveEntities: true, saveWalls: true });
		for (const map of [createHouseMap(world, false), createIslandMap(world, false)]) {
			map.id = 'public-' + map.id;
			client.map = map;
			expect(map.flags & (MapFlags.EditableEntities | MapFlags.EditableTiles | MapFlags.EditableWalls)).equal(0);
			const furniture = flatMap(map.regions, r => r.entities).find(e => e.type === placeableEntities[0].type);
			if (map.id === 'public-house') expect(furniture).to.exist;
			const before = snapshot();
			const owner = mockClient({ map, playerView: true });
			owner.account.roles = ['owner'];
			for (const actor of [client, owner]) {
				const edit = spy();
				map.buildHistory = { owner: actor.accountId, cursor: 1, edits: [edit] };
				const actions = actionsFor(actor);
				const options = actor.pony.options!;
				delete options.hold;
				for (const tool of [Action.SwitchToPlaceTool, Action.SwitchToTileTool, Action.SwitchToSaw,
					Action.SwitchToBroom, Action.SwitchTool]) {
					actions.action(tool);
					expect(options.hold).undefined;
				}
				const item = { type: placeableEntities[0].type, x: 5, y: 8 };
				options.hold = hammer.type;
				actions.actionParam(Action.PlaceEntity, item);
				if (furniture) {
					actions.actionParam(Action.PlaceEntity, { ...item, moveId: furniture.id });
					actions.actionParam(Action.PlaceEntity, { type: placeableEntities[1].type,
						x: furniture.x, y: furniture.y, moveId: furniture.id });
					options.hold = broom.type;
					actions.actionParam(Action.RemoveEntity, furniture.id);
				}
				options.hold = shovel.type;
				actions.actionParam(Action.PaintFloor, { x: 5, y: 8, w: 2, h: 2, type: TileType.Water });
				const x = map.id === 'public-house' ? 5 : 33;
				const y = map.id === 'public-house' ? 8 : 22;
				actor.pony.x = x;
				actor.pony.y = y;
				actions.changeTile(x, y, TileType.Dirt);
				options.hold = saw.type;
				actions.changeTile(x, y, TileType.WallH);
				actions.action(Action.UndoBuild);
				actions.action(Action.RedoBuild);
				assert.notCalled(edit);
				expect(snapshot()).deep.equal(before);
			}
		}
	});

	it('shares whole-map usage once per client and refreshes it after history and load', () => {
		const map = client.map = createIslandMap(world, true);
		map.instance = client.accountId;
		const first = spy();
		const second = spy();
		const guest = mockClient({ map, mapUpdate: second });
		client.mapUpdate = first;
		map.regions[0].clients.push(client, guest);
		map.regions[1].clients.push(client);
		const empty = saveMap(map, { saveTiles: true, saveEntities: true, saveOnlyEditableEntities: true, saveWalls: true });
		const startingObjects = map.state.building!.objects;
		expect(startingObjects).greaterThan(0);
		expect(map.state.building).include({ objectLimit: 600, walls: 0, wallLimit: 500 });
		const item = { type: placeableEntities[0].type, x: 33, y: 22 };
		client.pony.options!.hold = hammer.type;
		serverActions.actionParam(Action.PlaceEntity, item);
		assert.calledOnce(first);
		assert.calledOnce(second);
		expect(map.state.building!.objects).equal(startingObjects + 1);
		serverActions.actionParam(Action.PlaceEntity, { ...item, moveId: objects()[0].id, x: 34 });
		assert.calledOnce(second);
		client.pony.options!.hold = saw.type;
		serverActions.changeTile(33, 22, TileType.WallH);
		expect(map.state.building!.walls).equal(1);
		serverActions.action(Action.UndoBuild);
		expect(map.state.building!.walls).equal(0);
		serverActions.action(Action.RedoBuild);
		expect(map.state.building!.walls).equal(1);
		loadMap(world, map, empty, { loadEntities: true, loadWalls: true, loadEntitiesAsEditable: true });
		expect(map.state.building).include({ walls: 0, objects: startingObjects });
		expect(first.callCount).equal(5);
		expect(second.callCount).equal(5);
	});

	it('allows removal but rejects a new segment at the island wall limit', () => {
		const map = client.map = createIslandMap(world, true);
		map.instance = client.accountId;
		client.pony.options!.hold = saw.type;
		for (let i = 0; i < 499; i++) {
			const x = 10 + (i % 14);
			const y = 10 + Math.floor(i / 28);
			world.toggleWall(map, x, y, i % 28 < 14 ? TileType.WallV : TileType.WallH);
		}
		const toggle = (x: number) => serverActions.changeTile(x, 22, TileType.WallH);
		toggle(33);
		expect(map.state.building!.walls).equal(500);
		toggle(34);
		expect(map.buildHistory!.edits).length(1);
		toggle(33);
		expect(map.state.building!.walls).equal(499);
		toggle(34);
		expect(map.state.building!.walls).equal(500);
		const read = () => parseSavedMap(map, JSON.stringify(saveMap(map, {
			saveTiles: true, saveWalls: true, saveEntities: true, saveOnlyEditableEntities: true,
		})));
		expect(read()).to.exist;
		world.toggleWall(map, 36, 22, TileType.WallH);
		expect(read()).undefined;
		world.toggleWall(map, 36, 22, TileType.WallH);
		world.setTile(map, 34, 22, 255 as TileType);
		expect(read()).undefined;
	});

	it('reports only the original floor grid and editor tiles within it after an island expansion', () => {
		const map = client.map = createIslandMap(world, true);
		map.instance = client.accountId;
		client.pony.options!.hold = shovel.type;
		serverActions.paintArea({ x: 44, y: 22, w: 1, h: 1, type: TileType.Wood });
		expect(getTile(map, 44, 22)).equal(TileType.Wood);
		const west = resize(map, published(map), 'west', 1)!.next;
		west.tiles.push([2, 8, TileType.Ice], [8, 8, TileType.Ice], [9, 9, TileType.Ice], [10, 0, TileType.Ice], [63, 55, TileType.Ice]);
		const apply = prepareLayout(world, map, west, 1);
		if (typeof apply === 'string') throw new Error(apply);
		apply();
		const info = getMapInfo(map);
		expect(info.floorBounds).deep.equal({ x: 8, y: 0, w: 56, h: 56 });
		expect(getTile(map, 52, 22)).equal(TileType.Wood);
		serverActions.paintArea({ x: 52, y: 22, w: 1, h: 1, type: TileType.Ice });
		expect(getTile(map, 52, 22)).equal(TileType.Ice);
		expect(info.protectedFloors).deep.equal([8 + 8 * 64, 9 + 9 * 64, 10, 63 + 55 * 64]);
	});

	it('drops pre-publication strokes and house commands until the client has loaded the new origin', () => {
		const map = client.map = createHouseMap(world, true);
		map.instance = client.accountId;
		client.pony.options!.hold = shovel.type;
		world.maps.push(map);
		world.clients.push(client);
		const west = resize(map, published(map), 'west', 1)!.next;
		const apply = prepareLayout(world, map, west, 1);
		if (typeof apply === 'string') throw new Error(apply);
		apply();
		world.refreshPublishedMap(map);
		const paint = (x: number) => serverActions.paintArea({ x, y: 7, w: 1, h: 1, type: TileType.Ice });
		const lock = createCommands(world).find(c => c.names.includes('lockmap'))!;
		const run = () => lock.handler({ world } as any, client, '', ChatType.Say, undefined, {});
		paint(12);
		run();
		expect(getTile(map, 12, 7)).equal(TileType.Wood);
		expect(map.editingLocked).not.equal(true);
		serverActions.loaded();
		paint(20);
		run();
		expect(getTile(map, 20, 7)).equal(TileType.Ice);
		expect(map.editingLocked).true;
	});

	it('keeps each floor variant distinct through painting, history and the byte codec', () => {
		const map = client.map = createIslandMap(world, true);
		map.instance = client.accountId;
		client.pony.options!.hold = shovel.type;
		const ids = new Set<number>();
		expect(floorMaterials).length(12);
		for (const floor of floorMaterials) {
			for (let i = 0; i < Math.max(1, floor.colors.length); i++) {
				const id = floorId(floor.type, i);
				expect(id).within(1, 255);
				expect([TileType.WallH, TileType.WallV]).not.include(id);
				expect(ids.has(id)).false;
				ids.add(id);
				serverActions.changeTile(34, 22, id);
				expect(getTile(map, 34, 22)).equal(id);
			}
		}
		const last = getTile(map, 34, 22);
		serverActions.changeTile(34, 22, 255 as TileType);
		expect(getTile(map, 34, 22)).equal(last);
		const saved = saveMap(map, { saveTiles: true });
		serverActions.action(Action.UndoBuild);
		expect(getTile(map, 34, 22)).not.equal(last);
		loadMap(world, map, saved, { loadOnlyTiles: true });
		expect(getTile(map, 34, 22)).equal(last);
	});

	it('applies a whole wall stroke as one edit or rejects it before any change', () => {
		const map = client.map = createIslandMap(world, true);
		map.instance = client.accountId;
		client.pony.options!.hold = saw.type;
		const walls = map.controllers.find(c => c instanceof WallController) as WallController;
		const style = { ...plainWood, height: 2, material: 4 };
		const line = { x: 33, y: 22, type: TileType.WallH as TileType.WallH, length: 5, style };
		for (const length of [-1, 0, 1.5, 7, Infinity]) serverActions.buildWall({ ...line, length });
		serverActions.buildWall({ ...line, x: 25 });
		expect(walls.count).equal(0);
		serverActions.buildWall({ ...line, length: 1, style: plainWood });
		serverActions.buildWall(line);
		expect(walls.count).equal(5);
		for (let i = 0; i < 5; i++) expect(walls.styleAt(33 + i, 22, TileType.WallH)).deep.equal(style);
		serverActions.action(Action.UndoBuild);
		expect(walls.count).equal(1);
		expect(walls.styleAt(33, 22, TileType.WallH)).deep.equal(plainWood);
		serverActions.action(Action.RedoBuild);
		serverActions.buildWall({ ...line, style: null });
		expect(walls.count).equal(0);
		serverActions.action(Action.UndoBuild);
		expect(walls.count).equal(5);
		serverActions.buildWall({ ...line, type: TileType.WallV });
		expect(walls.count).equal(10);
	});

	it('builds, restyles and removes joined walls without toggling empty edges', () => {
		const map = client.map = createIslandMap(world, true);
		map.instance = client.accountId;
		const controller = map.controllers.find(c => c instanceof WallController) as WallController;
		const wall = (style: any, x = 34, type = TileType.WallH) =>
			serverActions.actionParam(Action.BuildWall, { x, y: 22, type, style });
		wall(plainWood);
		client.pony.options!.hold = saw.type;
		wall(null);
		wall(plainWood, 27);
		wall({ ...plainWood, material: 23 });
		wall({ ...plainWood, material: 1, height: 2 });
		wall({ ...plainWood, color: 1 });
		expect(controller.count).equal(0);
		const rope = { material: 1, season: Season.Winter, height: 0, color: 2 };
		wall(rope, 34, TileType.WallV);
		expect(wallMaterials).length(23);
		for (let material = 0; material < wallMaterials.length; material++) {
			const color = Math.max(0, wallMaterials[material].colors.length - 1);
			const style = { material, color, height: material < 2 ? 0 : 2, season: 0 };
			wall(style);
			wall(style);
			expect(controller.styleAt(34, 22, TileType.WallH)).deep.equal(style);
			expect(map.state.building!.walls).equal(2);
		}
		const save = () => saveMap(map, { saveTiles: true, saveWalls: true, saveEntities: true, saveOnlyEditableEntities: true });
		const saved = save();
		const corrupt = { ...saved, wallStyles: { 0: rope } };
		expect(parseSavedMap(map, JSON.stringify(corrupt))).undefined;
		wall(null, 34, TileType.WallV);
		wall(null, 34, TileType.WallV);
		expect(controller.count).equal(1);
		serverActions.action(Action.UndoBuild);
		expect(controller.styleAt(34, 22, TileType.WallV)).deep.equal(rope);
		serverActions.action(Action.RedoBuild);
		expect(controller.count).equal(1);
		loadMap(world, map, parseSavedMap(map, JSON.stringify(saved))!, { loadWalls: true });
		expect(save()).deep.equal(saved);
		loadMap(world, map, { ...saved, wallStyles: undefined }, { loadWalls: true });
		expect(controller.styleAt(34, 22, TileType.WallV)).deep.equal(plainWood);
	});

	it('checks the entire rotated table at the protected island entrance', () => {
		const map = client.map = createIslandMap(world, true);
		map.instance = client.accountId;
		client.pony.options!.hold = hammer.type;
		const table = placeableEntities.find(i => i.name === 'Large table')!;
		const place = (type: number, y: number, moveId?: number) =>
			serverActions.actionParam(Action.PlaceEntity, { type, x: 27.5, y, moveId });
		place(table.rotatedType!, 27.5);
		serverActions.actionParam(Action.PlaceEntity, {
			type: placeableEntities.find(i => i.name === 'Writing desk')!.type, x: 25.75, y: 24,
		});
		expect(objects()).empty;
		place(table.type, 27.5);
		const original = objects()[0];
		place(table.rotatedType!, 27.5, original.id);
		expect(objects()[0]).equal(original);
		place(table.type, 30, original.id);
		place(table.rotatedType!, 30, objects()[0].id);
		expect(objects()[0].type).equal(table.rotatedType);
	});

	it('lets ponies walk onto furniture while blocking the back in its placed direction', () => {
		const map = client.map = createIslandMap(world, true);
		map.instance = client.accountId;
		client.pony.options!.hold = hammer.type;
		const x = 31, y = 25;
		const walker = pony(x, y);
		for (const [name, direction, dx, dy] of [
			['Bed (rose)', 0, 0, -1], ['Armchair (rose)', 0, 0, -1], ['Sofa (rose)', 1, -1, 0],
			['Armchair (rose)', 3, 1, 0], ['Cushioned seat', 0, 0, 0],
		] as const) {
			const type = placeableEntities.find(i => i.name === name)!.type;
			serverActions.actionParam(Action.PlaceEntity, { type, x, y, buildDirection: direction });
			const seat = objects()[0];
			expect(seat, name).to.exist;
			generateTileIndicesAndColliders(map);
			const footprint = seat.placementBounds!;
			const middleY = y + footprint.y / (2 * tileHeight);
			const startX = x - dx * 0.75;
			const startY = dx ? middleY : y + 0.25;
			Object.assign(walker, { x: startX, y: startY, vx: x - startX, vy: middleY - startY });
			updatePosition(walker, 1, map);
			expect(walker.x, name).closeTo(x, 1 / tileWidth);
			expect(walker.y, name).closeTo(middleY, 1 / tileHeight);
			expect(isStaticCollision(walker, map), name).false;
			expect(compareEntities(seat, walker), name).lessThan(0);
			if (dx || dy) {
				const px = dx < 0 ? footprint.x + 1 : dx > 0 ? footprint.x + footprint.w - 2 : 0;
				const py = dx ? footprint.y / 2 : footprint.y + 1;
				Object.assign(walker, { x: x + px / tileWidth, y: y + py / tileHeight });
				expect(isStaticCollision(walker, map), name).true;
			}
			serverActions.action(Action.UndoBuild);
		}
	});

	it('removes and restores grouped scenery and retains deletions when an island is loaded', () => {
		const map = client.map = createIslandMap(world, true);
		map.instance = client.accountId;
		const groups = [...map.islandScenery!.groups.values()];
		const houseGroup = groups.find(g => g.entities[0].type === house.type)!;
		const treeGroup = groups.find(g => g.entities.length > 1 && g.entities[0].type !== house.type)!;
		const barrelGroup = groups.find(g => g.entities[0].type === barrel.type)!;
		const connected = (group: typeof houseGroup) => group.entities.every(e => world.getEntityById(e.id) === e);
		const initial = map.state.building!.objects;
		const save = () => saveMap(map, { saveTiles: true, saveWalls: true, saveEntities: true, saveOnlyEditableEntities: true });
		const restore = (data: ReturnType<typeof save>) => {
			const parsed = parseSavedMap(map, JSON.stringify(data));
			expect(parsed).to.exist;
			loadMap(world, map, parsed!, { loadWalls: true, loadEntities: true, loadEntitiesAsEditable: true });
		};
		const legacy = { ...save(), removedIslandScenery: undefined };
		client.pony.options!.hold = broom.type;
		for (const group of [houseGroup, treeGroup, barrelGroup]) {
			expect(connected(group)).true;
			serverActions.actionParam(Action.RemoveEntity, group.entities[group.entities.length - 1].id);
			expect(group.entities.every(e => !world.getEntityById(e.id))).true;
		}
		expect(map.state.building!.objects).equal(initial - 3);
		const edited = save();
		serverActions.action(Action.UndoBuild);
		expect(connected(barrelGroup)).true;
		serverActions.action(Action.RedoBuild);
		expect(connected(barrelGroup)).false;
		restore(legacy);
		expect([houseGroup, treeGroup, barrelGroup].every(connected)).true;
		restore(edited);
		expect([houseGroup, treeGroup, barrelGroup].some(connected)).false;
		expect(parseSavedMap(map, JSON.stringify({ ...edited, removedIslandScenery: ['unknown'] }))).undefined;
	});

	it('keeps fabric and direction on undo and load and checks the front collider on rotation', () => {
		const map = client.map = createIslandMap(world, true);
		map.instance = client.accountId;
		const buildSound = client.buildSound = spy();
		const guestSound = spy();
		map.regions[0].clients.push(mockClient({ map, buildSound: guestSound }));
		client.pony.options!.hold = hammer.type;
		serverActions.action(Action.UndoBuild);
		const sofa = { type: placeableEntities.find(i => i.variant === 'sofa')!.type, x: 25.5, y: 24 };
		const place = (params: object) => serverActions.actionParam(Action.PlaceEntity, { ...sofa, ...params });
		const options = { buildDirection: 3, buildColor: 162 };
		place({ ...options, buildColor: 163 });
		place({ ...options, buildDirection: 4 });
		expect(objects()).empty;
		assert.notCalled(buildSound);
		place(options);
		assert.calledWithExactly(buildSound.firstCall, BuildSound.Place);
		const original = objects()[0];
		place({ moveId: original.id, buildDirection: 0 });
		expect(objects()[0]).equal(original);
		assert.calledOnce(buildSound);
		place({ moveId: original.id, x: 22 });
		place({ moveId: objects()[0].id, x: 22, buildDirection: 0 });
		expect(objects()[0].options!.buildDirection).equal(0);
		serverActions.action(Action.UndoBuild);
		expect(objects()[0].options).include(options);
		expect(buildSound.args).deep.equal([[BuildSound.Place], [BuildSound.Place], [BuildSound.Rotate], [BuildSound.Undo]]);
		assert.notCalled(guestSound);
		const saved = saveMap(map, { saveTiles: true, saveWalls: true, saveOnlyEditableEntities: true, saveEntities: true });
		loadMap(world, map, parseSavedMap(map, JSON.stringify(saved))!, { loadEntities: true, loadEntitiesAsEditable: true });
		expect(objects()[0].options).include(options);
		const badName = { ...saved, entities: [{ ...saved.entities![0], name: 1 }] };
		expect(parseSavedMap(map, JSON.stringify(badName))).undefined;
		for (const invalid of [{ buildColor: 163 }, { buildDirection: -1 }, { buildSeason: Season.Winter }]) {
			saved.entities![0].options = invalid;
			expect(parseSavedMap(map, JSON.stringify(saved))).undefined;
		}
	});

	it('keeps unsaved personal edits separate when a party invitation is declined', () => {
		client.isConnected = true;
		const personal = client.map = findOrCreateMapForClient(world, 'island', client);
		world.setTile(personal, 34, 22, TileType.Wood);
		stub(world, 'switchToMap').callsFake((actor, map) => { actor.map = map; return true; });
		client.party = { id: 'pending', leader: client } as any;
		partyChanged(client);
		expect(client.map.instance).equal('pending');
		expect(getTile(client.map, 34, 22)).not.equal(TileType.Wood);
		client.party = undefined;
		partyChanged(client);
		expect(client.map).equal(personal);
		expect(getTile(client.map, 34, 22)).equal(TileType.Wood);
	});

	it('travels between personal and party maps without granting guests shared control', () => {
		const leader = mockClient();
		client.party = leader.party = { id: 'party-one', leader } as any;
		const shared = client.map = findOrCreateMapForClient(world, 'island', client);
		const sharedHouse = findOrCreateMapForClient(world, 'house', leader);
		const travel = stub(world, 'switchToMap').callsFake((actor, map) => { actor.map = map; return true; });
		const toggle = (value: any) => serverActions.actionParam(Action.UseOwnMap, value);
		const winter = () => serverActions.actionParam(Action.MapEnvironment, { key: 'season', value: Season.Winter });
		toggle('true');
		client.isSwitchingMap = true;
		toggle(true);
		client.isSwitchingMap = false;
		assert.notCalled(travel);
		toggle(true);
		const personal = client.map;
		expect(personal.instance).equal(client.accountId);
		expect(findOrCreateMapForClient(world, 'island', leader)).equal(shared);
		winter();
		expect(personal.state.environment!.season).equal(Season.Winter);
		expect(shared.state.environment).undefined;
		client.map = findOrCreateMapForClient(world, 'house', client);
		expect(client.map.instance).equal(client.accountId);
		toggle(false);
		expect(client.map).equal(sharedHouse);
		winter();
		expect(sharedHouse.state.environment).undefined;
		expect(findOrCreateMapForClient(world, 'island', client)).equal(shared);
		toggle(true);
		client.party = { id: 'party-two', leader } as any;
		expect(findOrCreateMapForClient(world, 'island', client)).equal(personal);
		toggle(false);
		expect(client.map.instance).equal('party-two');
	});

	it('places and reloads every catalog entry without changing its type', () => {
		const map = client.map = createIslandMap(world, true);
		map.instance = client.accountId;
		client.pony.options!.hold = hammer.type;
		const types = placeableEntities.map(i => i.type);
		expect(new Set(types).size).equal(types.length);
		// The largest piles extend more than one tile on either side of the anchor.
		for (const { type, name } of placeableEntities) {
			serverActions.actionParam(Action.PlaceEntity, { type, x: 34, y: 30 });
			expect(objects().some(e => e.type === type), name).true;
		}
		const data = saveMap(map, { saveTiles: true, saveWalls: true, saveOnlyEditableEntities: true, saveEntities: true });
		loadMap(world, map, parseSavedMap(map, JSON.stringify(data))!, { loadEntities: true, loadEntitiesAsEditable: true });
		expect(objects().map(e => e.type)).members(types);
	});

	it('preserves tool orientation, winter lockboxes, fall foliage and seats for another visitor', () => {
		const map = client.map = createIslandMap(world, true);
		map.instance = client.accountId;
		client.pony.options!.hold = hammer.type;
		const place = (name: string, options: object) => {
			const item = placeableEntities.find(i => i.name === name)!;
			serverActions.actionParam(Action.PlaceEntity, { type: item.type, x: 34, y: 22, ...options });
		};
		place('Hammer', { buildDirection: 2 });
		place('Lockbox', { buildColor: 1 });
		place('Cushioned seat', { buildDirection: 1 });
		place('Barrel', { buildSeason: Season.Autumn });
		place('Dresser', { buildDirection: 3 });
		place('Book cabinet', { buildDirection: 3 });
		place('Writing desk', { buildDirection: 4 });
		place('Large pillow', { buildDirection: 6 });
		expect(objects()).empty;
		const samples: [string, object][] = [
			['Lockbox', { buildDirection: 3, buildSeason: Season.Winter }],
			['Large plant', { buildSeason: Season.Autumn }],
			['Small crate (2)', { buildDirection: 1, buildSeason: Season.Winter }],
			['Dresser', { buildDirection: 1 }],
			['Writing desk', { buildDirection: 3 }],
			['Nightstand', { buildDirection: 2 }],
			['Book cabinet', { buildDirection: 1 }],
			['Garden bench', { buildDirection: 2 }],
			['Large pillow', { buildDirection: 5, buildColor: 42 }],
			['Corner sofa', { buildDirection: 2, buildColor: 99 }],
			['Cushioned seat', { buildColor: 16 }],
			['Hammer', { buildDirection: 1 }],
			['Barrel', { buildSeason: Season.Winter }],
		];
		for (const [name, options] of samples) place(name, options);
		const saved = saveMap(map, { saveTiles: true, saveWalls: true, saveOnlyEditableEntities: true, saveEntities: true });
		loadMap(world, map, parseSavedMap(map, JSON.stringify(saved))!, { loadEntities: true, loadEntitiesAsEditable: true });
		expect(objects()).length(samples.length);
		const region = decodeUpdate(encodeRegionSimple(objects()[0].region!, mockClient({ map })));
		for (const [name, options] of samples) {
			const type = placeableEntities.find(i => i.name === name)!.type;
			const entity = objects().find(e => e.type === type)!;
			expect(region.updates.find(e => e.id === entity.id)!.options, name).include(options);
		}
	});

	it('shares the private environment, rejects guests and restores it from a save', () => {
		const map = client.map = createIslandMap(world, true);
		const guest = mockClient({ map });
		client.party = guest.party = { id: 'party', leader: client } as any;
		map.instance = client.party!.id;
		guest.mapUpdate = spy();
		map.regions[0].clients.push(guest);
		const season = { key: 'season', value: Season.Winter };
		actionsFor(guest).actionParam(Action.MapEnvironment, season);
		serverActions.actionParam(Action.MapEnvironment, { key: 'time', value: 6 });
		serverActions.actionParam(Action.MapEnvironment, { key: 'season', value: 3 });
		expect(map.state.environment).undefined;
		serverActions.actionParam(Action.MapEnvironment, season);
		serverActions.actionParam(Action.MapEnvironment, { key: 'time', value: 5 });
		serverActions.actionParam(Action.MapEnvironment, { key: 'tall', value: true });
		assert.calledThrice(guest.mapUpdate as any);
		expect(map.state.environment).include({ season: Season.Winter, time: 5, tall: true });
		expect(map.state.environment!.pausedAt).within(0, 24);
		expect(createIslandMap(world, true).state.environment).undefined;
		const saved = saveMap(map, { saveTiles: true, saveWalls: true, saveEntities: true, saveOnlyEditableEntities: true });
		const load = (data: typeof saved) => loadMap(world, map, data, { loadEntities: true, loadWalls: true, loadEntitiesAsEditable: true });
		load({ ...saved, environment: undefined });
		expect(map.state.environment).undefined;
		load(parseSavedMap(map, JSON.stringify(saved))!);
		expect(map.state.environment).deep.equal(saved.environment);
		expect(parseSavedMap(map, JSON.stringify({ ...saved, environment: { ...saved.environment, time: 9 } }))).undefined;
	});

	it('clears only editable content and resets either private map without overwriting saves', async () => {
		const commands = createCommands(world);
		const run = (name: string) => {
			client.lastMapLoadOrSave = 0;
			return commands.find(c => c.names.includes(name))!.handler({ world } as any, client, '', ChatType.Say, undefined, {});
		};
		client.account.savedMap = 'original';
		for (const map of [createHouseMap(world, true), createIslandMap(world, true)]) {
			client.map = map;
			map.instance = client.accountId;
			const initial = map.state.building!;
			const x = map.id === 'house' ? 6 : 34;
			const y = map.id === 'house' ? 6 : 22;
			const tile = getTile(map, x, y);
			client.pony.options!.hold = hammer.type;
			serverActions.actionParam(Action.PlaceEntity, { type: placeableEntities[0].type, x, y });
			client.pony.options!.hold = saw.type;
			serverActions.changeTile(x, y, TileType.WallV);
			world.setTile(map, x, y, TileType.Stone2);
			serverActions.actionParam(Action.MapEnvironment, { key: 'time', value: 2 });
			expect(map.state.building!.walls).equal(initial.walls + 1);
			await run('clearmap');
			expect(objects()).empty;
			expect(map.state.building!.objects).equal(0);
			expect(map.state.building!.walls).equal(map.id === 'house' ? 56 : 0);
			expect(getTile(map, x, y)).equal(TileType.Stone2);
			expect(map.state.environment!.time).equal(2);
			expect(map.buildHistory).undefined;
			await run('resetmap');
			expect(map.state.building).deep.equal(initial);
			expect(map.state.environment).undefined;
			expect(getTile(map, x, y)).equal(tile);
			expect(client.account.savedMap).equal('original');
		}
	});

	it('starts a house from the owner or leader save once even if a guest arrives first', () => {
		const source = createHouseMap(world, true);
		world.setTile(source, 6, 6, TileType.Stone);
		client.account.savedMap = JSON.stringify(saveMap(source,
			{ saveTiles: true, saveEntities: true, saveOnlyEditableEntities: true, saveWalls: true }));
		const house = () => findOrCreateMapForClient(world, 'house', client);
		expect(getTile(house(), 6, 6)).equal(TileType.Stone);
		world.setTile(house(), 6, 6, TileType.Grass);
		expect(getTile(house(), 6, 6)).equal(TileType.Grass);
		world.maps.splice(world.maps.indexOf(house()), 1);
		expect(getTile(house(), 6, 6)).equal(TileType.Stone);
		const guest = mockClient();
		guest.account.savedMap = 'broken';
		expect(getTile(findOrCreateMapForClient(world, 'house', guest), 6, 6)).equal(TileType.Wood);
		expect(guest.account.savedMap).equal('broken');
		client.party = guest.party = { id: 'house-party', leader: client } as any;
		const shared = findOrCreateMapForClient(world, 'house', guest);
		expect(getTile(shared, 6, 6)).equal(TileType.Stone);
		world.setTile(shared, 6, 6, TileType.Dirt);
		expect(house()).equal(shared);
		expect(getTile(house(), 6, 6)).equal(TileType.Dirt);
	});

	it('leaves the live house layout intact when a saved object is missing', async () => {
		const house = client.map = createHouseMap(world, true);
		house.instance = client.accountId;
		const data = saveMap(house, { saveTiles: true, saveEntities: true, saveOnlyEditableEntities: true, saveWalls: true });
		data.entities!.push({ type: 'expedition:missing', x: 6, y: 6 });
		const original = client.account.savedMap = JSON.stringify(data);
		world.setTile(house, 6, 6, TileType.Stone);
		const furniture = objects();
		const load = createCommands(world).find(c => c.names.includes('loadmap'))!;
		await load.handler({ world } as any, client, '', ChatType.Say, undefined, {});
		expect(client.saysQueue[0][1]).contain('expedition:missing');
		expect(client.account.savedMap).equal(original);
		expect(() => loadMap(world, house, data, { loadEntities: true, loadEntitiesAsEditable: true })).to.throw('expedition:missing');
		expect(getTile(house, 6, 6)).equal(TileType.Stone);
		expect(objects()).deep.equal(furniture);
	});

	it('round trips editable house objects, floor and walls through the original save format', () => {
		const house = createHouseMap(world, true);
		const save = () => saveMap(house, { saveTiles: true, saveEntities: true, saveOnlyEditableEntities: true, saveWalls: true });
		world.setTile(house, 6, 6, TileType.Stone);
		world.toggleWall(house, 6, 6, TileType.WallH);
		const original = JSON.parse(JSON.stringify(save()));
		expect(original.entities.length).greaterThan(1);
		expect(parseSavedMap(house, JSON.stringify(original))).deep.equal(original);
		expect(parseSavedMap(house, JSON.stringify({ ...original, walls: 'broken' }))).undefined;
		world.setTile(house, 6, 6, TileType.Wood);
		world.toggleWall(house, 6, 6, TileType.WallH);
		loadMap(world, house, original, { loadEntities: true, loadWalls: true, loadEntitiesAsEditable: true });
		expect(JSON.parse(JSON.stringify(save()))).deep.equal(original);
		expect(house.state.building!.objects).equal(original.entities.length);
	});

	it('keeps island building separate across parties, public maps and house saves', async () => {
		const island = client.map = createIslandMap(world, true);
		client.party = { id: 'first', leader: client } as any;
		island.instance = 'first';
		const other = createIslandMap(world, true);
		other.instance = 'other';
		// The chair extends left of its anchor. Keep its whole base clear of the protected entrance.
		const item = { x: 35, y: 22, type: placeableEntities.find(i => i.variant === 'chair')!.type };

		client.pony.options!.hold = hammer.type;
		for (const [x, y] of [[27, 24], [45, 24], [27, 42]]) {
			serverActions.actionParam(Action.PlaceEntity, { ...item, x, y });
		}
		expect(objects()).empty;
		serverActions.actionParam(Action.PlaceEntity, item);
		expect(objects()).length(1);
		island.editableEntityLimit = 1;
		serverActions.actionParam(Action.PlaceEntity, item);
		expect(objects()).length(1);
		const original = getTile(other, 33, 22);
		client.pony.options!.hold = shovel.type;
		serverActions.changeTile(33, 22, TileType.Wood);
		expect(getTile(island, 33, 22)).equal(TileType.Wood);
		expect(getTile(other, 33, 22)).equal(original);
		client.map = other;
		serverActions.changeTile(33, 22, TileType.Wood);
		expect(getTile(other, 33, 22)).equal(original);
		client.map = createIslandMap(world, false);
		expect(client.map.flags & MapFlags.EditableEntities).equal(0);
		client.map = island;
		client.account.savedMap = 'existing house';
		const commands = createCommands(world);
		const run = (name: string) => commands.find(c => c.names.includes(name))!.handler(
			{ world } as any, client, '', ChatType.Say, undefined, {});
		const update = stub(Account, 'updateOne').returns({ exec: async () => ({}) } as any);
		try {
			await run('savemap');
			assert.calledOnce(update);
			expect(client.account.savedMap).equal('existing house');
			expect(client.account.savedIsland).a('string');
			client.pony.options!.hold = broom.type;
			serverActions.actionParam(Action.RemoveEntity, objects()[0].id);
			expect(objects()).empty;
			client.lastMapLoadOrSave = 0;
			await run('loadmap');
			expect(objects()[0]).include(item);
			expect(island.buildHistory).undefined;
		} finally {
			update.restore();
		}
	});

	it('isolates edits and history at the same coordinates in two simultaneous parties', () => {
		function join(leader: IClient) {
			const guest = mockClient();
			leader.party = guest.party = { id: leader.accountId, leader, clients: [leader, guest] } as any;
			leader.map = findOrCreateMapForClient(world, 'island', leader);
			guest.map = findOrCreateMapForClient(world, 'island', guest);
			expect(guest.map).equal(leader.map);
			guest.pony.options!.hold = shovel.type;
			return actionsFor(guest);
		}
		const other = mockClient();
		const first = join(client);
		const second = join(other);
		expect(client.map).not.equal(other.map);
		const initial = getTile(client.map, 33, 22);
		expect(initial).not.equal(TileType.Wood);
		first.changeTile(33, 22, TileType.Wood);
		second.changeTile(33, 22, TileType.Water);
		expect(getTile(client.map, 33, 22)).equal(TileType.Wood);
		expect(getTile(other.map, 33, 22)).equal(TileType.Water);
		first.action(Action.UndoBuild);
		expect(getTile(client.map, 33, 22)).equal(initial);
		expect(getTile(other.map, 33, 22)).equal(TileType.Water);
	});

	it('sends local floor coordinates to subscribers on both sides of a region seam', () => {
		const map = client.map = createIslandMap(world, true);
		map.instance = client.accountId;
		client.pony.options!.hold = shovel.type;
		const regions = [31, 32].map(x => getRegionGlobal(map, x, 22));
		commitRegionUpdates(regions);
		const guests = regions.map(region => {
			const guest = mockClient({ map });
			region.clients.push(guest);
			return guest;
		});
		serverActions.paintArea({ x: 31, y: 22, w: 2, h: 1, type: TileType.Wood });
		commitRegionUpdates(regions);

		expect(guests.map(g => decodeUpdate(g.regionUpdates.pop()!).tiles)).deep.equal([
			[{ x: 7, y: 6, type: TileType.Wood }],
			[{ x: 0, y: 6, type: TileType.Wood }],
		]);
	});

	it('paints an island building area atomically and undoes it as one edit', () => {
		const map = client.map = createIslandMap(world, true);
		map.instance = client.accountId;
		const paint = (x: number, w: number) => serverActions.paintArea({ x, y: 21, w, h: 8, type: TileType.Wood });
		paint(25, 20);
		client.pony.options!.hold = shovel.type;
		paint(map.width - 1, 2);
		paint(33, 0.5);
		expect(map.buildHistory).undefined;

		const tiles = [{ x: 26, y: 22 }, { x: 34, y: 22 }, { x: 44, y: 22 }];
		const materials = () => tiles.map(({ x, y }) => getTile(map, x, y));
		const before = materials();
		expect(new Set(before).size).greaterThan(1);
		const guest = mockClient({ map });
		const { x, y } = tiles[2];
		const region = getRegionGlobal(map, x, y);
		commitRegionUpdates([region]);
		region.clients.push(guest);
		const receivedTile = () => {
			commitRegionUpdates([region]);
			return decodeUpdate(guest.regionUpdates.pop()!).tiles.find(t => t.x === x % REGION_SIZE && t.y === y % REGION_SIZE);
		};
		paint(25, 20);
		expect(materials()).deep.equal(tiles.map(() => TileType.Wood));
		expect(receivedTile()).has.property('type', TileType.Wood);
		serverActions.action(Action.UndoBuild);
		expect(materials()).deep.equal(before);
		expect(receivedTile()).has.property('type', before[2]);
		serverActions.action(Action.RedoBuild);
		expect(materials()).deep.equal(tiles.map(() => TileType.Wood));
		serverActions.changeTile(26, 22, TileType.Sand);
		expect(getTile(map, 26, 22)).equal(TileType.Sand);
		serverActions.action(Action.UndoBuild);
		expect(getTile(map, 26, 22)).equal(TileType.Wood);
		serverActions.actionParam(Action.PaintFloor, { x: 33, y: 21, w: 2, h: 1, type: TileType.Sand });
		expect(getTile(map, 34, 21)).equal(TileType.Sand);
	});

	it('rejects stale island building moves, locked edits and undo across builders', () => {
		const map = client.map = createIslandMap(world, true);
		const partner = mockClient({ map });
		map.instance = 'shared';
		client.party = partner.party = { id: map.instance, leader: client } as any;
		const guest = actionsFor(partner);
		client.pony.options!.hold = partner.pony.options!.hold = hammer.type;
		map.editableEntityLimit = map.state.building!.objects + 1;
		const item = { type: placeableEntities[0].type, x: 33, y: 22 };
		serverActions.actionParam(Action.PlaceEntity, item);
		const moveId = objects()[0].id;
		guest.actionParam(Action.PlaceEntity, { ...item, moveId, x: 27 });
		expect(objects()[0]).include(item);
		map.editingLocked = true;
		guest.actionParam(Action.PlaceEntity, { ...item, moveId, x: 34 });
		expect(objects()[0]).include(item);
		map.editingLocked = false;
		guest.actionParam(Action.PlaceEntity, { ...item, moveId, x: 34 });
		serverActions.action(Action.UndoBuild);
		serverActions.actionParam(Action.PlaceEntity, { ...item, moveId, x: 35 });
		expect(objects()).length(1);
		expect(objects()[0].x).equal(34);
		map.editingLocked = true;
		guest.action(Action.UndoBuild);
		expect(objects()[0].x).equal(34);
	});

	it('applies house placement checks to a cloned variant', () => {
		const map = client.map = createHouseMap(world, true);
		map.instance = 'shared';
		client.party = { id: 'shared', leader: mockClient() } as any;
		client.pony.options!.hold = hammer.type;
		const original = objects().find(e => e.type === placeableEntities[0].type)!;
		const count = objects().length;
		const copy = { type: original.type, x: 5, y: 8 };
		const place = () => serverActions.actionParam(Action.PlaceEntity, copy);
		map.editableEntityLimit = count;
		place();
		expect(objects()).length(count);
		map.editableEntityLimit++;
		map.editingLocked = true;
		place();
		expect(objects()).length(count);
		map.editingLocked = false;
		place();
		expect(objects()).length(count + 1);
		expect(objects()).include(original);
		expect(objects().some(e => e.id !== original.id && e.type === copy.type && e.x === 5 && e.y === 8)).true;
	});

	it('keeps fence colliders outside the locked entrance and inside the building area', () => {
		const map = client.map = createIslandMap(world, true);
		map.instance = client.accountId;
		client.pony.options!.hold = hammer.type;
		const beam = { type: stoneWallBeamV1.type, x: 27, y: 21.5 };
		serverActions.actionParam(Action.PlaceEntity, beam);
		serverActions.actionParam(Action.PlaceEntity, { ...beam, x: 34, y: 35 });
		expect(objects()).empty;
		serverActions.actionParam(Action.PlaceEntity, { ...beam, type: stoneWallBeamH1.type });
		const first = objects()[0];
		serverActions.actionParam(Action.PlaceEntity, { ...beam, moveId: first.id });
		expect(objects()[0]).equal(first);
		expect(map.buildHistory!.edits).length(1);
		serverActions.actionParam(Action.PlaceEntity, { ...beam, x: 34, y: 34 });
		expect(objects()).length(2);
	});

	it('rotates fence beams in place at capacity and preserves seasons through history and reload', () => {
		const map = client.map = createIslandMap(world, true);
		map.instance = client.accountId;
		const startingObjects = map.state.building!.objects;
		map.editableEntityLimit = startingObjects + 1;
		client.pony.options!.hold = hammer.type;
		const beams = fencePieces.filter(item => item.rotatedType);
		expect(beams).length(4);
		const pos = { x: 34, y: 22 };
		const place = (params: object) => serverActions.actionParam(Action.PlaceEntity, { ...pos, ...params });
		const replace = (params: object) => place({ moveId: objects()[0].id, ...params });
		const season = () => objects()[0].options && objects()[0].options!.buildSeason;
		place({ type: placeableEntities[0].type, buildSeason: Season.Winter });
		place({ type: beams[0].type, buildSeason: Season.Autumn });
		expect(objects()).empty;

		for (const { type, rotatedType } of beams) {
			place({ type, buildSeason: Season.Winter });
			const first = objects()[0];
			const other = beams.find(b => b.type !== type && b.type !== rotatedType)!;
			replace({ type: other.type });
			replace({ type: rotatedType, x: 35 });
			replace({ type: rotatedType, buildSeason: Season.Summer });
			replace({ type, y: 23, buildSeason: 0 });
			replace({ type, buildSeason: '4' });
			expect(objects()[0]).equal(first);
			replace({ type: rotatedType });
			expect(objects()[0]).include({ ...pos, type: rotatedType });
			expect(objects()[0].colliders![0].w).not.equal(first.colliders![0].w);
			expect(season()).equal(Season.Winter);
			serverActions.action(Action.UndoBuild);
			expect(objects()[0]).equal(first);
			serverActions.action(Action.RedoBuild);
			expect(objects()[0].type).equal(rotatedType);
			expect(map.state.building).include({ objects: startingObjects + 1, walls: 0 });

			replace({ type: rotatedType, buildSeason: Season.Summer });
			const data = saveMap(map, { saveTiles: true, saveWalls: true, saveEntities: true, saveOnlyEditableEntities: true });
			loadMap(world, map, parseSavedMap(map, JSON.stringify(data))!, { loadEntities: true, loadEntitiesAsEditable: true });
			expect(objects()).length(1);
			expect(objects()[0]).include({ ...pos, type: rotatedType });
			expect(season()).equal(Season.Summer);
			const loaded = objects()[0];
			const guest = mockClient({ map });
			const region = decodeUpdate(encodeRegionSimple(loaded.region!, guest));
			const update = region.updates.find(entity => entity.id === loaded.id)!;
			expect(update).include({ ...pos, type: rotatedType });
			expect(update.options).deep.equal({ buildSeason: Season.Summer });
			replace({ type: rotatedType, buildSeason: 0 });
			expect(season()).undefined;
			client.pony.options!.hold = broom.type;
			serverActions.actionParam(Action.RemoveEntity, objects()[0].id);
			client.pony.options!.hold = hammer.type;
		}
	});

	it('tracks building history for moves, colors, removals, walls and floors', () => {
		const map = client.map = createIslandMap(world, true);
		map.instance = client.accountId;

		const [a, b] = placeableEntities.filter(i => i.variant === 'chair');
		const item = { type: a.type, x: 35, y: 22 };
		const undo = () => serverActions.action(Action.UndoBuild);
		const redo = () => serverActions.action(Action.RedoBuild);
		client.pony.options!.hold = hammer.type;
		serverActions.actionParam(Action.PlaceEntity, item);
		undo();
		expect(objects()).empty;
		redo();
		expect(objects()[0]).include(item);
		serverActions.actionParam(Action.PlaceEntity, { ...item, moveId: objects()[0].id, x: 34 });
		serverActions.actionParam(Action.PlaceEntity, { ...item, moveId: objects()[0].id, x: 34, type: b.type });
		expect(objects()[0]).include({ x: 34, type: b.type });
		undo();
		undo();
		expect(objects()[0]).include(item);
		client.pony.options!.hold = broom.type;
		serverActions.actionParam(Action.RemoveEntity, objects()[0].id);
		redo();
		expect(objects()).empty;
		undo();
		expect(objects()[0]).include(item);
		const before = getTile(map, 33, 22);
		client.pony.options!.hold = shovel.type;
		serverActions.changeTile(33, 22, TileType.Wood);
		undo();
		expect(getTile(map, 33, 22)).equal(before);
		redo();
		expect(getTile(map, 33, 22)).equal(TileType.Wood);
		client.pony.options!.hold = saw.type;
		const toggle = spy(world, 'toggleWall');
		serverActions.changeTile(33, 22, TileType.WallV);
		undo();
		redo();
		assert.calledThrice(toggle);
		map.instance = 'different';
		undo();
		assert.calledThrice(toggle);
	});
});
