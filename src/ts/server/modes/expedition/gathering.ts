import { Place } from '../../sdk';
import { Inventory } from './inventory';

export function placeGatheringSpots(place: Place, inventory: Inventory, woodPerHarvest: number) {
	if (!Number.isInteger(woodPerHarvest) || woodPerHarvest < 1 || woodPerHarvest > 99) {
		throw new Error('woodPerHarvest must be an integer from 1 to 99');
	}

	place('tree', 13, 17, 'Gather wood', id => {
		if (!inventory.change(id, woodPerHarvest)) return { message: 'Bag full. Store wood in the chest.' };
		return { message: `Gathered ${woodPerHarvest} wood. Bag: ${inventory.count(id)}.`, respawnSeconds: 8 };
	});
}
