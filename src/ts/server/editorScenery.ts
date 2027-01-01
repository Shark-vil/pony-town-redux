import { randomUUID } from 'node:crypto';
import { createEntity, editorEntities, getEntityKeys, spider } from '../common/entities';
import { EntityFlags, ServerFlags } from '../common/interfaces';
import { baseSceneryId, copyCount, EditorBounds, EditorLayout, MapObject, sceneryPosition, sceneryRoot, SceneryObject } from '../common/mapEditor';
import { roundPosition } from '../common/positionUtils';
import { EDITOR_SCENERY_LIMIT, HOUSE_ENTITY_LIMIT } from './constants';
import { setEntityName } from './entityUtils';
import { ServerEntity, ServerMap } from './serverInterfaces';
import { translateY } from './serverMap';
import type { World } from './world';

export function inside(x: number, y: number, bounds: Pick<EditorBounds, 'width' | 'height'>) {
	return x >= 0 && x < bounds.width && y >= 0 && y < bounds.height;
}

export function validLabel(label: string) {
	return typeof label === 'string' && label.length <= 48 && !/[\x00-\x1f\x7f]/.test(label);
}

/** Map builders give one permanent name to the anchor and all of its attachments. */
export function addEditorScenery(world: World, map: ServerMap, name: string, value: ServerEntity | ServerEntity[], dormant: ServerEntity[] = []) {
	const id = 'base:' + name;
	const entries = map.editorScenery ||= new Map();
	const parts = Array.isArray(value) ? value : [value];
	const all = dormant.length ? parts.concat(dormant) : parts;
	const tree = parts.some(p => (p.serverFlags || 0) & ServerFlags.TreeCrown);
	if (!baseSceneryId.test(id) || new Set(all).size !== all.length || entries.has(id) || entries.size >= EDITOR_SCENERY_LIMIT ||
		!(tree ? parts.length >= 2 && all.length <= 5 : all.length === 1 && editorEntities.some(item => item.type === parts[0].type)) ||
		all.some(e => !inside(e.x, e.y, map) || e.id || e.region || e.client || e.serverUpdate || e.interact || e.interactAction !== undefined || e.trigger ||
			e.triggerBounds || e.onCrop || e.options?.editor || e.islandSceneryKey || e.waypoints || e.boop ||
			(e.flags & (EntityFlags.Movable | EntityFlags.Debug)) || (e.flags & EntityFlags.Critter) && e.type !== spider.type)) {
		throw new Error('Invalid removable scenery: ' + id);
	}
	for (const entity of parts) {
		entity.editorSceneryId = id;
		world.addEntity(entity, map);
	}
	// The originals can move or disappear on publication. Their template never follows the live region.
	dormant.forEach(roundPosition);
	entries.set(id, { parts: parts.map(e => ({ ...e, id: 0, region: undefined })), dormant });
}

function original(map: ServerMap, layout: EditorLayout, id: string) {
	const anchor = map.editorScenery?.get(id)?.parts[0];
	return anchor && sceneryRoot(id, getEntityKeys()[anchor.type], anchor.x + layout.offsetX, translateY(anchor.y, layout.offsetY));
}

export function visibleScenery(map: ServerMap, layout: EditorLayout) {
	const visible = new Map<string, SceneryObject>();
	const hidden = new Set(layout.removedScenery);
	for (const id of map.editorScenery?.keys() || []) {
		if (!hidden.has(id)) visible.set(id, original(map, layout, id)!);
	}
	for (const item of layout.scenery || []) visible.set(item.id, item);
	return visible;
}

function validEdit(item: SceneryObject) {
	return !!item && Object.getPrototypeOf(item) === Object.prototype && item.version === 1 &&
		typeof item.source === 'string' && baseSceneryId.test(item.source) &&
		typeof item.id === 'string' && (item.id === item.source || /^[a-f0-9-]{36}$/.test(item.id)) &&
		typeof item.sprite === 'string' && Number.isFinite(item.x) && Number.isFinite(item.y) && validLabel(item.label) &&
		['sprite', 'pass', 'block'].includes(item.collision) && item.range === 4 &&
		Object.keys(item).every(k => ['id', 'source', 'version', 'sprite', 'x', 'y', 'collision', 'label', 'range'].includes(k));
}

