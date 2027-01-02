import { fromByteArray } from 'base64-js';
import { cover, elevationPlan, footprint, sceneryFootprint, validElevation } from '../common/elevation';
import { isStaticCollision } from '../common/collision';
import { PONY_TYPE, REGION_SIZE, tileHeight, tileWidth } from '../common/constants';
import { cloud, createBaseEntity, createEntity, editorEntities, getEntityType, getEntityTypeName, spider } from '../common/entities';
import { EntityFlags, MapType, Point, Rect, ServerFlags, SpiderEntityOptions, TileType } from '../common/interfaces';
import { editorTiles, plantPosition } from '../common/mapEditor';
import type { EditorBounds, EditorEdge, EditorImpact, EditorLayout, EditorScene, MapObject, MapOperation } from '../common/mapEditor';
import { roundPosition } from '../common/positionUtils';
import { generateRegionCollider, getRegionGlobal } from '../common/region';
import { getTile } from '../common/worldMap';
import { EDITOR_PAINT_LIMIT, HOUSE_ENTITY_LIMIT } from './constants';
import { compileGraph, objectLogicError } from '../common/logicGraph';
import { PlantController } from './controllers/plantController';
import { UpdateController } from './controllers/updateController';
import { dockObjects, dockPlan, dockSurface } from './editorDocks';
import { inside, sceneryError, sceneryParts, validLabel, validScenery, visibleScenery } from './editorScenery';
import { mapLogic, MapLogic } from './logic';
import { bindObject, resolveBinding, validBinding } from './mapActions';
import { setEntityName } from './entityUtils';
import { logger } from './consoleLogger';
import { Controller, IClient, PlacementState, ServerEntity, ServerMap } from './serverInterfaces';
import { createServerMap, encodeTiles, mapTiles, snapshotTiles, translateY, validMapSize } from './serverMap';
import { addEntityToRegion, removeEntityFromRegion } from './serverRegion';
import type { World } from './world';

const available = new Set(editorEntities.map(item => item.type));

// The mode builds the actual terrain and scenery. Removing the overlay reveals this instance's current template.
/** Construct a base layout from this map's original dimensions. */
export function defaults(map: ServerMap): EditorLayout {
	return {
		width: map.editor?.baseWidth || map.width, height: map.editor?.baseHeight || map.height,
		offsetX: 0, offsetY: 0, tiles: [], objects: [],
	};
}

/** Return the active layout or the base layout when no publication exists. */
export function published(map: ServerMap): EditorLayout {
	return map.editor?.layout || defaults(map);
}

/** Check a placed object's fields and binding against the permitted layout and operations. */
export function validObject(item: MapObject, layout: EditorBounds, operations?: readonly MapOperation[]) {
	return !!item && Object.getPrototypeOf(item) === Object.prototype && typeof item.id === 'string' && /^[\da-f-]{36}$/.test(item.id) &&
		typeof item.sprite === 'string' && available.has(getEntityType(item.sprite)) &&
		Number.isFinite(item.x) && Number.isFinite(item.y) && inside(item.x, item.y, layout) &&
		validLabel(item.label) &&
		['sprite', 'pass', 'block'].includes(item.collision) && Number.isInteger(item.range) && item.range >= 1 && item.range <= 5 &&
		(item.binding === undefined || validBinding(item.binding)) &&
		(item.logic === undefined || item.binding === undefined && !objectLogicError(item.logic, operations)) &&
		Object.keys(item).every(k => ['id', 'sprite', 'x', 'y', 'label', 'collision', 'range', 'binding', 'logic'].includes(k));
}

function validBounds({ width, height, offsetX, offsetY }: EditorBounds) {
	return validMapSize(width, height) && [offsetX, offsetY].every(n => Number.isSafeInteger(n) && n % REGION_SIZE === 0) &&
		offsetX < width && offsetY < height;
}

