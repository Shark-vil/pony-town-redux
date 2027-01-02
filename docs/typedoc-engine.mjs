import { resolve } from 'node:path'
import sdk from './typedoc.mjs'

// Each entry also supplies a local source listing for the same game revision.
const root = resolve(sdk.basePath, 'src/ts')
const modules = [
	'modes/server', 'modes/shared', 'modes/client', 'modes/runtime',
	'common/logicUi', 'common/logicCatalog', 'common/weapons', 'common/trace', 'common/elevation',
	'server/logic', 'server/weapons', 'server/combat', 'server/placement', 'client/logicUiMode',
	'common/modeNetwork', 'server/modeNetwork', 'client/modeNetwork',
	'common/serverContracts', 'common/clientContracts', 'common/interfaces', 'common/adminInterfaces',
	'common/mapEditor', 'common/blueprint', 'common/logic', 'common/logicGraph', 'common/trader', 'client/spriteProject', 'common/scriptReport', 'common/encoders/updateEncoder', 'common/encoders/updateDecoder',
	'common/region', 'common/worldMap', 'common/movementUtils', 'common/camera', 'common/collision', 'common/colliders',
	'common/entityUtils', 'common/positionUtils', 'common/rect',
	'server/world', 'server/serverInterfaces', 'server/serverActions', 'server/adminServerActions', 'server/playerUtils', 'server/chat',
	'server/serverMap', 'server/serverRegion', 'server/regionUtils', 'server/updates', 'server/playerVisibility',
	'server/entityUtils', 'server/controllerUtils', 'server/services/party', 'server/move',
	'server/mapActions', 'server/mapEditor', 'server/mapSlots', 'server/editorLayout', 'server/editorStorage',
	'server/scripts/contract', 'client/game', 'client/clientActions', 'client/clientAdminActions',
	'client/playerActions', 'client/worldMap', 'client/interfaces', 'client/mapPreview', 'client/entities', 'client/handlers'
]

export default {
	...sdk,
	name: 'Redux engine reference',
	entryPoints: modules.map(name => resolve(root, name + '.ts').replaceAll('\\', '/')),
	basePath: root,
	navigationLinks: { Guides: '/', 'API guide': '/reference.html', 'Server SDK': '/api/index.html', 'Network messages': '/network.html' },
	sourceLinkTemplate: '/source/src/ts/{path}.txt',
	excludePrivate: true,
	excludeInternal: false,
	excludeExternals: true,
	// The engine index covers selected modules. Signatures can reference other internal types.
	validation: { notExported: false }
}
