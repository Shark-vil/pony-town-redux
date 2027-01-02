const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { scan, check } = require('./check-architecture.cjs');

function fixture(t, files, { compilerOptions, compiled } = {}) {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pony-architecture-'));
	t.after(() => fs.rmSync(root, { recursive: true, force: true }));
	const project = path.join(root, 'tsconfig.json');
	fs.writeFileSync(project, JSON.stringify({
		compilerOptions: {
			target: 'es2017', module: 'commonjs', noLib: true, types: [],
			experimentalDecorators: true, emitDecoratorMetadata: true, ...compilerOptions,
		},
	}));
	for (const [base, sources] of [['src/ts', files], ['src/scripts', compiled || {}]]) {
		for (const [name, contents] of Object.entries(sources)) {
			const file = path.join(root, base, name);
			fs.mkdirSync(path.dirname(file), { recursive: true });
			fs.writeFileSync(file, contents);
		}
	}
	return scan(project, !!compiled);
}

test('both applications can share a contract and tools can exercise both sides', t => {
	const graphs = fixture(t, {
		'common/value.ts': 'export const value = 1;',
		'server/server.ts': "import { value } from '../common/value'; console.log(value);",
		'bootstrap.ts': "export { value } from './common/value';",
		'tools/harness.ts': "import '../bootstrap'; import '../server/server';",
	});
	const result = check(graphs);
	assert.deepEqual(result.errors, []);
	assert.deepEqual(result.runtime.entries['server/server.ts'], ['common/value.ts', 'server/server.ts']);
	assert.deepEqual(result.source.entries['bootstrap.ts'], ['bootstrap.ts', 'common/value.ts']);
});

test('mode registrations reach server implementations but never cross into the browser', t => {
	const files = {
		'server/server.ts': "import '../modes/server';",
		'modes/server.ts': "import './demo/server';",
		'modes/demo/server/index.ts': "import '../../../server/sdk';",
		'server/sdk.ts': 'export {};',
		'bootstrap.ts': 'export {};',
	};
	const compiled = {
		'server/server.js': "require('../modes/server');",
		'modes/server.js': "require('./demo/server');",
		'modes/demo/server/index.js': "require('../../../server/sdk');",
		'server/sdk.js': '',
		'bootstrap.js': '',
	};
	const result = check(fixture(t, files, { compiled }));
	assert.deepEqual(result.errors, []);
	assert.deepEqual(result.runtime.entries['server/server.ts'],
		['modes/demo/server/index.ts', 'modes/server.ts', 'server/sdk.ts', 'server/server.ts']);
	assert.deepEqual(result.runtime.entries['bootstrap.ts'], ['bootstrap.ts']);
	const bad = check(fixture(t, { ...files,
		'bootstrap.ts': "import './modes/server';",
		'server/sdk.ts': "import '../client/render';",
		'client/render.ts': 'export {};',
	}));
	assert.equal(bad.errors.length, 2);
	assert.match(bad.errors.join('\n'), /bootstrap\.ts -> modes\/server\.ts/);
	assert.match(bad.errors.join('\n'), /server\/server\.ts -> modes\/server\.ts -> modes\/demo\/server\/index\.ts -> server\/sdk\.ts -> client/);
	assert.throws(() => fixture(t, files, { compiled: { ...compiled, 'modes/demo/server.js': '' } }), /compiled dependencies differ/);
	assert.throws(() => fixture(t, { 'modes/demo/misc.ts': 'export {};' }), /Unclassified/);
});

test('the compiler and each worker have their own checked process entry', t => {
	const files = {
		'server/scripts/compiler.ts': "import 'node:fs';",
		'server/scripts/worker.ts': 'export {};',
		'modes/demo/server/ruleWorker.ts': "import '../../../server/scripts/worker'; import './rules';",
		'modes/demo/server/rules/index.ts': 'export {};',
		'bootstrap.ts': 'export {};',
	};
	const compiled = {
		'server/scripts/compiler.js': "require('node:fs');",
		'server/scripts/worker.js': '',
		'modes/demo/server/ruleWorker.js': "require('../../../server/scripts/worker'); require('./rules');",
		'modes/demo/server/rules/index.js': '',
		'bootstrap.js': '',
	};
	const result = check(fixture(t, files, { compiled }));
	assert.deepEqual(result.errors, []);
	for (const { entries } of [result.source, result.runtime]) {
		assert.deepEqual(entries['server/scripts/compiler.ts'], ['server/scripts/compiler.ts']);
		assert.deepEqual(entries['modes/demo/server/ruleWorker.ts'],
			['modes/demo/server/ruleWorker.ts', 'modes/demo/server/rules/index.ts', 'server/scripts/worker.ts']);
		assert.deepEqual(entries['bootstrap.ts'], ['bootstrap.ts']);
	}
	const broken = check(fixture(t, { ...files, 'bootstrap.ts': "import './modes/demo/server/ruleWorker';" }));
	assert.match(broken.errors.join('\n'), /bootstrap\.ts -> modes\/demo\/server\/ruleWorker\.ts/);
});

