import { stubClass } from '../lib';
import { ErrorHandler } from '@angular/core';
import { assert, createSandbox, SinonFakeTimers, stub } from 'sinon';
import { expect } from 'chai';
import { Subject } from 'rxjs';
import * as sockets from 'ag-sockets/dist/browser';
import * as data from '../../client/data';
import * as loop from '../../client/gameLoop';
import { CONNECTION_ERROR, SERVER_VERSION_ERROR, VERSION_ERROR } from '../../common/errors';
import { ClientSocketService, GameService } from '../../components/services/gameService';
import { Model } from '../../components/services/model';
import { PonyTownGame } from '../../client/game';
import { ErrorReporter } from '../../components/services/errorReporter';
import { StorageService } from '../../components/services/storageService';
import { mock } from '../mocks';

describe('GameService', () => {
	const sandbox = createSandbox();
	let clock: SinonFakeTimers;
	let gameService: GameService;
	const model = stubClass(Model);
	const game = stubClass(PonyTownGame);
	const storage = stubClass(StorageService);

	beforeEach(() => {
		clock = sandbox.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
		sandbox.stub(data, 'socketOptions').returns({ hash: 1729, client: [], server: [] });
		model.savePony.reset();
		model.join.reset();
		model.status.reset();
		model.account = undefined;
		game.release.reset();
		game.onLeft = new Subject<void>();
		storage.setBoolean.reset();
		const zone = {
			run: (f: () => void) => f(),
			runOutsideAngular: (f: () => void) => f(),
		};
		gameService = new GameService(
			model as any, game as any, zone as any, mock(ErrorHandler), mock(ErrorReporter), storage as any);
		gameService.server = { id: 'serverid' } as any;
	});

	afterEach(() => sandbox.restore());

	it('rejects a stale join once and blocks retries until reload', async () => {
		model.join.rejects(new Error(VERSION_ERROR));
		await expect(gameService.join('ponyid')).rejectedWith(VERSION_ERROR);
		clock.tick(10000);
		expect(gameService.versionError).true;
		expect(gameService.joining).false;
		await gameService.join('ponyid');
		assert.calledOnce(model.join);
		assert.calledWith(model.join, { serverId: 'serverid', stamp: 1729, version: data.version }, 'ponyid');
		assert.calledOnce(game.release);
	});

	it('keeps other servers playable and recovers on a short poll when one game needs an update', async () => {
		const demo = gameService.server!;
		gameService.servers = [demo];
		model.account = { roles: [], settings: {} } as any;
		model.savePony.rejects(new Error(SERVER_VERSION_ERROR));
		await expect(gameService.join()).rejectedWith(SERVER_VERSION_ERROR);
		clock.tick(0);
		expect(gameService.versionError).false;
		expect(demo).include({ incompatible: true, offline: true });
		await gameService.join();
		assert.calledOnce(model.savePony);
		gameService.server = { id: 'town', offline: false } as any;
		model.join.resolves({ alert: 'confirm' });
		await gameService.join('ponyid');
		assert.calledOnce(model.join);
		model.status.resolves({ version: data.version, servers: [{ id: demo.id, offline: false, incompatible: false, online: 0 }] });
		await Promise.resolve();
		clock.tick(500);
		await Promise.resolve();
		expect(demo).include({ incompatible: false, offline: false });
	});

	it('passes the same contract to the Play save and token request', async () => {
		const target = { serverId: 'serverid', version: data.version, stamp: 1729 };
		sandbox.stub(model, 'pony').get(() => ({ id: '', name: 'Test', info: '' }));
		model.savePony.resolves({ id: 'new-pony', name: 'Test', info: '' });
		model.join.resolves({ alert: 'confirm' });

		await gameService.join();

		assert.calledWithExactly(model.savePony, model.pony, false, target);
		assert.calledWithExactly(model.join, target, 'new-pony');
		assert.callOrder(model.savePony, model.join);
		expect(model.accountAlert).equal('confirm');
		expect(gameService.joining).false;
	});

	it('does not request a token when the server rejects the Play save or the player cancels it', async () => {
		model.savePony.resolves({ id: 'pony', name: 'Test', info: '' });
		const saving = gameService.join();
		gameService.leave('Cancelled joining');
		await saving;
		clock.tick(0);
		assert.notCalled(model.join);

		model.savePony.rejects(new Error(VERSION_ERROR));
		await expect(gameService.join()).rejectedWith(VERSION_ERROR);
		expect(gameService.versionError).true;
		assert.notCalled(model.join);
	});

	async function pendingJoin() {
		const cancel = stub();
		const disconnect = stub();
		const socket = { supportsBinary: true, isConnected: false, disconnect } as any as ClientSocketService;
		const connecting = new Promise<void>(resolve => socket.connect = resolve);
		model.join.resolves({ token: 'token' });
		game.release.callsFake(() => socket.disconnect());
		sandbox.stub(sockets, 'createClientSocket').returns(socket);
		sandbox.stub(loop, 'startGameLoop').returns({ started: Promise.resolve(), cancel });

		const joining = gameService.join('ponyid');
		await connecting;
		return { joining, socket, cancel, disconnect };
	}

	it('ends a pending join when the initial socket reports a stale version', async () => {
		const { joining, socket, cancel, disconnect } = await pendingJoin();
		socket.client.invalidVersion();
		await expect(joining).rejectedWith(VERSION_ERROR);
		clock.tick(12000);
		expect(gameService.joining).false;
		expect(gameService.versionError).true;
		assert.calledOnce(cancel);
		assert.calledOnce(disconnect);
		assert.calledOnce(game.release);
	});

	it('stops retrying an expired token and resumes version checks after an unconfirmed timeout', async () => {
		const { joining, cancel, disconnect } = await pendingJoin();
		model.account = { roles: [], settings: {} } as any;
		model.status.rejects(new Error(VERSION_ERROR));
		clock.tick(9999);
		assert.notCalled(disconnect);
		assert.notCalled(model.status);
		expect(gameService.joining).true;
		clock.tick(1);
		await expect(joining).rejectedWith(CONNECTION_ERROR);
		clock.tick(0);
		expect(gameService.joining).false;
		expect(gameService.versionError).false;
		assert.calledOnce(cancel);
		assert.calledOnce(disconnect);
		assert.calledOnce(game.release);

		clock.tick(10000);
		await new Promise(resolve => process.nextTick(resolve));
		expect(gameService.versionError).true;
		clock.tick(20000);
		assert.calledOnce(model.status);
	});

	it('keeps a successful connection open past the initial deadline', async () => {
		const { joining, cancel, disconnect } = await pendingJoin();
		clock.tick(9999);
		gameService.joined();
		await joining;
		clock.tick(12000);
		expect(gameService.playing).true;
		expect(gameService.joining).false;
		assert.notCalled(cancel);
		assert.notCalled(disconnect);
		assert.notCalled(game.release);
	});

	it('releases a cancelled handshake once and clears the deadline', async () => {
		const { joining, cancel, disconnect } = await pendingJoin();
		gameService.leave('Cancelled joining');
		await expect(joining).rejectedWith(/^Cancelled/);
		clock.tick(12000);
		expect(gameService.joining).false;
		expect(gameService.versionError).false;
		assert.calledOnce(cancel);
		assert.calledOnce(disconnect);
		assert.calledOnce(game.release);
	});

	it('notices a newer release on the next status poll even if the old token is gone', async () => {
		model.account = { roles: [], settings: {} } as any;
		model.status.resolves({ version: 'different-version', servers: [] });
		await Promise.resolve();
		clock.tick(500);
		await Promise.resolve();
		expect(gameService.versionError).true;
		await new Promise(resolve => process.nextTick(resolve));
		clock.tick(20000);
		assert.calledOnce(model.status);
	});

	it('ends a stale reconnect and cancels the disconnect timeout', () => {
		const left = stub();
		game.onLeft.subscribe(left);
		gameService.joined();
		clock.tick(0);
		expect(gameService.playing).true;
		gameService.disconnected();
		gameService.invalidVersion();
		clock.tick(0);
		expect(gameService.playing).false;
		expect(gameService.versionError).true;
		assert.calledWith(storage.setBoolean, 'playing', false);
		assert.calledOnce(left);
		clock.tick(12000);
		assert.calledOnce(game.release);
		assert.calledOnce(left);
	});

	describe('leave()', () => {
		it('calls left()', () => {
			const left = stub(gameService, 'left');

			gameService.leave('test');

			assert.calledOnce(left);
		});
	});
});
