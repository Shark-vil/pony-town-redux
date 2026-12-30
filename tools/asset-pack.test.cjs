const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { resolveAssetPack, writePackInfo, hasSprites, hasBuild, spriteStamp, buildReport, baseFiles, catalogSources } = require('./asset-pack.cjs');

const config = { assetPack: 'assets-source/packs/orchard/pack.json' };
const dir = path.dirname(config.assetPack);

function workspace(t) {
	const cwd = process.cwd();
	const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'redux-packs-'));
	t.after(() => {
		process.chdir(cwd);
		fs.rmSync(tmp, { recursive: true, force: true });
	});
	for (const name of [dir, 'assets/sounds', 'assets/images', 'build', 'src/ts/generated']) {
		fs.mkdirSync(path.join(tmp, name), { recursive: true });
	}
	fs.cpSync(dir, path.join(tmp, dir), { recursive: true });
	for (const file of catalogSources) fs.cpSync(file, path.join(tmp, file));
	fs.cpSync('src/ts/modes', path.join(tmp, 'src/ts/modes'), { recursive: true });
	fs.cpSync('assets-source/trees', path.join(tmp, 'assets-source/trees'), { recursive: true });
	for (const file of fs.readdirSync('assets/sounds').filter(name => name.endsWith('.wav'))) {
		fs.copyFileSync('assets/sounds/' + file, path.join(tmp, 'assets/sounds', file));
	}
	process.chdir(tmp);
	return JSON.parse(fs.readFileSync(config.assetPack));
}

test('Studio receives the selected fingerprint and public credits without file paths', t => {
	workspace(t);
	for (const selection of [{}, config]) {
		const pack = resolveAssetPack(selection);
		writePackInfo(pack);
		const text = fs.readFileSync('src/ts/generated/pack.ts', 'utf8');
		const data = JSON.parse(text.split(' = ')[1].trim().slice(0, -1));
		assert.deepEqual(data, {
			id: pack.report.id, version: pack.report.version || '', fingerprint: pack.report.assetFingerprint,
			credits: pack.report.overrides.map(({ key, credit }) => ({ key, credit })),
		});
	}
});

test('Studio drafts follow artwork across registration edits and reject stale art', t => {
	workspace(t);
	const resolve = () => resolveAssetPack({}).report;
	const before = resolve();
	fs.appendFileSync('src/ts/modes/shared.ts', '\n// register the exported object');
	assert.notEqual(resolve().fingerprint, before.fingerprint);
	assert.equal(resolve().assetFingerprint, before.assetFingerprint);
	fs.mkdirSync('assets-source/objects');
	const file = 'assets-source/objects/market.psd';
	fs.writeFileSync(file, 'one');
	const added = resolve();
	assert.notEqual(added.assetFingerprint, before.assetFingerprint);
	fs.writeFileSync(file, 'two');
	assert.notEqual(resolve().assetFingerprint, added.assetFingerprint);
	assert.notEqual(resolve().fingerprint, added.fingerprint);
	const selected = resolve();
	fs.writeFileSync(dir + '/unused.psd', 'unused');
	assert.equal(resolve().assetFingerprint, selected.assetFingerprint);
	assert.notEqual(resolveAssetPack(config).report.assetFingerprint, selected.assetFingerprint);
});

