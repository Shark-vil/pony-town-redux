import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { CompileRequest, CompileResult, diagnostic, Diagnostic } from './contract';

// This process checks one registered mode. Each successful emit is a complete, private snapshot.
const root = process.cwd();
const sources = path.join(root, 'src/ts');
const config = ts.readConfigFile(path.join(root, 'tsconfig.json'), ts.sys.readFile);
const parsed = ts.convertCompilerOptionsFromJson(config.config.compilerOptions, root);
const options: ts.CompilerOptions = {
	...parsed.options, types: ['node'], lib: ['lib.es2022.d.ts'], importHelpers: false,
	incremental: true, tsBuildInfoFile: 'rules.tsbuildinfo', noEmitOnError: true, sourceMap: false, inlineSourceMap: true,
};
// The coordinated build owns dependency changes. Reuse its declarations during rule edits.
const declarations = new Map<string, ts.SourceFile>();
let previous: ts.SemanticDiagnosticsBuilderProgram | undefined;

function describe(issue: ts.Diagnostic, rules: string) {
	const start = issue.file?.getLineAndCharacterOfPosition(issue.start ?? 0);
	const file = issue.file ? path.relative(rules, issue.file.fileName).replace(/\\/g, '/') : '';
	// A TS message may interpolate the offending source literal, absolute path or import.
	const reasons: Record<number, string> = {
		1005: 'Expected missing punctuation.', 1109: 'Expected an expression.', 1128: 'Expected a declaration or statement.',
		2304: 'Unknown name.', 2305: 'Missing export.', 2307: 'Cannot resolve import.', 2322: 'Incompatible types.',
		2345: 'Invalid argument type.', 2554: 'Wrong argument count.', 6133: 'Unused declaration.',
	};
	return diagnostic('TS' + issue.code + ' ' + (reasons[issue.code] || 'Check this line with tsc --noEmit.'),
		file, (start?.line ?? 0) + 1, (start?.character ?? 0) + 1);
}

function loader(node: ts.Node): ts.Node | undefined {
	if (node.kind === ts.SyntaxKind.ImportKeyword || ts.isImportEqualsDeclaration(node) ||
		(ts.isIdentifier(node) && node.text === 'require')) return node;
	return ts.forEachChild(node, loader);
}

function check({ mode, output }: CompileRequest): Diagnostic[] {
	const base = path.join(sources, 'modes', mode, 'server');
	const rules = path.join(base, 'rules');
	const entry = path.join(base, 'ruleWorker.ts');
	const files = ts.sys.readDirectory(rules, ['.ts']);
	if (files.length > 32 || files.reduce((size, file) => size + fs.statSync(file).size, 0) > 512 * 1024) {
		return [diagnostic('Rules exceed 32 files or 512 KiB.')];
	}
	// Only local helpers and the type contract participate. Reject imports that could run host code.
	for (const file of files) {
		const source = fs.readFileSync(file, 'utf8');
		for (const spec of ts.preProcessFile(source, true, true).importedFiles) {
			const resolved = path.resolve(path.dirname(file), spec.fileName);
			if (!spec.fileName.startsWith('.') || !(resolved.startsWith(rules + path.sep) ||
				resolved === path.join(sources, 'server/scripts/contract'))) {
				const before = source.slice(0, spec.pos).split('\n');
				return [diagnostic('Import a helper from this rules folder.', path.relative(rules, file).replace(/\\/g, '/'),
					before.length, before[before.length - 1].length + 1)];
			}
		}
	}
	const outDir = path.join(path.dirname(output), 'emit');
	const roots = [entry, ...files];
	const prior = previous?.getProgram().getRootFileNames();
	// Adding reward.ts can redirect an unchanged import away from reward/index.ts.
	if (prior && (prior.length !== roots.length || prior.some((name, i) => name !== roots[i]))) previous = undefined;
	// The incremental host caches negative file and directory lookups. Scope them to this check.
	const host = ts.createIncrementalCompilerHost(options);
	const read = host.getSourceFile;
	host.getSourceFile = (name, ...args) => {
		if (!name.includes('/node_modules/') || !name.endsWith('.d.ts')) return read(name, ...args);
		const source = declarations.get(name) || read(name, ...args);
		if (source) declarations.set(name, source);
		return source;
	};
	const builder = ts.createSemanticDiagnosticsBuilderProgram(roots, { ...options, outDir }, host, previous);
	previous = builder;
	const issues = [
		...parsed.errors, ...builder.getOptionsDiagnostics(), ...builder.getGlobalDiagnostics(),
		...builder.getSyntacticDiagnostics(), ...builder.getSemanticDiagnostics(),
	];
	if (issues.length) return issues.slice(0, 8).map(issue => describe(issue, rules));
	// A deferred require returns any, even when its helper no longer exists.
	for (const file of files) {
		const source = builder.getProgram().getSourceFile(file)!;
		const call = loader(source);
		if (call) {
			const start = source.getLineAndCharacterOfPosition(call.getStart(source));
			return [diagnostic('Use a static import for this helper.', path.relative(rules, file).replace(/\\/g, '/'),
				start.line + 1, start.character + 1)];
		}
	}

	// Unchanged helpers are needed too. Use the checked program for emission, never the watcher's files.
	const result = builder.getProgram().emit(undefined, (name, data) => {
		if (!name.endsWith('.js')) return;
		const destination = path.join(output, path.relative(outDir, name));
		fs.mkdirSync(path.dirname(destination), { recursive: true });
		fs.writeFileSync(destination, data);
	});
	return result.emitSkipped ? [diagnostic('Failed to emit rules.')] : [];
}

// A standalone game may be terminated without an exit event. Its IPC channel still closes.
let directory: string | undefined;
process.once('disconnect', () => {
	if (directory && /^redux-rules-\w{6}$/.test(path.basename(directory))) {
		fs.rmSync(directory, { recursive: true, force: true, maxRetries: 2 });
	}
	process.exit();
});
process.on('message', (request: CompileRequest) => {
	directory = path.dirname(request.output);
	let errors: Diagnostic[];
	try {
		errors = check(request);
	} catch {
		errors = [diagnostic('Cannot read or compile this revision. Save again to retry.')];
	}
	// The parent can die during a synchronous check. Let disconnect run even if the reply hits a broken pipe.
	if (process.connected) process.send!({ revision: request.revision, errors } satisfies CompileResult, () => { });
});
