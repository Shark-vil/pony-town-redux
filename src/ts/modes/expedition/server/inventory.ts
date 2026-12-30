import { chestResult } from '../shared/reward';

export function createInventory() {
	const wood = new Map<string, number>();
	const count = (id: string) => wood.get(id) || 0;

	function change(id: string, amount: number) {
		const next = count(id) + amount;
		if (!Number.isSafeInteger(next) || next < 0 || next > 99) return false;
		if (next) wood.set(id, next);
		else wood.delete(id);
		return true;
	}

	const keys = new Set<string>();
	function cutKey(id: string) {
		if (keys.has(id) || !change(id, -1)) return false;
		keys.add(id);
		return true;
	}
	function redeem(id: string, amount: number) {
		const result = chestResult(count(id), keys.has(id), amount);
		if (typeof result === 'string') return result;
		wood.set(id, result);
		keys.delete(id);
		return result;
	}

	return { count, change, cutKey, hasKey: (id: string) => keys.has(id), redeem };
}

export type Inventory = ReturnType<typeof createInventory>;
