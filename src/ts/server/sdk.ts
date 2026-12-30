import { box, modeEntities, pine2, sign, tree3 } from '../common/entities';
import { MapType, TileType } from '../common/interfaces';
import { entityInRange } from '../common/entityUtils';
import { isOutsideMap } from '../common/collision';
import { getRegionGlobal } from '../common/region';
import { ponyCollidersBounds } from '../common/colliders';
import { toWorldX, toWorldY } from '../common/positionUtils';
import { rect } from '../common/rect';
import { saySystem } from './chat';
import { setEntityName } from './entityUtils';
import { createServerMap, findEntitiesInBounds } from './serverMap';
import { ServerEntity, ServerMap } from './serverInterfaces';
import { World } from './world';

export { createSignWithText } from './controllerUtils';

const objects = { tree: tree3, pine: pine2, box, sign, ...modeEntities };

/** @inline */
type PlacementKind = keyof typeof objects;

export interface UseResult {
	message: string;
	respawnSeconds?: number;
}

// A deferred rule may only change game state inside the accepted commit.
export type PrepareUse = (accept: (commit: () => UseResult) => void) => void;

/**
 * Server SDK v1. Place a named object for the lifetime of one map.
 * @param kind - Placement name for an object with a sprite and collider.
 * @param x - Horizontal coordinate in tiles.
 * @param y - Vertical coordinate in tiles.
 * @param name - Label shown on hover.
 * @param use - Return a private reply or prepare a deferred commit. The server checks the
 * actor and target again before committing. A positive finite respawnSeconds removes the
 * object until that delay elapses. Omit it to keep the object in place.
 * @returns Nothing. The map owns the interaction and any pending return.
 */
export type Place = (
	kind: PlacementKind, x: number, y: number, name: string,
	use: (characterId: string) => UseResult | PrepareUse
) => void;

/**
 * Server SDK v1. Bind placement to one map. Only a connected, visible player on that map
 * within four tiles can use the object. A delayed return waits for a clear landing.
 * @param world - Running server world.
 * @param map - Map being built.
 * @returns A placement function. Invalid coordinates or an empty label throw at placement.
 * @example
 * ```ts
 * const place = createInteractions(world, map);
 * place('pine', 13, 20, 'Try me', () => ({ message: 'Back soon!', respawnSeconds: 8 }));
 * ```
 */
export function createInteractions(world: World, map: ServerMap): Place {
	return (kind, x, y, name, use) => {
		if (!Number.isFinite(x) || !Number.isFinite(y) || isOutsideMap(x, y, map) || !name.trim()) {
			throw new Error(`Invalid placement for ${kind} at (${x}, ${y})`);
		}

		const placement = { x, y, footprint: rect(0, 0, 0, 0) };
		function spawn() {
			const entity = objects[kind](placement.x, placement.y) as ServerEntity;
			setEntityName(entity, name);
			entity.interactRange = 4;
			entity.interact = (target, client) => {
				const { accountId, characterId, pony } = client;
				const revision = map.editor;
				const valid = () => map.editor === revision && target === entity && world.getEntityById(entity.id) === entity && world.maps.includes(map) &&
					entity.region === getRegionGlobal(map, entity.x, entity.y) && client.map === map && client.isConnected &&
					!client.loading && !client.offline && !client.isSwitchingMap && !client.shadowed &&
					client.pony === pony && client.characterId === characterId && client.accountId === accountId &&
					world.clientsByAccount.get(accountId) === client && entityInRange(entity, pony);
				if (!valid()) return;

				const finish = ({ message, respawnSeconds }: UseResult) => {
					if (respawnSeconds !== undefined && Number.isFinite(respawnSeconds) && respawnSeconds > 0) {
						world.removeEntity(entity, map);
						due = world.now / 1000 + respawnSeconds;
					}
					saySystem(client, message);
				};
				const result = use(characterId);
				if (typeof result !== 'function') return finish(result);
				let accepted = false;
				result(commit => {
					if (accepted || !valid()) return;
					accepted = true;
					finish(commit());
				});
			};
			return world.addEntity(entity, map);
		}

		let due: number | undefined;
		const first = spawn();
		const bounds = first.collidersBounds!;
		const pony = ponyCollidersBounds;
		// generateRegionCollider includes left/top pixels but findEntitiesInBounds uses strict edges.
		const footprint = placement.footprint = rect(first.x + toWorldX(bounds.x + pony.x - 1), first.y + toWorldY(bounds.y + pony.y - 1),
			toWorldX(bounds.w + pony.w + 1), toWorldY(bounds.h + pony.h + 1));
		map.controllers.push({
			placement,
			initialize() { },
			update(_, now) {
				if (due === undefined || now < due || !world.maps.includes(map)) return;
				if (findEntitiesInBounds(map, footprint).some(e => e.client)) {
					due = now + 1;
					return;
				}
				due = undefined;
				spawn();
			},
		});
	};
}

/**
 * Server SDK v1. Define a mode with a public 32 × 32 grass map. Each server builds its
 * own map once at startup. Only nearby players on that map can use its placements.
 * @param id - Unique mode and map name. The private names house and island are reserved.
 * @param x - Spawn in tiles from the left, starting at zero.
 * @param y - Spawn in tiles from the top, starting at zero.
 * @param build - Place objects and initialize map-local state. Invalid placements throw at startup.
 * @returns A static registration. An invalid name or spawn stops startup.
 * @example
 * ```ts
 * export const meadow = createMode('meadow', 16, 17, place => {
 *     place('sign', 16, 15, 'Meadow', () => ({ message: 'Welcome to the meadow!' }));
 * });
 * ```
 */
export function createMode<Id extends string>(id: Id, x: number, y: number, build: (place: Place) => void) {
	if (!id.trim() || id === 'house' || id === 'island') throw new Error(`Invalid public map name "${id}"`);
	return {
		id,
		namedInteractions: true,
		install(world: World) {
			const map = createServerMap(id, MapType.None, 4, 4, TileType.Grass);
			if (!Number.isFinite(x) || !Number.isFinite(y) || isOutsideMap(x, y, map)) {
				throw new Error(`Invalid spawn for ${id} at (${x}, ${y})`);
			}
			map.spawnArea = rect(x, y, 0, 0);
			build(createInteractions(world, map));
			world.maps.push(map);
		},
	};
}
