import '../lib';
import { expect } from 'chai';
import { assert, createSandbox, SinonFakeTimers, stub } from 'sinon';
import * as sockets from 'ag-sockets/dist/browser';
import * as data from '../../client/data';
import { ClientAdminActions } from '../../client/clientAdminActions';
import { AdminModel } from '../../components/services/adminModel';
import { StorageService } from '../../components/services/storageService';
import { mock } from '../mocks';

describe('AdminModel connection', () => {
	const sandbox = createSandbox();
	let model: AdminModel;
	let client: ClientAdminActions;
	let clock: SinonFakeTimers;
	const connect = stub();
	const disconnect = stub();
	const previous = (global as any).window;

	beforeEach(() => {
		clock = sandbox.useFakeTimers();
		connect.reset();
		disconnect.reset();
		const socket = { connect, disconnect, server: { getSignedAccount: stub().resolves({}) } } as any;
		sandbox.stub(data, 'socketOptions').returns({ hash: 1729, client: [], server: [] });
		sandbox.stub(sockets, 'createClientSocket').returns(socket);
		(global as any).window = { Notification: { requestPermission: stub() } };
		model = new AdminModel({} as any, mock(StorageService), { run: (f: () => void) => f() } as any);
		sandbox.stub(model, 'updateTitle');
		client = socket.client;
	});

	afterEach(() => {
		model.stop();
		sandbox.restore();
		(global as any).window = previous;
	});

	it('offers a retry without claiming a stale version when the initial token is no longer valid', () => {
		assert.calledOnce(connect);
		clock.tick(9999);
		assert.notCalled(disconnect);
		clock.tick(1);
		expect(model.connectionFailed).true;
		expect(model.versionError).false;
		assert.calledOnce(disconnect);
	});

	it('clears both deadlines after a successful handshake and a short interruption', () => {
		clock.tick(9999);
		client.connected();
		clock.tick(20000);
		client.disconnected();
		clock.tick(9999);
		client.connected();
		clock.tick(20000);
		assert.notCalled(disconnect);
		expect(model.connectionFailed).false;
		expect(model.versionError).false;
	});

	it('shows only the version notice after a stale reconnect', () => {
		client.connected();
		client.disconnected();
		client.invalidVersion();
		clock.tick(20000);
		expect(model.versionError).true;
		expect(model.connectionFailed).false;
		assert.calledOnce(disconnect);
	});

	it('stops reconnecting and polling after losing the admin token on process replacement', async () => {
		const poll = sandbox.stub(model, 'checkDuplicateEntries');
		const events = sandbox.stub((model as any).liveEvents, 'live');
		client.connected();
		await Promise.resolve();
		clock.tick(100);
		assert.calledOnce(events);
		client.disconnected();
		clock.tick(10000);
		expect(model.connectionFailed).true;
		expect(model.versionError).false;
		client.disconnected();
		clock.tick(3600000);
		assert.notCalled(poll);
		assert.calledOnce(disconnect);
	});
});
