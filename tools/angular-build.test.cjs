const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const webpack = require('webpack');

process.env.PONY_DEV_CONFIG = 'config-template.json';
const production = require('../webpack.prod.js');
const development = require('../webpack.dev.js');

test('only production embeds the loading styles in the cached page', () => {
	const render = require('pug').compileFile(path.resolve(__dirname, '../views/index.pug'));
	const page = production => render({
		host: 'http://localhost:8092/', script: '/assets/scripts/bootstrap.js', production, inlineStyle: '.loading{}',
	});
	assert.match(page(true), /<style>\.loading\{\}<\/style>/);
	assert.doesNotMatch(page(false), /\.loading\{\}/);
	assert.match(page(false), /href="\/assets\/styles\/style-inline\.css"/);
});

test('the personal panel keeps key presses local but lets the game release a held movement key', () => {
	const panel = require('pug').renderFile(path.resolve(__dirname, '../src/ts/components/shared/game-ui/game-ui.pug'));
	assert.match(panel, /\(keydown\)="\$event\.stopPropagation\(\)"/);
	assert.doesNotMatch(panel, /\(keyup[^)]*\)="[^"]*stopPropagation/);
});

test('Angular resource entries return the rendered template and track included Pug files', async t => {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pony-template-'));
	t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
	const file = path.join(dir, 'button.pug');
	fs.writeFileSync(file, 'button([disabled]="busy", (click)="save()") Save');
	fs.writeFileSync(path.join(dir, 'page.pug'), 'include button.pug');
	const stats = await new Promise((resolve, reject) => webpack({
		mode: 'development', context: dir, entry: './page.pug', devtool: false,
		module: development.module,
		output: { path: dir, filename: 'template.cjs', library: { type: 'commonjs2' } },
	}, (error, stats) => error ? reject(error) : resolve(stats)));
	assert.equal(stats.hasErrors(), false, stats.toString('errors-only'));
	assert.ok(stats.compilation.fileDependencies.has(file));
	assert.equal(require(path.join(dir, 'template.cjs')), '<button [disabled]="busy" (click)="save()">Save</button>');
});

test('webpack selects each role and confines development scripts to the configured game origin', () => {
	const names = ['bootstrap', 'bootstrap-admin', 'bootstrap-tools'];
	assert.deepEqual(Object.keys(development.entry), names);
	assert.deepEqual(development.devServer.allowedOrigins, [new URL(require('../config-template.json').host).origin]);
	assert.equal(development.devServer.hot, true);
	assert.equal(development.devServer.devMiddleware.publicPath, '/assets/scripts/');
	assert.equal(development.output.publicPath, 'auto');
	assert.equal(development.output.crossOriginLoading, 'anonymous');
	assert.deepEqual(production().map(c => c.name), names);
	assert.deepEqual(production({ main: true }).map(c => c.name), ['bootstrap']);
	const [admin] = production({ admin: true });
	assert.equal(admin.name, 'bootstrap-admin');
	assert.equal(path.basename(path.dirname(admin.output.path)), 'assets-admin');
});
