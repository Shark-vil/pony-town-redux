import '../lib';
import { expect } from 'chai';
import { registerModes, selectMode, validateServerModes } from '../../modes/server';
import { town } from '../../server/maps/town';
import { expedition } from '../../modes/expedition/server';

describe('Server modes', () => {
	it('preserves legacy town IDs and selects town unless another mode is explicit', () => {
		validateServerModes([{ id: '1' }, { id: 'old.x', mode: 'town' }]);
		expect(selectMode({ id: '1' })).equal(town);
		expect(selectMode({ id: 'old.x', mode: 'town' })).equal(town);
		expect(selectMode({ id: 'demo', mode: 'expedition' })).equal(expedition);
	});

	it('accepts repeated selections but rejects duplicate registrations and server IDs', () => {
		const entry = { id: 'demo', mode: 'expedition' } as const;
		validateServerModes([entry, { id: 'demo-2', mode: 'expedition' }]);
		expect(() => registerModes([town, { ...town }])).to.throw('Duplicate mode "town"');
		expect(() => validateServerModes([entry, entry])).to.throw('Invalid server ID');
	});

	it('rejects unknown modes before startup, even on an unselected server', () => {
		for (const mode of ['expediton', '', 'constructor', '__proto__', null, 1, ['town']]) {
			expect(() => validateServerModes([{ id: 'test' }, { id: 'demo', mode: mode as any }])).to.throw('Unknown mode');
		}
	});

	it('rejects conflicting or unsafe Expedition state keys', () => {
		for (const id of ['', '123', '1e3', '-demo', 'test', 'test.map', '$set', 'admin', 'login', '__proto__', 'constructor', 'other']) {
			expect(() => validateServerModes([{ id: 'test' }, { id: 'other.x' }, { id, mode: 'expedition' }]))
				.to.throw('Invalid server ID');
		}
	});
});
