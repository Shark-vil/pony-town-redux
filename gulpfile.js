require('source-map-support').install();

const fs = require('fs');
const path = require('path');
const gulp = require('gulp');
const _ = require('lodash');
const gulpif = require('gulp-if');
const rev = require('gulp-rev').default;
const sass = require('gulp-sass')(require('sass'));
const postcss = require('gulp-postcss');
const {
	resolveAssetPack, writePackInfo, hasSprites, baseFiles, spriteStamp, buildReport, clickKey, catalogSources, modeCatalogGlobs,
} = require('./tools/asset-pack.cjs');
const { optimizeImages, parseChangelog } = require('./tools/build-assets.cjs');
const { sassOptions, postcssPlugins } = require('./tools/styles.cjs');
const sizereport = require('gulp-sizereport');
const { deleteAsync } = require('del');
const { once } = require('node:events');
const spawn = require('child_process').spawn;
const { pipeline } = require('stream/promises');
const argv = require('yargs')(process.argv.slice(2)).parseSync();
const config = require(path.resolve(__dirname, process.env.PONY_DEV_CONFIG || 'config.json'));
const stamp = Math.floor(Math.random() * 0xffffffff);
const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-';
const HASH = _.range(0, 10).map(() => chars[Math.floor(Math.random() * chars.length)]).join('');

let development = true;

const runAsync = (command, args) => new Promise((resolve, reject) => {
	const proc = spawn(command, args)
		.on('error', reject)
		.on('close', (code, signal) => {
			if (code === 0) {
				resolve();
			} else {
				reject(new Error(`${command} ${args.join(' ')} failed (${signal || code})`));
			}
		});

	proc.stdout.pipe(process.stdout);
	proc.stderr.pipe(process.stderr);
});

const readFile = src => fs.readFileSync(src, { encoding: 'utf-8' });

