const path = require('node:path');
const { createRequire, isBuiltin } = require('node:module');
const ts = require('typescript');

const configPath = "resolve(__dirname, '../../..', process.env.PONY_DEV_CONFIG || 'config.json')";
const portable = new Set(['base64-js', 'lodash', 'moment', 'rollbar', 'rxjs', 'timsort', 'tslib']);
const browser = new Set([
	'@angular', '@fortawesome', 'ag-psd', 'file-saver', 'focus-visible', 'howler', 'ngx-bootstrap',
	'transliteration', 'ua-parser-js', 'webgl-debug', 'zone.js',
]);

function packageTarget(id) {
	if (isBuiltin(id)) return 'server/package:' + id;
	const pkg = id.split('/')[0];
	if (pkg === 'ag-sockets') id = path.posix.normalize(id).replace(/\.js$/, '');
	if (id === 'ag-sockets/dist/browser' || id === 'ag-sockets/dist/clientSocket') return 'client/package:' + id;
	if (portable.has(pkg) || /^ag-sockets\/dist\/(utf8|method|interfaces|packet\/binary(Reader|Writer))$/.test(id)) return;
	// New dependencies stay server-only until classified for the browser or both applications.
	return (browser.has(pkg) ? 'client/package:' : 'server/package:') + id;
}

