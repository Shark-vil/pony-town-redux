import type { Vector } from '../../../common/logic';
import { createDefaultPony, syncLockedPonyInfo } from '../../../common/ponyInfo';
import type { CombatDefinitions } from '../../../server/sdk';
import { weapons } from '../shared/weapons';
import { store } from '../shared/district';
import { maxAttackers } from '../shared/messages';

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
	{ count: 4, interval: 1650, prepare: 40000 },
	{ count: 6, interval: 1450, prepare: 30000 },
	{ count: 9, interval: 1300, prepare: 30000 },
	{ count: 12, interval: 1100, prepare: 30000 },
	{ count: 15, interval: 1000, prepare: 30000 },
	{ count: 21, interval: 900, prepare: 30000 },
	{ count: 29, interval: 700, prepare: 40000 },
];

export function wavePlan(round: number, players: number) {
	const base = waves[round - 1];
	const extra = Math.max(0, players - 1);
	// Reward coordinated fire without multiplying the entire horde by a 50-player roster.
	const count = base.count + extra + Math.round((base.count - waves[0].count) * .82 * Math.log2(extra + 1));
	const interval = Math.max(200, Math.round(base.interval * base.count / count));
	const limit = Math.min(maxAttackers, 12 + extra * 3 + Math.max(0, round - 4) * 2);
	// Spawning and travel overlap. Leave time to clear the last group before the two-minute NPC expiry.
	const releases = count * (interval + 100);
	const crossings = Math.ceil(count / limit) * 15000;
	const duration = Math.max(90000, releases + 30000, crossings + 10000);
	return { count, interval, limit, duration, round };
}

export const rules: CombatDefinitions = {
	showBodies: true,
	health: 100,
	spawns: { cabin: seats },
	weapons,
	npcs: {
		zombie: { name: 'Zombie', health: 40, speed: 1.8, appearance: infected('829a66', '3b5352', 7) },
		runner: { name: 'Runner', health: 30, speed: 2.85, appearance: infected('bab066', '953e32', 11) },
		brute: { name: 'Brute', health: 80, speed: 1.65, appearance: infected('8e7788', '3c354a', 14) },
	},
};
