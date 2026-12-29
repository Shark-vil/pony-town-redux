import { resolve } from 'node:path'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'

const game = resolve(process.env.REDUX_GAME || '../game')
const output = resolve('guide/public')
const sources = ['sdk', 'controllerUtils', 'chat', 'serverActions', 'modes/expedition/index', 'move',
	'modes/expedition/gathering', 'modes/expedition/inventory', 'modes/expedition/chest']
const paths = sources.map(name => 'src/ts/server/' + name + '.ts')
paths.push('src/ts/tests/server/playerUtils.spec.ts')
paths.push('src/ts/common/entities.ts', 'src/ts/client/entityViews.ts', 'src/ts/tools/game-data.ts',
	'src/ts/server/serverMap.ts', 'src/ts/tests/server/mapSlots.spec.ts', 'src/ts/tests/server/world.spec.ts')
paths.push('assets-source/packs/orchard/pack.json', 'tools/asset-pack.cjs', 'src/ts/tools/create-sprites.ts')
for (const path of paths) {
	const target = resolve(output, 'source', path + '.txt')
	mkdirSync(resolve(target, '..'), { recursive: true })
	// Static hosts can serve .txt without a charset. Let browsers detect UTF-8 even then.
	const source = readFileSync(resolve(game, path), 'utf8')
	writeFileSync(target, '\uFEFF' + source.replace(/^\uFEFF/, ''))
}
execFileSync(process.execPath, [
	resolve('node_modules/typedoc/bin/typedoc'), '--options', resolve('typedoc.mjs'),
	'--out', resolve(output, 'api')
], { stdio: 'inherit' })
