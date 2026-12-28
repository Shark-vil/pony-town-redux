import '../lib';
import { expect } from 'chai';
import { stub } from 'sinon';
import { Account } from '../../server/db';
import { saveRegistration } from '../../server/accountUtils';
import * as settings from '../../server/config';
import { checkConfirmation, verifyCaptcha } from '../../server/passwordProtection';
import { findPasswordAccount, normalizeLoginName } from '../../server/passwordAuth';

describe('password authentication', () => {
	it('requires the exact registration password twice', () => {
		expect(() => checkConfirmation('a long passphrase', undefined)).to.throw('Passwords do not match');
		expect(() => checkConfirmation('a long passphrase', 'a long passphrase ')).to.throw('Passwords do not match');
		checkConfirmation('a long passphrase', 'a long passphrase');
	});

	it('checks the challenge token and site for each password provider', async () => {
		const request = stub(global as any, 'fetch');
		try {
			for (const provider of ['turnstile', 'hcaptcha', 'recaptcha'] as const) {
				const options = { provider, siteKey: 'public', secret: 'private' };
				await expect(verifyCaptcha('', 'localhost', options)).rejectedWith('Complete');
				request.resolves({ ok: true, json: async () => ({ success: true, hostname: 'localhost', action: 'password' }) });
				await verifyCaptcha('token', 'localhost', options);
				await expect(verifyCaptcha('token', 'other.example', options)).rejectedWith('failed');
				request.resolves({ ok: true, json: async () => ({ success: false, hostname: 'localhost' }) });
				await expect(verifyCaptcha('expired', 'localhost', options)).rejectedWith('failed');
				request.rejects(new Error('offline'));
				await expect(verifyCaptcha('token', 'localhost', options)).rejectedWith('unavailable');
			}
		} finally {
			request.restore();
		}
	});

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
