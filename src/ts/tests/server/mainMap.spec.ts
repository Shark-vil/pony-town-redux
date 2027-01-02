import { expect } from 'chai';
import sinon from 'sinon';
import { Holiday, Season, TileType } from '../../common/interfaces';
import { getTile } from '../../common/worldMap';
import { Account } from '../../server/db';
import { worldForTemplates } from '../../server/mapUtils';
import { buildGiftsLeadersMessage, createMainMap } from '../../server/maps/mainMap';
import { createIslandMap } from '../../server/maps/islandMap';
import { getMapInfo } from '../../server/serverMap';

describe('built-in wooden decks', () => {
	it('keeps deck footprints on walkable bridge and pier tiles without covering adjacent water', () => {
		const world = { ...worldForTemplates, season: Season.Spring, holiday: Holiday.None };
		const town = createMainMap(world);
		const island = createIslandMap(world, false);
		expect(getTile(town, 111, 38)).equal(TileType.WalkableWater);
		expect(getTile(town, 8, 73)).equal(TileType.WalkableWater);
		expect(getTile(town, 8, 76)).equal(TileType.Water);
		expect(getTile(island, 45, 21)).equal(TileType.WalkableWater);
		expect(getTile(island, 45, 17)).equal(TileType.Water);
		expect(getMapInfo(town).woodenDecks).deep.include({ x: 110, y: 37, w: 3, h: 3 });
		expect(getMapInfo(island).woodenDecks).deep.include({ x: 40, y: 18, w: 8, h: 4 });
	});
});

describe('mainMap seasonal leaderboard', () => {
	const sandbox = sinon.createSandbox();
	afterEach(() => sandbox.restore());

	it('builds leaderboard message with top 3 accounts', async () => {
		const fake = [
			{ _id: '1', name: 'Player 1', state: { gifts: 200 } },
			{ _id: '2', name: 'Player 2', state: { gifts: 150 } },
			{ _id: '3', name: 'Player 3', state: { gifts: 100 } },
		];

		// Stub DB chain: Account.find(...).select(...).sort(...).limit(...).lean().exec()
		const exec = sandbox.stub().resolves(fake as any);
		const lean = sandbox.stub().returns({ exec });
		const limit = sandbox.stub().returns({ lean });
		const sort = sandbox.stub().returns({ limit });
		const select = sandbox.stub().returns({ sort });
		const find = sandbox.stub(Account, 'find').returns({ select } as any);

		const msg = await buildGiftsLeadersMessage();

		expect(msg).to.include('ТОП 3 ИГРОКОВ');
		expect(msg).to.include('Player 1');
		expect(msg).to.include('200');

		expect(find.calledOnce).true;
		sinon.assert.calledWithExactly(sort, { 'state.gifts': -1 });
		sinon.assert.calledWithExactly(limit, 3);
	});
});
