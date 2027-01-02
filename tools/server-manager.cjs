const { spawn, spawnSync } = require('node:child_process');
const { createHash, randomBytes } = require('node:crypto');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { createInterface } = require('node:readline');
const { setTimeout: delay } = require('node:timers/promises');
const { parseArgs, styleText } = require('node:util');
const createConfig = require('../docker/init-config.cjs');
const { resolveAssetPack, hasBuild } = require('./asset-pack.cjs');

const root = path.join(__dirname, '..');
process.chdir(root);

const windows = process.platform === 'win32';
const serverCommand = windows ? 'server.cmd' : './server.sh';
const devCommand = windows ? 'dev.cmd' : './dev.sh';
const log = path.join('logs', 'server-manager.log');
const controlKey = path.join('logs', 'server-manager.key');
const project = 'pony-dev-' + createHash('sha256').update(root).digest('hex').slice(0, 12);
const endpoint = windows ? `\\\\.\\pipe\\${project}` : `\0${project}`;
const children = new Set();
let stopping = false;

function run(program, args, { onMessage, ...options } = {}) {
	if (stopping) return Promise.reject(new Error('Server manager is stopping.'));
	return new Promise((resolve, reject) => {
		const stdio = onMessage ? ['inherit', 'inherit', 'inherit', 'ipc'] : 'inherit';
		const child = spawn(program, args, { stdio, detached: !windows, ...options });
		if (onMessage) child.once('message', onMessage);
		children.add(child);
		child.once('error', reject);
		child.once('close', (code, signal) => {
			children.delete(child);
			if (code === 0) resolve();
			else reject(new Error(`${program} ${args[0]} exited with ${signal || code}.`));
		});
	});
}

function npm(...args) {
	return windows
		? run(process.env.ComSpec || 'cmd.exe', ['/d', '/c', 'npm', ...args])
		: run('npm', args);
}

function available(program, ...args) {
	return spawnSync(program, args, { stdio: 'ignore', timeout: 5000 }).status === 0;
}

async function configureDatabase(mode) {
	const file = path.resolve(process.env.PONY_DEV_CONFIG || 'config.json');
	const legacy = path.join('.pony-dev', 'config.json');
	if (!process.env.PONY_DEV_CONFIG && !fs.existsSync(file) && fs.existsSync(legacy)) {
		fs.copyFileSync(legacy, file, fs.constants.COPYFILE_EXCL);
		console.log(`Copied ${legacy} to ${file}.`);
	}
	const dockerAvailable = () => available('docker', 'info') && available('docker', 'compose', 'version');
	if (!fs.existsSync(file) && mode !== 'local' && !process.env.PONY_DEV_CONFIG && dockerAvailable()) {
		const host = 'localhost:8092';
		createConfig(file, {
			host: `http://${host}/`,
			port: 8092,
			local: host,
			adminPort: 8092,
			adminLocal: host,
			servers: require('../config-template.json').servers.map((server, index) =>
				index === 0 ? { ...server, port: 8092, local: host } : server),
		});
		console.log(`Created ${file}.`);
	}
	if (!fs.existsSync(file)) {
		throw new Error('Set up MongoDB and config.json as described in the README, or use --db=docker.');
	}

	const config = require(file);
	const uri = URL.parse(config.db);
	const dockerAddress = uri?.hostname === 'mongo';
	const docker = mode === 'docker' || (mode === 'auto' && dockerAddress);
	if (docker && !dockerAvailable()) {
		throw new Error('Start Docker with Compose, or configure a running MongoDB instance and use --db=local.');
	}
	process.env.PONY_DEV_CONFIG = file;
	delete process.env.PONY_DEV_DB;

	if (docker) {
		if (!dockerAddress || uri.protocol !== 'mongodb:' || (uri.port && uri.port !== '27017') ||
			!uri.username || !uri.password || uri.pathname.length < 2) {
			throw new Error('Docker mode needs a MongoDB URI with credentials, a database name and host mongo:27017.');
		}
		const port = process.env.PONY_DEV_MONGO_PORT || '27018';
		if (!/^\d+$/.test(port) || +port < 1 || +port > 65535) throw new Error('Invalid PONY_DEV_MONGO_PORT.');
		await run('docker', ['compose', '-p', project, '-f', 'compose.yaml', '-f', 'docker/compose.dev.yaml',
			'up', '-d', '--no-recreate', '--wait', '--wait-timeout', '120', 'mongo'], {
			env: { ...process.env, PONY_CONFIG: file, PONY_DEV_MONGO_PORT: String(+port) },
		});
		uri.hostname = '127.0.0.1';
		uri.port = port;
		process.env.PONY_DEV_DB = uri.href;
	} else if (dockerAddress) {
		throw new Error('Local mode needs a host-accessible MongoDB URI. Set db in config.json or use --db=docker.');
	}

	const { MongoClient } = require('mongodb');
	try {
		const client = await MongoClient.connect(process.env.PONY_DEV_DB || config.db, {
			serverSelectionTimeoutMS: 5000,
		});
		try {
			await client.db().command({ ping: 1 });
		} finally {
			await client.close();
		}
	} catch {
		throw new Error(`Cannot connect to ${docker ? 'Docker' : 'local'} MongoDB. Check the address and credentials in the config.`);
	}
	console.log(`MongoDB is ready (${docker ? 'Docker' : 'local'}).`);
	return config;
}

