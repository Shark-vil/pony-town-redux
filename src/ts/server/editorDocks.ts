import { boatBob, getEntityKeys, triggerBoat } from '../common/entities';
import { Rect, TileType } from '../common/interfaces';
import { baseSceneryId, EditorLayout, sceneryRoot, SceneryObject } from '../common/mapEditor';
import { rectsIntersect } from '../common/rect';
import { getTile } from '../common/worldMap';
import { EDITOR_SCENERY_LIMIT } from './constants';
import { ServerDock, ServerEntity, ServerMap } from './serverInterfaces';
import { mapTiles, translateY } from './serverMap';

/** Register only builder-owned boat groups. A client cannot supply callbacks, decks or destinations. */
export function dockBuilder(add: (part: ServerEntity) => ServerEntity) {
	const members: ServerEntity[] = [];
	function place(part: ServerEntity) {
		members.push(add(part));
		return part;
	}
	function register(map: ServerMap, name: string, area: Rect, decks: Rect[], travel?: { route: string; spawn: string; barrel: string }) {
		const id = 'base:' + name;
		const entries = map.editorScenery ||= new Map();
		const boat = members.find(e => e.type === boatBob.type);
		const trigger = members.find(e => e.type === triggerBoat.type);
		const sign = members.find(e => e.interact);
		const attachment = travel && 'base:' + travel.barrel;
		if (!baseSceneryId.test(id) || entries.has(id) || entries.size >= EDITOR_SCENERY_LIMIT || !boat ||
			(travel ? !trigger?.trigger || !sign || !entries.has(attachment!) : trigger || sign) ||
			members.some(e => e.client || e.serverUpdate || e.editorSceneryId || e.trigger && e !== trigger || e.interact && e !== sign))
			throw new Error('Invalid dock: ' + id);
		const parts = [boat, ...members.filter(e => e !== boat && e !== trigger && e !== sign)];
		if (travel) parts.push(trigger!, sign!);
		for (const part of parts) part.editorSceneryId = id;
		entries.set(id, { parts: parts.map(e => ({ ...e, id: 0, region: undefined })), dormant: [] });
		const tiles: EditorLayout['tiles'] = [];
		for (let y = area.y; y < area.y + area.h; y++) {
			for (let x = area.x; x < area.x + area.w; x++) {
				const tile = getTile(map, x, y);
				if (tile === TileType.WalkableWater || tile === TileType.Boat) tiles.push([x, y, tile]);
			}
		}
		const arrival = travel && { key: travel.spawn, area: { ...(travel.spawn ? map.spawns.get(travel.spawn)! : map.spawnArea) } };
		const dock: ServerDock = { id, area, decks, tiles, route: travel?.route, attachment, arrival };
		map.dockGround ||= mapTiles(map);
		(map.docks ||= new Map()).set(id, dock);
	}
	return { place, register };
}

export function dockObjects(map: ServerMap, layout: EditorLayout) {
	const result: SceneryObject[] = [];
	for (const id of map.docks?.keys() || []) {
		if (layout.removedScenery?.includes(id)) continue;
		const anchor = map.editorScenery!.get(id)!.parts[0];
		result.push(layout.scenery?.find(o => o.id === id) ||
			sceneryRoot(id, getEntityKeys()[anchor.type], anchor.x + layout.offsetX, translateY(anchor.y, layout.offsetY)));
	}
	// Prefer a surviving original for arrivals. Otherwise use a stable copy even after another edit.
	return result.concat((layout.scenery || []).filter(o => o.id !== o.source && map.docks?.has(o.source))
		.sort((a, b) => a.id < b.id ? -1 : 1));
}

function shifted(r: Rect, dx: number, dy: number) {
	return { ...r, x: r.x + dx, y: r.y + dy };
}

export function dockSurface(tile: TileType, base: TileType) {
	return tile === TileType.WalkableWater && frozen(base) ? TileType.WalkableIce : tile;
}