test('both entry points share mode data, with views confined to the browser', t => {
	const files = {
		'bootstrap.ts': "import './modes/client'; import './modes/runtime';",
		'tools/game-data.ts': "import '../modes/client';",
		'modes/runtime.ts': "import './sample/client';",
		'modes/sample/client/index.ts': "import '../../../generated/rev';",
		'generated/rev.ts': 'export {};',
		'server/server.ts': "import '../modes/server';",
		'modes/server.ts': "import './sample/server';",
		'modes/sample/server/index.ts': "import '../../shared';",
		'modes/shared.ts': "import './sample/shared/entities';",
		'modes/sample/shared/entities.ts': "import '../../../common/types';",
		'common/types.ts': 'export {};',
		'modes/client.ts': "import './sample/client/entities';",
		'modes/sample/client/entities.ts': "import '../../shared'; import '../../../client/render';",
		'client/render.ts': 'export {};',
	};
	const result = check(fixture(t, files));
	assert.deepEqual(result.errors, []);
	for (const graph of [result.source, result.runtime]) {
		assert.ok(graph.entries['bootstrap.ts'].includes('modes/sample/shared/entities.ts'));
		assert.ok(graph.entries['bootstrap.ts'].includes('generated/rev.ts'));
		assert.ok(graph.entries['tools/game-data.ts'].includes('modes/sample/client/entities.ts'));
		assert.ok(!graph.entries['tools/game-data.ts'].includes('generated/rev.ts'));
		assert.ok(graph.entries['server/server.ts'].includes('modes/sample/shared/entities.ts'));
		assert.ok(!graph.entries['server/server.ts'].includes('modes/client.ts'));
		assert.ok(!graph.entries['bootstrap.ts'].includes('modes/server.ts'));
	}
	const invalid = check(fixture(t, {
		...files,
		'modes/sample/shared/entities.ts': "import '../../server'; import type { View } from '../client/entities';",
		'modes/sample/server/index.ts': "import '../../shared'; import '../../client';",
		'modes/sample/client/entities.ts': "export type View = string; import '../../shared'; import '../server';",
	}));
	assert.deepEqual(Object.keys(invalid.violations).sort(), [
		'runtime modes/sample/client/entities.ts -> modes/sample/server/index.ts',
		'runtime modes/sample/server/index.ts -> modes/client.ts',
		'runtime modes/sample/shared/entities.ts -> modes/server.ts',
		'source modes/sample/shared/entities.ts -> modes/sample/client/entities.ts',
	]);
	assert.match(invalid.errors.join('\n'), /bootstrap\.ts -> modes\/client\.ts -> modes\/sample\/client\/entities\.ts -> modes\/shared\.ts/);
});

test('a re-export exposes the path into the other application, even in a cycle', t => {
	const graphs = fixture(t, {
		'server/server.ts': "import '../common/index';",
		'common/index.ts': "export * from '../client/render';",
		'client/render.ts': "import '../common/index'; export const render = 1;",
	});
	const result = check(graphs);
	assert.equal(result.errors.length, 1);
	assert.match(result.errors[0], /server\/server\.ts -> common\/index\.ts -> client\/render\.ts/);
	assert.equal(result.runtime.cycles.length, 1);
	assert.deepEqual(Object.keys(result.violations), ['runtime common/index.ts -> client/render.ts']);
});