const lintCode = code => (code.trim() + '\n')
	.replace(/\r\n/g, '\n')
	.replace(/  /g, '\t')
	.replace(/"/g, "'");

const npmScript = (name, args = []) => {
	const func = () => {
		const npmArgs = ['run', name, ...args];
		return process.platform === 'win32'
			? runAsync(process.env.ComSpec || 'cmd.exe', ['/d', '/c', 'npm', ...npmArgs])
			: runAsync('npm', npmArgs);
	};
	func.displayName = `npm run ${name}`;
	return func;
};

const clean = () => deleteAsync([
	'build/*',
	'temp/*',
	'!temp/.gitignore',
]);

const clearnAdmin = () => deleteAsync([
	'build/assets-admin',
]);

const manifest = cb => {
	const json = {
		name: config.title,
		short_name: config.title,
		start_url: '/',
		scope: '/',
		theme_color: '#5b6ee1',
		background_color: '#5b6ee1',
		display: 'standalone',
		icons: [
			{
				src: '/android-chrome-192x192.png',
				sizes: '192x192',
				type: 'image/png'
			},
			{
				src: '/android-chrome-512x512.png',
				sizes: '512x512',
				type: 'image/png'
			}
		]
	};

	fs.writeFile('src/ts/generated/changelog.ts', JSON.stringify(json, null, 2), 'utf8', cb);
};

let pack;
// In --fast builds gulp-if creates a through2 stream that can leave pipeline() pending on Node 24.
const imageOptimizers = () => argv.fast ? [] : [optimizeImages()];

const generateSprites = async () => {
	fs.mkdirSync('tools/output/images', { recursive: true });
	fs.rmSync(spriteStamp, { force: true });
	await runAsync(process.execPath, [
		'-r', 'ts-node/register/transpile-only', 'src/ts/tools/create-sprites.ts', pack.sourcePath, pack.tree || '',
	]);
	await pipeline(
		gulp.src('tools/output/images/*', { encoding: false }),
		...imageOptimizers(),
		gulp.dest('assets/images'));
	fs.writeFileSync(spriteStamp, pack.report.fingerprint);
};

const sprites = async () => {
	pack = resolveAssetPack(config);
	await generateSprites();
	writePackInfo(pack);
};

const prepareAssets = async () => {
	pack = resolveAssetPack(config);
	if (!hasSprites(pack)) await generateSprites();
	writePackInfo(pack);
};

const recordAssets = async () => {
	const report = { ...pack.report, baseFiles: baseFiles(pack) };
	fs.writeFileSync(buildReport, JSON.stringify(report, null, 2) + '\n');
};

const changelog = cb => {
	const parseFile = file => fs.existsSync(file) ? parseChangelog(readFile(file)) : [];
	const publicEntries = config.nochangelog ? [] : parseFile('CHANGELOG.md');
	const devEntries = config.nochangelog ? [] : parseFile('DEVCHANGELOG.md');

	const type = `{ version: string; changes: string[]; }[]`;
	const code = `export const CHANGELOG_PUBLIC: ${type} = ${JSON.stringify(publicEntries, null, 2)};\n\nexport const CHANGELOG_DEV: ${type} = ${JSON.stringify(devEntries, null, 2)};\n\nexport const CHANGELOG_ALL: ${type} = ${JSON.stringify([...publicEntries, ...devEntries], null, 2)};\n`;
	fs.writeFile('src/ts/generated/changelog.ts', code, 'utf8', cb);
};

const shaders = cb => {
	function getShaderCode(filePath) {
		return fs.readFileSync(filePath, 'utf8')
			.replace(/^\s*\n/gm, '').trim();
	}

	const dir = path.join('src', 'ts', 'graphics', 'shaders');
	const code = fs.readdirSync(dir)
		.map(file => [_.camelCase(file.replace(/\.glsl$/, '')), path.join(dir, file)])
		.map(([name, filePath]) => `export const ${name}Shader = \`${getShaderCode(filePath)}\`;`)
		.join('\n\n');
	fs.writeFile('src/ts/generated/shaders.ts', lintCode(code), 'utf8', cb);
};

const hash = cb => {
	const code = `export const HASH = '${HASH}';\nexport const STAMP = ${stamp};`;
	fs.writeFileSync('src/ts/generated/hash.ts', lintCode(code), 'utf8');
	fs.writeFile('src/ts/generated/hash.json', JSON.stringify({ HASH, STAMP: stamp }), 'utf8', cb);
};

const rollbar = cb => {
	const { environment, clientToken } = config.rollbar || {};
	const code = `export const ROLLBAR_ENV = '${environment}';\nexport const ROLLBAR_TOKEN = '${clientToken}';`;
	fs.writeFile('src/ts/generated/rollbarConfig.ts', lintCode(code), 'utf8', cb);
};

const assetsRev = cb => {
	const json = fs.readFileSync('build/rev-manifest.json', 'utf8');
	const data = _.mapValues(JSON.parse(json), value => value.replace(/^\S+-([a-f0-9]{10})\.\S+$/, '$1'));
	const code = `export const REV: { [key: string]: string; } = ${JSON.stringify(data, null, 4)};`;
	fs.writeFile('src/ts/generated/rev.ts', lintCode(code), 'utf8', cb);
};

const assetsCopy = () => pipeline(
	gulp.src('assets/**/*', { encoding: false }),
	async function* (files) {
		for await (const file of files) {
			if (pack.click && file.relative.split(path.sep).join('/') === clickKey) file.contents = pack.click;
			yield file;
		}
	},
	...imageOptimizers(),
	rev(),
	gulp.dest('build/assets'),
	rev.manifest(),
	gulp.dest('build'));

function buildSass(name, src, dest) {
	const result = () => {
		const compile = sass(sassOptions);
		if (development) compile.on('error', sass.logError);
		return gulp.src([src], { base: 'src' })
			.pipe(compile)
			.pipe(postcss(postcssPlugins(development)))
			.pipe(gulpif(!development, rev()))
			.pipe(gulp.dest(dest));
	};
	result.displayName = `sass (${name})`;
	return result;
}

const sassMain = buildSass('main', 'src/styles/style.scss', 'build/assets');
const sassInline = buildSass('inline', 'src/styles/style-inline.scss', 'build/assets');
const sassTools = buildSass('tools', 'src/styles/style-tools.scss', 'build/assets');
const sassAdmin = buildSass('admin', 'src/styles/style-admin.scss', 'build/assets-admin');
const sassTasks = gulp.series(sassMain, sassInline, sassTools, sassAdmin);

const ts = npmScript('ts');

const watchTests = cb => {
	// Rerun in a fresh process. Reloading modules in place registers Mongoose models twice.
	const args = ['--', '--timeout', '10000'];
	if (argv.debugTests) args.push('--inspect');
	const run = argv.coverage ? npmScript('coverage-js') : npmScript(argv.typescript ? 'test-ts' : 'test-js', args);
	const files = [argv.typescript ? 'src/ts/**/*.ts' : 'src/scripts/**/*.js', 'src/tests/**/*.{json,txt,png}'];
	gulp.watch(files, { delay: 1000, ignoreInitial: !argv.initial }, () => run().catch(error => console.error(error.message)));
	cb();
};

const size = () => gulp.src([
	'build/assets/*.js',
	'build/assets/scripts/*.js',
	'build/assets-admin/scripts/*.js',
	'build/assets/styles/*.css',
	'build/assets-admin/styles/*.css',
], { encoding: false }).pipe(sizereport({ gzip: true, total: true }));

const music = async () => {
	const dir = path.join(config.assetsPath, 'assets/music');
	for await (const file of fs.promises.glob('*.wav', { cwd: dir })) {
		const input = path.join(dir, file);
		const output = path.join('assets/music', path.basename(file, '.wav'));
		await runAsync('ffmpeg', ['-y', '-i', input, '-acodec', 'libmp3lame', output + '.mp3']);
		await runAsync('ffmpeg', ['-y', '-i', input, '-acodec', 'libvorbis', output + '.webm']);
	}
};

const serverDev = cb => {
	if (argv.noserver) return cb();
	const args = ['--inspect', 'src/scripts/server/server.js', '--color', '--beta', '--admin'];
	if (argv.port) args.push('--port', String(argv.port));
	if (argv.adm) args.push('--adm');
	else args.push('--login', '--game', '--tools');

	let server;
	function start() {
		// The first matching emit must belong to this run, even with an existing production build.
		const hashFile = 'src/scripts/generated/hash.js';
		if (argv.waitForCompile && (!fs.existsSync(hashFile) || !readFile(hashFile).includes(HASH))) return;
		const child = spawn(process.execPath, args, {
			stdio: 'inherit', env: { ...process.env, NODE_ENV: 'development' },
		});
		server = child;
		child.once('close', code => {
			if (server === child) process.exit(code ?? 1);
		});
	}

	process.once('exit', () => server?.kill());
	process.once('SIGINT', () => process.exit(0));
	process.once('SIGTERM', () => process.exit(0));
	gulp.watch([
		'src/scripts/common/**/*.js',
		'src/scripts/generated/**/*.js',
		'src/scripts/graphics/**/*.js',
		'src/scripts/server/**/*.js',
		'src/scripts/modes/{shared,server}.js',
		'src/scripts/modes/*/{shared,server}/**/*.js',
		// In development the game's script compiler owns these inputs and emits outside src/scripts.
		'!src/scripts/modes/*/server/rules/**/*.js',
		'!src/scripts/modes/*/server/ruleWorker.js',
		'views/index.pug',
	], { delay: 1000 }, async () => {
		if (server) {
			const previous = server;
			server = undefined;
			const closed = once(previous, 'close');
			previous.kill();
			await closed;
		}
		start();
	}).once('ready', () => {
		// Generate revision files before the manager starts either compiler.
		if (argv.waitForCompile) process.send?.('generated');
		if (!server) start();
	});
	cb();
};

let webpackScript = 'webpack-prod';
const webpackArgs = ['--'];

if (argv.parallel) {
	webpackScript = 'webpack-prod-parallel';
}

if (argv.debug) {
	webpackScript = 'webpack-debug';
}

if (argv.main) {
	webpackScript = 'webpack-main';
}

if (argv.beta) {
	webpackArgs.push('--env', 'beta');
}

if (argv.timing) {
	webpackArgs.push('--env', 'timing');
}

const webpackProd = npmScript(webpackScript, webpackArgs);
const webpackAdmin = npmScript('webpack-admin');
const sw = npmScript('sw');

const assets = gulp.series(assetsCopy, assetsRev);
const common = gulp.series(manifest, hash, rollbar, changelog, shaders, assets, sassTasks);

const watch = cb => {
	gulp.watch(['CHANGELOG.md', 'DEVCHANGELOG.md'], changelog);
	gulp.watch(['src/styles/**/*.scss'], sassTasks);
	gulp.watch(['src/ts/graphics/shaders/*.glsl'], shaders);

	if (argv.coverage || argv.tests) {
		return watchTests(cb);
	}

	cb();
};

const watchTools = cb => {
	const inputs = [...catalogSources, ...modeCatalogGlobs];
	if (argv.sprites) {
		inputs.push('src/ts/tools/trigger.txt');
		gulp.watch(['assets/**/*'], { debounceDelay: 1000, readDelay: 1000 }, assets);
	}
	gulp.watch(inputs, sprites);
	cb();
};

const setProd = cb => {
	development = false;
	cb();
};

const spritesTask = argv.sprites ? sprites : prepareAssets;

// tsc leaves renamed and removed mode modules in the output directory.
const cleanModes = () => deleteAsync(['src/scripts/server/modes', 'src/scripts/modes']);
const build = gulp.series(prepareAssets, clean, setProd, common, cleanModes, ts, webpackProd, sw, size, recordAssets);
const admin = gulp.series(clearnAdmin, setProd, sassAdmin, ts, webpackAdmin);
const dev = gulp.series(spritesTask, clean, common, recordAssets, gulp.parallel(serverDev, watch, watchTools));

module.exports = {
	music,
	admin,
	build,
	dev,
	sprites,
	default: dev,
	test: watchTests,
};
