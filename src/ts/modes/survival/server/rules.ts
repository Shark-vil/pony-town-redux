import type { Vector } from '../../../common/logic';
import { createDefaultPony, syncLockedPonyInfo } from '../../../common/ponyInfo';
import type { CombatDefinitions } from '../../../server/sdk';
import { weapons } from '../shared/weapons';
import { store } from '../shared/district';

function infected(coat: string, mane: string, style: number) {
	const sick = createDefaultPony();
	sick.coatFill = coat;
	sick.eyeColorRight = 'fc5339';
	sick.eyeWhites = '592f3a';
	sick.fangs = 1;
	sick.mane!.type = style;
	for (const part of [sick.mane!, sick.backMane!, sick.tail!]) {
		part.lockFills![0] = false;
		part.fills![0] = mane;
	}
	return syncLockedPonyInfo(sick);
}

export const seats: Vector[] = [];
// Space the centres beyond the 1.6 × 0.8 occupancy check so each pony can block only one seat.
for (const row of [0, 1, -1, 2, -2, 3, -3, 4, -4]) {
	for (const column of [0, 1, -1, 2, -2, 3, -3, 4, -4]) seats.push([store.x + column * 1.625, store.y + row]);
}

export const waves = [
	{ count: 4, interval: 1650, prepare: 20000 },
	{ count: 8, interval: 1050, prepare: 18000 },
	{ count: 18, interval: 600, prepare: 18000 },
];

export const rules: CombatDefinitions = {
	health: 100,
	spawns: { cabin: seats },
	weapons,
	npcs: {
		zombie: { name: 'Zombie', health: 40, speed: 1.8, appearance: infected('829a66', '3b5352', 7) },
		runner: { name: 'Runner', health: 30, speed: 2.85, appearance: infected('bab066', '953e32', 11) },
		brute: { name: 'Brute', health: 85, speed: 1.65, appearance: infected('8e7788', '3c354a', 14) },
	},
};
