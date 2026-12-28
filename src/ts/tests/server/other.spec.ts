import '../lib';
import { expect } from 'chai';

describe('other', () => {
	it('keeps the package and lockfile versions in sync', () => {
		const { version } = require('../../../../package.json');
		const lock = require('../../../../package-lock.json');
		expect(lock.version).equal(version);
		expect(lock.packages[''].version).equal(version);
	});
});
