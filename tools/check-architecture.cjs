const path = require('node:path');
const { isBuiltin } = require('node:module');
const ts = require('typescript');

const configPath = "resolve(__dirname, '../../..', process.env.PONY_DEV_CONFIG || 'config.json')";
const portable = new Set(['base64-js', 'core-js', 'lodash', 'moment', 'rollbar', 'rxjs', 'timsort', 'tslib']);
const browser = new Set([
	'@angular', '@fortawesome', 'ag-psd', 'canvas-toBlob', 'file-saver', 'focus-visible', 'howler', 'ngx-bootstrap',
	'transliteration', 'ua-parser-js', 'webgl-debug', 'zone.js',
]);

function packageTarget(id) {
	if (isBuiltin(id)) return 'server/package:' + id;
	const pkg = id.split('/')[0];
	if (id === 'ag-sockets/dist/browser') return 'client/package:' + id;
	if (portable.has(pkg) || /^ag-sockets\/dist\/(utf8|method|interfaces|packet\/binary(Reader|Writer))$/.test(id)) return;
	// New dependencies stay server-only until classified for the browser or both applications.
	return (browser.has(pkg) ? 'client/package:' : 'server/package:') + id;
}

function owner(name) {
	if (/^(client|graphics|components)\//.test(name) || /^bootstrap.*\.ts$/.test(name)) return 'browser';
	if (/^generated\//.test(name)) {
		if (name === 'generated/hash.ts' || name === 'generated/gameplay.ts') return 'common';
		if (name === 'generated/changelog.ts') return 'server';
		return 'browser';
	}
	if (name === 'lodash.ts') return 'common';
	if (/^(common|server|tests|tools)\//.test(name)) return name.split('/')[0];
	throw new Error('Unclassified module ' + name);
}

function isLoader(expression) {
	if (expression.kind === ts.SyntaxKind.ImportKeyword || ts.isIdentifier(expression) && expression.text === 'require') {
		return true;
	}
	if (expression.expression?.text !== 'module') return false;
	return ts.isPropertyAccessExpression(expression) && expression.name.text === 'require' ||
		ts.isElementAccessExpression(expression) && expression.argumentExpression?.text === 'require';
}

function dependencies(file, name, resolve) {
	const targets = new Set();
	function visit(node) {
		let spec;
		if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) spec = node.moduleSpecifier;
		if (ts.isExternalModuleReference(node)) spec = node.expression;
		if (ts.isImportTypeNode(node)) spec = node.argument.literal;
		if (ts.isCallExpression(node) && isLoader(node.expression)) {
			spec = node.arguments[0];
			if (!spec || !ts.isStringLiteralLike(spec)) {
				// The private server config is a JSON file selected at startup.
				if (name === 'server/config.ts' && spec?.getText(file).replace(/^path_1\./, '') === configPath) return;
				throw new Error(name + ': cannot verify ' + node.getText(file));
			}
		}
		if (spec) {
			const target = resolve(spec.text);
			if (target) targets.add(target);
		}
		ts.forEachChild(node, visit);
	}
	visit(file);
	return [...targets].sort();
}

function scan(project) {
	const dir = path.dirname(project);
	const root = path.join(dir, 'src/ts');
	const relative = file => path.relative(root, file).replace(/\\/g, '/');
	const config = ts.readConfigFile(project, ts.sys.readFile);
	if (config.error) throw new Error(config.error.messageText);
	const { fileNames, options, errors } = ts.parseJsonConfigFileContent(config.config, ts.sys, dir);
	if (errors.length) throw new Error(errors[0].messageText);
	const program = ts.createProgram(fileNames.filter(f => !relative(f).startsWith('tests/')), options);
	const cache = ts.createModuleResolutionCache(dir, f => f, options);
	const source = {}, runtime = {};
	for (const file of program.getSourceFiles()) {
		const name = relative(file.fileName);
		if (file.isDeclarationFile && name.startsWith('../')) continue;
		owner(name);
		function resolve(id) {
			if (id === '../../../package.json' && name === 'server/config.ts') return;
			const result = ts.resolveModuleName(id, file.fileName, options, ts.sys, cache).resolvedModule;
			if (result && !result.isExternalLibraryImport) return relative(result.resolvedFileName);
			if (result?.isExternalLibraryImport) id = id.replace(/^.*\/node_modules\//, '');
			if (id.startsWith('.') || path.isAbsolute(id)) throw new Error(name + ': unresolved ' + id);
			return packageTarget(id);
		}
		source[name] = dependencies(file, name, resolve);
		if (file.isDeclarationFile) {
			runtime[name] = [];
			continue;
		}
		// Single-file transpilation misclassifies erased type imports and decorator metadata.
		program.emit(file, (output, text) => {
			if (!output.endsWith('.js')) return;
			const js = ts.createSourceFile(output, text, options.target, false, ts.ScriptKind.JS);
			runtime[name] = dependencies(js, name, resolve);
		});
		if (!runtime[name]) throw new Error('No JavaScript emitted for ' + name);
	}
	return { source, runtime };
}

function inventory(graph) {
	const roots = Object.keys(graph).filter(name =>
		name === 'server/server.ts' || /^bootstrap(-admin|-tools|-es)?\.ts$/.test(name) || name.startsWith('tools/'));
	const paths = new Map();
	const entries = {};
	for (const root of roots) {
		const queue = new Map([[root, [root]]]);
		for (const [name, chain] of queue) {
			if (!paths.has(name)) paths.set(name, []);
			paths.get(name).push(chain);
			for (const target of graph[name] || []) {
				if (!queue.has(target)) queue.set(target, [...chain, target]);
			}
		}
		entries[root] = [...queue.keys()].filter(name => graph[name]).sort();
	}
	const visited = new Set(), active = new Set(), cycles = [];
	function visit(name) {
		if (active.has(name)) {
			const stack = [...active];
			cycles.push([...stack.slice(stack.indexOf(name)), name]);
		}
		if (visited.has(name)) return;
		visited.add(name);
		active.add(name);
		for (const target of graph[name] || []) visit(target);
		active.delete(name);
	}
	for (const name of Object.keys(graph)) visit(name);
	return { graph, entries, cycles, paths };
}

function check(graphs, exceptions) {
	const source = inventory(graphs.source), runtime = inventory(graphs.runtime);
	const remaining = new Set(exceptions);
	const violations = {}, errors = [];
	for (const [name, targets] of Object.entries(source.graph)) {
		const from = owner(name);
		if (from === 'tools' || from === 'tests') continue;
		for (const target of new Set([...targets, ...runtime.graph[name]])) {
			if (owner(target) === from || owner(target) === 'common') continue;
			const emitted = runtime.graph[name].includes(target);
			const key = (emitted ? 'runtime ' : 'source ') + name + ' -> ' + target;
			const routes = (emitted ? runtime : source).paths.get(name) || [[name]];
			violations[key] = routes.map(route => [...route, target].join(' -> '));
			if (!remaining.delete(key)) errors.push(key + '\n  ' + violations[key].join('\n  '));
		}
	}
	for (const key of remaining) errors.push('Remove stale exception: ' + key);
	return { source, runtime, violations, errors };
}

module.exports = { scan, check };

if (require.main === module) {
	const exceptions = require('./architecture-exceptions.json');
	const result = check(scan(path.resolve(__dirname, '../tsconfig.json')), Object.values(exceptions).flat());
	if (process.argv.includes('--map')) {
		console.log(JSON.stringify(result, (key, value) => key === 'paths' ? undefined : value, 2));
	} else {
		for (const [kind, { graph, cycles }] of [['source', result.source], ['runtime', result.runtime]]) {
			console.log(kind, Object.keys(graph).length, 'modules,', cycles.length, 'cycle paths');
		}
		console.log(Object.keys(result.violations).length, 'boundary exceptions');
	}
	if (result.errors.length) {
		console.error(result.errors.join('\n'));
		process.exitCode = 1;
	}
}
