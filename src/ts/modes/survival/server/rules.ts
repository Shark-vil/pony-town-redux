import type { Vector } from '../../../common/logic';
import { createDefaultPony, syncLockedPonyInfo } from '../../../common/ponyInfo';
import type { CombatDefinitions } from '../../../server/sdk';

const sick = createDefaultPony();
sick.coatFill = '829a66';
sick.eyeColorRight = 'fc5339';
sick.eyeWhites = '592f3a';
sick.fangs = 1;
sick.mane!.type = 7;
for (const part of [sick.mane!, sick.backMane!, sick.tail!]) {
	part.lockFills![0] = false;
	part.fills![0] = '3b5352';
}

export const seats: Vector[] = [];
// Space the centres beyond the 1.6 × 0.8 occupancy check so each pony can block only one seat.
for (const y of [16, 17, 15, 18, 14, 19, 13, 20, 12]) {
	for (const column of [0, 1, -1, 2, -2, 3, -3]) seats.push([16 + column * 1.625, y]);
}

// Counts are for a solo run. Each teammate adds one enemy, up to 12 in a wave.
export const waves = [
	{ count: 3, interval: 1800, prepare: 20000 },
	{ count: 5, interval: 1450, prepare: 18000 },
	{ count: 7, interval: 1150, prepare: 18000 },
];

export const rules: CombatDefinitions = {
	health: 100,
	spawns: { cabin: seats },
	weapons: {
		pistol: { damage: 20, range: 8, cooldownMs: 480, rounds: 12 },
		rifle: { damage: 40, range: 11, cooldownMs: 640, rounds: 12 },
	},
	npcs: { zombie: { name: 'Zombie', health: 40, speed: 1.1, swims: true, appearance: syncLockedPonyInfo(sick) } },
};
