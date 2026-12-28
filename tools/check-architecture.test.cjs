const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { scan, check } = require('./check-architecture.cjs');

function fixture(t, files) {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pony-architecture-'));
	t.after(() => fs.rmSync(root, { recursive: true, force: true }));
	const project = path.join(root, 'tsconfig.json');
	fs.writeFileSync(project, JSON.stringify({
		compilerOptions: {
			target: 'es2017', module: 'commonjs', noLib: true, types: [],
			experimentalDecorators: true, emitDecoratorMetadata: true,
		},
	}));
	for (const [name, contents] of Object.entries(files)) {
		const file = path.join(root, 'src/ts', name);
		fs.mkdirSync(path.dirname(file), { recursive: true });
		fs.writeFileSync(file, contents);
	}
	return scan(project);
}

test('both applications can share a contract and tools can exercise both sides', t => {
	const graphs = fixture(t, {
		'common/value.ts': 'export const value = 1;',
		'server/server.ts': "import { value } from '../common/value'; console.log(value);",
		'bootstrap.ts': "export { value } from './common/value';",
		'tools/harness.ts': "import '../bootstrap'; import '../server/server';",
	});
	const result = check(graphs, []);
	assert.deepEqual(result.errors, []);
	assert.deepEqual(result.runtime.entries['server/server.ts'], ['common/value.ts', 'server/server.ts']);
	assert.equal(check(graphs, ['runtime common/value.ts -> bootstrap.ts']).errors.length, 1);
});

test('a re-export exposes the path into the other application, even in a cycle', t => {
	const graphs = fixture(t, {
		'server/server.ts': "import '../common/index';",
		'common/index.ts': "export * from '../client/render';",
		'client/render.ts': "import '../common/index'; export const render = 1;",
	});
	const result = check(graphs, []);
	assert.equal(result.errors.length, 1);
	assert.match(result.errors[0], /server\/server\.ts -> common\/index\.ts -> client\/render\.ts/);
	assert.equal(result.runtime.cycles.length, 1);
	assert.deepEqual(check(graphs, ['runtime common/index.ts -> client/render.ts']).errors, []);
});

test('erased types cannot turn into decorator loads under a source exception', t => {
	const graphs = fixture(t, {
		'client/widget.ts': 'export class Widget {}',
		'common/types.ts': "export type Ref = import('../client/widget').Widget;",
		'server/server.ts': "import { Widget } from '../client/widget'; @log class App { constructor(w: Widget) {} }",
	});
	const result = check(graphs, []);
	assert.deepEqual(Object.keys(result.violations).sort(), [
		'runtime server/server.ts -> client/widget.ts',
		'source common/types.ts -> client/widget.ts',
	]);
	assert.equal(check(graphs, ['source server/server.ts -> client/widget.ts']).errors.length, 3);
});

test('rejects dependencies through generated files, packages, runtime loads and tools', t => {
	const graphs = fixture(t, {
		'common/data.ts': "import '../generated/hash'; require('node:fs'); import('../tools/run');",
		'generated/hash.ts': "import '../server/db';",
		'server/db.ts': "import driver = require('../client/widget'); console.log(driver);",
		'client/widget.ts': 'export const name = 1;',
		'tools/run.ts': 'export {};',
	});
	assert.deepEqual(Object.keys(check(graphs, []).violations).sort(), [
		'runtime common/data.ts -> server/package:node:fs',
		'runtime common/data.ts -> tools/run.ts',
		'runtime generated/hash.ts -> server/db.ts',
		'runtime server/db.ts -> client/widget.ts',
	]);
});

test('keeps socket transports out of portable binary codecs', t => {
	const graphs = fixture(t, {
		'common/codec.ts': "import 'ag-sockets/dist/packet/binaryReader'; import 'ag-sockets/dist/packet/binaryWriter';",
		'common/protocol.ts': "import './codec'; import 'ag-sockets'; import 'ag-sockets/dist/browser';",
		'client/socket.ts': "import 'ag-sockets/dist/browser';",
	});
	assert.deepEqual(Object.keys(check(graphs, []).violations).sort(), [
		'runtime common/protocol.ts -> client/package:ag-sockets/dist/browser',
		'runtime common/protocol.ts -> server/package:ag-sockets',
	]);
});

test('checks Node module.require and prevents browser and shared use of server packages', t => {
	const graphs = fixture(t, {
		'common/a.ts': "module.require('../client/widget'); require('fs-extra'); require('canvas');",
		'client/widget.ts': "module['require']('canvas'); import fs = require('fs-extra'); console.log(fs);",
	});
	assert.deepEqual(Object.keys(check(graphs, []).violations).sort(), [
		'runtime client/widget.ts -> server/package:canvas',
		'runtime client/widget.ts -> server/package:fs-extra',
		'runtime common/a.ts -> client/widget.ts',
		'runtime common/a.ts -> server/package:canvas',
		'runtime common/a.ts -> server/package:fs-extra',
	]);
});

test('does not silently omit unresolved or computed application imports', t => {
	assert.throws(() => fixture(t, { 'common/a.ts': "require('../missing');" }), /unresolved/);
	assert.throws(() => fixture(t, { 'server/a.ts': 'import(path);' }), /cannot verify/);
	assert.throws(() => fixture(t, { 'server/a.ts': 'module.require(target);' }), /cannot verify/);
});