test('distinguishes erased types from dependencies emitted for decorator metadata', t => {
	const graphs = fixture(t, {
		'client/widget.ts': 'export class Widget {}',
		'common/types.ts': "export type Ref = import('../client/widget').Widget;",
		'server/server.ts': "import { Widget } from '../client/widget'; @log class App { constructor(w: Widget) {} }",
	});
	const result = check(graphs);
	assert.deepEqual(Object.keys(result.violations).sort(), [
		'runtime server/server.ts -> client/widget.ts',
		'source common/types.ts -> client/widget.ts',
	]);
	assert.equal(result.errors.length, 2);
	assert.deepEqual(result.runtime.graph['common/types.ts'], []);
});

test('rejects dependencies through generated files, packages, runtime loads and tools', t => {
	const graphs = fixture(t, {
		'common/data.ts': "import '../generated/hash'; require('node:fs'); import('../tools/run');",
		'generated/hash.ts': "import '../server/db';",
		'server/db.ts': "import driver = require('../client/widget'); console.log(driver);",
		'client/widget.ts': 'export const name = 1;',
		'tools/run.ts': 'export {};',
	});
	assert.deepEqual(Object.keys(check(graphs).violations).sort(), [
		'runtime common/data.ts -> server/package:node:fs',
		'runtime common/data.ts -> tools/run.ts',
		'runtime generated/hash.ts -> server/db.ts',
		'runtime server/db.ts -> client/widget.ts',
	]);
});

test('keeps socket transports out of portable binary codecs', t => {
	const graphs = fixture(t, {
		'common/codec.ts': "import 'ag-sockets/dist/packet/binaryReader'; import 'ag-sockets/dist/packet/binaryWriter.js';",
		'common/protocol.ts': "import './codec'; import 'ag-sockets'; import 'ag-sockets/dist/browser';",
		'client/socket.ts': "import 'ag-sockets/dist/browser';",
	});
	assert.deepEqual(Object.keys(check(graphs).violations).sort(), [
		'runtime common/protocol.ts -> client/package:ag-sockets/dist/browser',
		'runtime common/protocol.ts -> server/package:ag-sockets',
	]);
});

