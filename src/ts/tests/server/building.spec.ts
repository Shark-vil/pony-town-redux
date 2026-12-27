import '../lib';
import { expect } from 'chai';
import { stub, assert, spy } from 'sinon';
import { flatMap } from 'lodash';
import { Action, ChatType, TileType, MapFlags, EntityState } from '../../common/interfaces';
import { getTile } from '../../common/worldMap';
import { hammer, broom, shovel, saw, placeableEntities } from '../../common/entities';
import { createIslandMap } from '../../server/maps/islandMap';
import { createHouseMap } from '../../server/maps/houseMap';
import { createServerMap, saveMap, loadMap, parseSavedMap } from '../../server/serverMap';
import { createCommands } from '../../server/commands';
import { Account } from '../../server/db';
import { ServerActions } from '../../server/serverActions';
import { IClient } from '../../server/serverInterfaces';
import { World } from '../../server/world';
import { mockClient } from '../mocks';

describe('Player building', () => {
	let world: World;
	let client: IClient;
	let serverActions: ServerActions;
	const objects = () => flatMap(client.map.regions, r => r.entities).filter(e => e.state & EntityState.Editable);

	beforeEach(() => {
		client = mockClient();
		const unused = {} as any;
		world = new World({ flags: {} } as any, { partyChanged: { subscribe() { } } } as any,
			unused, unused, unused, () => ({}), unused, unused);
		world.maps.push(createServerMap('', 0, 1, 1));
		serverActions = new ServerActions(client, world, unused, unused, unused, () => ({}), unused, unused,
			unused, unused, unused, unused, unused, unused, unused);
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
	});

	it('keeps island building separate across parties, public maps and house saves', async () => {
		const island = client.map = createIslandMap(world, true);
		client.party = { id: 'first', leader: client } as any;
		island.instance = 'first';
		const other = createIslandMap(world, true);
		other.instance = 'other';
		const item = { x: 33, y: 22, type: placeableEntities.find(i => i.variant === 'chair')!.type };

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

	it('tracks building history for moves, colors, removals, walls and floors', () => {
		const map = client.map = createIslandMap(world, true);
		map.instance = client.accountId;

		const [a, b] = placeableEntities.filter(i => i.variant === 'chair');
		const item = { type: a.type, x: 33, y: 22 };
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
