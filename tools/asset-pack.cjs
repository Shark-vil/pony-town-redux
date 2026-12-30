const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const spriteStamp = 'src/ts/generated/asset-pack.txt';
const buildReport = 'build/asset-pack.json';
const treeKey = 'tree_3';
const clickKey = 'sounds/click.wav';
const catalogSources = [
	'src/ts/common/entities.ts', 'src/ts/common/constants.ts', 'src/ts/client/entityViews.ts',
	'src/ts/tools/game-data.ts', 'src/ts/tools/create-sprites.ts',
	'src/ts/modes/shared.ts', 'src/ts/modes/client.ts',
];
const modeCatalogGlobs = ['src/ts/modes/*/shared/**/*.ts', 'src/ts/modes/*/client/**/*.ts'];

function requireFile(file, key) {
	if (!fs.statSync(file, { throwIfNoEntry: false })?.isFile()) {
		throw new Error('Missing asset ' + key + ' at ' + file);
	}
	return file;
}

function localFile(root, name, key) {
	if (typeof name !== 'string' || /[\\:\0]/.test(name) || name.split('/').some(p => !p || p === '.' || p === '..')) {
		throw new Error('Invalid relative path for ' + key + ': ' + name);
	}
	const file = requireFile(path.join(root, name), key);
	const relative = path.relative(fs.realpathSync(root), fs.realpathSync(file));
	if (relative.split(path.sep).join('/') !== name) {
		throw new Error(key + ' uses a link or points outside the pack: ' + name);
	}
	return file;
}

function validateClick(data) {
	// One canonical 32 kHz mono, 16-bit PCM format, like the bundled UI effects.
	if (data.length < 46 || data.length % 2 || data.toString('latin1', 0, 4) !== 'RIFF' ||
		data.readUInt32LE(4) !== data.length - 8 || data.toString('latin1', 8, 16) !== 'WAVEfmt ' ||
		data.readUInt32LE(16) !== 16 || data.readUInt16LE(20) !== 1 || data.readUInt16LE(22) !== 1 ||
		data.readUInt32LE(24) !== 32000 || data.readUInt32LE(28) !== 64000 ||
		data.readUInt16LE(32) !== 2 || data.readUInt16LE(34) !== 16 ||
		data.toString('latin1', 36, 40) !== 'data' || data.readUInt32LE(40) !== data.length - 44) {
		throw new Error(clickKey + ' requires a mono 32 kHz 16-bit PCM WAV with a 44-byte header');
	}
}

