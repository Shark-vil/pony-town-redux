const { appendFileSync } = require('node:fs');

function releaseVersion(version, lock, snapshotSha) {
	const match = typeof version === 'string' &&
		/^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/.exec(version);
	if (!match || match[0] !== version || match[4]?.split('.').some(id => /^0[0-9]+$/.test(id))) {
		throw new Error('Use a SemVer release version such as 2.0.0 or 2.0.0-rc.1, without build metadata.');
	}
	if (lock.version !== version || lock.packages?.['']?.version !== version) {
		throw new Error('package.json and package-lock.json must agree. Run npm version <version> --no-git-tag-version --allow-same-version.');
	}
	if (snapshotSha && !/^[a-f0-9]{40}$/.test(snapshotSha)) {
		throw new Error('A snapshot requires the full commit SHA.');
	}
	return {
		version,
		tag: snapshotSha ? `snapshot-${snapshotSha}` : version,
		prerelease: Boolean(snapshotSha || match[4]),
	};
}

if (require.main === module) {
	const { version } = require('../package.json');
	const lock = require('../package-lock.json');
	const metadata = releaseVersion(version, lock, process.env.SNAPSHOT_SHA);
	for (const [key, value] of Object.entries(metadata)) {
		appendFileSync(process.env.GITHUB_OUTPUT, `${key}=${value}\n`);
	}
}

module.exports = { releaseVersion };
