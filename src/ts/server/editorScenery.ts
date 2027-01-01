import { randomUUID } from 'node:crypto';
import {
	bench1, benchBack, benchBackH, benchBackH2, benchSeat, benchSeatH, boxLanterns, cat, createEntity, crystalHeld,
	crystalsCartPile, editorEntities, fence1, fence2, fence3, getEntityKeys, holly, lanternOnWall, mineCart, mineCartBack,
	mineCartFront, sign, spider, trees1, trees2, trees3
} from '../common/entities';
import { validUseMessage } from '../common/logic';
import { filterBadWords } from '../common/swears';
import { EntityFlags, InteractAction, ServerFlags } from '../common/interfaces';
import {
	baseSceneryId, copyCount, EditorBounds, EditorLayout, groupParts, MapObject, projectScenery, sceneryAnchorKey,
	sceneryPosition, sceneryRoot, SceneryObject, SignInfo
} from '../common/mapEditor';
import { roundPosition } from '../common/positionUtils';
import { EDITOR_SCENERY_LIMIT, HOUSE_ENTITY_LIMIT } from './constants';
import { dockPlan } from './editorDocks';
import { filterUrls } from './chat';
import { give, signReader } from './controllerUtils';
import { setNativeRange } from '../common/entityUtils';
import { canUseObject, setEntityName } from './entityUtils';
import { ServerEntity, ServerMap } from './serverInterfaces';
import { translateY } from './serverMap';
import type { World } from './world';

export function inside(x: number, y: number, bounds: Pick<EditorBounds, 'width' | 'height'>) {
	return x >= 0 && x < bounds.width && y >= 0 && y < bounds.height;
}

export function validLabel(label: string) {
	return typeof label === 'string' && label.length <= 48 && !/[\x00-\x1f\x7f]/.test(label);
}

function bindFixedUse(world: World, map: ServerMap, entity: ServerEntity, text?: string) {
	const read = text ? signReader(filterBadWords(filterUrls(text.trim()))) : entity.interact!;
	entity.interact = (target, client) => {
		if (target === entity && canUseObject(world, map, client, entity)) read(entity, client);
	};
}

/** Only fixed, stateless sign callbacks can be copied. Author overrides are confined to text signs. */
export function addEditorSign(world: World, map: ServerMap, key: string, entity: ServerEntity, kind: SignInfo['kind']) {
	if (entity.type !== sign.type || !entity.interact || entity.interactAction !== undefined || !entity.name || entity.interactRange !== 5) throw new Error('Invalid editor sign');
	register(world, map, key, entity, [], { name: entity.name, kind });
}

export function addEditorLanternBox(world: World, map: ServerMap, key: string, entity: ServerEntity) {
	if (entity.type !== boxLanterns.type || !entity.interact || entity.interactAction !== InteractAction.GiveLantern || entity.interactRange !== 4)
		throw new Error('Invalid lantern box');
	register(world, map, key, entity, [], { name: entity.name || 'Box of lanterns', kind: 'item', maxRange: 4 });
}

export function addEditorCrystalCart(world: World, map: ServerMap, key: string, x: number, y: number) {
	const load: ServerEntity = crystalsCartPile(x, y);
	load.interact = give(crystalHeld.type);
	// The load is the only clickable part. Draw order comes from the two sprite definitions.
	register(world, map, key, [load, mineCart(x, y)], [], { name: 'Cart of crystals', kind: 'item', maxRange: load.interactRange });
}

/** Map builders give one permanent name to the anchor and all of its attachments. */
export function addEditorScenery(world: World, map: ServerMap, name: string, value: ServerEntity | ServerEntity[], dormant: ServerEntity[] = []) {
	register(world, map, name, value, dormant);
	return map.editorScenery!.get('base:' + name)!;
}

const singleProps = new Set([...editorEntities, mineCart, bench1, fence1, fence2, fence3, ...trees1, ...trees2, ...trees3].map(e => e.type));