function ensureState() {
	fs.mkdirSync(path.dirname(log), { recursive: true, mode: 0o700 });
	try {
		fs.writeFileSync(controlKey, randomBytes(32).toString('hex'), { flag: 'wx', mode: 0o600 });
	} catch (error) {
		if (error.code !== 'EEXIST') throw error;
	}
}

function request(command) {
	// Allow stopping a manager that was started before the key moved.
	const file = [controlKey, path.join('.pony-dev', 'control-key')].find(file => fs.existsSync(file));
	if (!file) return Promise.resolve('');
	const key = fs.readFileSync(file, 'utf8');
	return new Promise((resolve, reject) => {
		let reply = '';
		const socket = net.createConnection(endpoint, () => socket.write(`${key} ${command}\n`));
		socket.setTimeout(3000, () => socket.destroy(new Error('Server manager did not respond.')));
		socket.on('data', data => reply += data);
		socket.on('end', () => resolve(reply));
		socket.on('error', error => {
			if (['ENOENT', 'ECONNREFUSED'].includes(error.code) || (error.code === 'ECONNRESET' && command === 'status')) resolve('');
			else reject(error);
		});
	});
}

async function manage(status, work, mode = '') {
	ensureState();
	const key = fs.readFileSync(controlKey, 'utf8');
	const server = net.createServer(socket => {
		let input = '';
		socket.on('error', () => socket.destroy());
		socket.setTimeout(1000, () => socket.destroy());
		socket.on('data', data => {
			input += data;
			if (input.length > 80) return socket.destroy();
			if (!input.endsWith('\n')) return;
			if (input === `${key} status\n`) socket.end(stopping ? 'Stopping' : status());
			else if (input === `${key} mode\n`) socket.end(mode);
			else if (input === `${key} stop\n`) {
				socket.end('Stopping', () => stop(0));
			} else socket.end();
		});
	});
	await new Promise((resolve, reject) => server.once('error', reject).listen(endpoint, resolve))
		.catch(error => {
			if (error.code === 'EADDRINUSE') throw new Error('A server manager is already active. Use status or stop.');
			throw error;
		});

	async function stop(code) {
		if (stopping) return;
		stopping = true;
		await Promise.all([...children].filter(child => child.pid).map(async child => {
			const closed = new Promise(resolve => child.once('close', resolve));
			if (windows) {
				const taskkill = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'taskkill.exe');
				spawnSync(taskkill, ['/pid', String(child.pid), '/t', '/f'], { stdio: 'ignore' });
			} else {
				try { process.kill(-child.pid, 'SIGTERM'); } catch (error) {
					if (error.code !== 'ESRCH') throw error;
				}
			}
			await closed;
		}));
		process.exit(code);
	}
	process.once('SIGINT', () => stop(0));
	process.once('SIGTERM', () => stop(0));
	try {
		await work();
	} catch (error) {
		if (stopping) return;
		if (!children.size) throw error;
		console.error(error.message);
		await stop(1);
	} finally {
		if (!stopping) server.close();
	}
}

