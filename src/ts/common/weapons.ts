import { PARTY_LIMIT } from './constants';
import { boolean, finite, integer, list, message, Payload, record, request, text } from './modeNetwork';

/** Server combat parameters for one weapon. Distances use tiles and cooldowns use milliseconds. */
export interface Weapon {
	/** Hit points removed per successful hit. */
	damage: number;
	/** Maximum reach in tiles. */
	range: number;
	/** Minimum time between attacks in milliseconds. */
	cooldownMs: number;
	/** Starting ammunition when equipped. */
	rounds: number;
	/** Enable close-range attacks without spending ammunition. */
	melee?: boolean;
	hits?: number;
}

/** Base pistol, rifle and bat definitions available to mode builders. */
export const standardWeapons = {
	pistol: { damage: 20, range: 8, cooldownMs: 480, rounds: 12 },
	rifle: { damage: 40, range: 11, cooldownMs: 640, rounds: 12 },
	bat: { damage: 25, range: 1.75, cooldownMs: 520, rounds: 0, melee: true },
} satisfies Record<string, Weapon>;

const impact = record({ target: integer(32), x: finite, y: finite, lethal: boolean });
const result = record({ player: integer(32), weapon: text(32), x: finite, y: finite, wall: boolean, hits: list(impact, 3) });
/** Validated attack result with the player, endpoint, wall flag and up to three impacts. */
export type Shot = Payload<typeof result>;

/** Create the weapon message definitions under this mode's ID. */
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
/** Message set returned by weaponMessages. */
export type WeaponMessages = ReturnType<typeof weaponMessages>;
