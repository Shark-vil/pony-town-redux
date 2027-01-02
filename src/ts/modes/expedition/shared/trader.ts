import type { MapOperation } from '../../../common/mapEditor';
import type { TraderPrefab } from '../../../common/trader';

export const keyTrade = {
	id: 'expedition.keyTrader', version: 1, moduleVersion: 1, name: 'Key trader', field: 'offer', type: 'offer',
	help: 'One key for one wood. Each copy has its own stock for this map load.',
} as const satisfies MapOperation;

/** Build a version 1 barrel trader prefab for the supplied pack with two keys in stock. */
export function createKeyTrader(pack: string): TraderPrefab {
	return {
		version: 1, kind: 'trader', pack, id: 'key-post', label: keyTrade.name,
		operation: keyTrade.id, operationVersion: keyTrade.version, moduleVersion: keyTrade.moduleVersion,
		sprite: 'barrel', range: 3, offer: { stock: 2, dialogue: 'One piece of wood for a key.' },
	};
}
