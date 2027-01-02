import type { Interactions } from '../../../server/sdk';
import { Inventory } from './inventory';

export function placeChest(place: Interactions, inventory: Inventory) {
	const report = (id: string, stored: number) => ({ message: `Bag: ${inventory.count(id)} wood. Shared chest: ${stored}.` });

	place.group('wood-chest', () => ({ stored: 0 }), add => {
		add('box', 19, 17, 'Store one wood', (id, chest) => {
			if (chest.stored < 99 && inventory.change(id, -1)) chest.stored++;
			return report(id, chest.stored);
		});
		add('sign', 19, 19, 'Take one wood', (id, chest) => {
			if (chest.stored > 0 && inventory.change(id, 1)) chest.stored--;
			return report(id, chest.stored);
		});
	});
}
