import { resolve } from 'node:path'
import { copyFileSync, mkdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'

const game = resolve(process.env.REDUX_GAME || '../game')
const output = resolve('guide/public')
const sources = ['sdk', 'controllerUtils', 'chat', 'modes/expedition/index', 'move',
	'modes/expedition/gathering', 'modes/expedition/inventory', 'modes/expedition/chest']
const paths = sources.map(name => 'src/ts/server/' + name + '.ts')
paths.push('assets-source/packs/orchard/pack.json', 'tools/asset-pack.cjs', 'src/ts/tools/create-sprites.ts')
for (const path of paths) {
	const target = resolve(output, 'source', path + '.txt')
	mkdirSync(resolve(target, '..'), { recursive: true })
	copyFileSync(resolve(game, path), target)
}
execFileSync(process.execPath, [
	resolve('node_modules/typedoc/bin/typedoc'), '--options', resolve('typedoc.mjs'),
	'--out', resolve(output, 'api')
], { stdio: 'inherit' })
