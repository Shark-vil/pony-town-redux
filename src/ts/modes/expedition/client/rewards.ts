import type { MapOperation, UseValue } from '../../../common/mapEditor';
import { alreadyOpen, chestResult, lockedChest } from '../shared/reward';

/** An example contains no live player, entity, network handle or inventory. */
export function rewardExamples(op: MapOperation, value: UseValue) {
	if (op.id !== lockedChest.id || (op.version ?? 1) !== lockedChest.version ||
		(op.moduleVersion ?? 1) !== lockedChest.moduleVersion || typeof value !== 'number') return [];
	const test = (wood: number, key: boolean, open = false) => {
		const label = (open ? 'Open' : 'Locked') + ' · ' + (key ? 'key' : 'no key') + ' · ' + wood + ' wood';
		const result = open ? alreadyOpen : chestResult(wood, key, value);
		const outcome = typeof result === 'string' ? result + ' Unchanged.' : 'Open · no key · ' + result + ' wood';
		return { label, outcome, accepted: typeof result === 'number' };
	};
	return [test(1, true), test(1, false), test(99, true), test(1, true, true)];
}
