import { tileHeight, tileWidth } from './constants';
import * as entities from './entities';
import { Entity, MAX_FLOOR_AREA, Rect } from './interfaces';
import { copyCount, EDITOR_COPY_LIMIT, EDITOR_PAINT_LIMIT, EditorBounds, EditorLayout, ElevationStroke } from './mapEditor';
import { toScreenX, toScreenY, toWorldX, toWorldY } from './positionUtils';
import { ponyCollidersBounds } from './colliders';
import { rect } from './rect';

/** Check sorted raised cells and steps against the map dimensions and terrain. */
export function validElevation({ raised, steps, width, height, tiles }: EditorLayout) {
	const cells = (a: number[]) => Array.isArray(a) && !!a.length && a.length <= EDITOR_PAINT_LIMIT &&
		a.every((n, i) => Number.isInteger(n) && n >= 0 && n < width * height && (!i || n > a[i - 1]));
	if (raised === undefined) return steps === undefined;
	if (!cells(raised) || raised.length + tiles.length > EDITOR_PAINT_LIMIT) return false;
	if (steps === undefined) return true;
	const top = new Set(raised);
	return cells(steps) && steps.every(n => n >= width && top.has(n) && !top.has(n - width));
}

/** The mask owns every edge. No sprite IDs or geometry come from the request. */
export function elevate(layout: EditorLayout, { x, y, w, h, tool, version }: ElevationStroke): EditorLayout | string {
	const { width, height } = layout;
	if (version !== 1 || !['raise', 'lower', 'step'].includes(tool) || ![x, y, w, h].every(Number.isInteger) ||
		x < 0 || y < 0 || w < 1 || h < 1 || w * h > MAX_FLOOR_AREA || x + w > width || y + h > height)
		return 'Choose up to ' + MAX_FLOOR_AREA + ' tiles inside the map.';
	const mask = new Set(layout.raised), gates = new Set(layout.steps);
	let changed = false;
	for (let row = y; row < y + h; row++) {
		for (let col = x; col < x + w; col++) {
			const n = col + row * width;
			if (tool === 'step') {
				if (!row || !mask.has(n) || mask.has(n - width)) return 'Choose a raised north edge with room above it.';
				if (!gates.delete(n)) gates.add(n);
				changed = true;
			} else if (tool === 'lower') {
				if (mask.delete(n)) changed = true;
				gates.delete(n);
			} else if (!mask.has(n)) {
				mask.add(n);
				gates.delete(n + width);
				changed = true;
			}
		}
	}
	if (!changed) return tool === 'raise' ? 'Already raised.' : 'No raised cells here.';
	if (mask.size + layout.tiles.length > EDITOR_PAINT_LIMIT) return 'Painted tile limit reached.';
	const result = { ...layout };
	if (mask.size) result.raised = [...mask].sort((a, b) => a - b);
	else delete result.raised;
	if (gates.size) result.steps = [...gates].sort((a, b) => a - b);
	else delete result.steps;
	return result;
}

/** Call mark for each covered tile index clipped to the map. A zero-size axis still covers its origin cell. */
export function cover(bounds: Pick<EditorBounds, 'width' | 'height'>, { x, y, w, h }: Rect, mark: (index: number) => void) {
	const right = Math.min(bounds.width, w ? Math.ceil(x + w) : Math.floor(x) + 1);
	const bottom = Math.min(bounds.height, h ? Math.ceil(y + h) : Math.floor(y) + 1);
	for (let row = Math.max(0, Math.floor(y)); row < bottom; row++) {
		for (let col = Math.max(0, Math.floor(x)); col < right; col++) mark(col + row * bounds.width);
	}
}

/** Mark the entity origin and collision area in the tile grid. */
export function footprint(bounds: Pick<EditorBounds, 'width' | 'height'>, e: Entity, mark: (index: number) => void, x = e.x, y = e.y) {
	cover(bounds, { x, y, w: 0, h: 0 }, mark);
	for (const c of e.colliders || []) {
		cover(bounds, {
			x: (toScreenX(x) + c.x) / tileWidth, y: (toScreenY(y) + c.y) / tileHeight,
			w: c.w / tileWidth, h: c.h / tileHeight,
		}, mark);
	}
}

