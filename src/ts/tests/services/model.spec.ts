import { stubClass, resetStubMethods } from '../lib';
import { Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { expect } from 'chai';
import { assert, match, stub } from 'sinon';
import { mock } from '../mocks';
import { from, throwError } from 'rxjs';
import { Model } from '../../components/services/model';
import { ErrorReporter } from '../../components/services/errorReporter';
import { version } from '../../client/data';
import { HASH } from '../../generated/hash';
import { NAME_ERROR, VERSION_ERROR } from '../../common/errors';
import { StorageService } from '../../components/services/storageService';

describe('Model character data', () => {
	it('keeps the decoded preview local when saving and reopening a character', async () => {
		const post = stub().returns(from([undefined]));
		const model = new Model(mock(HttpClient, { post }), mock(Router), mock(StorageService), mock(ErrorReporter));
		await model.accountPromise;
		model.account = { id: 'id', name: 'name' } as any;
		const pony = model.pony;
		pony.id = 'pony';
		pony.name = 'Test';
		pony.ponyInfo!.mane!.type = 3;
		post.callsFake((_url: string, body: any) => from([body.pony]));

		await model.savePony(pony);

		const [url, body] = post.lastCall.args;
		expect(url).equal('/api/pony/save');
		expect(body.pony).not.to.have.property('ponyInfo');
		expect(body.pony.info).to.be.a('string').and.not.empty;
		expect(model.pony.ponyInfo).not.equal(pony.ponyInfo);
		expect(model.pony.ponyInfo!.mane!.type).equal(3);
	});
});

describe('Model account version', () => {
	it('includes the page socket stamp in the authenticated join request', async () => {
		const post = stub().returns(from([undefined]));
		const model = new Model(mock(HttpClient, { post }), mock(Router), mock(StorageService), mock(ErrorReporter));
		await model.accountPromise;
		model.account = { id: 'id', name: 'name' } as any;
		const previous = (global as any).location;
		try {
			(global as any).location = { href: 'http://localhost/' };
			post.returns(from([{ token: 'test' }]));
			expect(await model.join({ serverId: 'serverid', version, stamp: 1729 }, 'ponyid')).deep.equal({ token: 'test' });
			assert.calledWithMatch(post, '/api/game/join', {
				version, stamp: 1729, serverId: 'serverid', ponyId: 'ponyid', url: 'http://localhost/',
			});
			expect(model.pending).false;
		} finally {
			(global as any).location = previous;
		}
	});

	it('attaches a join target only to saves initiated by Play', async () => {
		const post = stub().returns(from([undefined]));
		const model = new Model(mock(HttpClient, { post }), mock(Router), mock(StorageService), mock(ErrorReporter));
		await model.accountPromise;
		model.account = { id: 'id', name: 'name' } as any;
		const pony = { id: 'pony', name: 'Test', info: '' };
		const target = { serverId: 'server', stamp: 1729, version };
		post.returns(from([pony]));
		await model.savePony(pony);
		const editor = post.lastCall.args;
		expect(editor[0]).equal('/api/pony/save');
		expect(JSON.parse(JSON.stringify(editor[1]))).not.to.have.property('play');

		await model.savePony(pony, false, target);
		expect(post.lastCall.args[0]).equal('/api/pony/save');
		expect(post.lastCall.args[1]).deep.equal({ ...editor[1], play: target });
	});

	it('sends the build hash on status polls after a lost session', async () => {
		const post = stub().returns(from([undefined]));
		const get = stub().returns(throwError({ status: 400, error: { error: VERSION_ERROR } }));
		const model = new Model(mock(HttpClient, { post, get }), mock(Router), mock(StorageService), mock(ErrorReporter));
		await model.accountPromise;

		await expect(model.status(true)).rejectedWith(VERSION_ERROR);
		assert.calledOnce(get);
		const [url, options] = get.firstCall.args;
		expect(url).equal('/api2/game/status');
		expect(options.headers.get('api-version')).equal(HASH);
	});

	it('offers an update when the account request rejects the build hash', async () => {
		const post = stub().returns(throwError({ status: 400, error: { error: VERSION_ERROR } }));
		const get = stub();
		const model = new Model(mock(HttpClient, { post, get }), mock(Router), mock(StorageService), mock(ErrorReporter));

		expect(await model.accountPromise).undefined;
		assert.calledOnce(post);
		const [url, , options] = post.firstCall.args;
		expect(url).equal('/api1/account');
		expect(HASH).a('string').and.not.empty;
		expect(options.headers.get('api-version')).equal(HASH);
		expect(model.loading).true;
		expect(model.loadingError).equal('invalid-version');
		expect(model.updating).false;
		assert.notCalled(get);
	});
});

describe.skip('Model', () => {
	let http: any = stubClass(HttpClient);
	let router = stubClass(Router);
	let storage = stubClass(StorageService);
	let errorReporter = stubClass(ErrorReporter);
	let model: Model;

	beforeEach(async () => {
		resetStubMethods(http, 'post', 'get');
		resetStubMethods(router);
		resetStubMethods(storage);
		resetStubMethods(errorReporter);
		http.post.withArgs('/api1/account').returns(from([{
			id: 'accid',
			name: 'accname',
			settings: {},
			friends: [],
		}]));
		model = new Model(http as any, router as any, storage as any, errorReporter);
		await model.accountPromise;
		(global as any).location = { href: 'local-href' };
	});

	describe('supporter', () => {
		it('returns 0 if not supporter', () => {
			expect(model.supporter).equal(0);
		});

		it('returns supporter level', () => {
			model.account!.supporter = 2;

			expect(model.supporter).equal(2);
		});
	});

	describe('signOut()', () => {
		it('makes sign out request', async () => {
			http.post.withArgs('/auth/sign-out').returns(from([{}]));

			await model.signOut();
			await model.accountPromise;

			assert.calledWithMatch(http.post, '/auth/sign-out', {}, match.any);
		});

		it('re-fetches account details', async () => {
			http.post.reset();
			http.post.withArgs('/auth/sign-out').returns(from([{}]));
			http.post.withArgs('/api1/account').returns(from([null]));

			await model.signOut();
			await model.accountPromise;

			assert.calledWithMatch(http.post, '/api1/account', match.any, match.any);
		});
	});

	describe('updateAccount()', () => {
		it('makes update request', async () => {
			http.post.withArgs('/api/account-update').returns(from([{ name: 'bar' }]));

			await model.updateAccount({ name: 'bar', birthdate: '' });

			assert.calledWithMatch(http.post, '/api/account-update', { account: { name: 'bar' } }, match.any);
		});

		it('updates account with returned result', async () => {
			http.post.withArgs('/api/account-update').returns(from([{ name: 'bar' }]));

			await model.updateAccount({ name: 'bar', birthdate: '' });

			expect(model.account!.name).equal('bar');
		});
	});

	describe('saveSettings()', () => {
		it('makes save settings request', async () => {
			http.post.withArgs('/api/account-settings')
				.returns(from([{ settings: { ignorePartyInvites: true } }]));

			await model.saveSettings({ ignorePartyInvites: true });

			assert.calledWithMatch(http.post, '/api/account-settings', { settings: { ignorePartyInvites: true } }, match.any);
		});

		it('updates settings with returned result', async () => {
			http.post.withArgs('/api/account-settings')
				.returns(from([{ settings: { ignorePartyInvites: true } }]));

			await model.saveSettings({ ignorePartyInvites: true });

			expect(model.account!.settings.ignorePartyInvites).true;
		});
	});

	describe('removeSite()', () => {
		it('makes remove request', async () => {
			http.post.withArgs('/api/remove-site').returns(from([{}]));

			await model.removeSite('siteid');

			assert.calledWithMatch(http.post, '/api/remove-site', { siteId: 'siteid' }, match.any);
		});

		it('removes site from the list', async () => {
			http.post.withArgs('/api/remove-site').returns(from([{}]));
			const site = { id: 'siteid' } as any;
			model.account!.sites = [site];

			await model.removeSite('siteid');

			expect(model.account!.sites).not.contain(site);
		});
	});

	describe('savePony()', () => {
		it('makes save request', async () => {
			http.post.withArgs('/api/pony/save').returns(from([{}]));

			await model.savePony({
				id: 'ponyid',
				name: 'ponyname',
				info: 'ponyinfo',
				site: 'siteid',
				tag: 'tagname',
				hideSupport: true,
			});

			assert.calledWithMatch(http.post, '/api/pony/save', {
				pony: {
					id: 'ponyid',
					name: 'ponyname',
					info: 'ponyinfo',
					site: 'siteid',
					tag: 'tagname',
					hideSupport: true,
				},
			}, match.any);
		});

		it('rejects if name is invalid', async () => {
			http.post.withArgs('/api/pony/save').returns(from([{}]));

			await expect(model.savePony({ id: '', name: '', info: 'ponyinfo' })).rejectedWith(NAME_ERROR);
		});

		it('rejects if already saving', async () => {
			http.post.withArgs('/api/pony/save').returns(from([{}]));

			await Promise.all([
				model.savePony({ id: '', name: 'ponyname', info: 'ponyinfo' }),
				expect(model.savePony({ id: '', name: '', info: 'ponyinfo' })).rejectedWith('Saving in progress'),
			]);
		});
	});

	describe('removePony()', () => {
		it('makes remove request', async () => {
			const ponyObject = { id: 'ponyid' } as any;
			http.post.withArgs('/api/pony/remove').returns(from([{}]));

			await model.removePony(ponyObject);

			assert.calledWithMatch(http.post, '/api/pony/remove', { id: 'ponyid' }, match.any);
		});
	});

	describe('status()', () => {
		it('fetches full server status', async () => {
			const status = {};
			http.get.withArgs('/api2/game/status').returns(from([status]));

			const result = await model.status(false);

			assert.calledWithMatch(http.get, '/api2/game/status');
			expect(result).eql(status);
		});
	});

	describe('join()', () => {
		it('fetches join result', async () => {
			const state = {};
			http.post.withArgs('/api/game/join').returns(from([state]));

			const result = await model.join({ serverId: 'serverid', version, stamp: 1729 }, 'ponyid');

			assert.calledWithMatch(http.post, '/api/game/join', {
				accountId: 'accid',
				accountName: 'accname',
				version,
				stamp: 1729,
				serverId: 'serverid',
				ponyId: 'ponyid',
				url: 'local-href',
			}, match.any);
			expect(result).equal(state);
		});

		it('rejects if called when already pending', async () => {
			http.post.withArgs('/api/game/join').returns(from([{}]));

			const promise1 = model.join({ serverId: 'serverid', version, stamp: 1729 }, 'ponyid');
			const promise2 = model.join({ serverId: 'serverid', version, stamp: 1729 }, 'ponyid');

			await Promise.all([
				promise1,
				expect(promise2).rejectedWith('Joining in progress'),
			]);
		});

		it('rejects if server is invalid', async () => {
			http.post.withArgs('/api/game/join').returns(from([{}]));

			await expect(model.join({ serverId: '', version, stamp: 1729 }, 'ponyid')).rejectedWith('Invalid server ID');
		});

		it('rejects if pony is invalid', async () => {
			http.post.withArgs('/api/game/join').returns(from([{}]));

			await expect(model.join({ serverId: 'serverid', version, stamp: 1729 }, '')).rejectedWith('Invalid pony ID');
		});
	});
});
