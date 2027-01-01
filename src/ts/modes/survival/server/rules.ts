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
for (const y of [16, 17, 15, 18, 19, 13, 14]) {
	for (const x of [15.5, 16.5, 14.5, 17.5, 13.5, 18.5, 12.5, 19.5, 11.5, 20.5]) seats.push([x, y]);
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
	npcs: { zombie: { name: 'Zombie', health: 40, speed: 1.1, appearance: syncLockedPonyInfo(sick) } },
};
