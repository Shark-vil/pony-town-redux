import '../lib';
import { expect } from 'chai';
import { useFakeTimers } from 'sinon';
import { LiveAccount } from '../../server/adminInterfaces';
import { AdminService } from '../../server/services/adminService';
import { Account, AccountFlags, GeneralSettings, Origin } from '../../common/adminInterfaces';
import { createDuplicateResult, filterAccounts, getPotentialDuplicates } from '../../server/adminUtils';
import {
	Suspicious, createIsSuspiciousAuth, createIsSuspiciousMessage, createIsSuspiciousName, createIsSuspiciousPony
} from '../../server/security';
import { createFallbackPonyNumber } from '../../common/compressPony';

describe('Admin account filters', () => {
	const first: LiveAccount = {
		_id: '1', name: 'Test.fox', nameLower: 'test.fox', origins: [], roles: ['mod'], flags: AccountFlags.None,
		note: '', lastVisit: new Date(12), updatedAt: new Date(9), lastBrowserId: 'shared', characterCount: 1,
		emails: ['fox@example.test'],
	};
	const second: LiveAccount = { ...first, _id: '2', shadow: -1, note: '1', emails: ['Fox@elsewhere.test'] };
	const other: LiveAccount = { ...first, _id: '3', name: 'TestXfox', nameLower: 'testxfox', roles: [] };
	const accounts = [first, second, other];

	it('applies literal search, roles and inverted moderation filters', () => {
		expect(filterAccounts(accounts, 'name:TEST.FOX', '', false)).deep.equal([first, second]);
		expect(filterAccounts(accounts, 'role:mod', 'banned', false)).deep.equal([second]);
		expect(filterAccounts(accounts, 'role:mod', 'banned', true)).deep.equal([first]);
	});

	it('filters same-browser matches and returns the existing duplicate response fields', () => {
		const byBrowser = (id: string) => id === 'shared' ? accounts : undefined;
		expect(getPotentialDuplicates(first, byBrowser)).deep.equal([second]);
		expect(getPotentialDuplicates({ ...first, nameLower: 'anonymous' }, byBrowser)).empty;
		expect(createDuplicateResult(second, first)).deep.equal({
			account: '2', name: 1, note: 1, indenticalEmail: false, emails: 1, origins: 0,
			lastVisit: second.lastVisit, browserId: true, birthdate: false, perma: true,
		});
	});

	it('keeps live subscriptions on the server and sends the sorted identity IDs', () => {
		const timer = useFakeTimers();
		try {
			const service = new AdminService();
			const origin = { ip: '192.0.2.7', country: 'GB', last: new Date(12) };
			const item = { ...first, origins: [origin], ponies: [] };
			service.accounts.add(item);
			const updates: string[][] = [];
			const auths = service.subscribeToAccountAuths(item._id, ids => updates.push(ids))!;
			const origins = service.subscribeToAccountOrigins(item._id, values => expect(values).deep.equal([origin]))!;
			const ponies = service.subscribeToAccountPonies(item._id, () => {})!;
			const auth = { account: item._id, provider: 'test', url: '', updatedAt: new Date(12) };
			service.auths.add({ ...auth, _id: 'a', name: 'River' });
			service.auths.add({ ...auth, _id: 'b', name: 'Fox' });
			auths.unsubscribe();
			service.auths.removed('a');
			expect(updates).deep.equal([[], ['a'], ['b', 'a']]);

			const snapshots: Account[] = [];
			const account = service.accounts.subscribe(item._id, (_, data) => snapshots.push(data));
			expect(snapshots).lengthOf(1);
			expect(snapshots[0].name).equal(item.name);
			expect(snapshots[0]).not.to.have.any.keys(
				'nameLower', 'auths', 'authsList', 'originsRefs', 'originsList', 'ponies', 'poniesList', 'lastBrowserId');
			const projected: Origin[] = [];
			const ref = service.origins.subscribe(origin.ip, (_, data) => projected.push(data));
			expect(projected).lengthOf(1);
			expect(projected[0]).include({ ip: origin.ip, country: origin.country, accountsCount: 1 });
			expect(projected[0]).not.to.have.property('accounts');
			ref.unsubscribe();
			account.unsubscribe();
			origins.unsubscribe();
			ponies.unsubscribe();
			service.cleanupOriginsList(item._id);
			service.cleanupPoniesList(item._id);
			expect(service.accounts.get(item._id)!.ponies).undefined;
		} finally {
			timer.restore();
		}
	});
});

describe('Server moderation settings', () => {
	it('keeps safe-server rules, whole words and live settings changes separate', () => {
		const settings: GeneralSettings = {
			suspiciousMessages: 'a+b', suspiciousSafeWholeMessages: 'fox', suspiciousSafeInstantMessages: 'owl',
		};
		const test = createIsSuspiciousMessage(settings);
		const safe = { filterSwears: true };
		expect(test('A+B', {})).equal(Suspicious.Very);
		expect(test('aaaab fox', {})).equal(Suspicious.No);
		expect(test('foxtrot', safe)).equal(Suspicious.No);
		expect(test('FOX!', safe)).equal(Suspicious.Yes);
		expect(test('owl fox', safe)).equal(Suspicious.Very);
		settings.suspiciousMessages = 'new';
		expect(test('a+b', {})).equal(Suspicious.No);
		expect(test('New', {})).equal(Suspicious.Very);
	});

	it('uses the correct list for each name, identity and pony check', () => {
		const settings: GeneralSettings = {
			suspiciousNames: 'test.name', suspiciousAuths: 'test+id', suspiciousPonies: 'invalid\n{"coatFill":"123abc"}',
		};
		const checkName = createIsSuspiciousName(settings);
		const checkAuth = createIsSuspiciousAuth(settings);
		const checkPony = createIsSuspiciousPony(settings);
		const auth = { name: 'Test.Name', provider: 'test', url: '', updatedAt: new Date(0) };
		expect(checkName(auth.name)).true;
		expect(checkName('TestXName')).false;
		expect(checkAuth(auth)).false;
		expect(checkAuth({ ...auth, emails: ['test+id@example.test'] })).true;
		const pony = createFallbackPonyNumber();
		expect(checkPony({ ...pony, coatFill: 0x123abcff })).true;
		expect(checkPony({ ...pony, coatFill: 0x123abdff })).false;
	});
});
