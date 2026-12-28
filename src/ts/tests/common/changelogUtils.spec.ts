import '../lib';
import { expect } from 'chai';
import { buildSeasonGroups, mergeChangelog, isPrivilegedAccount } from '../../common/changelogUtils';
import { getServerChangelog } from '../../server/api/changelog';
import { account } from '../mocks';

describe('changelogUtils', () => {
	it('returns only public changelog entries for anonymous account', () => {
		const response = getServerChangelog();
		expect(response.dev).empty;
		expect(mergeChangelog(response)).deep.equal(response.public);
		expect(getServerChangelog(account({ roles: ['supporter'] })).dev).empty;
	});

	it('returns dev changelog entries for dev account', () => {
		const response = getServerChangelog(account({ roles: ['dev'] }));
		const changelog = mergeChangelog(response);
		expect(response.dev).not.empty;
		expect(changelog).to.include(response.dev[0]);
	});

	it('retains nested changes and groups both historical Season 1 heading spellings', () => {
		const { public: entries } = getServerChangelog();
		const { patches } = buildSeasonGroups(entries).find(group => group.season === 1)!;
		const index = patches.findIndex(entry => entry.patch === 5);
		expect(index).at.least(0);
		expect(patches[index + 1].patch).equal(4);
		expect(patches[index].changes.some(change => change.includes('Enhanced lighting'))).true;
	});

	it('isPrivilegedAccount returns true for admin/mod/dev', () => {
		expect(isPrivilegedAccount(account({ roles: ['admin'] }))).true;
		expect(isPrivilegedAccount(account({ roles: ['mod'] }))).true;
		expect(isPrivilegedAccount(account({ roles: ['dev'] }))).true;
	});

	it('isPrivilegedAccount returns false for regular accounts', () => {
		expect(isPrivilegedAccount(account({ roles: ['supporter'] }))).false;
		expect(isPrivilegedAccount(undefined)).false;
	});
});
