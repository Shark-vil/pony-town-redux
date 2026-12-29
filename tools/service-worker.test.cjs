const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { getManifest } = require('workbox-build');
const workerConfig = require('../workbox-config');

test('the shell changes revision and only public assets are precached', async t => {
	const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'pony-precache-'));
	t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
	for (const file of [
		'assets/bootstrap-0123456789.js', 'assets/style.css', 'assets/pony.png', 'assets/pony.png.map',
		'assets/bootstrap-tools-0123456789.js', 'assets/style-tools.css', 'assets/style-inline.css',
		'assets-admin/bootstrap-admin.js', 'assets/music/track-0123456789.webm', 'sw.min.js',
	]) {
		const location = path.join(directory, file);
		fs.mkdirSync(path.dirname(location), { recursive: true });
		fs.writeFileSync(location, file);
	}

	async function manifest(hash) {
		const { globPatterns, globIgnores, dontCacheBustURLsMatching, templatedURLs } = workerConfig(hash);
		const { manifestEntries, warnings } = await getManifest({
			globDirectory: directory, globPatterns, globIgnores, dontCacheBustURLsMatching, templatedURLs,
		});
		assert.deepEqual(warnings, []);
		return new Map(manifestEntries.map(entry => [entry.url, entry.revision]));
	}

	const entries = await manifest('first');
	assert.deepEqual([...entries.keys()].sort(), ['/', 'assets/bootstrap-0123456789.js', 'assets/pony.png', 'assets/style.css']);
	assert.equal(entries.get('assets/bootstrap-0123456789.js'), null);
	assert.ok(entries.get('assets/style.css'));
	assert.notEqual(entries.get('/'), (await manifest('second')).get('/'));
});

test('navigation fallback excludes private, static and server routes including bare prefixes', () => {
	const { navigateFallbackDenylist } = workerConfig('build');
	const excluded = url => navigateFallbackDenylist.some(pattern => pattern.test(url));
	for (const url of [
		'/api', '/api1/me', '/api2/changelog', '/api-internal-login', '/api-tools/', '/auth/sign-in',
		'/adm', '/admin?x=1', '/Admin/accounts', '/tools', '/tools/', '/assets/file', '/assets-admin/file',
		'/reload', '/offline.html?next=1', '/sw.js',
	]) {
		assert.ok(excluded(url), url);
	}
	for (const url of ['/', '/character', '/about?next=/tools/', '/account']) {
		assert.ok(!excluded(url), url);
	}
});

test('only complete local music tracks are cached for range requests', () => {
	const [{ urlPattern, handler, options }] = workerConfig('build').runtimeCaching;
	const matches = (pathname, sameOrigin = true) => urlPattern({ sameOrigin, url: { pathname } });
	assert.ok(matches('/assets/music/track-0123456789.webm'));
	assert.ok(matches('/assets/music/track-0123456789.mp3'));
	assert.ok(!matches('/assets/music/track-0123456789.mp3', false));
	assert.ok(!matches('/assets/music/track.mp3'));
	assert.equal(handler, 'CacheFirst');
	assert.deepEqual(options.cacheableResponse.statuses, [200]);
	assert.equal(options.rangeRequests, true);
	assert.equal(options.expiration.maxAgeSeconds, 30 * 24 * 60 * 60);
});
