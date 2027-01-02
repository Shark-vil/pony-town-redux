import type { MapOperation } from '../../../common/mapEditor';

export const cutKeyOperation = {
	id: 'expedition.cutKey', name: 'Cut a key', field: 'wood', type: 'integer', min: 1, max: 1,
	help: 'Trade one wood for a personal key. Carry one key at a time.',
} as const satisfies MapOperation;

export const lockedChest = {
	id: 'expedition.tryOpenChest', version: 1, moduleVersion: 1, name: 'Open locked chest',
	field: 'wood', type: 'integer', min: 1, max: 10, once: true,
	help: 'Spend your key to receive wood. Only one player can open this copy per map load.',
} as const satisfies MapOperation;

export const alreadyOpen = 'This chest is already open.';

/** Pure rule shared by the server commit and Studio's isolated examples. */
export function chestResult(wood: number, hasKey: boolean, amount: number): string | number {
	if (!hasKey) return 'You need a key.';
	if (!Number.isSafeInteger(amount) || amount < lockedChest.min || amount > lockedChest.max) return 'Invalid reward.';
	if (wood + amount > 99) return 'Make room in your bag.';
	return wood + amount;
}
