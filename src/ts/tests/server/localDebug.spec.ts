import '../lib';
import { town } from '../../server/maps/town';
import { expect } from 'chai';
import { createSandbox } from 'sinon';
import { LocalDebug } from '../../server/localDebug';
import * as db from '../../server/db';
import * as config from '../../server/config';
import { mockClient } from '../mocks';
import { World } from '../../server/world';
import { createServerMap } from '../../server/serverMap';
import { IClient } from '../../server/serverInterfaces';
import { ChatType } from '../../common/interfaces';
import { createRunCommand } from '../../server/commands';

describe('Local owner tools', () => {
	const sandbox = createSandbox();
	let client: IClient;
	let world: World;
	let debug: LocalDebug;
	beforeEach(() => {
		sandbox.stub(config, 'localHost').value(true);
		client = mockClient({ isConnected: true, isMod: true });
		client.account.roles = ['owner'];
		sandbox.stub(db, 'findAccount').resolves(client.account);
		const unused = {} as any;
		world = new World({ flags: { localDebug: true } } as any, town, { partyChanged: { subscribe() { } } } as any,
			unused, unused, unused, () => ({}), unused, unused);
		client.map = createServerMap('main', 0, 2, 2);
		world.maps.push(client.map);
		debug = new LocalDebug(client, world);
	});
	afterEach(() => sandbox.restore());

	it('requires a local flag and a current owner on both entry and restore', async () => {
		world.featureFlags.localDebug = false;
		expect((await debug.run({ action: 'state' })).code).equal('denied');
		world.featureFlags.localDebug = true;
		client.account.roles = ['admin'];
		expect((await debug.run({ action: 'state' })).code).equal('denied');
		client.account.roles = ['owner'];
		await debug.run({ action: 'mode', mode: 'player' });
		(db.findAccount as any).resolves({ roles: [] });
		expect((await debug.run({ action: 'mode', mode: 'admin' })).code).equal('denied');
		expect(client.isMod).false;
	});

	it('drops mod and owner command access and speed until restored', async () => {
		const run = createRunCommand({} as any, [{ names: ['test'], handler() { }, help: '', role: 'owner' }]);
		expect((await debug.run({ action: 'speed', value: 4 })).speed).equal(4);
		expect((await debug.run({ action: 'mode', mode: 'player' })).mode).equal('player');
		expect(client.isMod).false;
		expect(client.pony.speedMultiplier).equal(1);
		expect(run(client, 'test', '', ChatType.Say, undefined, {})).false;
		expect((await debug.run({ action: 'go', destination: 'house' })).code).equal('denied');
		expect(client.account.roles).deep.equal(['owner']);
		await debug.run({ action: 'mode', mode: 'admin' });
		expect(client.isMod).true;
		expect(run(client, 'test', '', ChatType.Say, undefined, {})).true;
	});

	it('rejects invalid positions, overlapping requests and stale returns', async () => {
		for (const x of [NaN, Infinity, -1, client.map.width])
			expect((await debug.run({ action: 'tp', x, y: 1 })).code).equal('blocked');
		const travel = debug.run({ action: 'go', destination: 'island' });
		expect((await debug.run({ action: 'state' })).code).equal('busy');
		const arrive = () => {
			const transfer = world.mapSwitchQueue.shift()!;
			client.map = transfer.map;
			client.isSwitchingMap = false;
			debug.ready();
		};
		arrive();
		expect((await travel).map).equal('island');
		expect(client.map.instance).equal(client.accountId);
		const house = debug.run({ action: 'go', destination: 'house' });
		await Promise.resolve();
		arrive();
		expect((await house).map).equal('house');
		client.party = { id: 'new-party' } as any;
		expect((await debug.run({ action: 'back' })).code).equal('no-return');
	});
});