function validGroup(parts: ServerEntity[], total: number) {
	if (parts.some(p => (p.serverFlags || 0) & ServerFlags.TreeCrown)) return parts.length >= 2 && total <= 5;
	if (parts.length !== total || !total) return false;
	if (total === 1) return singleProps.has(parts[0].type);
	if (total > HOUSE_ENTITY_LIMIT) return false;
	const keys = getEntityKeys(), root = keys[parts[0].type];
	if (root.startsWith('wooden-fence-pole-')) return parts.every(p => keys[p.type].startsWith('wooden-fence-'));
	if (root.startsWith('stone-wall-')) return parts.every((p, i) =>
		keys[p.type].startsWith('stone-wall-') || p.type === lanternOnWall.type || i === total - 1 && p.type === cat.type);
	if (parts[0].type === fence3.type) return total === 2 && parts[1].type === cat.type;
	if (total !== 2) return false;
	const [first, second] = parts;
	if (first.type === mineCartFront.type) return second.type === mineCartBack.type;
	if (first.type === crystalsCartPile.type) return !!first.interact && second.type === mineCart.type;
	return first.type === benchBack.type && second.type === benchSeat.type ||
		(first.type === benchBackH.type || first.type === benchBackH2.type) && second.type === benchSeatH.type;
}

