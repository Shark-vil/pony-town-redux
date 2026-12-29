import '../lib';
import { expect } from 'chai';
import { ActivatedRoute, Router } from '@angular/router';
import { AdminAccounts } from '../../components/admin/admin-accounts/admin-accounts';
import { AccountFlags, CharacterFlags } from '../../common/adminInterfaces';
import { AdminAccountDetails } from '../../components/admin/admin-account-details/admin-account-details';
import { assert, createSandbox, SinonFakeTimers, stub } from 'sinon';
import * as sockets from 'ag-sockets/dist/browser';
import * as data from '../../client/data';
import { ClientAdminActions } from '../../client/clientAdminActions';
import { parsePonies } from '../../client/adminFormatting';
import { AdminCharacter, AdminModel } from '../../components/services/adminModel';
import { StorageService } from '../../components/services/storageService';
import { mock } from '../mocks';

describe('AdminModel', () => {
	const sandbox = createSandbox();
	let model: AdminModel;
	let storage: StorageService;
	let client: ClientAdminActions;
	let clock: SinonFakeTimers;
	const connect = stub();
	const disconnect = stub();
	const getPonyInfo = stub();
	const trustHtml = stub();
	const previous = (global as any).window;

	beforeEach(() => {
		clock = sandbox.useFakeTimers();
		connect.reset();
		disconnect.reset();
		getPonyInfo.reset();
		trustHtml.reset();
		const socket = { connect, disconnect, server: { getPonyInfo, getSignedAccount: stub().resolves({}) } } as any;
		sandbox.stub(data, 'socketOptions').returns({ hash: 1729, client: [], server: [] });
		sandbox.stub(sockets, 'createClientSocket').returns(socket);
		(global as any).window = { Notification: { permission: 'default', requestPermission: stub() } };
		storage = mock(StorageService);
		model = new AdminModel({ bypassSecurityTrustHtml: trustHtml } as any, storage,
			{ run: (f: () => void) => f() } as any);
		sandbox.stub(model, 'updateTitle');
		client = socket.client;
	});

	afterEach(() => {
		model.stop();
		sandbox.restore();
		(global as any).window = previous;
	});

	it('asks once from the bell, never on connect, and honors the stored choice only with permission', async () => {
		const api = (global as any).window.Notification;
		const get = sandbox.stub(storage, 'getItem').withArgs('admin-notifications').returns('true');
		const save = sandbox.stub(storage, 'setItem');
		client.connected();
		await model.accountPromise;
		assert.notCalled(api.requestPermission);
		expect(model.notifications).false;

		api.requestPermission.resolves('granted');
		const pending = model.toggleNotifications();
		assert.calledOnce(api.requestPermission);
		model.toggleNotifications();
		assert.notCalled(save);
		api.permission = 'granted';
		await pending;
		assert.calledOnceWithExactly(save, 'admin-notifications', 'true');
		expect(model.notifications).true;
		await model.toggleNotifications();
		assert.calledWithExactly(save, 'admin-notifications', 'false');
		get.returns('false');
		await model.toggleNotifications();
		assert.calledThrice(save);
		assert.calledOnce(api.requestPermission);
	});

	it('keeps notifications off after cancellation, rejection, denial or an unavailable API', async () => {
		const api = (global as any).window.Notification;
		const save = sandbox.stub(storage, 'setItem');
		api.requestPermission.onFirstCall().resolves('default').onSecondCall().rejects(new Error('unavailable'));
		await model.toggleNotifications();
		await model.toggleNotifications();
		api.permission = 'denied';
		await model.toggleNotifications();
		(global as any).window.Notification = undefined;
		await model.toggleNotifications();
		assert.calledTwice(api.requestPermission);
		assert.notCalled(save);
		expect(model.notifications).false;
	});

	it('ignores a grant received after the admin model stops', async () => {
		const save = sandbox.stub(storage, 'setItem');
		(global as any).window.Notification.requestPermission.resolves('granted');
		const pending = model.toggleNotifications();
		model.stop();
		await pending;
		assert.notCalled(save);
	});

	it('waits for the signed admin before requesting the first account page', async () => {
		const find = sandbox.stub(model, 'findAccounts').resolves({ accounts: [], totalItems: 0, page: 0 });
		const list = new AdminAccounts(model, mock(Router));
		list.ngOnInit();
		list.currentPage = 1;
		assert.notCalled(find);

		client.connected();
		await model.accountPromise;
		assert.calledOnce(find);
		assert.calledWithMatch(find, { page: 0 });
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

	it('decodes the raw event before formatting and trusting the escaped description', () => {
		const base = new Date(1000).toISOString();
		const desc = '<b>Test</b>';
		const trusted = {};
		trustHtml.returns(trusted);
		model['liveEvents'].read({
			base: { updatedAt: base, createdAt: base }, deletes: [], more: false,
			updates: [['1', 20, 10, 'warning', 'test', 'Message', desc, 3]],
		});
		expect(model.events).lengthOf(1);
		expect(model.events[0]).include({ _id: '1', message: 'Message', desc, count: 3, descHTML: trusted });
		expect(model.events[0].updatedAt.getTime()).equal(1020);
		assert.calledOnce(trustHtml);
		assert.calledWithExactly(trustHtml, '&lt;b&gt;Test&lt;/b&gt;');
	});

	it('adds a local character preview to a fetched record', async () => {
		const pony: AdminCharacter = { _id: 'p', account: 'a', name: 'Fox', flags: CharacterFlags.None, updatedAt: new Date(0) };
		const response = { info: 'GAESNFYkgRhgAA==', lastUsed: 123, creator: 'a' };
		getPonyInfo.resolves(response);
		await model.getPonyInfo(pony);

		assert.calledOnce(getPonyInfo);
		assert.calledWithExactly(getPonyInfo, pony._id);
		expect(pony.ponyInfo).include({ coatFill: '123456', eyelashes: 1 });
		expect(pony.lastUsed).eql(new Date(123));
		expect(pony.info).equal(response.info);
		expect(response).not.to.have.property('ponyInfo');
	});
});

describe('Admin account details', () => {
	it('keeps the original ten cleanup targets after showing more duplicates', async () => {
		const duplicates = Array.from({ length: 12 }, (_, i) => ({ account: String(i + 1) }));
		const clear = stub().resolves();
		const list = { subscribe: () => ({ unsubscribe() {} }) };
		const model = mock(AdminModel, {
			getAllDuplicates: stub().resolves(duplicates), getAccount: stub().resolves(),
			accountAuths: list, accountOrigins: list, clearOriginsForAccounts: clear,
		});
		const details = new AdminAccountDetails(mock(ActivatedRoute), model);
		const refreshDetails = stub(details, 'refreshDetails');
		try {
			details['id'] = 'a';
			details.account = {
				_id: 'a', name: 'Fox', roles: [], note: '', origins: [], flags: AccountFlags.None,
				updatedAt: new Date(0), lastVisit: new Date(0), characterCount: 0,
			};
			details.refresh();
			await Promise.resolve();
			details.duplicatesLimit = 12;
			expect(details.duplicatesLimit).equal(12);
			details.clearOriginsFromDuplicates();

			assert.calledOnce(clear);
			assert.calledWithExactly(clear, duplicates.slice(0, 10).map(d => d.account), { old: true });
			await Promise.resolve();
		} finally {
			refreshDetails.restore();
			details.ngOnDestroy();
		}
	});
});

describe('Removed character records', () => {
	it('keeps names and info from matching removal records only', () => {
		const id = 'abcdef0123456789abcdef01';
		const log = [
			'[system] removed pony [invalid] "Ignore" 111',
			'[system] removed pony [' + id + '] "River Fox" abc=',
			'[system] removed pony [1234567890abcdef12345678] "Second" def=',
		].join('\n');
		expect(parsePonies(log, [id])).deep.equal([{ id, name: 'River Fox', info: 'abc=' }]);
		expect(parsePonies(log).map(x => x.name)).deep.equal(['River Fox', 'Second']);
	});
});
