import { standardWeapons, Weapon } from '../../../common/weapons';

export const weapons = {
	...standardWeapons,
	// Upgrades keep the shared reserve. A small starter pack leaves a reason to stock up.
	rifle: { ...standardWeapons.rifle, rounds: 4, cooldownMs: 580 },
	axe: { damage: 45, range: 2, cooldownMs: 760, rounds: 0, melee: true, hits: 3 },
	piercer: { damage: 65, range: 14, cooldownMs: 820, rounds: 4, hits: 3 },
} satisfies Record<string, Weapon>;