/** Validate map bounds, terrain and objects before applying a revision. */
export function validLayout(layout: EditorLayout, operations?: readonly MapOperation[]) {
	if (!layout || !validBounds(layout) || !Array.isArray(layout.objects) || layout.objects.length > HOUSE_ENTITY_LIMIT ||
		!Array.isArray(layout.tiles) || layout.tiles.length > EDITOR_PAINT_LIMIT ||
		!Object.keys(layout).every(k => ['width', 'height', 'offsetX', 'offsetY', 'objects', 'tiles', 'removedScenery', 'scenery', 'raised', 'steps'].includes(k)) ||
		!layout.objects.every(item => validObject(item, layout, operations)) || !validScenery(layout) || !validElevation(layout)) return false;
	const keys = layout.objects.map(o => o.logic?.key).filter(k => k !== undefined);
	if (new Set(keys).size !== keys.length) return false;
	const cells = new Set<number>();
	for (const entry of layout.tiles) {
		if (!Array.isArray(entry) || entry.length !== 3) return false;
		const [x, y, tile] = entry;
		if (!Number.isInteger(x) || !Number.isInteger(y) || !inside(x, y, layout) || !editorTiles.some(t => t.type === tile)) return false;
		cells.add(x + y * layout.width);
	}
	return cells.size === layout.tiles.length && (!layout.raised || !elevationPlan(layout).error) &&
		new Set(layout.objects.map(item => item.id)).size === layout.objects.length;
}

function translation(map: ServerMap, bounds: EditorBounds) {
	const current = published(map);
	return { dx: bounds.offsetX - current.offsetX, dy: bounds.offsetY - current.offsetY };
}

function blockers(map: ServerMap, bounds: EditorLayout) {
	const { dx, dy } = translation(map, bounds);
	const { width, height, offsetX, offsetY } = bounds;
	const list: string[] = [];
	const affected = new Map<string, number>();
	const block = (label: string) => affected.set(label, (affected.get(label) || 0) + 1);
	const baseWidth = map.editor?.baseWidth || map.width, baseHeight = map.editor?.baseHeight || map.height;
	if (bounds.offsetX <= -baseWidth || bounds.offsetY <= -baseHeight) block('Original map');
	if (map.editableArea && (bounds.offsetX < 0 || bounds.offsetY < 0 ||
		bounds.offsetX + baseWidth > width || bounds.offsetY + baseHeight > height)) block('Saved building area');
	const { arrivals } = dockPlan(map, bounds);
	for (const [name, r] of [['', map.spawnArea] as const, ...map.spawns]) {
		if (arrivals.has(name)) continue;
		if (!inside(r.x + dx, r.y + dy, bounds) || r.x + dx + r.w > width || r.y + dy + r.h > height) block('Spawn ' + (name || 'start'));
	}
	const checkReturn = ({ x, y }: Point) => {
		if (!inside(x + dx, translateY(y, dy), bounds)) block('Script placement or return');
	};
	for (const { placement } of map.controllers) if (placement && !placement.site) checkReturn(placement);
	map.logicReturns?.forEach(checkReturn);
	for (const { body } of map.logicTemplate?.placements || []) checkReturn(body);
	for (const region of map.regions) {
		for (const e of region.entities) {
			// Clouds and flying critters can already be outside the map. Their controllers follow the new bounds.
			if (e.editorId || e.editorSceneryId ||
				e.type === cloud.type || e.onCrop || ((e.flags & EntityFlags.Critter) && (e.flags & EntityFlags.Movable))) continue;
			const x = e.x + dx, y = translateY(e.y, dy);
			if (e.client) {
				if (!inside(x, y, bounds)) block('Player');
				continue;
			}
			// House walls and the exit deliberately straddle the outside edge of the template.
			const triggered = e.triggerBounds;
			if (triggered) {
				const left = x + triggered.x, top = y + triggered.y;
				if (Math.max(offsetX, left) < 0 || Math.max(offsetY, top) < 0 ||
					Math.min(offsetX + baseWidth, left + triggered.w) > width || Math.min(offsetY + baseHeight, top + triggered.h) > height)
					block('Exit or trigger ' + getEntityTypeName(e.type));
			}
			if (e.waypoints?.some(p => !inside(p.x + dx, p.y + dy, bounds))) block('Animal route');
			if (inside(x, y, bounds)) continue;
			if (x >= 0 && y >= 0 && (x < width || offsetX + baseWidth <= width && x >= offsetX + baseWidth) &&
				(y < height || offsetY + baseHeight <= height && y >= offsetY + baseHeight)) continue;
			block('Fixed ' + getEntityTypeName(e.type));
		}
	}
	const issue = sceneryError(map, bounds);
	if (issue) block(issue);
	for (const [name, count] of affected) list.push(count > 1 ? name + ' × ' + count : name);
	return list;
}