export function validScenery(layout: EditorLayout) {
	const { removedScenery, scenery } = layout;
	if (removedScenery !== undefined && (!Array.isArray(removedScenery) || removedScenery.length > EDITOR_SCENERY_LIMIT ||
		new Set(removedScenery).size !== removedScenery.length || removedScenery.some(id => typeof id !== 'string' || !baseSceneryId.test(id))))
		return false;
	if (scenery === undefined) return true;
	if (!Array.isArray(scenery) || !scenery.length || scenery.length > EDITOR_SCENERY_LIMIT + HOUSE_ENTITY_LIMIT || !scenery.every(validEdit)) return false;
	const ids = new Set([...(removedScenery || []), ...layout.objects.map(o => o.id)]);
	for (const item of scenery) {
		if (ids.has(item.id)) return false;
		ids.add(item.id);
	}
	return copyCount(layout) <= HOUSE_ENTITY_LIMIT;
}

function fits(map: ServerMap, layout: EditorLayout, item: SceneryObject) {
	const { parts, dormant } = map.editorScenery!.get(item.source)!;
	const all = dormant.length ? parts.concat(dormant) : parts;
	return inside(item.x, item.y, layout) && all.every(p => {
		const { x, y } = sceneryPosition(item, parts[0], p);
		return inside(x, y, layout);
	});
}

export function sceneryError(map: ServerMap, layout: EditorLayout) {
	if (layout.removedScenery?.some(id => !map.editorScenery?.has(id))) return 'Base scenery is unavailable on this map.';
	let added = 0;
	for (const item of visibleScenery(map, layout).values()) {
		const source = map.editorScenery?.get(item.source);
		const parts = source?.parts;
		if (!parts || getEntityKeys()[parts[0].type] !== item.sprite) return 'Scenery template unavailable for ' + item.source + '.';
		if (parts.length > 1 && item.collision === 'block') return 'Use Sprite or Walk through for the whole group.';
		if (!fits(map, layout, item)) return 'Keep all of ' + item.source + ' inside the map.';
		if (item.id !== item.source) added += parts.length + source!.dormant.length;
	}
	if (added > HOUSE_ENTITY_LIMIT) return 'Too many duplicated scenery parts.';
	return undefined;
}

export function sceneryParts(world: World, map: ServerMap, item: SceneryObject): ServerEntity[] {
	const { parts } = map.editorScenery!.get(item.source)!;
	return parts.map(part => {
		const { x, y } = sceneryPosition(item, parts[0], part);
		const entity: ServerEntity = item.collision === 'sprite' ? { ...part, x, y } :
			createEntity(part.type, 0, x, y, { ...part.options, editor: { collision: item.collision, range: item.range } }, world);
		entity.editorSceneryId = item.id;
		if (item.label) setEntityName(entity, item.label);
		return entity;
	});
}

function withoutEdit(layout: EditorLayout, id: string) {
	const next = { ...layout, scenery: layout.scenery?.filter(item => item.id !== id) };
	if (!next.scenery?.length) delete next.scenery;
	return next;
}

export function restoreScenery(map: ServerMap, layout: EditorLayout, id: string): EditorLayout | string {
	const item = original(map, layout, id);
	if (!item || !(layout.removedScenery?.includes(id) || layout.scenery?.some(o => o.id === id)))
		return 'Choose changed or removed scenery on this map.';
	if (!fits(map, layout, item)) return 'Expand the map to include the original site.';
	const next = withoutEdit(layout, id);
	next.removedScenery = layout.removedScenery?.filter(key => key !== id);
	if (!next.removedScenery?.length) delete next.removedScenery;
	return next;
}

export function removeScenery(layout: EditorLayout, id: string) {
	const next = withoutEdit(layout, id);
	if (baseSceneryId.test(id)) next.removedScenery = [...layout.removedScenery || [], id];
	return next;
}

export function changeScenery(map: ServerMap, layout: EditorLayout, current: SceneryObject, changed?: MapObject) {
	const item = changed ? { ...changed } as SceneryObject : { ...current, id: randomUUID() };
	if (changed && (!validEdit(item) || item.source !== current.source || item.sprite !== current.sprite))
		return 'Check the scenery template, position, label and collision.';
	if (!changed) {
		if (copyCount(layout) >= HOUSE_ENTITY_LIMIT) return 'Object limit reached.';
		// Prefer a visible neighbour. An overlapping copy remains selectable by its own ID.
		item.x = [current.x + 2, current.x - 2].find(x => fits(map, layout, { ...item, x })) ?? current.x;
	}
	if (!inside(item.x, item.y, layout)) return 'Choose a position on this map.';
	roundPosition(item);
	const next = withoutEdit(layout, item.id);
	next.scenery = [...next.scenery || [], item];
	return sceneryError(map, next) || { next, selected: item.id };
}