test('checks Node module.require and prevents browser and shared use of server packages', t => {
	const graphs = fixture(t, {
		'common/a.ts': "module.require('../client/widget'); require('fs-extra'); require('canvas');",
		'client/widget.ts': "module['require']('canvas'); import fs = require('fs-extra'); console.log(fs);",
	});
	assert.deepEqual(Object.keys(check(graphs).violations).sort(), [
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
	assert.throws(() => fixture(t, { 'server/a.ts': "const load = require; load('../client/render');" }), /cannot verify/);
	assert.throws(() => fixture(t, { 'server/a.ts': "require.resolve('../missing');" }), /unresolved/);
});

test('checks platform globals by declaration, including erased types and shadowed names', t => {
	const options = { compilerOptions: { noLib: false, lib: ['es5', 'dom'] } };
	const shared = code => fixture(t, { 'common/shared.ts': code }, options);
	assert.throws(() => fixture(t, { 'modes/demo/shared/key.ts': 'const x = document.title;' }, options), /key\.ts.*document/);
	assert.throws(() => shared('export type Batch = WebGLRenderingContext;'), /shared\.ts.*WebGLRenderingContext/);
	assert.throws(() => shared('export const title = document.title;'), /shared\.ts.*document/);
	assert.throws(() => fixture(t, {
		'common/context.ts': 'export type Context = WebGLRenderingContext;',
		'common/augment.d.ts': 'interface WebGLRenderingContext { readonly extra: number; }',
	}, options), /WebGLRenderingContext/);
	assert.throws(() => fixture(t, { 'server/page.ts': 'const url = window.location.href;' }, options), /page\.ts.*window/);
	assert.throws(() => shared('export const x = { document };'), /shared\.ts.*document/);
	assert.throws(() => shared("export const x = globalThis['document'];"), /shared\.ts.*document/);
	const local = shared('export function label(document: string) { setTimeout(() => console.log(document), 5); return { document }; }');
	assert.deepEqual(check(local).errors, []);
});

test('Node declarations for DOM globals do not change their availability to browser or shared code', t => {
	const scanStorage = name => fixture(t, {
		'../../node_modules/@types/node/index.d.ts': 'declare var localStorage: Storage;',
		[name]: 'export const storage = localStorage;',
	}, { compilerOptions: { noLib: false, lib: ['es5', 'dom'], types: ['node'] } });
	assert.deepEqual(check(scanStorage('client/settings.ts')).errors, []);
	assert.throws(() => scanStorage('common/settings.ts'), /settings\.ts.*localStorage/);
});

test('browser and shared code cannot use Node globals instead of importing a package', t => {
	const globals = "declare const process: { cwd(): string }; interface Buffer { size: number }";
	const scanNode = files => fixture(t, { '../../node_modules/@types/node/index.d.ts': globals, ...files },
		{ compilerOptions: { types: ['node'] } });
	assert.throws(() => scanNode({ 'common/shared.ts': 'const path = process.cwd();' }), /shared\.ts.*process/);
	assert.throws(() => scanNode({ 'modes/shared.ts': 'const dir = process.cwd();' }), /shared\.ts.*process/);
	assert.throws(() => scanNode({ 'modes/demo/client/view.ts': 'type Input = Buffer;' }), /view\.ts.*Buffer/);
	assert.throws(() => scanNode({ 'client/codec.ts': 'type Input = Buffer;' }), /codec\.ts.*Buffer/);
	assert.deepEqual(check(scanNode({ 'server/loader.ts': 'const path = process.cwd();' })).errors, []);
});

test('the server cannot load generated sprites through shared gameplay metadata', t => {
	const result = check(fixture(t, {
		'server/server.ts': "import '../generated/gameplay';",
		'generated/gameplay.ts': "export * from './sprites';",
		'generated/sprites.ts': 'export const image = 1;',
	}));
	assert.equal(result.errors.length, 1);
	assert.match(result.errors[0], /server\/server\.ts -> generated\/gameplay\.ts -> generated\/sprites\.ts/);
});

test('Node must resolve the compiled imports to the same modules as TypeScript', t => {
	const files = {
		'server/server.ts': "import '../common/data';",
		'common/data/index.ts': 'export const count = 1;',
	};
	const compiled = {
		'server/server.js': "require('../common/data');",
		'common/data/index.js': 'exports.count = 1;',
	};
	const result = check(fixture(t, files, { compiled }));
	assert.deepEqual(result.errors, []);
	assert.deepEqual(result.runtime.entries['server/server.ts'], ['common/data/index.ts', 'server/server.ts']);
	assert.throws(() => fixture(t, files, { compiled: {} }), /Missing compiled file/);
	assert.throws(() => fixture(t, files, {
		compiled: { ...compiled, 'server/server.js': "require('../common/data'); require('ag-sockets/dist/browser');" },
	}), /compiled dependencies differ.*ag-sockets/);
	assert.throws(() => fixture(t, files, {
		compiled: { ...compiled, 'common/data.js': "require('../client/render');" },
	}), /compiled dependencies differ.*common\/data\.ts/);
});

test('browser socket entry points with and without an extension have the same owner', t => {
	for (const suffix of ['', '.js']) {
		const graphs = fixture(t, {
			'server/server.ts': "import 'ag-sockets/dist/browser" + suffix + "';",
			'common/codec.ts': "import 'ag-sockets/dist/packet/binaryReader" + suffix + "';",
		});
		assert.deepEqual(Object.keys(check(graphs).violations), ['runtime server/server.ts -> client/package:ag-sockets/dist/browser']);
	}
});

test('checks parenthesized loaders and rejects indirect loader aliases in source and compiled files', t => {
	const statement = "(require)('../client/widget');";
	const files = { 'server/server.ts': statement, 'client/widget.ts': 'export const value = 1;' };
	const compiled = { 'server/server.js': statement, 'client/widget.js': 'exports.value = 1;' };
	const graphs = fixture(t, files, { compiled });
	assert.deepEqual(graphs.source['server/server.ts'], ['client/widget.ts']);
	assert.deepEqual(Object.keys(check(graphs).violations), ['runtime server/server.ts -> client/widget.ts']);
	for (const setup of ['const load = module.require.bind(module)', 'const { require: load } = module', 'let load; load = require']) {
		const code = setup + "; load('../client/widget');";
		assert.throws(() => fixture(t, { ...files, 'server/server.ts': code }), /cannot verify/);
		assert.throws(() => fixture(t, files, { compiled: { ...compiled, 'server/server.js': code } }), /cannot verify/);
	}
});