function owner(name) {
	if (name === 'modes/runtime.ts') return 'browser';
	const mode = /^modes\/(?:(server|shared|client)\.ts|[^/]+\/(server|shared|client)\/.+)$/.exec(name);
	if (mode) return { server: 'server', shared: 'common', client: 'browser' }[mode[1] || mode[2]];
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

function unwrap(node) {
	while (ts.isParenthesizedExpression(node) || ts.isAssertionExpression(node) || ts.isNonNullExpression(node)) {
		node = node.expression;
	}
	return node;
}

function property(node) {
	if (ts.isPropertyAccessExpression(node)) return node.name.text;
	if (ts.isElementAccessExpression(node)) return node.argumentExpression?.text;
}

function isLoader(expression) {
	const node = unwrap(expression);
	if (node.kind === ts.SyntaxKind.ImportKeyword || ts.isIdentifier(node) && node.text === 'require') return true;
	const key = property(node);
	if (!key) return false;
	const object = unwrap(node.expression).text;
	return object === 'module' && key === 'require' || object === 'require' && key === 'resolve';
}

function aliasesLoader(node) {
	if (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) {
		return ['bind', 'call', 'apply'].includes(property(node)) && isLoader(node.expression);
	}
	const value = ts.isVariableDeclaration(node) ? node.initializer :
		ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken ? node.right : undefined;
	if (!value) return false;
	const target = unwrap(value);
	// Destructuring module or assigning it to another identifier hides module.require calls.
	return isLoader(target) || ts.isIdentifier(target) && target.text === 'module';
}

// TypeScript declares these cross-platform globals in the DOM library or @types/node.
const portableGlobals = new Set([
	'console', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval',
	'URL', 'URLSearchParams', 'AbortController', 'AbortSignal', 'fetch',
]);

function checkGlobal(node, checker, name) {
	if (!ts.isIdentifier(node) && !(ts.isStringLiteralLike(node) && ts.isElementAccessExpression(node.parent))) return;
	if (node.text === 'require' || portableGlobals.has(node.text)) return;
	const symbol = ts.isShorthandPropertyAssignment(node.parent) ?
		checker.getShorthandAssignmentValueSymbol(node.parent) : checker.getSymbolAtLocation(node);
	const declarations = symbol?.declarations;
	// A local augmentation does not make a platform type portable. Standard ES globals can be augmented too.
	if (!declarations || declarations.some(d => /\/lib\.es\d/.test(d.getSourceFile().fileName))) return;
	// Node 24 also declares browser APIs such as localStorage. Use the DOM declaration in browser code.
	if (owner(name) === 'browser' && declarations.some(d => d.getSourceFile().fileName.endsWith('/lib.dom.d.ts'))) return;
	for (const d of declarations) {
		if (ts.isMethodSignature(d) || ts.isPropertySignature(d)) continue;
		const file = d.getSourceFile().fileName;
		if (/\/lib\.(dom|webworker)(\.iterable)?\.d\.ts$/.test(file) && owner(name) !== 'browser' ||
			/\/@types\/node\/.+\.d\.ts$/.test(file) && owner(name) !== 'server') {
			throw new Error(name + ': platform global outside its layer: ' + node.text);
		}
	}
}

function dependencies(file, name, resolve, checker) {
	const targets = new Set();
	function visit(node) {
		if (checker) checkGlobal(node, checker, name);
		let spec;
		if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) spec = node.moduleSpecifier;
		if (ts.isExternalModuleReference(node)) spec = node.expression;
		if (ts.isImportTypeNode(node)) spec = node.argument.literal;
		if (aliasesLoader(node)) {
			throw new Error(name + ': cannot verify aliased loader ' + node.getText(file));
		}
		if (ts.isCallExpression(node) && isLoader(node.expression)) {
			spec = node.arguments[0];
			if (!spec || !ts.isStringLiteralLike(spec)) {
				// The private server config is a JSON file selected at startup.
				if (name === 'server/config.ts' && spec?.getText(file).replace(/^\(0, path_1\.resolve\)/, 'resolve') === configPath) return;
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

function compiledDependencies(dir, name, resolve) {
	const output = path.join(dir, name.replace(/\.ts$/, '.js'));
	const code = ts.sys.readFile(output);
	if (code === undefined) throw new Error('Missing compiled file: ' + output);
	const load = createRequire(output);
	const js = ts.createSourceFile(output, code, ts.ScriptTarget.Latest, false, ts.ScriptKind.JS);
	return dependencies(js, name, id => {
		if (!id.startsWith('.') || id === '../../../package.json' && name === 'server/config.ts') return resolve(id);
		// Use Node resolution so a stale sibling.js cannot silently shadow sibling/index.js.
		return path.relative(dir, load.resolve(id)).replace(/\\/g, '/').replace(/\.js$/, '.ts');
	});
}

function scan(project, compiled = false) {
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
	const checker = program.getTypeChecker();
	for (const file of program.getSourceFiles()) {
		const name = relative(file.fileName);
		if (file.isDeclarationFile && name.startsWith('../')) continue;
		const layer = owner(name);
		function resolve(id) {
			if (id === '../../../package.json' && name === 'server/config.ts') return;
			const result = ts.resolveModuleName(id, file.fileName, options, ts.sys, cache).resolvedModule;
			if (result && !result.isExternalLibraryImport) return relative(result.resolvedFileName);
			if (result?.isExternalLibraryImport) id = id.replace(/^.*\/node_modules\//, '');
			if (id.startsWith('.') || path.isAbsolute(id)) throw new Error(name + ': unresolved ' + id);
			return packageTarget(id);
		}
		source[name] = dependencies(file, name, resolve, layer === 'tools' || layer === 'tests' ? undefined : checker);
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
		if (compiled) {
			const actual = compiledDependencies(path.join(dir, 'src/scripts'), name, resolve);
			if (actual.join('\n') !== runtime[name].join('\n')) {
				throw new Error(name + ': compiled dependencies differ. Expected ' + runtime[name] + '. Found ' + actual);
			}
			runtime[name] = actual;
		}
	}
	return { source, runtime };
}

function inventory(graph) {
	const roots = Object.keys(graph).filter(name =>
		name === 'server/server.ts' || name === 'server/scripts/compiler.ts' ||
		/^modes\/[^/]+\/server\/ruleWorker\.ts$/.test(name) ||
		/^bootstrap(-admin|-tools|-es)?\.ts$/.test(name) || name.startsWith('tools/'));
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

function check(graphs) {
	const source = inventory(graphs.source), runtime = inventory(graphs.runtime);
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
			errors.push(key + '\n  ' + violations[key].join('\n  '));
		}
	}
	return { source, runtime, violations, errors };
}

module.exports = { scan, check };

if (require.main === module) {
	const compiled = process.argv.includes('--compiled');
	const result = check(scan(path.resolve(__dirname, '../tsconfig.json'), compiled));
	if (process.argv.includes('--map')) {
		console.log(JSON.stringify(result, (key, value) => key === 'paths' ? undefined : value, 2));
	} else {
		for (const [kind, { graph, cycles }] of [['source', result.source], ['runtime', result.runtime]]) {
			console.log(kind, Object.keys(graph).length, 'modules,', cycles.length, 'cycle paths');
		}
		if (compiled) console.log('Verified compiled dependencies in src/scripts');
		console.log(Object.keys(result.violations).length, 'boundary violations');
	}
	if (result.errors.length) {
		console.error(result.errors.join('\n'));
		process.exitCode = 1;
	}
}