async function build(sprites) {
	if (sprites) {
		await npm('exec', '--no', '--', 'gulp', 'sprites', '--fast');
	}
	await npm('run', 'build', '--', '--fast');
}

function productionProcesses(config) {
	const games = new Map();
	const ids = new Set(['login', 'admin']);
	for (const server of config.servers.filter(server => !server.hidden)) {
		const { id } = server;
		const port = server.port ?? config.port;
		if (typeof id !== 'string' || !/^[a-zA-Z_][a-zA-Z0-9_-]*$/.test(id) || ids.has(id)) {
			throw new Error(`Invalid or duplicate server ID "${id}".`);
		}
		if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error(`Invalid port for server "${id}".`);
		if (games.has(port)) throw new Error(`Servers "${games.get(port)}" and "${id}" both use port ${port}.`);
		ids.add(id);
		games.set(port, id);
	}
	const primary = games.get(config.port);
	games.delete(config.port);
	const adminPort = config.adminPort ?? config.port;
	const separateAdmin = adminPort !== config.port;
	if (!Number.isInteger(adminPort) || adminPort < 1 || adminPort > 65535 || games.has(adminPort)) {
		throw new Error('adminPort must be a valid port distinct from the separate game ports.');
	}
	return [
		{
			label: (separateAdmin ? 'login' : 'login/admin') + (primary ? ` + ${primary}` : ''),
			port: config.port,
			args: ['--login', ...(separateAdmin ? [] : ['--admin']), ...(primary ? ['--game', primary] : [])],
		},
		...(separateAdmin ? [{ label: 'admin', port: adminPort, args: ['--admin', '--standaloneadmin'] }] : []),
		...[...games].map(([port, id]) => ({ label: id, port, args: ['--game', id] })),
	];
}

async function launch(mode, sprites, tests, dev) {
	let status = 'Starting';
	await manage(() => status, async () => {
		const config = await configureDatabase(mode);
		const origin = new URL(config.host);
		const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname);
		if (!['http:', 'https:'].includes(origin.protocol)) {
			throw new Error('Set host in config.json to the public HTTP or HTTPS URL.');
		}
		if (dev && (origin.protocol !== 'http:' || !loopback || config.proxy || Number(origin.port || 80) !== config.port)) {
			throw new Error('Development needs a loopback HTTP host matching port and proxy disabled.');
		}
		const localBind = origin.hostname === '[::1]' ? '::1' : '127.0.0.1';
		process.env.PONY_DEV_BIND = dev ? localBind : process.env.PONY_SERVER_BIND || localBind;
		delete process.env.PONY_DOCKER_LOOPBACK;
		if (dev && config.port === 8091) throw new Error('Use a different game port. Webpack uses port 8091.');
		const processes = dev ? [] : productionProcesses(config);
		if (!hasBuild(resolveAssetPack(config)) || !fs.existsSync('src/scripts/server/server.js') ||
			(!dev && !fs.existsSync('build/sw.min.js'))) await build(false);

		if (dev) {
			status = `Development watchers at ${origin.href}`;
			// Windows taskkill ends the entire tree without running the game's exit handlers.
			const runtime = fs.mkdtempSync(path.join(os.tmpdir(), 'redux-dev-'));
			process.once('exit', () => fs.rmSync(runtime, { recursive: true, force: true, maxRetries: 3 }));
			const generated = Promise.withResolvers();
			const gulp = run(process.execPath, ['node_modules/gulp/bin/gulp.js', 'dev', '--wait-for-compile',
				'--port', String(config.port), ...(sprites ? ['--sprites', '--fast'] : []),
				// The development compiler intentionally never writes rule modules to src/scripts.
				...(tests ? ['--tests', '--typescript', '--initial'] : [])],
			{ env: { ...process.env, PONY_DEV_RUNTIME: runtime, TS_NODE_FILES: 'true' }, onMessage: generated.resolve });
			await Promise.race([gulp, generated.promise]);
			await Promise.race([
				gulp,
				run(process.execPath, ['node_modules/typescript/bin/tsc', '-p', 'tsconfig.dev.json', '--watch']),
				run(process.execPath, ['node_modules/webpack/bin/webpack.js', 'serve', '--config', 'webpack.dev.js']),
			]);
			throw new Error('A development watcher stopped.');
		}

		const ready = processes.map(() => Promise.withResolvers());
		const exited = processes.map(({ label, port, args }, index) => {
			console.log(`Starting ${label} on port ${port}.`);
			return run(process.execPath, ['pony-town.js', '--port', String(port), ...args], {
				onMessage: ready[index].resolve,
			}).then(
				() => { throw new Error(`${label} stopped.`); },
				error => { throw new Error(`${label}: ${error.message}`); },
			);
		});
		const failure = Promise.race(exited);
		await Promise.race([Promise.all(ready.map(({ promise }) => promise)), failure]);
		status = `Running at ${origin.href}\n${processes.map(({ label, port }) => `  ${label} (${port})`).join('\n')}`;
		if (process.connected) process.send(origin.href);
		await failure;
	}, dev ? 'development' : mode);
}

