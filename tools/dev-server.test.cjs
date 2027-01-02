const assert = require('node:assert/strict');
const { execFile, spawn } = require('node:child_process');
const { once } = require('node:events');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { promisify } = require('node:util');

const exec = promisify(execFile);

test('development checks the host without importing or emitting live rules', () => {
	const ts = require('typescript');
	const root = path.resolve(__dirname, '..');
	const load = file => ts.parseJsonConfigFileContent(ts.readConfigFile(path.join(root, file), ts.sys.readFile).config,
		ts.sys, root, {}, path.join(root, file));
	const dev = load('tsconfig.dev.json');
	assert.deepEqual(dev.errors, []);
	assert.equal(dev.options.noEmitOnError, true);
	const program = ts.createProgram(dev.fileNames, dev.options);
	const files = program.getSourceFiles().map(s => s.fileName.replaceAll('\\', '/'));
	assert.equal(files.some(f => f.endsWith('/expedition/server/gathering.ts')), true);
	assert.equal(files.some(f => /\/modes\/[^/]+\/server\/(rules\/|ruleWorker\.ts$)/.test(f)), false);
	const clean = load('tsconfig.json');
	assert.ok(clean.fileNames.some(f => f.endsWith('/expedition/server/rules/pine.ts')));
	assert.ok(clean.fileNames.some(f => f.endsWith('/expedition/server/ruleWorker.ts')));
});