/** Return the tile rectangle to keep clear for a placement and a pony. */
export function placementFootprint(entity: Entity) {
	const bounds = entity.collidersBounds || rect(0, 0, 0, 0);
	const pony = ponyCollidersBounds;
	// generateRegionCollider includes left/top pixels but findEntitiesInBounds uses strict edges.
	return rect(entity.x + toWorldX(bounds.x + pony.x - 1), entity.y + toWorldY(bounds.y + pony.y - 1),
		toWorldX(bounds.w + pony.w + 1), toWorldY(bounds.h + pony.h + 1));
}

// Old terraces can pass underneath decorative saplings, crowns, webs and spiders.
const saplings = new Set([entities.pine1, ...entities.trees1, ...entities.trees2].map(e => e.type));
/** Mark occupied cells for a scenery group, including extra clearance for native placements. */
export function sceneryFootprint(bounds: EditorBounds, parts: readonly Entity[], mark: (index: number) => void, native = false) {
	for (const part of parts) {
		if (native) cover(bounds, placementFootprint(part), mark);
		if (native || part.colliders || part.triggerBounds || part === parts[0] && !saplings.has(part.type)) footprint(bounds, part, mark);
	}
}

/** Generation 1. Tile centres on X, whole tile anchors on Y, like the Town mine. */
export function elevationPlan(layout: EditorLayout, reserved?: ArrayLike<number>) {
	const { width, height } = layout;
	const high = new Set(layout.raised), steps = new Set(layout.steps);
	const copies = copyCount(layout);
	const occupied = new Set(high), edges: Entity[] = [];
	const at = (x: number, y: number) => x >= 0 && x < width && high.has(x + y * width);
	const south = (x: number, y: number) => at(x, y) && !at(x, y + 1);
	let error = '';
	const add = (e: Entity) => {
		edges.push(e);
		footprint(layout, e, n => occupied.add(n));
	};
	for (const n of high) {
		const x = n % width, y = Math.floor(n / width), cx = x + .5;
		const north = !at(x, y - 1) && !steps.has(n);
		const west = !at(x - 1, y), east = !at(x + 1, y);
		let depth = 0;
		while (depth < 3 && y + depth + 1 < height && !at(x, y + depth + 1)) depth++;
		const left = south(x - 1, y), right = south(x + 1, y);
		const turn = depth === 3 && at(x, y - 1) && ((west && right) || (east && left));
		// The diagonal reaches into the adjacent cell. A straight corner keeps the step wide enough for a pony.
		const byStep = x > 0 && steps.has(n - 1) || x + 1 < width && steps.has(n + 1);
		if (north && !byStep && west !== east) add((west ? entities.cliffTopNW : entities.cliffTopNE)(cx, y));
		else {
			if (north) add(entities.cliffTopN(cx, y));
			if (!turn && west) add(entities.cliffTopW(cx, y));
			if (!turn && east) add(entities.cliffTopE(cx, y));
		}
		if (turn) add((west ? entities.cliffSW : entities.cliffSE)(cx, y));
		else if (depth === 3) {
			const face = !left && !right ? entities.cliffSb : !left ? entities.cliffS1 : !right ? entities.cliffS3 : entities.cliffS2;
			add(face(cx, y + 1));
		} else if (depth) {
			// A hole or the map border truncates the wall before it could cover another high cell.
			add(entities.cliffTopSb(cx, y + 1));
			if (depth === 2) add(entities.cliffBotSb(cx, y + 2));
		}
		if (edges.length + copies > EDITOR_COPY_LIMIT) {
			error = 'Cliff pieces and placed copies share the ' + EDITOR_COPY_LIMIT + ' object limit.';
			break;
		}
	}
	for (const n of steps) {
		const x = n % width, y = Math.floor(n / width);
		// Side colliders consume both margins of an isolated column.
		if (!at(x - 1, y) && !at(x + 1, y)) error ||= 'A step needs a top at least two tiles wide.';
		if (occupied.has(n - width)) error ||= 'Leave room north of each step.';
		occupied.add(n - width);
	}
	if (reserved) {
		for (const n of occupied) {
			if (reserved[n]) {
				error ||= 'Keep elevated ground and its cliffs clear of objects, protected tiles, spawns and exits.';
				break;
			}
		}
	}
	return { edges, occupied, error };
}