function resolveAssetPack(config, root = '.') {
	const selection = config.assetPack;
	const sourcePath = path.resolve(root, selection === undefined ? config.assetsPath || 'assets-source' : 'assets-source');
	const hash = createHash('sha256').update(JSON.stringify([selection, path.relative(root, sourcePath)]));
	const report = { id: 'legacy', overrides: [] };
	const pack = { sourcePath, report };
	if (selection !== undefined) {
		// Keep source packs out of Gulp's clean targets and the inherited file list.
		if (typeof selection !== 'string' || !/^assets-source\/packs\/[^/]+\//.test(selection)) {
			throw new Error('assetPack must be in a subdirectory of assets-source/packs/');
		}
		const file = localFile(root, selection, 'assetPack');
		const json = fs.readFileSync(file, 'utf8');
		let manifest;
		try {
			manifest = JSON.parse(json);
		} catch {
			throw new Error('Invalid assetPack JSON: ' + selection);
		}
		if (manifest?.schema !== 1 || manifest.base !== 'legacy' || typeof manifest.id !== 'string' ||
			!/^[a-z0-9_-]+$/.test(manifest.id) || manifest.id === 'legacy' ||
			typeof manifest.version !== 'string' || !manifest.version.trim() || !Array.isArray(manifest.overrides)) {
			throw new Error(selection + ' requires schema 1, base "legacy", a pack id, a version and an overrides array');
		}
		hash.update(json);
		Object.assign(report, { manifest: selection, schema: 1, id: manifest.id, version: manifest.version, base: manifest.base });
		for (const entry of manifest.overrides) {
			const { key, file: name, credit } = entry || {};
			if (key !== treeKey && key !== clickKey) throw new Error('Unknown asset key: ' + key);
			if (report.overrides.some(item => item.key === key)) throw new Error('Duplicate asset key: ' + key);
			if (typeof credit !== 'string' || !credit.trim()) throw new Error('Missing credit for ' + key);
			const input = localFile(path.dirname(file), name, key);
			const data = fs.readFileSync(input);
			if (key === treeKey) {
				if (data.length < 24 || data.toString('hex', 0, 8) !== '89504e470d0a1a0a' ||
					data.readUInt32BE(16) !== 39 || data.readUInt32BE(20) !== 64) {
					throw new Error(treeKey + ' requires a 39 × 64 PNG');
				}
				pack.tree = input;
			} else {
				validateClick(data);
				pack.click = data;
			}
			const digest = createHash('sha256').update(data).digest('hex');
			hash.update(digest);
			report.overrides.push({ key, file: name, credit, sha256: digest });
		}
	}

	// createPalettes reads each whole tree group, including the seasonal variants.
	const stages = ['1', '2', '3', '4', '5', '6', 'palette_1_6', 'palette_2_6'];
	for (const [group, key, inputs] of [
		['tree', treeKey, [...stages, 'palette_3_6', 'palette_4_6']],
		['pine', 'pine_2', stages],
	]) {
		for (const name of inputs) {
			requireFile(path.join(sourcePath, 'trees', group, name + '.psd'), key);
		}
	}
	// Audio.prepareEffects resolves all five URLs together, including the click we replace in Gulp.
	for (const name of ['place', 'undo', 'rotate', 'click', 'hover']) {
		const key = 'sounds/' + name + '.wav';
		const file = requireFile(path.join(root, 'assets', key), key);
		if (key !== clickKey || !pack.click) hash.update(fs.readFileSync(file));
	}
	// A project must reopen after its exported view is registered, but never against different art.
	for (const file of graphicsFiles(sourcePath)) {
		const data = fs.readFileSync(path.join(sourcePath, file));
		hash.update(JSON.stringify([file, data.length])).update(data);
	}
	report.assetFingerprint = hash.copy().digest('hex');
	// A new catalog key or view can change generated bounds without changing a source image.
	const modeSources = fs.globSync(modeCatalogGlobs, { cwd: root }).map(file => file.split(path.sep).join('/')).sort();
	for (const file of [...catalogSources, ...modeSources]) {
		const data = fs.readFileSync(path.join(root, file));
		hash.update(JSON.stringify([file, data.length])).update(data);
	}
	report.fingerprint = hash.digest('hex');
	return pack;
}

// Only reviewed public metadata goes to the browser. Keep local paths and inventory in the build report.
function writePackInfo({ report: { id, version = '', assetFingerprint: fingerprint, overrides } }) {
	const credits = overrides.map(({ key, credit }) => ({ key, credit }));
	const value = JSON.stringify({ id, version, fingerprint, credits });
	const type = '{ id: string; version: string; fingerprint: string; credits: { key: string; credit: string }[] }';
	fs.writeFileSync('src/ts/generated/pack.ts', `// generated file\nexport const selectedPack: ${type} = ${value};\n`);
}

function files(root) {
	return fs.readdirSync(root, { recursive: true, withFileTypes: true })
		.filter(entry => entry.isFile())
		.map(entry => path.relative(root, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'))
		.filter(name => !/(^|\/)\./.test(name)).sort();
}

function graphicsFiles(root) {
	return files(root).filter(name => !name.startsWith('packs/'));
}

function baseFiles(pack) {
	return {
		graphics: graphicsFiles(pack.sourcePath),
		static: files('assets').filter(name => !/^images\/pony(2a?)?\.png$/.test(name) && !(pack.click && name === clickKey)),
	};
}

function hasSprites(pack) {
	return [spriteStamp, 'src/ts/generated/terrain.bin', 'src/ts/generated/gameplay.ts', 'src/ts/generated/sprites.ts',
		'assets/images/pony.png', 'assets/images/pony2.png', 'assets/images/pony2a.png'].every(file => fs.existsSync(file)) &&
		fs.readFileSync(spriteStamp, 'utf8') === pack.report.fingerprint;
}

function hasBuild(pack) {
	if (!hasSprites(pack) || !fs.existsSync(buildReport)) return false;
	try {
		return JSON.parse(fs.readFileSync(buildReport, 'utf8'))?.fingerprint === pack.report.fingerprint;
	} catch (error) {
		if (error instanceof SyntaxError) return false;
		throw error;
	}
}

module.exports = { resolveAssetPack, writePackInfo, hasSprites, hasBuild, baseFiles, spriteStamp, buildReport, clickKey, catalogSources, modeCatalogGlobs };
