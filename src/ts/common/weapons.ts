import { PARTY_LIMIT } from './constants';
import { boolean, finite, integer, list, message, Payload, record, request, text } from './modeNetwork';

export interface Weapon {
	damage: number;
	range: number;
	cooldownMs: number;
	rounds: number;
	melee?: boolean;
	hits?: number;
}

export const standardWeapons = {
	pistol: { damage: 20, range: 8, cooldownMs: 480, rounds: 12 },
	rifle: { damage: 40, range: 11, cooldownMs: 640, rounds: 12 },
	bat: { damage: 25, range: 1.75, cooldownMs: 520, rounds: 0, melee: true },
} satisfies Record<string, Weapon>;

const impact = record({ target: integer(32), x: finite, y: finite, lethal: boolean });
const result = record({ player: integer(32), weapon: text(32), x: finite, y: finite, wall: boolean, hits: list(impact, 3) });
export type Shot = Payload<typeof result>;

export function weaponMessages(mode: string) {
	return {
		equipment: message(mode + ':equipment', 3, 'owner', list(record({
			weapon: text(32), players: list(integer(32), PARTY_LIMIT), angles: list(integer(8), PARTY_LIMIT),
		}), 8)),
		aim: message(mode + ':aim', 1, 'command', integer(8)),
		shot: message(mode + ':shot', 3, 'event', result),
		fire: request(mode + ':fire', 3, record({ target: integer(32), x: finite, y: finite, weapon: text(32) }), result),
	};
}
export type WeaponMessages = ReturnType<typeof weaponMessages>;
