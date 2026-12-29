import { box, branchPine, pine2, sign, tree3 } from '../common/entities';
import { entityInRange } from '../common/entityUtils';
import { isOutsideMap } from '../common/collision';
import { getRegionGlobal } from '../common/region';
import { ponyCollidersBounds } from '../common/colliders';
import { toWorldX, toWorldY } from '../common/positionUtils';
import { rect } from '../common/rect';
import { saySystem } from './chat';
import { setEntityName } from './entityUtils';
import { findEntitiesInBounds } from './serverMap';
import { ServerEntity, ServerMap } from './serverInterfaces';
import { World } from './world';

export { createSignWithText } from './controllerUtils';

const objects = { tree: tree3, pine: pine2, branchPine, box, sign };

/**
 * Server SDK v1. Place a named object for the lifetime of one Expedition map.
 * @param kind - Object type with a sprite and collider. Use branchPine for the Expedition pine.
 * @param x - Horizontal coordinate in tiles.
 * @param y - Vertical coordinate in tiles.
 * @param name - Label shown on hover.
 * @param use - Synchronous rule. Return a private message. A positive finite respawnSeconds
 * removes the object until that delay elapses. Omit it to keep the object in place.
 * @returns Nothing. The map owns the interaction and any pending return.
 */
export type Place = (
	kind: 'tree' | 'pine' | 'branchPine' | 'box' | 'sign', x: number, y: number, name: string,
	use: (characterId: string) => { message: string; respawnSeconds?: number }
) => void;

/**
 * Server SDK v1. Bind placement to one map. Only a connected, visible player on that map
 * within four tiles can use the object. A delayed return waits for a clear landing.
 * @param world - Running server world.
 * @param map - Expedition map being built.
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

		function spawn() {
			const entity = objects[kind](x, y) as ServerEntity;
			setEntityName(entity, name);
			entity.interactRange = 4;
			entity.interact = (target, client) => {
				if (target !== entity || world.getEntityById(entity.id) !== entity || !world.maps.includes(map) ||
					entity.region !== getRegionGlobal(map, entity.x, entity.y) || client.map !== map || !client.isConnected ||
					client.loading || client.offline || client.isSwitchingMap || client.shadowed ||
					world.clientsByAccount.get(client.accountId) !== client || !entityInRange(entity, client.pony)) return;

				const { message, respawnSeconds } = use(client.characterId);
				if (respawnSeconds !== undefined && Number.isFinite(respawnSeconds) && respawnSeconds > 0) {
					world.removeEntity(entity, map);
					due = world.now / 1000 + respawnSeconds;
				}
				saySystem(client, message);
			};
			return world.addEntity(entity, map);
		}

		let due: number | undefined;
		const first = spawn();
		const bounds = first.collidersBounds!;
		const pony = ponyCollidersBounds;
		// generateRegionCollider includes left/top pixels but findEntitiesInBounds uses strict edges.
		const footprint = rect(first.x + toWorldX(bounds.x + pony.x - 1), first.y + toWorldY(bounds.y + pony.y - 1),
			toWorldX(bounds.w + pony.w + 1), toWorldY(bounds.h + pony.h + 1));
		map.controllers.push({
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
