import { existsSync } from 'node:fs'
import { resolve, relative } from 'node:path'
import { Comment, CommentTag, JSX, ReflectionKind } from 'typedoc'
import ts from 'typescript'

const root = resolve(import.meta.dirname, '../src/ts')

function environment(model) {
	while (model.parent && !model.kindOf(ReflectionKind.Module)) model = model.parent
	if (!model.parent) return model.children.some(child => child.kindOf(ReflectionKind.Module))
		? 'Client · Server · Shared' : 'Server'
	const [folder, file] = model.name.split('/')
	const side = folder === 'modes' ? file : folder
	if (side === 'common' || side === 'shared') return 'Shared'
	if (side === 'client' || side === 'runtime') return 'Client'
	if (side === 'server') return 'Server'
	throw new Error('Specify an environment for ' + model.name)
}

export function load(app) {
	app.renderer.hooks.on('content.begin', ({ model }) =>
		JSX.createElement('strong', {}, environment(model)))

	// Match the exact overload. Only show calls from source files already published with this build.
	const signatures = new Map()
	app.converter.on('createSignature', (_, reflection, declaration) => {
		if (declaration && reflection.parent.kindOf(ReflectionKind.Function | ReflectionKind.Method)) {
			signatures.set(declaration, reflection)
		}
	})
	app.converter.on('resolveEnd', ({ programs, project }) => {
		// Check the resolved contract, including inherited socket summaries, before adding examples.
		const kinds = ReflectionKind.Method | ReflectionKind.Function | ReflectionKind.Class | ReflectionKind.Enum
		const missing = project.getReflectionsByKind(kinds).filter(item =>
			!item.parent.kindOf(ReflectionKind.TypeLiteral) && !item.comment?.summary.length &&
			!item.signatures?.every(signature => signature.comment?.summary.length))
		if (missing.length) throw new Error('Missing API descriptions for ' + missing.map(item => item.getFullName()).join(', '))

		for (const program of programs) {
			const checker = program.getTypeChecker()
			for (const source of program.getSourceFiles()) {
				const file = relative(root, source.fileName).replaceAll('\\', '/')
				if (file.startsWith('..') || file.startsWith('tests/') ||
					!existsSync(resolve(import.meta.dirname, 'guide/public/source/src/ts', file + '.txt'))) continue
				ts.forEachChild(source, visit)
				function visit(node) {
					ts.forEachChild(node, visit)
					if (!ts.isCallExpression(node) || !node.arguments.length || node.getWidth() > 140) return
					const target = signatures.get(checker.getResolvedSignature(node)?.declaration)
					if (!target || target.comment?.getTag('@example')) return
					const call = node.getText()
					if (call.includes('\n') || call.includes('```')) return
					const line = source.getLineAndCharacterOfPosition(node.getStart()).line + 1
					target.comment ??= new Comment()
					target.comment.blockTags.push(new CommentTag('@example', [
						{ kind: 'text', text: 'Call in [' + file + ':' + line + '](/source/src/ts/' + file + '.txt)\n\n' },
						{ kind: 'code', text: '```ts\n' + call + '\n```' }
					]))
				}
			}
		}
	})
}