/** Change one map edge by a signed number of eight-tile regions. */
export function resize(map: ServerMap, layout: EditorLayout, edge: EditorEdge, regions: number) {
	if (!['north', 'south', 'west', 'east'].includes(edge) || !Number.isSafeInteger(regions) || !regions) return;
	const distance = regions * REGION_SIZE;
	const dx = edge === 'west' ? distance : 0, dy = edge === 'north' ? distance : 0;
	const bounds = {
		width: layout.width + (edge === 'east' || edge === 'west' ? distance : 0),
		height: layout.height + (edge === 'north' || edge === 'south' ? distance : 0),
		offsetX: layout.offsetX + dx, offsetY: layout.offsetY + dy,
	};
	if (!validBounds(bounds)) return;
	const next: EditorLayout = { ...layout, ...bounds, tiles: [], objects: [] };
	const impact: EditorImpact = {
		bounds, removedTiles: Math.max(0, layout.width * layout.height - bounds.width * bounds.height),
		removedPaint: 0, removedObjects: [], blocked: [],
	};
	for (const [x, y, tile] of layout.tiles) {
		if (inside(x + dx, y + dy, bounds)) next.tiles.push([x + dx, y + dy, tile]);
		else impact.removedPaint++;
	}
	if (layout.raised) {
		const translate = (n: number) => {
			const x = n % layout.width + dx, y = Math.floor(n / layout.width) + dy;
			return inside(x, y, bounds) ? x + y * bounds.width : -1;
		};
		next.raised = layout.raised.map(translate).filter(n => n >= 0);
		impact.removedPaint += layout.raised.length - next.raised.length;
		if (!next.raised.length) delete next.raised;
		if (layout.steps) {
			next.steps = layout.steps.map(translate).filter(n => n >= bounds.width);
			if (!next.steps.length) delete next.steps;
		}
	}
	for (const item of layout.objects) {
		const y = translateY(item.y, dy);
		if (inside(item.x + dx, y, bounds)) next.objects.push({ ...item, x: item.x + dx, y });
		else impact.removedObjects.push((item.label || item.sprite) + ' · ' + item.id.slice(0, 6));
	}
	if (layout.scenery) next.scenery = layout.scenery.map(item => ({ ...item, x: item.x + dx, y: translateY(item.y, dy) }));
	impact.blocked = blockers(map, next);
	return { next, impact };
}

function terrain(map: ServerMap, bounds: EditorBounds, source: Uint8Array, dockTiles: Map<number, TileType>) {
	const { width, height, offsetX, offsetY } = bounds;
	const w = map.editor?.baseWidth || map.width, h = map.editor?.baseHeight || map.height;
	const result = new Uint8Array(width * height);
	result.fill(map.type === MapType.House ? TileType.Wood : map.type === MapType.Cave ? TileType.Stone : TileType.Grass);
	const start = Math.max(0, -offsetX), end = Math.min(w, width - offsetX);
	for (let y = Math.max(0, -offsetY); y < Math.min(h, height - offsetY); y++) {
		result.set(source.subarray(y * w + start, y * w + end), (y + offsetY) * width + start + offsetX);
	}
	for (const [n, tile] of dockTiles) result[n] = dockSurface(tile, result[n]);
	return result;
}

/** The client sees blocked cells, not player positions, controller state or trigger payloads. */
function fixedGround(map: ServerMap, layout: EditorLayout, docks = dockPlan(map, layout)) {
	const { dx, dy } = translation(map, layout);
	const cells = new Uint8Array(layout.width * layout.height);
	const mark = (n: number) => { cells[n] = 1; };
	const reserve = (r: Rect, ox = dx, oy = dy) => cover(layout, { ...r, x: r.x + ox, y: r.y + oy }, mark);
	if (!docks.arrivals.has('')) reserve(map.spawnArea);
	for (const [name, r] of map.spawns) if (!docks.arrivals.has(name)) reserve(r);
	for (const r of docks.arrivals.values()) if (r) reserve(r, 0, 0);
	for (const r of docks.triggers) reserve(r, 0, 0);
	for (const deck of docks.decks) reserve(deck, 0, 0);
	if (!map.docks) for (const deck of map.woodenDecks || []) reserve(deck, layout.offsetX, layout.offsetY);
	for (const n of map.lockedTiles) {
		const x = n % map.width + dx, y = Math.floor(n / map.width) + dy;
		if (inside(x, y, layout)) mark(x + y * layout.width);
	}
	const baseWidth = map.editor?.baseWidth || map.width;
	const base = map.editor?.baseTiles;
	for (let y = Math.max(0, -layout.offsetY); y < Math.min(map.editor?.baseHeight || map.height, layout.height - layout.offsetY); y++) {
		for (let x = Math.max(0, -layout.offsetX); x < Math.min(baseWidth, layout.width - layout.offsetX); x++) {
			if ((base ? base[x + y * baseWidth] : getTile(map, x, y)) === TileType.None)
				mark(x + layout.offsetX + (y + layout.offsetY) * layout.width);
		}
	}
	for (const n of map.templateGround || []) {
		const x = n % baseWidth + layout.offsetX, y = Math.floor(n / baseWidth) + layout.offsetY;
		if (inside(x, y, layout)) mark(x + y * layout.width);
	}
	for (const c of map.controllers) if (c.placement && !c.placement.site) reserve(c.placement.footprint);
	// A slot can hide an entire group that will be present on the next template load.
	for (const group of map.islandScenery?.groups.values() || []) {
		for (const e of group.entities) {
			footprint(layout, e, mark, e.x + dx, translateY(e.y, dy));
			if (e.triggerBounds) reserve(e.triggerBounds, e.x + dx, translateY(e.y, dy));
		}
	}
	const fixed = (e: ServerEntity) => {
		if (e.client || e.type === PONY_TYPE || e.editorId || e.editorSceneryId || e.islandSceneryKey || e.onCrop || (e.flags & EntityFlags.Debug)) return;
		if (e.triggerBounds) reserve(e.triggerBounds, e.x + dx, translateY(e.y, dy));
		if (!(e.flags & EntityFlags.Movable) && (e.colliders || e.interact || e.interactAction !== undefined))
			footprint(layout, e, mark, e.x + dx, translateY(e.y, dy));
	};
	for (const region of map.regions) region.entities.forEach(fixed);
	map.logicReturns?.forEach(fixed);
	// A resize can expose the part of a startup collider outside the original bounds.
	for (const { body, use } of map.logicTemplate?.placements || []) {
		if (body.colliders || use) footprint(layout, body, mark, body.x + dx, translateY(body.y, dy));
	}
	return cells;
}