function showLog(follow, offset) {
	if (!fs.existsSync(log)) throw new Error('No background log yet. Run start --watch.');
	if (follow) console.log('Watching server output. Press Ctrl+C to detach.');
	function read() {
		const fd = fs.openSync(log, 'r');
		try {
			const size = fs.fstatSync(fd).size;
			const initial = offset === undefined;
			if (initial) offset = Math.max(0, size - 65536);
			if (size < offset) offset = 0;
			while (offset < size) {
				const buffer = Buffer.alloc(Math.min(65536, size - offset));
				const count = fs.readSync(fd, buffer, 0, buffer.length, offset);
				if (!count) break;
				offset += count;
				const chunk = buffer.subarray(0, count);
				process.stdout.write(initial ? chunk.toString().split('\n').slice(-61).join('\n') : chunk);
			}
		} finally {
			fs.closeSync(fd);
		}
	}
	read();
	if (follow) {
		const timer = setInterval(read, 250);
		return () => {
			clearInterval(timer);
			read();
		};
	}
}

async function start(mode, watch) {
	if (await request('status')) throw new Error('A server manager is already active. Use status or stop.');
	ensureState();
	console.log('Starting the production server group.' + (watch ? '' : ' Run console for live output.'));
	const fd = fs.openSync(log, 'a', 0o600);
	const finish = watch && showLog(true, fs.fstatSync(fd).size);
	const child = spawn(process.execPath, [__filename, 'start', `--db=${mode}`], {
		detached: true, windowsHide: true, stdio: ['ignore', fd, fd, 'ipc'],
	});
	fs.closeSync(fd);
	const host = await new Promise((resolve, reject) => {
		child.once('error', reject);
		child.once('exit', () => reject(new Error(`Server startup ended. Run logs for details (${log}).`)));
		child.once('message', host => {
			child.disconnect();
			child.unref();
			resolve(host);
		});
	}).catch(error => {
		if (finish) finish();
		throw error;
	});
	console.log(`Server is ready at ${host}`);
}

async function stop() {
	if (!await request('stop')) {
		console.log('Server is stopped.');
		return;
	}
	for (let attempt = 0; attempt < 50; attempt++) {
		if (!await request('status')) {
			console.log('Server stopped.');
			return;
		}
		await delay(100);
	}
	throw new Error('Server is still stopping. Check status.');
}

async function menu(db) {
	const commands = ['', 'status', 'start', 'restart', 'stop', 'logs'];
	const prompt = '  Select an action > ';
	async function draw() {
		const status = await request('status');
		const summary = status ? status.split('\n')[0] : 'Server is stopped.';
		console.log([
			'', styleText('bold', '  Pony Town Redux'),
			'  ──────────────────────────────────',
			'  ' + styleText(status?.startsWith('Running') ? 'green' : 'yellow', summary),
			'',
			'  Server                  Information',
			'  [2] Start               [1] Status',
			'  [3] Restart             [5] Recent logs',
			'  [4] Stop',
			'',
			'  [0] Close menu',
			'',
		].join('\n'));
	}
	// Raw input can expose Win32 key reports when the previous app left terminal mode 9001 enabled.
	await draw();
	const input = createInterface({ input: process.stdin, output: process.stdout, prompt, terminal: false });
	let closed = false;
	input.once('close', () => { closed = true; });
	try {
		input.prompt();
		for await (const line of input) {
			const choice = line.trim();
			if (choice === '0') break;
			try {
				if (/^[1-5]$/.test(choice)) await execute(commands[Number(choice)], { db });
				else console.log('Choose an action from 0 to 5.');
			} catch (error) {
				console.error(error.message);
			}
			if (!closed) {
				await draw();
				if (!closed) input.prompt();
			}
		}
	} finally {
		input.close();
	}
}