test('host manager controls all visible servers with local MongoDB and no Docker on PATH', async () => {
	const root = await fs.mkdtemp(path.join(os.tmpdir(), 'pony-server-test-'));
	const script = path.join(root, 'tools', 'server-manager.cjs');
	const devScript = path.join(root, 'tools', 'development.cjs');
	const env = { ...process.env, PATH: '' };
	const configFile = path.join(root, 'config.json');
	delete env.Path;
	delete env.PONY_DEV_CONFIG;
	delete env.PONY_SERVER_BIND;
	const command = async (...args) => (await exec(process.execPath, [script, ...args], { env, timeout: 10000 })).stdout;

	try {
		for (const dir of ['tools', 'docker', 'node_modules/mongodb']) {
			await fs.mkdir(path.join(root, dir), { recursive: true });
		}
		await fs.copyFile(path.join(__dirname, 'server-manager.cjs'), script);
		await fs.copyFile(path.join(__dirname, 'development.cjs'), devScript);
		await fs.copyFile(path.join(__dirname, 'asset-pack.cjs'), path.join(root, 'tools/asset-pack.cjs'));
		await fs.writeFile(path.join(root, 'docker/init-config.cjs'), "module.exports = () => { throw new Error('Docker selected'); };");
		const config = {
			host: 'http://localhost:8092/', port: 8092, db: 'mongodb://localhost/test',
			servers: [
				{ id: 'demo', port: 8093 },
				{ id: 'town', port: 8092 },
				{ id: 'hidden', port: 8093, hidden: true },
			],
		};
		await fs.writeFile(configFile, JSON.stringify(config));
		await fs.mkdir(path.join(root, '.pony-dev'));
		await fs.writeFile(path.join(root, '.pony-dev/config.json'), JSON.stringify({ ...config, servers: [] }));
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
		await fs.writeFile(path.join(root, 'pony-town.js'), `
			const fs = require('node:fs');
			const args = process.argv.slice(2);
			const port = args[args.indexOf('--port') + 1];
			fs.writeFileSync(port + '.args', JSON.stringify({ pid: process.pid, args, bind: process.env.PONY_DEV_BIND }));
			setTimeout(() => {
				if (port === '8093' && fs.existsSync('fail-demo')) process.exit(1);
				process.send('ready');
			}, port === '8093' ? 200 : 0);
			setInterval(() => {}, 1000);
		`);
		const launch = async port => JSON.parse(await fs.readFile(path.join(root, `${port}.args`), 'utf8'));
		const stoppedProcess = pid => assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' });

		assert.match(await command('db'), /ready \(local\)/);
		await assert.rejects(command('db', '--db=docker'), /Start Docker with Compose/);
		assert.match(await command('start', '--db=local'), /Server is ready/);
		const town = await launch(8092);
		const demo = await launch(8093);
		assert.deepEqual(town.args, ['--port', '8092', '--login', '--admin', '--game', 'town']);
		assert.deepEqual(demo.args, ['--port', '8093', '--game', 'demo']);
		assert.equal(town.bind, '127.0.0.1');
		await assert.rejects(command('dev'), /Start development with .*dev\.(cmd|sh)/);
		assert.match((await exec(process.execPath, [devScript, '--help'], { env })).stdout, /development watchers with live reload/);
		const viewer = spawn(process.execPath, [script, 'console'], { env, timeout: 5000 });
		try {
			await once(viewer.stdout, 'data');
			await fs.appendFile(path.join(root, 'logs/server-manager.log'), 'live message\n');
			let output = '';
			for await (const chunk of viewer.stdout) {
				output += chunk;
				if (output.includes('live message')) break;
			}
			assert.match(output, /live message/);
		} finally {
			viewer.kill('SIGINT');
		}
		assert.match(await command('status'), /Running at http:\/\/localhost:8092\/\n  login\/admin \+ town \(8092\)\n  demo \(8093\)/);
		await assert.rejects(command('start'), /already active/);
		assert.match(await command(), /^Usage:/);
		const terminal = path.join(root, 'terminal.cjs');
		await fs.writeFile(terminal, `
			process.stdin.isTTY = process.stdout.isTTY = true;
			process.stdin.setRawMode = () => { throw new Error('Menu enabled raw terminal input'); };
		`);
		const menu = exec(process.execPath, ['--require', terminal, script], { env, timeout: 10000 });
		menu.child.stdin.end('invalid\n1\n3\n5\n0\n');
		const { stdout } = await menu;
		assert.match(stdout, /Pony Town Redux[\s\S]*\[2\] Start[\s\S]*\[0\] Close menu/);
		assert.match(stdout, /Choose an action from 0 to 5/);
		assert.match(stdout, /Running at.*\n.*\n  demo \(8093\)/);
		assert.match(stdout, /Server stopped[\s\S]*Server is ready[\s\S]*live message/);
		stoppedProcess(town.pid);
		stoppedProcess(demo.pid);
		const restarted = await launch(8093);
		assert.notEqual(restarted.pid, demo.pid);
		assert.match(await command('stop'), /Server stopped/);
		stoppedProcess(restarted.pid);
		assert.match(await command('status'), /Server is stopped/);

		await fs.writeFile(configFile, JSON.stringify({ ...config, host: 'https://ponies.example/', proxy: 1, adminPort: 8091 }));
		const publicRun = await exec(process.execPath, [script, 'start', '--db=local'],
			{ env: { ...env, PONY_SERVER_BIND: '0.0.0.0' }, timeout: 10000 });
		assert.match(publicRun.stdout, /Server is ready at https:\/\/ponies\.example\//);
		assert.equal((await launch(8092)).bind, '0.0.0.0');
		assert.deepEqual((await launch(8091)).args, ['--port', '8091', '--admin', '--standaloneadmin']);
		assert.deepEqual((await launch(8092)).args, ['--port', '8092', '--login', '--game', 'town']);
		assert.match(await command('stop'), /Server stopped/);
		await fs.writeFile(configFile, JSON.stringify(config));

		await fs.writeFile(path.join(root, 'fail-demo'), '');
		await assert.rejects(command('start', '--db=local'), /Server startup ended/);
		assert.match(await command('logs'), /demo: .*exited with 1/);
		assert.match(await command('status'), /Server is stopped/);
		stoppedProcess((await launch(8092)).pid);

		await fs.writeFile(configFile, JSON.stringify({
			...config, servers: [...config.servers, { id: 'extra', port: 8093 }],
		}));
		await assert.rejects(command('start', '--db=local'), /Server startup ended/);
		assert.match(await command('logs'), /Servers "demo" and "extra" both use port 8093/);
		await fs.writeFile(configFile, JSON.stringify(config));

		// The manager must wait for generation and clean its own temporary snapshots on forced stop.
		const gulp = 'node_modules/gulp/bin/gulp.js';
		const tsc = 'node_modules/typescript/bin/tsc';
		const webpack = 'node_modules/webpack/bin/webpack.js';
		for (const file of [gulp, tsc, webpack]) await fs.mkdir(path.dirname(path.join(root, file)), { recursive: true });
		await fs.writeFile(path.join(root, gulp), `
			const fs = require('node:fs');
			if (process.env.TS_NODE_FILES !== 'true' || !process.argv.includes('--typescript') ||
				!process.argv.includes('--initial') || !process.argv.includes('--tests')) process.exit(2);
			setTimeout(() => {
				fs.writeFileSync('generated', process.env.PONY_DEV_RUNTIME);
				process.send('generated');
			}, 200);
			setInterval(() => {}, 1000);
		`);
		for (const file of [tsc, webpack]) {
			await fs.writeFile(path.join(root, file), `
				const fs = require('node:fs');
				if (!fs.existsSync('generated')) process.exit(1);
				fs.writeFileSync('${path.basename(file)}.args', process.argv.slice(2).join(' '));
				setInterval(() => {}, 1000);
			`);
		}
		const dev = spawn(process.execPath, [devScript, '--db=local', '--tests'], { env, timeout: 15000 });
		const stopped = once(dev, 'close');
		for (let i = 0; i < 100 && dev.exitCode === null; i++) {
			if (await fs.access(path.join(root, 'tsc.args')).then(() => true, () => false) &&
				await fs.access(path.join(root, 'webpack.js.args')).then(() => true, () => false)) break;
			await new Promise(resolve => setTimeout(resolve, 50));
		}
		assert.equal(await fs.readFile(path.join(root, 'tsc.args'), 'utf8'), '-p tsconfig.dev.json --watch');
		assert.equal(await fs.readFile(path.join(root, 'webpack.js.args'), 'utf8'), 'serve --config webpack.dev.js');
		const runtime = await fs.readFile(path.join(root, 'generated'), 'utf8');
		assert.equal(path.dirname(runtime), os.tmpdir());
		await fs.access(runtime);
		await assert.rejects(command('restart'), /Development is running/);
		assert.match(await command('stop'), /Server stopped/);
		await stopped;
		await assert.rejects(fs.access(runtime), { code: 'ENOENT' });

		await fs.rename(configFile, path.join(root, '.pony-dev/config.json'));
		assert.match(await command('db', '--db=local'), /Copied .*config\.json/);
		assert.deepEqual(JSON.parse(await fs.readFile(configFile, 'utf8')), config);
	} finally {
		await command('stop').catch(() => {});
		await fs.rm(root, { recursive: true, force: true });
	}
});
