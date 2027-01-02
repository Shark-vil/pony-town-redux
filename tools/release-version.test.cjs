const { test } = require('node:test');
const assert = require('node:assert/strict');
const { releaseVersion } = require('../.github/release-version.cjs');

const lock = version => ({ version, packages: { '': { version } } });

test('stable and prerelease tags use the package version', () => {
	for (const [version, prerelease] of [['2.0.0', false], ['2.0.0-rc.1', true], ['2.0.0-beta.2', true]]) {
		assert.deepEqual(releaseVersion(version, lock(version)), { version, tag: version, prerelease });
	}
});

test('snapshots use the checked commit and are always prereleases', () => {
	const sha = 'a'.repeat(40);
	for (const version of ['2.0.0', '2.0.0-rc.1']) {
		assert.deepEqual(releaseVersion(version, lock(version), sha),
			{ version, tag: `snapshot-${sha}`, prerelease: true });
	}
	assert.throws(() => releaseVersion('2.0.0', lock('2.0.0'), 'dev'), /full commit SHA/);
});

test('rejects malformed tags and mismatched lockfiles', () => {
	for (const version of ['02.0.0', '2.0.0-rc.', '2.0.0-rc.01', '2.0.0+build', '2.0.0\n']) {
		assert.throws(() => releaseVersion(version, lock(version)), /SemVer/);
	}
	assert.throws(() => releaseVersion('2.0.0', lock('1.0.0')), /must agree/);
	assert.throws(() => releaseVersion('2.0.0', { version: '2.0.0' }), /must agree/);
});
