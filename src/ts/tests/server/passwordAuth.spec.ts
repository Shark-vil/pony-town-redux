import '../lib';
import { expect } from 'chai';
import { stub } from 'sinon';
import { Account } from '../../server/db';
import { saveRegistration } from '../../server/accountUtils';
import * as settings from '../../server/config';
import { findPasswordAccount, normalizeLoginName } from '../../server/passwordAuth';

describe('password authentication', () => {
	it('retries a concurrent first registration without granting a second owner', async () => {
		const init = stub(Account, 'init').resolves();
		const exists = stub(Account, 'exists').resolves(false);
		const local = stub(settings, 'localHost').value(true);
		const original = settings.config.firstAccountOwner;
		settings.config.firstAccountOwner = true;
		try {
			const account = new Account();
			const save = stub(account, 'save').callsFake(async () => {
				if (save.callCount === 1) {
					expect(account.roles).deep.equal(['owner']);
					throw Object.assign(new Error('firstRegistration_1'), { code: 11000 });
				}
				return account;
			});
			await saveRegistration(account);
			expect(save.callCount).equal(2);
			expect(account.roles).empty;
			expect(account.firstRegistration).undefined;
		} finally {
			init.restore();
			exists.restore();
			local.restore();
			settings.config.firstAccountOwner = original;
		}
	});

	it('uses the same login key for nickname case variants', () => {
		expect(normalizeLoginName(' ИгРоК_24 ')).equal(normalizeLoginName('игрок_24'));
		expect(normalizeLoginName('Pony_24')).equal('pony_24');
	});

	it('rejects invalid nicknames and passwords before querying the database', async () => {
		expect(normalizeLoginName({ $ne: null })).equal(undefined);
		expect(normalizeLoginName('two words')).equal(undefined);
		await expect(findPasswordAccount('Pony_24', 'short')).rejectedWith('Invalid nickname or password.');
	});
});
