import { box, modeEntities, pine2, sign, tree3 } from '../common/entities';
import { MapType, Rect, TileType } from '../common/interfaces';
import { paintPlatforms } from '../common/worldMap';
import { isOutsideMap } from '../common/collision';
import { placementFootprint } from '../common/elevation';
import { baseSceneryId } from '../common/mapEditor';
import { roundPosition } from '../common/positionUtils';
import { EDITOR_SCENERY_LIMIT, HOUSE_ENTITY_LIMIT } from './constants';
import { rect } from '../common/rect';
import type { UseResult } from '../common/logic';
import { completeUse, waitForReturn } from './placement';
import { setNativeRange } from '../common/entityUtils';
import { canUseObject, setEntityName } from './entityUtils';
import { createServerMap, setTile } from './serverMap';
import { Controller, PlacementBinding, PlacementState, ServerEntity, ServerMap } from './serverInterfaces';
import { World } from './world';

export { createSignWithText } from './controllerUtils';
export { privateNotice } from './mapActions';
export type { RegisteredOperation } from './mapActions';
export { createChannel, ModeChannel } from './modeNetwork';
export { mapLogic, MapLogic } from './logic';
export type { LogicPlacement } from './logic';
export type { CombatDefinitions } from './combat';
export { standardWeapons } from '../common/weapons';
export type { Weapon } from '../common/weapons';
export type { Behavior, Handler, LogicContext, LogicEvent, ScalarType, Scope, UiPanel, UseResult, Value, ValueType, Variable, Vector } from '../common/logic';
export { createLogicNode, logicCatalog } from '../common/logicCatalog';
export { compileGraph, logicError } from '../common/logicGraph';
export type { GraphIssue, LogicGraph, LogicNode, PortType, Trace } from '../common/logicGraph';
export type { MapOperation } from '../common/mapEditor';

const objects = { tree: tree3, pine: pine2, box, sign, ...modeEntities };

/** @inline */
type PlacementKind = keyof typeof objects;

/**
 * Server SDK v1. Prepare a deferred interaction. Call accept with a function that checks
 * current resource availability and commits the change. The SDK runs it at most once,
 * after rechecking the player, target, distance and map revision. Travel or a character swap cancels the request,
 * even on a return to the original character and map. Keep all mutations
 * inside that function. Omit the call to accept when the rule fails.
 * @example
 * ```ts
 * // Inside the map builder, stock is shared by visitors to this map.
 * let stock = 1;
 * place('box', 16, 15, 'Supply', () => accept => {
 *     setTimeout(() => accept(() => {
 *         if (!stock) return { message: 'Already taken.' };
 *         stock--;
 *         return { message: 'You took the last supply.' };
 *     }), 500);
 * });
 * ```
 */
export type PrepareUse = (accept: (commit: () => UseResult) => void) => void;

/**
 * Server SDK v1. Place a named object for the lifetime of one map.
 * @param kind - Registered placement name. Non-blocking objects can omit their collider.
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

/** A member of an editable native group. State belongs to this copy for one map session. */
export type GroupPlace<T extends object> = (
	kind: PlacementKind, x: number, y: number, name: string,
	use: (characterId: string, state: T) => UseResult | PrepareUse
) => void;

/** The original placement function with an opt-in editor registration. */
export type Interactions = Place & {
	/**
	 * Register a permanent map-local site. The builder runs synchronously once during map construction.
	 * @param key - Unique lowercase site key without the base prefix.
	 * @param initial - Create the private state of one original or duplicate on its first use.
	 * @param build - Place the ordered parts of this site, starting with the anchor.
	 */
	group<T extends object>(key: string, initial: () => T, build: (place: GroupPlace<T>) => void): void;
};

/**
 * Server SDK v1. Bind placement to one map. Only a connected, visible player on that map
 * within four tiles (or a shorter range set by the catalog) can use the object.
 * A delayed return waits for a clear landing.
 * @param world - Running server world.
 * @param map - Map being built.
 * @returns A placement function. Invalid coordinates or an empty label throw at placement.
 * @example
 * ```ts
 * const place = createInteractions(world, map);
 * place('pine', 13, 20, 'Try me', () => ({ message: 'Back soon!', respawnSeconds: 8 }));
 * ```
 */
