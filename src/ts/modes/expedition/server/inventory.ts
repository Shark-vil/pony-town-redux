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

	return { count, change };
}

export type Inventory = ReturnType<typeof createInventory>;