/** Check proposed terrain against reserved ground and scenery footprints. */
export function checkElevation(world: World, map: ServerMap, layout: EditorLayout) {
	const cells = fixedGround(map, layout);
	const mark = (n: number) => { cells[n] = 1; };
	for (const item of visibleScenery(map, layout).values()) {
		sceneryFootprint(layout, sceneryParts(world, map, item), mark, !!map.editorScenery?.get(item.source)?.bindings);
	}
	for (const { sprite, x, y, collision, range } of layout.objects) {
		const e = createEntity(getEntityType(sprite), 0, x, y, { editor: { collision, range } }, world);
		roundPosition(e);
		footprint(layout, e, mark);
	}
	return elevationPlan(layout, cells);
}

/** Build the map editor preview data for this viewer and draft. */
export function scene(world: World, map: ServerMap, client: IClient, layout: EditorLayout): EditorScene {
	const scenery: EditorScene['scenery'] = [];
	const crops: EditorScene['crops'] = {}, plants: EditorScene['plants'] = {};
	const { dx, dy } = translation(map, layout);
	const append = (e: ServerEntity, x: number, y: number, id?: string) => {
		// Send only appearance. Controller and player options stay on the server.
		const { wall, buildColor, buildDirection, buildSeason } = e.options || {};
		const { height, time } = (e.options || {}) as SpiderEntityOptions;
		const finish = e.type === spider.type ? { height, time } :
			wall || buildColor || buildDirection || buildSeason ? { wall, buildColor, buildDirection, buildSeason } : undefined;
		scenery.push(id ? [e.type, x, y, finish, id] : finish ? [e.type, x, y, finish] : [e.type, x, y]);
	};
	const scripts = MapLogic.editorGraphs(map);
	const graphs: Record<string, MapObject> = {};
	for (const region of map.regions) {
		for (const e of region.entities) {
			if (e.editorId || e.editorSceneryId || e.client || e.type === PONY_TYPE || (e.flags & EntityFlags.Debug)) continue;
			if (e.plant) {
				const { id, x, y } = e.plant;
				(plants[id] ||= []).push({ type: e.type, offset: { x, y }, x: e.x + dx, y: translateY(e.y, dy) });
			} else {
				const x = e.x + dx, y = translateY(e.y, dy);
				const script = scripts.get(e);
				if (script) graphs[script.id] = { ...script, x, y };
				append(e, x, y, script?.id);
			}
		}
	}
	const holly: EditorScene['holly'] = {};
	const sites: EditorScene['sites'] = {};
	for (const [id, { parts, bindings, holly: trim, crop }] of map.editorScenery || []) {
		if (crop) crops[id] = { ...crop, parts: parts.length };
		if (bindings) sites[id] = parts.map(e => e.name!);
		if (trim) holly[id] = trim.active ? trim.parts.map(e => [e.type, e.x + layout.offsetX, translateY(e.y, layout.offsetY)]) : [];
		for (const e of parts) append(e, e.x + layout.offsetX, translateY(e.y, layout.offsetY), id);
	}
	const docks = dockPlan(map, layout);
	const tiles = terrain(map, layout, map.editor?.baseTiles || mapTiles(map, true), docks.tiles);
	return {
		baseWidth: map.editor?.baseWidth || map.width, baseHeight: map.editor?.baseHeight || map.height,
		sites: map.placementStates && sites, holly, crops, plants,
		signs: map.editorSigns && Object.fromEntries(map.editorSigns),
		docks: map.docks && Array.from(map.docks.values(), ({ id, route, attachment }) => ({ id, route, attachment })),
		reserved: fromByteArray(encodeTiles(fixedGround(map, layout, docks))),
		width: layout.width, height: layout.height, tiles: fromByteArray(encodeTiles(tiles)), defaultTile: map.defaultTile,
		type: map.type, season: map.state.environment?.season || world.season, scenery,
		scripts: scripts.size ? graphs : undefined, x: client.pony.x + dx, y: client.pony.y + dy,
	};
}

