import { Place } from '../../../server/sdk';
import { Inventory } from './inventory';

export function placeGatheringSpots(place: Place, inventory: Inventory, woodPerHarvest: number) {
	if (!Number.isInteger(woodPerHarvest) || woodPerHarvest < 1 || woodPerHarvest > 99) {
		throw new Error('woodPerHarvest must be an integer from 1 to 99');
	}

	place('tree', 13, 17, 'Gather wood', id => {
		if (!inventory.change(id, woodPerHarvest)) return { message: 'Bag full. Store wood in the chest.' };
		return { message: `Gathered ${woodPerHarvest} wood. Bag: ${inventory.count(id)}.`, respawnSeconds: 8 };
	});

	let branches = 2;
	place('branchPine', 18, 20, 'Gather a branch', id => {
		if (!inventory.change(id, 1)) return { message: 'Bag full. Store wood in the chest.' };
		const message = `Gathered 1 wood. Bag: ${inventory.count(id)}.`;
		branches--;
		if (branches > 0) return { message: message + ' One branch left.' };
		branches = 2;
		return { message: message + ' The pine will regrow.', respawnSeconds: 8 };
	});
}