function register(world: World, map: ServerMap, name: string, value: ServerEntity | ServerEntity[], dormant: ServerEntity[], info?: SignInfo) {
	const id = 'base:' + name;
	const entries = map.editorScenery ||= new Map();
	const parts = Array.isArray(value) ? value : [value];
	const all = dormant.length ? parts.concat(dormant) : parts;
	if (!baseSceneryId.test(id) || new Set(all).size !== all.length || entries.has(id) || entries.size >= EDITOR_SCENERY_LIMIT ||
		!validGroup(parts, all.length) ||
		all.some(e => !inside(e.x, e.y, map) || e.id || e.region || e.client || e.serverUpdate || e.trigger ||
			(!info && (e.interact || e.interactAction !== undefined)) ||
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
	if (info) {
		(map.editorSigns ||= new Map()).set(id, info);
		bindFixedUse(world, map, parts[0]);
	}
}

function original(map: ServerMap, layout: EditorLayout, id: string) {
	const site = map.editorScenery?.get(id);
	const anchor = site?.parts[0];
	return anchor && sceneryRoot(id, getEntityKeys()[anchor.type], anchor.x + layout.offsetX, translateY(anchor.y, layout.offsetY), map.editorSigns?.get(id), !!site?.holly);
}

export function visibleScenery(map: ServerMap, layout: EditorLayout) {
	const originals = new Map<string, SceneryObject>();
	for (const id of map.editorScenery?.keys() || []) originals.set(id, original(map, layout, id)!);
	return projectScenery(originals, layout, map.docks?.values());
}

function validEdit(item: SceneryObject) {
	return !!item && Object.getPrototypeOf(item) === Object.prototype && item.version === 1 &&
		typeof item.source === 'string' && baseSceneryId.test(item.source) &&
		typeof item.id === 'string' && (item.id === item.source || /^[a-f0-9-]{36}$/.test(item.id)) &&
		typeof item.sprite === 'string' && Number.isFinite(item.x) && Number.isFinite(item.y) && validLabel(item.label) &&
		['sprite', 'pass', 'block'].includes(item.collision) && Number.isInteger(item.range) && item.range >= 1 && item.range <= 5 &&
		(item.signKind === undefined || item.signKind === 'text' || item.signKind === 'item') &&
		(item.signText === undefined || item.signKind === 'text' && validUseMessage(item.signText)) &&
		(item.disabled === undefined || item.disabled === true) && (item.holly === undefined || item.holly === true) &&
		(item.fallow === undefined || item.fallow === true) &&
		Object.keys(item).every(k => ['id', 'source', 'version', 'sprite', 'x', 'y', 'collision', 'label', 'range', 'disabled', 'holly', 'fallow', 'signText', 'signKind'].includes(k));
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
	const { parts, dormant, holly } = map.editorScenery!.get(item.source)!;
	const fitsPart = (p: ServerEntity) => {
		const { x, y } = sceneryPosition(item, parts[0], p);
		return inside(x, y, layout);
	};
	return inside(item.x, item.y, layout) && parts.every(fitsPart) && dormant.every(fitsPart) &&
		(!item.holly || !!holly && holly.parts.every(fitsPart));
}

export function sceneryError(map: ServerMap, layout: EditorLayout) {
	if (layout.removedScenery?.some(id => !map.editorScenery?.has(id))) return 'Base scenery is unavailable on this map.';
	let added = 0;
	for (const item of visibleScenery(map, layout).values()) {
		const source = map.editorScenery?.get(item.source);
		if (!source || sceneryAnchorKey(getEntityKeys()[source.parts[0].type]) !== item.sprite) return 'Scenery template unavailable for ' + item.source + '.';
		const dock = map.docks?.get(item.source);
		const { parts, bindings, dormant, holly } = source;
		if (item.holly && !holly) return 'This site has no Christmas holly.';
		if (item.fallow && !source.crop) return 'This site has no crop.';
		const info = map.editorSigns?.get(item.source);
		if (item.signKind !== info?.kind) return 'Sign type changed for ' + item.source + '.';
		if (bindings || info) {
			if (item.collision !== 'sprite' || item.range > (info ? info.maxRange ?? 5 : 4)) return 'Check the native collision and Use range.';
		} else if (item.range !== 4) return 'Check the scenery range.';
		if (item.disabled && !dock?.route || dock && item.collision !== 'sprite') return 'Check the dock route and fixed collision.';
		if (parts.length > 1 && item.collision === 'block') return 'Use Sprite or Walk through for the whole group.';
		if (!fits(map, layout, item)) return 'Keep all of ' + item.source + ' inside the map.';
		if (item.id !== item.source) added += parts.length + dormant.length + Number(!!dock?.attachment) + (item.holly ? holly!.parts.length : 0);
	}
	if (added > HOUSE_ENTITY_LIMIT) return 'Too many duplicated scenery parts.';
	return dockPlan(map, layout).error || undefined;
}

export function sceneryParts(world: World, map: ServerMap, item: SceneryObject): ServerEntity[] {
	const { parts, bindings, holly: trim } = map.editorScenery!.get(item.source)!;
	const dock = map.docks?.get(item.source);
	const barrel = dock?.attachment ? map.editorScenery!.get(dock.attachment) : undefined;
	return groupParts(item, parts, barrel?.parts, trim?.active ? trim.parts : undefined).map(part => {
		const { x, y } = sceneryPosition(item, parts[0], part);
		const decoration = item.holly && part.type === holly.type;
		const entity: ServerEntity = item.collision === 'sprite' || decoration ? { ...part, x, y } :
			createEntity(part.type, 0, x, y, { ...part.options, editor: { collision: item.collision, range: item.range } }, world);
		entity.editorSceneryId = item.id;
		if (decoration) entity.serverFlags! |= ServerFlags.Seasonal;
		if (item.signKind && part === parts[0]) {
			setNativeRange(entity, item.range);
			bindFixedUse(world, map, entity, item.signText);
		}
		if (item.label && (!dock && !bindings && !item.signKind || part === parts[0])) setEntityName(entity, item.label);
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
	if (!visibleScenery(map, next).has(id)) return 'Restore its pier first.';
	return sceneryError(map, next) || next;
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
	const dock = map.docks?.get(item.source);
	if (!changed && copyCount(layout) >= HOUSE_ENTITY_LIMIT) return 'Object limit reached.';
	if (dock && !changed) {
		// Try a bounded ring of neighbouring berths without scanning the entire map.
		const { w, h } = dock.area;
		for (const n of [0, -1, 1, -2, 2, -3, 3]) {
			const offsets = [[n, h + 1], [n, -h - 1], [w + 1, n], [-w - 1, n]];
			// Search a second bend of the narrow river when the nearest sites contain rocks.
			if (dock.bridgeObstacles) offsets.push([n, 2 * h], [n, -2 * h]);
			for (const [dx, dy] of offsets) {
				const copy = { ...item, x: item.x + dx, y: translateY(item.y, dy) };
				const next = { ...layout, scenery: [...layout.scenery || [], copy] };
				if (fits(map, layout, copy) && !dockPlan(map, next).error)
					return sceneryError(map, next) || { next, selected: copy.id };
			}
		}
		return 'No open water nearby. Move the dock to make room for a copy.';
	}
	if (!changed) {
		// Prefer a visible neighbour. An overlapping copy remains selectable by its own ID.
		item.x = [current.x + 2, current.x - 2].find(x => fits(map, layout, { ...item, x })) ?? current.x;
	}
	if (!inside(item.x, item.y, layout)) return 'Choose a position on this map.';
	if (dock) {
		const anchor = map.editorScenery!.get(item.source)!.parts[0];
		item.x = anchor.x + Math.round(item.x - anchor.x);
		item.y = translateY(anchor.y, Math.round(item.y - anchor.y));
	} else roundPosition(item);
	const next = withoutEdit(layout, item.id);
	next.scenery = [...next.scenery || [], item];
	return sceneryError(map, next) || { next, selected: item.id };
}