function frozen(tile: TileType) {
	return tile === TileType.Ice || tile === TileType.SnowOnIce;
}

export function dockPlan(map: ServerMap, layout: EditorLayout) {
	const { width, height, offsetX, offsetY } = layout;
	const tiles = new Map<number, TileType>();
	const decks: Rect[] = [], areas: Rect[] = [], triggers: Rect[] = [];
	const arrivals = new Map<string, Rect | undefined>();
	const surface = new Set<number>();
	const plan = { tiles, surface, decks, triggers, arrivals, error: '' };
	if (!map.docks) return plan;
	const site = new Set<number>();
	const originalDecks = new Set<Rect>();
	for (const { tiles: cells, decks: wood, arrival } of map.docks.values()) {
		for (const r of wood) originalDecks.add(r);
		if (arrival) arrivals.set(arrival.key, undefined);
		for (const [x, y] of cells) {
			if (x + offsetX < 0 || y + offsetY < 0 || x + offsetX >= width || y + offsetY >= height) continue;
			const n = x + offsetX + (y + offsetY) * width;
			site.add(n);
			tiles.set(n, TileType.Water);
		}
	}
	for (const deck of map.woodenDecks || []) {
		if (!originalDecks.has(deck)) decks.push(shifted(deck, offsetX, offsetY));
	}
	const painted = new Set(layout.tiles.map(([x, y]) => x + y * width).concat(layout.raised || []));
	const previous = map.editor?.layout;
	const privateArea = map.editableArea && shifted(map.editableArea, offsetX - (previous?.offsetX || 0), offsetY - (previous?.offsetY || 0));
	const baseWidth = map.editor?.baseWidth || map.width;
	const baseHeight = map.editor?.baseHeight || map.height;
	for (const item of dockObjects(map, layout)) {
		const { area, tiles: cells, decks: wood, arrival } = map.docks.get(item.source)!;
		const parts = map.editorScenery!.get(item.source)!.parts;
		const dx = Math.round(item.x - parts[0].x), dy = Math.round(item.y - parts[0].y);
		const bounds = shifted(area, dx, dy);
		if (parts[0].x + dx !== item.x || translateY(parts[0].y, dy) !== item.y ||
			bounds.x < 0 || bounds.y < 0 || bounds.x + bounds.w > width || bounds.y + bounds.h > height)
			return { ...plan, error: 'Keep the whole dock on the tile grid inside the map.' };
		if (areas.some(r => rectsIntersect(r, bounds)) || privateArea && rectsIntersect(privateArea, bounds))
			return { ...plan, error: 'Keep docks clear of each other and the private building area.' };
		areas.push(bounds);
		for (const [x, y, tile] of cells) {
			const tx = x + dx - offsetX, ty = y + dy - offsetY;
			const n = x + dx + (y + dy) * width;
			surface.add(n);
			// A resize alone must preserve the slot's own floor and editing rights.
			if (item.id === item.source && dx === offsetX && dy === offsetY) {
				tiles.delete(n);
				continue;
			}
			const base = map.dockGround![tx + ty * baseWidth];
			if (tx < 0 || ty < 0 || tx >= baseWidth || ty >= baseHeight ||
				!site.has(n) && base !== TileType.Water && !frozen(base))
				return { ...plan, error: 'Place the deck and boat over open water.' };
			if (painted.has(n))
				return { ...plan, error: 'Keep moved docks clear of painted tiles.' };
			tiles.set(n, tile);
		}
		for (const r of wood) decks.push(shifted(r, dx, dy));
		if (arrival && !item.disabled) {
			if (!arrivals.get(arrival.key)) arrivals.set(arrival.key, shifted(arrival.area, dx, dy));
			const trigger = parts[parts.length - 2];
			triggers.push(shifted(trigger.triggerBounds!, trigger.x + dx, trigger.y + dy));
		}
	}
	return plan;
}
