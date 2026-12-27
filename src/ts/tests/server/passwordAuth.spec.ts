import '../lib';
import { expect } from 'chai';
import { findPasswordAccount, normalizeLoginName } from '../../server/passwordAuth';

describe('password authentication', () => {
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