export function createInteractions(world: World, map: ServerMap): Interactions {
	function make(kind: PlacementKind, x: number, y: number, name: string) {
		if (!Number.isFinite(x) || !Number.isFinite(y) || isOutsideMap(x, y, map) || !name.trim()) {
			throw new Error(`Invalid placement for ${kind} at (${x}, ${y})`);
		}
		const entity = objects[kind](x, y) as ServerEntity;
		roundPosition(entity);
		setEntityName(entity, name);
		return entity;
	}

	function bind(first: ServerEntity, range: number, state: PlacementState, index: number,
		use: (id: string) => UseResult | PrepareUse): Controller {
		const { x, y, editorSceneryId: site } = first;
		const footprint = placementFootprint(first);
		let active = true;
		// Spawn from the authored template, never the harvested instance or its retired entity ID.
		const template = { ...first, id: 0, region: undefined };
		const placement = {
			x, y, site, footprint,
			get pending(): ServerEntity | undefined {
				return state.returns[index] === undefined ? undefined : { ...template, x: this.x, y: this.y };
			},
		};
		function attach(entity: ServerEntity) {
			setNativeRange(entity, range);
			entity.interact = (target, client) => {
				const { accountId, characterId, pony, interactionRevision } = client;
				const revision = map.editor;
				const valid = () => active && client.interactionRevision === interactionRevision && map.editor === revision &&
					target === entity && client.pony === pony &&
					client.characterId === characterId && client.accountId === accountId && canUseObject(world, map, client, entity);
				if (!valid()) return;

				const finish = (result: UseResult) => {
					state.returns[index] = completeUse(world, map, entity, client, result);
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
		}
		attach(first);
		return {
			placement,
			initialize() { },
			dispose() { active = false; },
			update(_, now) {
				const due = state.returns[index];
				if (!active || due === undefined) return;
				const wait = waitForReturn(world, map, now, due, footprint);
				if (wait !== undefined) {
					state.returns[index] = wait;
					return;
				}
				const next = placement.pending!;
				attach(next);
				world.addEntity(next, map);
				state.returns[index] = undefined;
			},
		};
	}

	const place: Place = (kind, x, y, name, use) => {
		const entity = make(kind, x, y, name);
		const controller = bind(entity, 4, { source: '', returns: [] }, 0, use);
		world.addEntity(entity, map);
		map.controllers.push(controller);
	};
	function group<T extends object>(key: string, initial: () => T, build: (place: GroupPlace<T>) => void) {
		const id = 'base:' + key;
		const entries = map.editorScenery ||= new Map();
		const checkKey = () => {
			if (!baseSceneryId.test(id) || entries.has(id) || entries.size >= EDITOR_SCENERY_LIMIT)
				throw new Error('Invalid interaction site: ' + id);
		};
		checkKey();
		const parts: ServerEntity[] = [];
		const bindings: PlacementBinding[] = [];
		let open = true;
		build((kind, x, y, name, use) => {
			if (!open || parts.length >= HOUSE_ENTITY_LIMIT) throw new Error('Invalid group placement: ' + id);
			const part = make(kind, x, y, name);
			part.editorSceneryId = id;
			const index = parts.push(part) - 1;
			bindings.push((entity, state, range) => bind(entity, range, state, index,
				actor => use(actor, (state.value ||= initial()) as T)));
		});
		open = false;
		if (!parts.length) throw new Error('Empty interaction site: ' + id);
		checkKey(); // Another registration can run inside the builder.
		entries.set(id, { parts, dormant: [], bindings });
		const state: PlacementState = { source: id, returns: [] };
		(map.placementStates ||= new Map()).set(id, state);
		parts.forEach((part, i) => {
			const entity = { ...part };
			const controller = bindings[i](entity, state, 4);
			world.addEntity(entity, map);
			map.controllers.push(controller);
		});
	}
	return Object.assign(place, { group });
}

/**
 * Paint static platform tiles when building a map. Pass the object's tile position and the
 * pixel rectangles from its Studio export. Water and ice become walkable. Removing a sprite
 * later does not undo this terrain change.
 * @example
 * ```ts
 * placePlatforms(map, 18, 17, [{ x: -32, y: -24, w: 64, h: 48 }]);
 * ```
 */
export function placePlatforms(map: ServerMap, x: number, y: number, platforms: readonly Rect[]) {
	paintPlatforms(map, x, y, platforms, setTile);
}

/**
 * Server SDK v1. Define a mode with a public 32 × 32 grass map. Each server builds its
 * own map once at startup. Only nearby players on that map can use its placements.
 * @param id - Unique mode and map name. The private names house and island are reserved.
 * @param x - Spawn in tiles from the left, starting at zero.
 * @param y - Spawn in tiles from the top, starting at zero.
 * @param build - Place objects and initialize map-local state. Use the optional world and map parameters to
 *   register a channel with {@link createChannel} before players arrive. Invalid placements throw at startup.
 * @returns A static registration. An invalid name or spawn stops startup.
 * @example
 * ```ts
 * export const meadow = createMode('meadow', 16, 17, place => {
 *     place('sign', 16, 15, 'Meadow', () => ({ message: 'Welcome to the meadow!' }));
 * });
 * ```
 */
export function createMode<Id extends string>(
	id: Id, x: number, y: number, build: (place: Interactions, world: World, map: ServerMap) => void
) {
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
			build(createInteractions(world, map), world, map);
			world.maps.push(map);
		},
	};
}
