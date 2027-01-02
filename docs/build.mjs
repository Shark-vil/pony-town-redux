import { relative, resolve } from 'node:path'
import { globSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import engine from './typedoc-engine.mjs'
import sdk from './typedoc.mjs'

const game = sdk.basePath
const output = resolve(import.meta.dirname, 'guide/public')
const paths = engine.entryPoints.map(file => relative(game, file))
paths.push('src/ts/common/elevation.ts', 'src/ts/server/sdk.ts', 'src/ts/server/placement.ts', 'src/ts/common/logicCatalog.ts', 'src/ts/server/logic.ts', 'src/ts/client/logicUiMode.ts', 'src/ts/server/editorRecords.ts', 'src/ts/server/start.ts', 'src/ts/server/maps/town.ts',
	'src/ts/server/scripts/host.ts', 'src/ts/server/scripts/compiler.ts', 'src/ts/server/scripts/worker.ts',
	'src/ts/modes/expedition/shared/entities.ts', 'src/ts/modes/expedition/client/entities.ts')
for (const name of ['index', 'gathering', 'inventory', 'rewards', 'chest', 'rules/index', 'rules/pine', 'ruleWorker']) {
	paths.push('src/ts/modes/expedition/server/' + name + '.ts')
}
paths.push('src/ts/modes/expedition/shared/trader.ts', 'src/ts/modes/expedition/shared/reward.ts', 'src/ts/modes/expedition/client/rewards.ts')
for (const name of ['index', 'practice', 'practiceBlueprint', 'run', 'rules', 'horde', 'defenses', 'layout', 'path', 'routes']) {
	paths.push('src/ts/modes/survival/server/' + name + '.ts')
}
paths.push('src/ts/modes/survival/client/index.ts', 'src/ts/client/weapons/equipment.ts', 'src/ts/client/weapons/effects.ts',
	'src/ts/client/weapons/sound.ts', 'src/ts/modes/survival/client/sound.ts', 'src/ts/modes/survival/shared/messages.ts',
	'src/ts/common/weapons.ts', 'src/ts/modes/survival/shared/weapons.ts', 'src/ts/server/weapons.ts',
	'src/ts/modes/survival/shared/entities.ts', 'src/ts/modes/survival/shared/district.ts', 'src/ts/modes/survival/client/entities.ts',
	'src/ts/server/combat.ts', 'src/ts/common/trace.ts', 'src/ts/tests/server/survival.spec.ts', 'src/ts/tests/server/combat.spec.ts')
paths.push('src/ts/components/tools/tools-studio/tools-studio.ts', 'src/ts/client/studioAtlas.ts',
	'src/ts/server/controllers/torchController.ts', 'src/ts/client/logicPreview.ts', 'src/ts/client/studioPreview.ts', 'src/ts/client/studioDraft.ts', 'src/ts/client/spriteLayers.ts',
	'src/ts/tests/client/studio.spec.ts', 'src/ts/tests/client/spriteProject.spec.ts', 'src/ts/tests/client/mapEditor.spec.ts')
paths.push('src/ts/server/controllers/fakeClientController.ts')
paths.push('src/ts/tests/server/range.spec.ts', 'src/ts/tests/server/fixtures/range.ts', 'src/ts/tests/server/move.spec.ts')
paths.push('src/ts/tests/server/modeNetwork.spec.ts', 'src/ts/tests/server/playerUtils.spec.ts', 'src/ts/tests/server/protocolCompatibility.spec.ts',
	'src/ts/tests/common/encoders/updateEncoder.spec.ts', 'src/ts/components/shared/notification/notification-list.pug')
paths.push('src/ts/server/editorScenery.ts', 'src/ts/server/editorDocks.ts')
paths.push('src/ts/components/shared/map-editor/graphPin.ts', 'src/ts/components/shared/map-editor/map-editor.ts', 'src/ts/components/shared/map-editor/blueprint-editor.ts',
	'src/ts/tests/server/mapEditor.spec.ts', 'src/ts/tests/server/fixtures/coin.ts', 'src/ts/tests/server/logic.spec.ts', 'src/ts/components/shared/map-editor/logic-editor.ts', 'src/ts/components/shared/game-ui/game-ui.ts', 'src/ts/common/logicUi.ts')
paths.push('src/ts/common/entities.ts', 'src/ts/client/entityViews.ts', 'src/ts/tools/game-data.ts',
	'src/ts/tests/server/mapSlots.spec.ts', 'src/ts/tests/server/world.spec.ts')
paths.push('assets-source/packs/orchard/pack.json', 'tools/asset-pack.cjs', 'src/ts/tools/create-sprites.ts')
// VitePress does not check links to the plain-text listings.
const listings = new Set(paths.map(file => file.replaceAll('\\', '/')))
for (const file of globSync('*.md', { cwd: resolve(output, '..') })) {
	const guide = readFileSync(resolve(output, '..', file), 'utf8')
	for (const [, path] of guide.matchAll(/\/source\/([\w./-]+)\.txt\b/g)) {
		if (!listings.has(path)) throw new Error(file + ' links to a missing source listing for ' + path)
	}
}

// Do not publish old listings after a file moves.
rmSync(resolve(output, 'source'), { recursive: true, force: true })
for (const path of paths) {
	const target = resolve(output, 'source', path + '.txt')
	mkdirSync(resolve(target, '..'), { recursive: true })
	// Static hosts can serve .txt without a charset. Let browsers detect UTF-8 even then.
	const source = readFileSync(resolve(game, path), 'utf8')
	writeFileSync(target, '\uFEFF' + source.replace(/^\uFEFF/, ''))
}
const { practiceBlueprint } = createRequire(import.meta.url)('../src/ts/modes/survival/server/practiceBlueprint.ts')
writeFileSync(resolve(output, 'source/practice.json'), JSON.stringify({ graph: practiceBlueprint }, null, 2) + '\n')
for (const [name, options] of [['api', 'typedoc.mjs'], ['engine', 'typedoc-engine.mjs']]) {
	execFileSync(process.execPath, [
		resolve(import.meta.dirname, 'node_modules/typedoc/bin/typedoc'), '--options', resolve(import.meta.dirname, options),
		'--out', resolve(output, name)
	], { stdio: 'inherit' })
}