async function main(development) {
	const interactive = process.argv.length === 2 && process.stdin.isTTY && process.stdout.isTTY;
	const defaultCommand = development ? 'start' : interactive ? 'cli' : 'help';
	const { positionals: [command = defaultCommand, ...extra], values } = parseArgs({
		allowPositionals: true,
		options: {
			db: { type: 'string' }, sprites: { type: 'boolean' }, tests: { type: 'boolean' },
			watch: { type: 'boolean', short: 'w' }, help: { type: 'boolean', short: 'h' },
		},
	});
	const mode = values.db ?? 'auto';
	if (extra.length || !['auto', 'docker', 'local'].includes(mode)) {
		throw new Error('Invalid arguments. Run --help for usage.');
	}
	if (development) {
		if (values.watch || !['start', 'help'].includes(command)) {
			throw new Error(`Usage: ${devCommand} [--db=auto|docker|local] [--sprites] [--tests]`);
		}
		if (command === 'help' || values.help) {
			console.log(`Usage: ${devCommand} [--db=auto|docker|local] [--sprites] [--tests]
  Start development watchers with live reload. Press Ctrl+C to stop.
  --sprites   Generate and watch sprite sheets
  --tests     Run the TypeScript suite on source changes`);
			return;
		}
		await launch(mode, values.sprites, values.tests, true);
		return;
	}
	if (command === 'dev') throw new Error(`Start development with ${devCommand}.`);
	if (
		(values.watch && !['start', 'restart', 'logs'].includes(command)) ||
		(values.db && !['start', 'restart', 'db', 'cli'].includes(command)) ||
		(values.sprites && command !== 'build') || values.tests) {
		throw new Error('Invalid arguments. Run help for usage.');
	}
	await execute(values.help ? 'help' : command, values);
}

async function execute(command, values) {
	const mode = values.db ?? 'auto';
	switch (command) {
		case 'help':
			console.log(`Usage: ${serverCommand} <command> [options]
  start | restart [-w]     Run the production server group from config.json
  stop | status            Stop or check the managed processes
  cli                      Open the server management menu (default in a terminal)
  console | c | watch      Follow output live. Ctrl+C detaches
  logs [-w]                Recent output, optionally followed live
  build [--sprites]        Build on the host
  test                     Run the compiled test suite on the host
  db                       Ensure the selected database is ready
  --db=auto|docker|local   Database mode for start, restart, db and cli

Development with live reload: ${devCommand}`);
			break;
		case 'cli':
			await menu(values.db);
			break;
		case 'start':
			if (process.send) await launch(mode, false, false, false);
			else await start(mode, values.watch);
			break;
		case 'stop':
			await stop();
			break;
		case 'restart': {
			const runningMode = await request('mode');
			if (runningMode === 'development') throw new Error(`Development is running. Stop it and rerun ${devCommand} to restart it.`);
			const restartMode = values.db ?? (runningMode || 'auto');
			await stop();
			await start(restartMode, values.watch);
			break;
		}
		case 'status':
			console.log(await request('status') || 'Server is stopped.');
			break;
		case 'console':
		case 'c':
		case 'watch':
		case 'logs':
			showLog(command !== 'logs' || values.watch);
			break;
		case 'db':
			await configureDatabase(mode);
			break;
		case 'build':
		case 'test':
			process.env.PONY_DEV_CONFIG ||= ['config.json', 'config-template.json']
				.find(file => fs.existsSync(file));
			await manage(() => command === 'build' ? 'Building' : 'Testing',
				() => command === 'build' ? build(values.sprites) : npm('test'));
			break;
		default:
			throw new Error(`Unknown command "${command}". Run help for usage.`);
	}
}

function runManager(development) {
	main(development).catch(error => {
		console.error(error.message);
		process.exitCode = 1;
		if (process.connected) process.disconnect();
	});
}

if (require.main === module) runManager(false);
module.exports = runManager;
