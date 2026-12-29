const assert = require('node:assert/strict');
const { execFile, spawn } = require('node:child_process');
const { once } = require('node:events');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { promisify } = require('node:util');

const exec = promisify(execFile);

test('host manager starts, restarts and stops with local MongoDB and no Docker on PATH', async () => {
	const root = await fs.mkdtemp(path.join(os.tmpdir(), 'pony-server-test-'));
	const script = path.join(root, 'tools', 'dev-server.cjs');
	const env = { ...process.env, PATH: '', PONY_DEV_CONFIG: path.join(root, 'config.json') };
	delete env.Path;
	const command = async (...args) => (await exec(process.execPath, [script, ...args], { env, timeout: 10000 })).stdout;

	try {
		for (const dir of ['tools', 'docker', 'node_modules/mongodb']) {
			await fs.mkdir(path.join(root, dir), { recursive: true });
		}
		await fs.copyFile(path.join(__dirname, 'dev-server.cjs'), script);
		await fs.copyFile(path.join(__dirname, 'asset-pack.cjs'), path.join(root, 'tools/asset-pack.cjs'));
		await fs.writeFile(path.join(root, 'docker/init-config.cjs'), "module.exports = () => { throw new Error('Docker selected'); };");
		await fs.writeFile(env.PONY_DEV_CONFIG, JSON.stringify({
			host: 'http://localhost:8092/', port: 8092, db: 'mongodb://localhost/test',
		}));
		await fs.writeFile(path.join(root, 'node_modules/mongodb/index.js'), `
			exports.MongoClient = { async connect(uri, options) {
				if (JSON.stringify(options) !== '{"serverSelectionTimeoutMS":5000}') throw new Error('Unexpected options');
				if (uri !== 'mongodb://localhost/test') throw new Error('Unexpected URI');
				return { db: () => ({ command: async () => {} }), close: async () => {} };
			} };
		`);
		const trees = 'assets-source/trees';
		await fs.cp(trees, path.join(root, trees), { recursive: true });
		const { resolveAssetPack, buildReport, spriteStamp, catalogSources } = require('./asset-pack.cjs');
		for (const file of [
			...catalogSources,
			'src/scripts/server/server.js', 'build/sw.min.js', 'assets/sounds/click.wav',
			'assets/sounds/place.wav', 'assets/sounds/undo.wav', 'assets/sounds/rotate.wav', 'assets/sounds/hover.wav',
			'assets/images/pony.png', 'assets/images/pony2.png', 'assets/images/pony2a.png',
			'src/ts/generated/sprites.ts', 'src/ts/generated/gameplay.ts', 'src/ts/generated/terrain.bin',
		]) {
			await fs.mkdir(path.join(root, path.dirname(file)), { recursive: true });
			await fs.writeFile(path.join(root, file), '');
		}
		const { report } = resolveAssetPack({}, root);
		await fs.writeFile(path.join(root, buildReport), JSON.stringify(report));
		await fs.writeFile(path.join(root, spriteStamp), report.fingerprint);
		await fs.writeFile(path.join(root, 'pony-town.js'), "process.send('http://localhost:8092/');");

		assert.match(await command('db'), /ready \(local\)/);
		await assert.rejects(command('db', '--db=docker'), /Start Docker with Compose/);
		assert.match(await command('start', '--db=local'), /Server is ready/);
		const viewer = spawn(process.execPath, [script, 'console'], { env, timeout: 5000 });
		try {
			await once(viewer.stdout, 'data');
			await fs.appendFile(path.join(root, '.pony-dev/server.log'), 'live message\n');
			let output = '';
			for await (const chunk of viewer.stdout) {
				output += chunk;
				if (output.includes('live message')) break;
			}
			assert.match(output, /live message/);
		} finally {
			viewer.kill('SIGINT');
		}
		assert.match(await command('status'), /Running at http:\/\/localhost:8092/);
		await assert.rejects(command('start'), /already active/);
		assert.match(await command('restart'), /Server is ready/);
		assert.match(await command('stop'), /Server stopped/);
		assert.match(await command('status'), /Server is stopped/);
	} finally {
		await command('stop').catch(() => {});
		await fs.rm(root, { recursive: true, force: true });
	}
});