// Test the editor layer alone. Slot furniture and seasonal scenery can disappear before the next load.
function obstruction(map: ServerMap, candidate: ServerMap, tiles: Uint8Array, dx: number, dy: number,
	docks: ReturnType<typeof dockPlan>, replaced: Set<string>, dockParts: ServerEntity[]) {
	const probe = createBaseEntity(PONY_TYPE, 0, 0, 0);
	const blocked = (x: number, y: number) => {
		probe.x = x + dx;
		probe.y = y + dy;
		if (!inside(probe.x, probe.y, candidate)) return false;
		const region = getRegionGlobal(candidate, probe.x, probe.y);
		if (region.colliderDirty) generateRegionCollider(region, candidate);
		return isStaticCollision(probe, candidate, true) ||
			(tiles[Math.floor(probe.x) + Math.floor(probe.y) * candidate.width] === TileType.None &&
				inside(x, y, map) && getTile(map, Math.floor(x), Math.floor(y)) !== TileType.None);
	};
	const intersects = ({ x, y, w, h }: Rect) => {
		const left = Math.floor(x * tileWidth), top = Math.floor(y * tileHeight);
		const right = Math.max(left + 1, Math.ceil((x + w) * tileWidth));
		const bottom = Math.max(top + 1, Math.ceil((y + h) * tileHeight));
		for (let px = left; px < right; px++) {
			for (let py = top; py < bottom; py++) {
				if (blocked(px / tileWidth, py / tileHeight)) return true;
			}
		}
		return false;
	};
	// A relocated route can meet an unchanged collider. Probe it here, before adding the pier's own railings.
	if (docks.triggers.length) {
		const piers = new Set(dockObjects(map, published(map)).map(o => o.id));
		const retained: ServerEntity[] = [];
		const retain = (e: ServerEntity) => {
			if (!e.colliders || e.editorId || e.client || (e.flags & EntityFlags.Movable) ||
				e.editorSceneryId && (replaced.has(e.editorSceneryId) || piers.has(e.editorSceneryId))) return;
			const copy = { ...e, x: e.x + dx, y: translateY(e.y, dy) };
			retained.push(copy);
			addEntityToRegion(getRegionGlobal(candidate, copy.x, copy.y), copy, candidate);
		};
		for (const region of map.regions) {
			for (const e of region.colliders) if (!e.islandSceneryKey) retain(e);
		}
		// A harvest cannot make a temporary berth that becomes invalid on respawn or restart.
		for (const { placement } of map.controllers) {
			const pending = placement?.pending;
			if (pending) retain(pending);
		}
		map.logicReturns?.forEach(retain);
		for (const { body } of map.logicTemplate?.placements || []) retain(body);
		// Slots can hide colliders until the next visitor loads the original island.
		for (const group of map.islandScenery?.groups.values() || []) group.entities.forEach(retain);
		const onDock = (r: Rect) => intersects({ ...r, x: r.x - dx, y: r.y - dy });
		for (const arrival of docks.arrivals.values()) if (arrival && onDock(arrival)) return 'Keep dock arrivals clear.';
		if (docks.triggers.some(onDock)) return 'Keep the boat trigger clear.';
		for (const e of retained) removeEntityFromRegion(getRegionGlobal(candidate, e.x, e.y), e, candidate);
	}
	for (const e of dockParts) addEntityToRegion(getRegionGlobal(candidate, e.x, e.y), e, candidate);
	if (!docks.arrivals.has('') && intersects(map.spawnArea)) return 'Keep the starting spawn clear.';
	for (const [key, spawn] of map.spawns) {
		if (!docks.arrivals.has(key) && intersects(spawn)) return 'Keep spawn ' + key + ' clear.';
	}
	const blocksTrigger = (e: ServerEntity) => {
		const b = e.triggerBounds;
		return b && intersects({ ...b, x: e.x + b.x, y: e.y + b.y });
	};
	for (const region of map.regions) {
		for (const e of region.entities) {
			if (e.client && blocked(e.x, e.y)) return 'Move the object or ask the player to step aside.';
			if (!e.editorSceneryId && !e.islandSceneryKey && blocksTrigger(e)) return 'Keep exits and triggers clear.';
		}
	}
	for (const group of map.islandScenery?.groups.values() || []) {
		if (group.entities.some(blocksTrigger)) return 'Keep exits and triggers clear.';
	}
	return '';
}

