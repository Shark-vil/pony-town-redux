import { standardWeapons, Weapon } from '../../../common/weapons';

export const weapons = {
	...standardWeapons,
	axe: { damage: 45, range: 2, cooldownMs: 760, rounds: 0, melee: true, hits: 3 },
	piercer: { damage: 65, range: 14, cooldownMs: 820, rounds: 14, hits: 3 },
} satisfies Record<string, Weapon>;
