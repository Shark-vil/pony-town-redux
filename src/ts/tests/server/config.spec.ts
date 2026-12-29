import '../lib';
import { expect } from 'chai';
import { validateServerModes } from '../../server/config';

describe('Server modes', () => {
	it('accepts existing town entries and a separate Expedition ID', () => {
		validateServerModes([{ id: 'test' }, { id: 'other', mode: 'town' }, { id: 'demo-1', mode: 'expedition' }]);
	});

	it('rejects an unknown mode before startup', () => {
		expect(() => validateServerModes([{ id: 'demo', mode: 'expediton' as any }])).to.throw('Unknown mode "expediton"');
	});

	it('rejects conflicting or unsafe Expedition state keys', () => {
		for (const id of ['', '123', '1e3', '-demo', 'test', 'test.map', '$set', 'admin', 'login', '__proto__', 'constructor', 'other']) {
			expect(() => validateServerModes([{ id: 'test' }, { id: 'other.x' }, { id, mode: 'expedition' }]))
				.to.throw('Invalid Expedition server ID');
		}
	});
});
