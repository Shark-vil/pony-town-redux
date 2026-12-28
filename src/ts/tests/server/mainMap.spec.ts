import { expect } from 'chai';
import * as sinon from 'sinon';
import { Account } from '../../server/db';
import { buildGiftsLeadersMessage } from '../../server/maps/mainMap';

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
