import '../../lib';
import { STAMP } from '../../../generated/hash';
import { SinonStub, stub, assert, useFakeTimers } from 'sinon';
import { expect } from 'chai';
import { loginServers, servers } from '../../../server/internal';
import { pollServers } from '../../../server/polling';
import { toServerStateShort } from '../../../server/routes/api2';
import { createJoinGame, JoinGame } from '../../../server/api/game';
import { SERVER_VERSION_ERROR, VERSION_ERROR } from '../../../common/errors';
import { PatreonFlags } from '../../../common/adminInterfaces';
import { InternalGameServerState } from '../../../server/adminInterfaces';
import { delay, fromNow } from '../../../common/utils';
import { genObjectId, account } from '../../mocks';

describe('api game', () => {
	describe('joinGame()', () => {
		const valid = { ponyId: 'charid', serverId: 'serverid', version: '1', stamp: STAMP, url: 'http://foo.bar/' };
		let joinGame: JoinGame;
		let findCharacter: SinonStub;
		let join: SinonStub;
		let addOrigin: SinonStub;
		let hasInvites: SinonStub;
		let server: InternalGameServerState;

		beforeEach(() => {
			findCharacter = stub();
			join = stub();
			addOrigin = stub();
			hasInvites = stub();
			server = { state: { settings: {}, stamp: STAMP }, api: { state: stub().resolves({ stamp: STAMP }) } } as any;
			const findServer = stub();
			findServer.withArgs('serverid').returns(server);

			joinGame = createJoinGame(
				findServer, { version: '1', host: 'http://foo.bar/', debug: false, local: false }, findCharacter,
				join, addOrigin, hasInvites);
		});

		it('returns join token', async () => {
			const a = account({ _id: genObjectId() });
			const character = {} as any;
			findCharacter.withArgs('charid').returns(character);
			join.withArgs(server, a, character).returns('tokenid');

			await expect(joinGame(a, valid, {} as any))
				.eventually.eql({ token: 'tokenid' });
		});

		it('resolves if meets server requirement', async () => {
			server.state.require = 'sup2';
			const a = account({ _id: genObjectId(), patreon: PatreonFlags.Supporter2 });
			const character = {} as any;
			findCharacter.withArgs('charid').returns(character);
			join.withArgs(server, a, character).returns('tokenid');

			await joinGame(a, valid, {} as any);
		});

		it('resolves if meets server requirement (supporter 4)', async () => {
			server.state.require = 'sup4';
			const a = account({ _id: genObjectId(), patreon: PatreonFlags.Supporter4 });
			const character = {} as any;
			findCharacter.withArgs('charid').returns(character);
			join.withArgs(server, a, character).returns('tokenid');

			await joinGame(a, valid, {} as any);
		});

		it('resolves if meets server requirement (invited)', async () => {
			server.state.require = 'inv';
			const a = account({ _id: genObjectId() });
			const character = {} as any;
			findCharacter.withArgs('charid').returns(character);
			hasInvites.resolves(true);
			join.withArgs(server, a, character).returns('tokenid');

			await joinGame(a, valid, {} as any);
		});

		it('adds origin to account', async () => {
			const a = account({ _id: genObjectId() });
			const origin = {} as any;
			findCharacter.withArgs('charid').returns({});

			await joinGame(a, valid, origin);

			assert.calledWith(addOrigin, a, origin);
		});

		it('returns alert if has account alert', async () => {
			const a = account({ _id: genObjectId(), alert: { message: 'test alert', expires: fromNow(9999) } });
			const origin = {} as any;
			findCharacter.withArgs('charid').returns({});

			const result = await joinGame(a, valid, origin);

			expect(result).eql({ alert: 'test alert' });
		});

		it('does not returl alert if alredy has alert', async () => {
			const a = account({ _id: genObjectId(), alert: { message: 'test alert', expires: fromNow(9999) } });
			const origin = {} as any;
			const character = {} as any;
			findCharacter.withArgs('charid').returns(character);
			join.withArgs(server, a, character).returns('tokenid');

			const result = await joinGame(a, { ...valid, alert: 'y' }, origin);

			expect(result).eql({ token: 'tokenid' });
		});

		it('rejects if passed version is different than server version', async () => {
			await expect(joinGame(account({ _id: genObjectId() }), { ...valid, version: '2' }, {} as any))
				.rejectedWith(VERSION_ERROR);
			assert.notCalled(hasInvites);
			assert.notCalled(findCharacter);
			assert.notCalled(addOrigin);
			assert.notCalled(join);
		});

		it('rejects a missing, malformed or outdated page stamp before touching a session', async () => {
			const player = account({ _id: genObjectId() });

			for (const stamp of [undefined, null, STAMP + 1, String(STAMP), [STAMP]]) {
				await expect(joinGame(player, { ...valid, stamp: stamp as any }, {} as any)).rejectedWith(VERSION_ERROR);
			}

			assert.notCalled(hasInvites);
			assert.notCalled(findCharacter);
			assert.notCalled(addOrigin);
			assert.notCalled(join);
		});

		it('checks the first Play status immediately and refreshes it once per second after a restart', async () => {
			const state = stub().resolves({ dead: false, stamp: STAMP });
			state.onSecondCall().rejects(new Error('game stopped'));
			state.onThirdCall().resolves({ dead: false, stamp: STAMP + 1 });
			server.state.dead = true;
			server.api.state = state;
			const clock = useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
			const login = loginServers.splice(0);
			const games = servers.splice(0, servers.length, server);
			try {
				pollServers();
				await clock.tickAsync(0);
				assert.calledOnce(state);
				expect(toServerStateShort(server)).include({ offline: false, incompatible: false });
				await clock.tickAsync(999);
				assert.calledOnce(state);
				await clock.tickAsync(1);
				expect(toServerStateShort(server)).include({ offline: true, incompatible: false });
				await clock.tickAsync(1000);
				expect(toServerStateShort(server)).include({ offline: true, incompatible: true });
				await clock.tickAsync(1000);
				expect(toServerStateShort(server)).include({ offline: false, incompatible: false });
				assert.callCount(state, 4);
			} finally {
				servers.splice(0, servers.length, ...games);
				loginServers.push(...login);
				clock.restore();
			}
		});

		it('reports incompatible games as unavailable and clears the flag after a matching restart', () => {
			for (const stamp of [undefined, STAMP + 1]) {
				server.state.stamp = stamp;
				expect(toServerStateShort(server)).include({ offline: true, incompatible: true });
			}
			server.state.stamp = STAMP;
			expect(toServerStateShort(server)).include({ offline: false, incompatible: false });
			server.state.dead = true;
			expect(toServerStateShort(server)).include({ offline: true, incompatible: false });
		});

		it('checks the current game process before replacing a session even when cached state matches', async () => {
			const player = account({ _id: genObjectId() });
			findCharacter.resolves({});
			const state = server.api.state as SinonStub;
			state.onFirstCall().resolves({ stamp: STAMP + 1 });
			state.onSecondCall().resolves({});
			join.resolves('new');

			await expect(joinGame(player, valid, {} as any)).rejectedWith(SERVER_VERSION_ERROR);
			await expect(joinGame(player, valid, {} as any)).rejectedWith(SERVER_VERSION_ERROR);
			assert.notCalled(addOrigin);
			assert.notCalled(join);
			expect(await joinGame(player, valid, {} as any)).deep.equal({ token: 'new' });
		});

		it('rejects if passed url is different than server url', async () => {
			await expect(joinGame(account({ _id: genObjectId() }), { ...valid, url: 'http://im.invalid/' }, {} as any))
				.rejectedWith('Invalid data');
		});

		it('rejects malformed URLs before saving a character or issuing a token', async () => {
			await expect(joinGame(account({ _id: genObjectId() }), { ...valid, url: 'invalid' }, {} as any))
				.rejectedWith('Invalid data');
			assert.notCalled(findCharacter);
			assert.notCalled(join);
		});

		it('rejects if server is not found', async () => {
			await expect(joinGame(account({ _id: genObjectId() }), { ...valid, serverId: 'doesnotexist' }, {} as any))
				.rejectedWith('Invalid data');
		});

		it('rejects if server is offline', async () => {
			server.state.settings.isServerOffline = true;

			await expect(joinGame(account({ _id: genObjectId() }), valid, {} as any))
				.rejectedWith('Server is offline');
		});

		it('rejects if server is restricted', async () => {
			server.state.require = 'mod';

			await expect(joinGame(account({ _id: genObjectId() }), valid, {} as any))
				.rejectedWith('Server is restricted');
		});

		it('rejects if character ID is missing', async () => {
			await expect(joinGame(
				account({ _id: genObjectId() }), { ...valid, ponyId: undefined as any }, {} as any))
				.rejectedWith('Invalid data');
		});

		it('rejects if character ID is not string', async () => {
			await expect(joinGame(
				account({ _id: genObjectId() }), { ...valid, ponyId: { foo: 'bar' } as any }, {} as any))
				.rejectedWith('Invalid data');
		});

		it('rejects if character does not exist', async () => {
			await expect(joinGame(
				account({ _id: genObjectId() }), valid, {} as any))
				.rejectedWith('Character does not exist');
		});

		it('rejects if already joining', async () => {
			findCharacter.withArgs('charid').returns({});
			join.returns(new Promise(() => { }));
			const _id = genObjectId();

			joinGame(account({ _id }), valid, {} as any);

			await delay(1);
			await expect(joinGame(account({ _id }), valid, {} as any))
				.rejectedWith('Already waiting for join request');
		});

		it('keeps the active join lock when a stale tab or a second join is rejected', async () => {
			const player = account({ _id: genObjectId() });
			const request = (version: string) => joinGame(player, { ...valid, version }, {} as any);
			findCharacter.returns({});
			let complete!: (token: string) => void;
			join.onFirstCall().returns(new Promise<string>(resolve => complete = resolve));
			join.returns('next');

			const first = request('1');
			await delay(1);
			await expect(request('2')).rejectedWith(VERSION_ERROR);
			await expect(request('1')).rejectedWith('Already waiting for join request');
			await expect(request('1')).rejectedWith('Already waiting for join request');
			assert.calledOnce(findCharacter);
			assert.calledOnce(addOrigin);
			assert.calledOnce(join);

			complete('first');
			expect(await first).deep.equal({ token: 'first' });
			expect(await request('1')).deep.equal({ token: 'next' });
		});

		it('does not reject if other client is already joining', async () => {
			findCharacter.withArgs('charid').returns({});
			findCharacter.withArgs('charid2').returns({});
			join.returns(new Promise(() => { }));
			join.returns('tokenid');

			joinGame(account({ _id: genObjectId() }), { ...valid, ponyId: 'charid2' }, {} as any);

			await delay(1);
			await expect(joinGame(account({ _id: genObjectId() }), valid, {} as any))
				.eventually.eql({ token: 'tokenid' });
		});

		it('rejects if joining is blocked', async () => {
			server.state.settings.blockJoining = true;
			findCharacter.withArgs('charid').returns({});

			await expect(joinGame(account({ _id: genObjectId() }), valid, {} as any))
				.rejectedWith('Cannot join to the server');
		});
	});
});
