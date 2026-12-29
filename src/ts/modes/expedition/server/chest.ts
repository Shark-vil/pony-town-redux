import { Place } from '../../../server/sdk';
import { Inventory } from './inventory';

export function placeChest(place: Place, inventory: Inventory) {
	let stored = 0;
	const report = (id: string) => ({ message: `Bag: ${inventory.count(id)} wood. Shared chest: ${stored}.` });

	place('box', 19, 17, 'Store one wood', id => {
		if (stored < 99 && inventory.change(id, -1)) stored++;
		return report(id);
	});
	place('sign', 19, 19, 'Take one wood', id => {
		if (stored > 0 && inventory.change(id, 1)) stored--;
		return report(id);
	});
}
