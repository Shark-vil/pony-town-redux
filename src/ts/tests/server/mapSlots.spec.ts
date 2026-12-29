import '../lib';
import { town } from '../../server/maps/town';
import { expect } from 'chai';
import { createSandbox } from 'sinon';
import { EntityState, PartyPermission, MapSlotRequest, TileType } from '../../common/interfaces';
import { modeEntities, triggerBoat } from '../../common/entities';
import { getTile } from '../../common/worldMap';
import * as db from '../../server/db';
import { PartyService } from '../../server/services/party';
import { NotificationService } from '../../server/services/notification';
import { manageMapSlot } from '../../server/mapSlots';
import { findOrCreateMapForClient, World } from '../../server/world';
import { mockClient } from '../mocks';

describe('Named map saves', () => {
	const sandbox = createSandbox();
	const client = mockClient({ isConnected: true });
	const other = mockClient({ isConnected: true });
	let world: World;
	let account: any;
	let secondAccount: any;
	const run = (action: MapSlotRequest['action'], index = 0, name = 'A', revision = 0, actor = client) =>
		manageMapSlot(world, actor, { type: actor.map.type, action, index, name, revision });

	beforeEach(() => {
		const unused = {} as any;
		world = new World({ flags: {} } as any, town, { partyChanged: { subscribe() { } } } as any,
			unused, unused, unused, () => ({}), unused, unused);
		client.party = undefined;
		client.partyPermissions = undefined;
		client.useOwnMap = false;
		client.supporterLevel = 0;
		client.lastMapLoadOrSave = 0;
		client.map = findOrCreateMapForClient(world, 'island', client);
		account = { savedMap: 'legacy house', savedIsland: 'legacy island' };
		secondAccount = { savedMap: 'second house', savedIsland: 'second island' };
		other.lastMapLoadOrSave = 0;
		other.party = undefined;
		sandbox.stub(db, 'findAccount').callsFake(async id =>
			JSON.parse(JSON.stringify(id === client.accountId ? account : secondAccount)));
		sandbox.stub(db.Account, 'updateOne').callsFake(((filter: any, update: any) => ({
			exec: async () => {
				expect([client.accountId, other.accountId]).to.include(filter._id);
				Object.assign(filter._id === client.accountId ? account : secondAccount, update.$set);
				return { matchedCount: 1 };
			},
		})) as any);
	});
	afterEach(() => sandbox.restore());

	it('keeps live edits and personal slots separate through a leadership transfer', async () => {
		const party = { id: 'shared', leader: client, clients: [client, other], pending: [] };
		client.party = other.party = party;
		const island = client.map = other.map = findOrCreateMapForClient(world, 'island', client);
		const house = findOrCreateMapForClient(world, 'house', client);
		island.editingLocked = true;
		for (const map of [house, island]) {
			client.map = other.map = map;
			other.partyPermissions = PartyPermission.Save;
			client.lastMapLoadOrSave = other.lastMapLoadOrSave = 0;
			expect((await run('save')).message).equal('Saved.');
			expect((await run('save', 0, 'Personal', 0, other)).message).equal('Saved.');
		}
		world.setTile(island, 33, 22, TileType.Ice);
		const secondBefore = JSON.stringify(secondAccount);
		const before = JSON.stringify(account);
		const service = new PartyService(new NotificationService(), () => {});
		try {
			service.promoteLeader(client, other);
		} finally {
			service.dispose();
		}
		expect(party.leader).equal(other);
		expect(getTile(island, 33, 22)).equal(TileType.Ice);
		expect(JSON.stringify(secondAccount)).equal(secondBefore);
		expect(JSON.stringify(account)).equal(before);
		expect(findOrCreateMapForClient(world, 'island', other)).equal(island);
		expect(findOrCreateMapForClient(world, 'house', other)).equal(house);
		expect(island.editingLocked).true;
		expect((await run('list', 0, '', 0, other)).names).deep.equal(['Personal', '', '']);
		expect((await run('list')).names).deep.equal(['A', '', '']);
		client.lastMapLoadOrSave = 0;
		client.partyPermissions = 0;
		expect((await run('save', 0, 'B', 1)).message).contain('permission');
		expect((await run('load', 0, '', 1)).message).contain('permission');
		client.partyPermissions = PartyPermission.Load;
		expect((await run('load', 0, '', 1)).message).equal('Loaded.');
		expect(JSON.stringify(account)).equal(before);
		expect(JSON.stringify(secondAccount)).equal(secondBefore);
	});

	it('creates a clean live island without a free slot and restores saved scenery on load', async () => {
		const { map } = client;
		const tile = () => getTile(map, 33, 22);
		const original = tile();
		const startingObjects = map.state.building!.objects;
		const boat = map.regions.reduce((entities, region) => entities.concat(region.entities), [] as typeof map.regions[0]['entities'])
			.find(entity => entity.type === triggerBoat.type)!;
		expect(boat.interact).to.exist;
		world.setTile(map, 33, 22, TileType.Ice);
		world.toggleWall(map, 33, 22, TileType.WallH);
		await run('save');
		await run('clone', 0, 'B', 1);
		await run('clone', 0, 'C', 2);
		const saves = JSON.stringify(account);

		client.party = other.party = { id: client.accountId, leader: client } as any;
		other.map = map;
		expect((await run('new', 0, '', 0, other)).message).contain('leader');
		expect(tile()).equal(TileType.Ice);
		expect((await run('new')).message).contain('New island ready');
		expect(map.state.building).include({ objects: 0, walls: 0 });
		expect(world.getEntityById(boat.id)).equal(boat);
		expect(tile()).equal(original);
		expect(JSON.stringify(account)).equal(saves);

		client.lastMapLoadOrSave = 0;
		expect((await run('load', 0, '', 3)).message).equal('Loaded.');
		expect(tile()).equal(TileType.Ice);
		expect(map.state.building).include({ objects: startingObjects, walls: 1 });
	});

	it('lets a guest restore a personal island while the shared island stays locked', async () => {
		client.party = { id: 'group', leader: other } as any;
		client.useOwnMap = true;
		world.setTile(client.map, 33, 22, TileType.Wood);
		expect((await run('save')).revision).equal(1);
		client.lastMapLoadOrSave = 0;
		world.setTile(client.map, 33, 22, TileType.Ice);
		expect((await run('load', 0, '', 1)).message).equal('Loaded.');
		expect(getTile(client.map, 33, 22)).equal(TileType.Wood);
		client.useOwnMap = false;
		client.map = findOrCreateMapForClient(world, 'island', client);
		expect((await run('load', 0, '', 1)).message).contain('leader');
	});

	it('keeps three independent snapshots, separate map types and legacy saves', async () => {
		const tile = () => getTile(client.map, 33, 22);
		const paint = (type: TileType) => world.setTile(client.map, 33, 22, type);
		paint(TileType.Wood);
		expect((await run('save')).names).deep.equal(['A', '', '']);
		expect((await run('save', 1, 'B', 1)).message).contain('Wait');
		client.lastMapLoadOrSave = 0;
		paint(TileType.Ice);
		await run('save', 1, 'B', 1);
		expect((await run('clone', 0, 'Copy', 2)).index).equal(2);
		expect((await run('clone', 0, 'Another', 3)).message).contain('No free');
		expect((await run('rename', 2, ' C ', 3)).names).deep.equal(['A', 'B', 'C']);
		client.lastMapLoadOrSave = 0;
		expect((await run('load', 2, '', 4)).message).equal('Loaded.');
		expect(tile()).equal(TileType.Wood);
		paint(TileType.Water);
		client.lastMapLoadOrSave = 0;
		await run('save', 2, 'C', 4);
		for (const [index, type] of [TileType.Wood, TileType.Ice, TileType.Water].entries()) {
			client.lastMapLoadOrSave = 0;
			await run('load', index, '', 5);
			expect(tile()).equal(type);
		}
		expect((await run('delete', 1, '', 4)).message).contain('changed');
		expect((await run('delete', 1, '', 5)).names).deep.equal(['A', '', 'C']);
		client.map = findOrCreateMapForClient(world, 'house', client);
		expect((await run('list')).names).deep.equal(['', '', '']);
		expect(account).include({ savedMap: 'legacy house', savedIsland: 'legacy island' });
	});

	it('gates extra slots on the server and preserves them when a tier changes', async () => {
		for (const count of [3, 4, 6, 12, 21]) {
			expect((await run('list')).names).length(count);
			expect((await run('save', count)).message).equal('Invalid slot.');
			client.supporterLevel++;
		}
		await run('save', 20, 'Last');
		client.supporterLevel = 0;
		client.lastMapLoadOrSave = 0;
		expect((await run('list')).names).deep.equal(['', '', '']);
		expect((await run('delete', 20, '', 1)).message).equal('Invalid slot.');
		await run('save', 0, 'First', 1);
		client.supporterLevel = 4;
		expect((await run('list')).names![20]).equal('Last');
	});

	it('round trips the pine by key without adding an Expedition reward to a town map', async () => {
		const pine = world.addEntity(modeEntities.branchPine(32, 22), client.map);
		pine.state |= EntityState.Editable;
		expect((await run('save')).message).equal('Saved.');
		const saved = account.islandSlots.slots[0].data;
		expect(JSON.parse(saved).entities).to.deep.include({ type: 'expedition:branch_pine', x: 32, y: 22 });
		world.removeEntity(pine, client.map);
		client.lastMapLoadOrSave = 0;
		expect((await run('load', 0, '', 1)).message).equal('Loaded.');
		const restored = client.map.regions.flatMap(r => r.entities).filter(e => e.type === modeEntities.branchPine.type);
		expect(restored).length(1);
		expect(restored[0].id).not.equal(pine.id);
		expect(restored[0].colliders).deep.equal(pine.colliders);
		expect(restored[0].interact).undefined;
		expect(account.islandSlots.slots[0].data).equal(saved);
	});

	it('reports a missing key without changing a named slot or the live island', async () => {
		await run('save');
		const slot = account.islandSlots.slots[0];
		const old = slot.data;
		const data = JSON.parse(old);
		data.entities.push({ type: 'expedition:absent', x: 32, y: 22 });
		const missing = slot.data = JSON.stringify(data, null, 2);
		client.lastMapLoadOrSave = 0;
		world.setTile(client.map, 33, 22, TileType.Water);
		expect((await run('load', 0, '', 1)).message).equal('Missing map object "expedition:absent". Restore the matching build and retry.');
		expect(getTile(client.map, 33, 22)).equal(TileType.Water);
		expect(account.islandSlots.slots[0].data).equal(missing);
		expect(account.islandSlots.revision).equal(1);
		slot.data = missing.replace('expedition:absent', '<b>unknown</b>');
		expect((await run('load', 0, '', 1)).message).equal('Missing map object. Restore the matching build and retry.');
		slot.data = old;
		expect((await run('load', 0, '', 1)).message).equal('Loaded.');
	});

	it('checks account, instance, party leadership, index, names and corrupt data', async () => {
		expect((await run('save', -1)).message).contain('Invalid');
		expect((await run('save', 3)).message).contain('Invalid');
		expect((await run('save', 1, ' ')).message).contain('name');
		expect((await run('save', 1, 'x'.repeat(41))).message).contain('name');
		await run('save');
		client.lastMapLoadOrSave = 0;
		client.party = other.party = { id: client.accountId, leader: other } as any;
		other.map = client.map;
		expect((await run('list', 0, '', 0, other)).names).deep.equal(['', '', '']);
		expect((await run('load', 0, '', 1)).message).contain('leader');
		client.party = undefined;
		account.islandSlots.slots[0].data = 'broken';
		world.setTile(client.map, 33, 22, TileType.Water);
		expect((await run('load', 0, '', 1)).message).contain('Invalid');
		expect(getTile(client.map, 33, 22)).equal(TileType.Water);
		expect(account.islandSlots.slots[0].data).equal('broken');
		const pending = run('delete', 0, '', 1);
		client.map = findOrCreateMapForClient(world, 'house', client);
		expect((await pending).message).contain('changed');
		expect(account.islandSlots.slots[0].data).equal('broken');
	});
});
