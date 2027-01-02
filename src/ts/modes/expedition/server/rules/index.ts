import type { Initialize } from '../../../../server/scripts/contract';
import { branch } from './pine';

const woodPerHarvest = 2;

export const initialize: Initialize<'tree' | 'branchPine'> = (map, warn) => {
	if (map.id !== 'expedition' || !Number.isInteger(woodPerHarvest) || woodPerHarvest < 1 || woodPerHarvest > 99) {
		throw new Error('Invalid Expedition reward or map');
	}
	if (woodPerHarvest > 10) warn();

	return target => target === 'tree' ? { amount: woodPerHarvest, respawnSeconds: 8 } : branch();
};