test('legacy, partial override, in-place edit and revert invalidate both caches', t => {
	workspace(t);
	const legacy = resolveAssetPack({});
	const orchard = resolveAssetPack({ ...config, assetsPath: 'ignored' });
	assert.equal(orchard.report.id, 'orchard');
	assert.deepEqual(orchard.report.overrides.map(e => e.key), ['tree_3', 'sounds/click.wav']);
	assert.deepEqual(orchard.click, fs.readFileSync(dir + '/click.wav'));
	for (const file of ['assets/images/pony.png', 'assets/images/pony2.png', 'assets/images/pony2a.png',
		'src/ts/generated/terrain.bin', 'src/ts/generated/gameplay.ts', 'src/ts/generated/sprites.ts']) {
		fs.writeFileSync(file, '');
	}
	const sources = baseFiles(orchard);
	assert.ok(sources.graphics.includes('trees/tree/3.psd'));
	assert.ok(sources.graphics.every(name => !name.startsWith('packs/')));
	assert.ok(!sources.static.includes('sounds/click.wav'));
	assert.ok(sources.static.includes('sounds/hover.wav'));
	assert.ok(baseFiles(legacy).static.includes('sounds/click.wav'));
	const stamp = pack => fs.writeFileSync(spriteStamp, pack.report.fingerprint);
	const built = pack => fs.writeFileSync(buildReport, JSON.stringify(pack.report));
	stamp(legacy);
	built(legacy);
	assert.ok(hasBuild(legacy));
	for (const file of [...catalogSources, 'src/ts/modes/expedition/shared/entities.ts',
		'src/ts/modes/expedition/client/entities.ts', 'assets-source/trees/pine/palette_2_6.psd']) {
		const original = fs.readFileSync(file);
		fs.appendFileSync(file, '\n// new type');
		assert.ok(!hasSprites(resolveAssetPack({})));
		assert.ok(!hasBuild(resolveAssetPack({})));
		fs.writeFileSync(file, original);
	}
	// Extra artwork inputs affect the cache. A server-only rule never needs new sprites.
	const extra = 'src/ts/modes/expedition/client/season.ts';
	fs.writeFileSync(extra, '');
	assert.ok(!hasBuild(resolveAssetPack({})));
	fs.unlinkSync(extra);
	fs.appendFileSync('src/ts/modes/expedition/server/gathering.ts', '\n// new reward');
	assert.ok(hasBuild(resolveAssetPack({})));
	fs.writeFileSync(buildReport, '{');
	assert.ok(!hasBuild(legacy));
	built(legacy);
	assert.ok(!hasSprites(orchard));
	stamp(orchard);
	assert.ok(hasSprites(orchard) && !hasBuild(orchard));
	built(orchard);
	assert.ok(hasBuild(orchard));
	const palette = 'assets-source/trees/tree/palette_4_6.psd';
	const bytes = fs.readFileSync(palette);
	fs.unlinkSync(palette);
	assert.throws(() => resolveAssetPack(config), /palette_4_6/);
	fs.writeFileSync(palette, Buffer.concat([bytes, Buffer.from('changed')]));
	assert.ok(!hasSprites(resolveAssetPack(config)));
	fs.writeFileSync(palette, bytes);
	assert.ok(hasBuild(resolveAssetPack(config)));
	assert.ok(!hasBuild(resolveAssetPack({})));
	fs.copyFileSync('assets/sounds/click.wav', dir + '/click.wav');
	assert.ok(!hasBuild(resolveAssetPack(config)));
	stamp(legacy);
	assert.ok(!hasBuild(legacy));
	built(legacy);
	assert.ok(hasBuild(resolveAssetPack({})));
	fs.appendFileSync('assets-source/trees/tree/3.psd', 'updated shadow');
	assert.ok(!hasSprites(resolveAssetPack({})));
});

test('invalid packs fail without implicit fallback', t => {
	const manifest = workspace(t);
	const [tree, click] = manifest.overrides;
	fs.writeFileSync(config.assetPack, '{');
	assert.throws(() => resolveAssetPack(config), /Invalid assetPack JSON/);
	const reject = (change, error) => {
		fs.writeFileSync(config.assetPack, JSON.stringify({ ...manifest, ...change }));
		assert.throws(() => resolveAssetPack(config), error);
	};
	for (const assetPack of [null, '', 'missing.json', '/absolute', '../outside', 'C:\\outside']) {
		assert.throws(() => resolveAssetPack({ assetPack }), /assetPack/);
	}
	for (const change of [{ schema: 2 }, { base: null }, { id: '' }, { version: '' }, { overrides: {} }]) {
		reject(change, /schema 1/);
	}
	reject({ overrides: [tree, tree] }, /Duplicate/);
	reject({ overrides: [{ ...tree, key: 'tree_4' }] }, /Unknown/);
	reject({ overrides: [{ ...tree, credit: '' }] }, /Missing credit/);
	reject({ overrides: [{ ...tree, file: 'missing.png' }] }, /Missing asset tree_3/);
	for (const file of ['../tree.png', '..\\tree.png', '/tree.png', 'C:/tree.png']) {
		reject({ overrides: [{ ...tree, file }] }, /Invalid relative path/);
	}
	fs.symlinkSync(path.resolve('assets/sounds'), dir + '/outside', 'junction');
	reject({ overrides: [{ ...click, file: 'outside/click.wav' }] }, /outside the pack/);
	reject({ overrides: [{ ...tree, file: 'click.wav' }] }, /39 × 64 PNG/);
	reject({ overrides: [{ ...click, file: 'tree.png' }] }, /PCM WAV/);
	fs.unlinkSync('assets-source/trees/tree/3.psd');
	reject({}, /tree_3.*3\.psd/);
});

test('the shared pine must exist with or without the orchard override', t => {
	workspace(t);
	fs.unlinkSync('assets-source/trees/pine/2.psd');
	for (const selection of [{}, config]) assert.throws(() => resolveAssetPack(selection), /pine_2.*2\.psd/);
});

test('a missing sibling effect would prevent the browser from preparing the selected click', t => {
	workspace(t);
	fs.unlinkSync('assets/sounds/hover.wav');
	assert.throws(() => resolveAssetPack(config), /sounds\/hover\.wav/);
});

test('pack inputs must stay outside generated and inherited directories', t => {
	workspace(t);
	for (const dest of ['build/orchard', 'temp/orchard', 'assets-source/orchard', 'assets/orchard']) {
		fs.cpSync(dir, dest, { recursive: true });
		assert.throws(() => resolveAssetPack({ assetPack: dest + '/pack.json' }), /assets-source\/packs/);
	}
	fs.symlinkSync(path.resolve('build/orchard'), 'assets-source/packs/redirect', 'junction');
	assert.throws(() => resolveAssetPack({ assetPack: 'assets-source/packs/redirect/pack.json' }), /assets-source\/packs/);
});