/** Check scripted copies for conflicts with installed objects and variable addresses. */
export function logicConflict(world: World, map: ServerMap, layout: EditorLayout) {
	const scripted = layout.objects.filter(o => o.logic);
	return scripted.length ? mapLogic(world, map).conflict(scripted.map(o => o.logic!.key), scripted) : undefined;
}

/** Validate a candidate revision and prepare it for installation. A string describes a failure. */
export function prepareLayout(world: World, map: ServerMap, layout: EditorLayout, revision: number, previous?: EditorLayout) {
	if (!validLayout(layout, world.mode.operations)) return 'Invalid map bounds, tile or placed object.';
	const previousError = previous && sceneryError(map, previous);
	if (previousError) return previousError;
	const docks = dockPlan(map, layout);
	if (docks.error) return docks.error;
	for (const { arrivals } of previous ? [docks, dockPlan(map, previous)] : [docks]) {
		if (arrivals.has('') && !arrivals.get('')) return 'Keep a return pier open for island arrivals.';
	}
	for (const item of layout.objects) {
		const action = resolveBinding(world.mode, item);
		if (typeof action === 'string') return action;
	}
	const clash = logicConflict(world, map, layout);
	if (clash) return clash;
	const blocked = blockers(map, layout);
	if (blocked.some(b => b.startsWith('Player'))) return 'A player is in the crop area. Ask them to move and retry.';
	if (blocked.length) return 'Cannot crop ' + blocked[0] + '. Adjust the edge.';
	const { dx, dy } = translation(map, layout);
	const { width, height } = layout;
	const baseWidth = map.editor?.baseWidth || map.width, baseHeight = map.editor?.baseHeight || map.height;
	const baseTiles = map.editor?.baseTiles || mapTiles(map, true);
	const tiles = terrain(map, layout, baseTiles, docks.tiles);
	const paint = new Set(docks.tiles.keys());
	for (const [x, y, tile] of layout.tiles) {
		const index = x + y * width;
		tiles[index] = tile;
		docks.tiles.delete(index);
		paint.add(index);
	}
	const next = createServerMap(map.id, map.type, width / REGION_SIZE, height / REGION_SIZE, TileType.Grass, map.usage);
	const copies: ServerEntity[] = [];
	const replaced = new Set<string>();
	const add = (e: ServerEntity) => addEntityToRegion(getRegionGlobal(next, e.x, e.y), e, next);
	if (layout.raised) {
		const plan = checkElevation(world, map, layout);
		if (plan.error) return plan.error;
		for (const n of layout.raised) {
			tiles[n] = TileType.ElevatedDirt;
			docks.tiles.delete(n);
			paint.add(n);
		}
		for (const entity of plan.edges as ServerEntity[]) {
			entity.editorId = 'cliff:' + entity.x + ',' + entity.y + ':' + entity.type;
			entity.serverFlags! |= ServerFlags.DoNotSave;
			copies.push(entity);
			add(entity);
		}
	}
	for (const item of layout.objects) {
		const { collision, range } = item;
		const use = !!item.binding || !!item.logic?.graph.nodes.some(n => n.op === 'event.use');
		const editor = { collision, range, use };
		const entity: ServerEntity = createEntity(getEntityType(item.sprite), 0, item.x, item.y, { editor }, world);
		roundPosition(entity);
		copies.push(entity);
		entity.editorId = item.id;
		entity.serverFlags! |= ServerFlags.DoNotSave;
		if (item.label) setEntityName(entity, item.label);
		if (item.binding) bindObject(world, map, layout, item, entity);
		add(entity);
	}
	const dockParts: ServerEntity[] = [];
	const incoming: Controller[] = [];
	const returning = new Set<ServerEntity>();
	const states = new Map(map.placementStates);
	const before = visibleScenery(map, published(map));
	const after = visibleScenery(map, layout);
	for (const [id, item] of after) {
		const old = before.get(id);
		before.delete(id);
		if (old && old.signText === item.signText && old.disabled === item.disabled && old.holly === item.holly && old.fallow === item.fallow &&
			old.source === item.source && old.label === item.label &&
			old.collision === item.collision && old.range === item.range && old.x + dx === item.x && translateY(old.y, dy) === item.y) continue;
		replaced.add(id);
		const { bindings } = map.editorScenery!.get(item.source)!;
		const parts = sceneryParts(world, map, item);
		if (bindings) {
			const state: PlacementState = states.get(id) || { source: item.source, returns: [] };
			if (state.source !== item.source) return 'Native interaction ID belongs to another group.';
			states.set(id, state);
			for (const [i, bind] of bindings.entries()) {
				incoming.push(bind(parts[i], state, item.range));
				if (state.returns[i] !== undefined) returning.add(parts[i]);
			}
		}
		for (const entity of parts) {
			if (!returning.has(entity)) copies.push(entity);
			if (map.docks?.has(item.source)) dockParts.push(entity);
			else add(entity);
		}
	}
	for (const id of before.keys()) replaced.add(id);
	const issue = obstruction(map, next, tiles, dx, dy, docks, replaced, dockParts);
	if (issue) return issue;
	// Reserve the landing during validation, then leave the object absent until its original deadline.
	for (const entity of returning) removeEntityFromRegion(getRegionGlobal(next, entity.x, entity.y), entity, next);
	for (const region of next.regions) {
		for (let y = 0; y < REGION_SIZE; y++) {
			const start = (region.y * REGION_SIZE + y) * width + region.x * REGION_SIZE;
			region.tiles.set(tiles.subarray(start, start + REGION_SIZE), y * REGION_SIZE);
		}
	}
	if (map.regions[0].tilesSnapshot) snapshotTiles(next);

	const originals = new Map<ServerEntity, ServerEntity>();
	const plants = new Map<ServerEntity, Point>();
	// Temporary terrain is copied one region at a time. Use the complete editor layer in both directions.
	const soil = (x: number, y: number) => tiles[Math.floor(x) + Math.floor(y) * width];
	const retired: ServerEntity[] = [];
	for (const region of map.regions) {
		if (region.tilesTimeouts) {
			const rx = region.x * REGION_SIZE + dx, ry = region.y * REGION_SIZE + dy;
			if (inside(rx, ry, layout)) {
				const dest = getRegionGlobal(next, rx, ry);
				for (let i = 0; i < region.tilesTimeouts.length; i++) {
					// Preserve temporary changes until their deadline unless the underlying tile changed.
					if (!region.tilesTimeouts[i] || dest.tiles[i] !== region.tilesSnapshot?.[i]) continue;
					dest.tiles[i] = region.tiles[i];
					dest.tilesTimeouts![i] = region.tilesTimeouts[i];
				}
			}
		}
		for (const entity of region.entities) {
			const x = entity.x + dx, y = translateY(entity.y, dy);
			if (entity.editorId || (entity.editorSceneryId && replaced.has(entity.editorSceneryId)) || (entity.onCrop && !entity.plant && !inside(x, y, layout))) {
				retired.push(entity);
				continue;
			}
			let point = { x, y };
			if (entity.plant) {
				const site = after.get(entity.plant.id);
				const crop = site && map.editorScenery?.get(site.source)?.crop;
				const pos = crop && plantPosition(site, entity.plant, point, crop.soil, soil);
				if (!pos || !inside(pos.x, pos.y, layout)) {
					retired.push(entity);
					continue;
				}
				point = pos;
				plants.set(entity, pos);
			}
			const projected = { ...entity, ...point };
			originals.set(projected, entity);
			add(projected);
		}
	}
	for (const region of next.regions) generateRegionCollider(region, next);
	for (const index of map.lockedTiles) {
		const x = index % map.width + dx, y = Math.floor(index / map.width) + dy;
		if (inside(x, y, layout)) next.lockedTiles.add(x + y * width);
	}
	const shift = (point: Point) => {
		point.x += dx;
		point.y = translateY(point.y, dy);
	};
	const move = (e: ServerEntity) => {
		shift(e);
		e.waypoints?.forEach(shift);
	};
	// Only the prepared regions change before persistence. Keep live entity and controller identities on commit.
	const replace = (list: ServerEntity[]) => {
		for (let i = 0; i < list.length; i++) list[i] = originals.get(list[i]) || list[i];
	};
	for (const region of next.regions) {
		replace(region.entities);
		replace(region.movables);
		replace(region.colliders);
	}
	const activate = () => {
		const logical = layout.objects.filter(o => o.logic);
		const logic = logical.length || published(map).objects.some(o => o.logic) ? mapLogic(world, map) : undefined;
		logic?.clearAuthored();
		for (const entity of retired) {
			entity.onCrop?.();
			if (world.getEntityById(entity.id) === entity) world.removeEntity(entity, map);
		}
		for (const group of map.islandScenery?.groups.values() || []) {
			for (const entity of group.entities) {
				if (world.getEntityById(entity.id) !== entity) move(entity);
			}
		}
		for (const region of next.regions) {
			for (const e of region.entities) {
				if (e.plant) Object.assign(e, plants.get(e));
				else if (!e.editorId && !(e.editorSceneryId && replaced.has(e.editorSceneryId))) move(e);
				e.region = region;
			}
		}
		map.logicReturns?.forEach(move);
		for (const { body } of map.logicTemplate?.placements || []) shift(body);
		for (let i = map.controllers.length - 1; i >= 0; i--) {
			const controller = map.controllers[i], placement = controller.placement;
			if (placement?.site && replaced.has(placement.site)) {
				controller.dispose?.();
				map.controllers.splice(i, 1);
			} else if (placement) {
				shift(placement);
				shift(placement.footprint);
			} else if (controller instanceof PlantController) controller.setPlots(after);
		}
		if (map.placementStates) {
			// Original sites can always be restored. Keep duplicate state only while its ID can return.
			const recoverable = new Set(previous?.scenery?.map(o => o.id));
			for (const [id, state] of states) if (id !== state.source && !after.has(id) && !recoverable.has(id)) states.delete(id);
			map.placementStates = states;
			map.controllers.push(...incoming);
		}
		shift(map.spawnArea);
		map.spawns.forEach(shift);
		for (const [key, area] of docks.arrivals) {
			if (!key) map.spawnArea = area!;
			else if (area) map.spawns.set(key, area);
			else map.spawns.delete(key);
		}
		if (map.editableArea) {
			map.editableArea.h = Math.min(map.editableArea.h, map.height - map.editableArea.y);
			shift(map.editableArea);
		}
		const { regionsX, regionsY, regions, lockedTiles } = next;
		Object.assign(map, { width, height, regionsX, regionsY, regions, lockedTiles, buildHistory: undefined });
		// Refresh the tick list only after publication. Retained animals keep their own timers.
		if (replaced.size) {
			for (const controller of map.controllers) if (controller instanceof UpdateController) controller.initialize();
		}
		// Only IDs in these two versions can return. A fresh map load starts a new session.
		const claimed = map.editor?.claimed || new Map<string, string>();
		const exchanges = map.editor?.exchanges || new Map<string, number>();
		if (claimed.size || exchanges.size) {
			const ids = new Set(layout.objects.concat(previous?.objects || []).map(o => o.id));
			for (const id of claimed.keys()) if (!ids.has(id)) claimed.delete(id);
			for (const id of exchanges.keys()) if (!ids.has(id)) exchanges.delete(id);
		}
		map.editor = {
			layout, previous, revision, baseTiles, baseWidth, baseHeight, paint, claimed, exchanges,
			dockTiles: map.docks && docks.tiles, decks: map.docks && docks.decks,
		};
		if (logic) {
			logic.start(logical.map(item => {
				const { id, sprite, label, collision, range } = item;
				const { graph, key, area } = item.logic!;
				const entity = copies.find(e => e.editorId === id)!;
				return logic.add({ id, key, area, sprite, label, collision, range, x: entity.x, y: entity.y }, compileGraph(graph, undefined, world.mode.operations), true, entity);
			}));
		}
	};
	return (persist?: () => string | undefined) => {
		// Reserve IDs synchronously before replacing the file or touching the old regions.
		let saved = false;
		try {
			for (const entity of copies) world.registerEntity(entity);
			const error = persist?.();
			if (error) return error;
			saved = true;
			activate();
			return undefined;
		} catch (cause) {
			if (saved) {
				map.editorInterrupted = true;
				throw cause;
			}
			logger.error('Failed to stage map objects', cause);
			return 'Could not prepare the map objects. Check the server log and retry.';
		} finally {
			if (map.regions !== next.regions) {
				for (const entity of copies) {
					if (world.getEntityById(entity.id) === entity) world.removeEntity(entity, next);
				}
			}
		}
	};
}
