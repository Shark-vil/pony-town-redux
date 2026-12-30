import {
	collider, mixColliderRounded, ponyCollidersBounds, skewColliderNE, skewColliderNW, taperColliderNE, taperColliderNW, taperColliderSE,
	taperColliderSW, triangleColliderNE, triangleColliderNW,
} from '../common/colliders';
import { REGION_HEIGHT, REGION_WIDTH } from '../common/constants';
import { defaultWorldState, Entity, Rect } from '../common/interfaces';

export const MAX_SPRITE_PROJECT_BYTES = 64 * 1024;

const angled = {
	taperColliderSE, taperColliderSW, taperColliderNW, taperColliderNE, skewColliderNW, skewColliderNE,
	triangleColliderNW, triangleColliderNE,
};

function isAngled(type: unknown): type is keyof typeof angled {
	return typeof type === 'string' && Object.hasOwn(angled, type);
}

export interface SpriteProjectBox {
	id: string;
	type: 'colliderRect' | 'colliderRound' | 'interact' | 'zone' | 'cover' | 'walkable' | 'bounds' | keyof typeof angled;
	x: number;
	y: number;
	w: number;
	h: number;
	tall?: boolean;
	exact?: boolean;
	stepsCount?: number;
	interactRange?: number;
	visible?: boolean;
	locked?: boolean;
}

export interface SpriteLayer {
	/** A null layer represents an area without artwork. */
	spriteKey: string | null;
	ox: number;
	oy: number;
	palette: number;
	fps: number;
	spring?: number;
	autumn?: number;
	winter?: number;
	first?: number;
	last?: number;
	active?: { first: number; last: number };
	hidden?: boolean;
}

export interface SpriteProject extends SpriteLayer {
	version: 1;
	provenance: 'redux' | 'sprite-editor-v3';
	pack?: string;
	layers?: SpriteLayer[];
	order?: number;
	grip?: { x: number; y: number; batX: number; batY: number };
	light?: { x: number; y: number; radius: number; color: string; glow: boolean };
	autoLight?: boolean;
	bobbing?: { fps: number; values: number[] };
	boxes: SpriteProjectBox[];
	name: string;
}

export type SpriteProjectAtlas = (key: string) => {
	paletteCount: number;
	frames?: number;
	source?: 'static' | 'animated' | 'shadow';
} | undefined;

function invalid(field: string, reason: string): never {
	throw new Error(field + ': ' + reason);
}

function record(value: unknown, field: string, keys: string): Record<string, unknown> {
	if (!value || typeof value !== 'object' || Object.getPrototypeOf(value) !== Object.prototype) {
		invalid(field, 'expected an object');
	}
	const allowed = keys ? keys.split(' ') : [];
	for (const key of Object.keys(value)) {
		if (!allowed.includes(key)) invalid(field, 'contains an unsupported field');
	}
	return value as Record<string, unknown>;
}

function number(value: unknown, field: string, min: number, max: number, integer = true): number {
	if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max ||
		(integer && !Number.isInteger(value))) {
		invalid(field, 'expected ' + (integer ? 'an integer' : 'a number') + ' between ' + min + ' and ' + max);
	}
	return value;
}

function token(value: unknown, field: string, allowed: RegExp): string {
	if (typeof value !== 'string' || !value.length || value.length > 80 || !allowed.test(value)) {
		invalid(field, 'expected a stable identifier');
	}
	return value;
}

const spriteIdentifier = /^[A-Za-z_$][A-Za-z0-9_$]*(?![\s\S])/;
const entityKey = /^[A-Za-z][A-Za-z0-9_:-]*(?![\s\S])/;
const boxIdentifier = /^[A-Za-z0-9_-]+(?![\s\S])/;

function toggle(value: unknown, field: string, fallback: boolean): boolean {
	if (value === undefined) return fallback;
	if (typeof value !== 'boolean') invalid(field, 'expected a boolean');
	return value;
}

export function rounded(box: SpriteProjectBox) {
	// Inspect the same segments the catalog mixin will use.
	const base = { flags: 0 } as Entity;
	mixColliderRounded(box.x, box.y, box.w, box.h, box.stepsCount ?? 2, box.tall)(base, {}, defaultWorldState);
	return base.colliders!;
}

function readBoxes(value: unknown, legacy: boolean): SpriteProjectBox[] {
	if (!Array.isArray(value) || value.length > 64) invalid('boxes', 'expected up to 64 regions');
	const ids = new Set<string>();
	let remaining = 256;
	return Array.from(value, (value, index) => {
		const field = 'boxes[' + index + ']';
		const box = record(value, field,
			'id type x y w h tall exact stepsCount interactRange visible locked' + (legacy ? ' itemType' : ''));
		const id = token(box.id, field + '.id', boxIdentifier);
		if (ids.has(id)) invalid(field + '.id', 'duplicate region');
		ids.add(id);
		const type = box.type;
		if (type !== 'colliderRect' && type !== 'colliderRound' && !isAngled(type) && type !== 'interact' &&
			type !== 'bounds' && type !== 'cover' && type !== 'walkable' && type !== 'zone') {
			invalid(field + '.type', 'unsupported region geometry');
		}
		const region: SpriteProjectBox = {
			id, type,
			x: number(box.x, field + '.x', -8192, 8192),
			y: number(box.y, field + '.y', -8192, 8192),
			w: number(box.w, field + '.w', 1, 2048),
			h: number(box.h, field + '.h', 1, 2048),
			visible: toggle(box.visible, field + '.visible', true),
			locked: toggle(box.locked, field + '.locked', false),
		};
		const tall = toggle(box.tall, field + '.tall', true);
		const exact = toggle(box.exact, field + '.exact', false);
		const steps = box.stepsCount === undefined ? 2 : number(box.stepsCount, field + '.stepsCount', 0, 7);
		const range = box.interactRange === undefined ? 3 : number(box.interactRange, field + '.interactRange', 0, 64, false);
		if (box.itemType !== undefined && box.itemType !== '') invalid(field + '.itemType', 'item triggers are unsupported');
		if (['interact', 'cover', 'walkable', 'bounds'].includes(type) && box.tall !== undefined && (!legacy || !tall)) {
			invalid(field + '.tall', 'only supported for colliders');
		}
		if (type !== 'colliderRound' && box.stepsCount !== undefined && (!legacy || steps !== 2)) {
			invalid(field + '.stepsCount', 'only supported for rounded colliders');
		}
		if (type !== 'interact' && box.interactRange !== undefined && (!legacy || range !== 3)) {
			invalid(field + '.interactRange', 'only supported for interaction regions');
		}
		if (type !== 'colliderRect' && box.exact !== undefined && (!legacy || exact)) {
			invalid(field + '.exact', 'only supported for rectangular colliders');
		}
		if (type === 'colliderRect' || type === 'colliderRound' || isAngled(type) || type === 'zone') region.tall = tall;
		if (type === 'interact') region.interactRange = range;
		if (type === 'colliderRect') region.exact = exact;
		if (type === 'colliderRound') region.stepsCount = steps;
		// Sloping shapes generate one row per pixel. Check the budget before expanding the rows.
		if (isAngled(type) && region.h > remaining) invalid(field, 'maximum 256 collision segments per project');
		const segments = projectColliders([region]);
		remaining -= segments.length;
		if (remaining < 0) invalid(field, 'maximum 256 collision segments per project');
		if (segments.some(s => s.w <= 0 || s.h <= 0)) {
			if (type === 'colliderRound') invalid(field + '.stepsCount', 'rounding exceeds the region dimensions');
			invalid(field + '.w', 'make the slope wider or shorter');
		}
		// generateRegionCollider visits only the anchor region and its eight neighbors.
		for (const c of segments) {
			const p = ponyCollidersBounds;
			const left = c.x + (c.exact ? 0 : p.x);
			const top = c.y + (c.exact ? 0 : p.y);
			if (left < -REGION_WIDTH || top < -REGION_HEIGHT ||
				left + c.w - 1 + (c.exact ? 0 : p.w) > REGION_WIDTH ||
				top + c.h - 1 + (c.exact ? 0 : p.h) > REGION_HEIGHT)
				invalid(field, 'keep the collision mask within one neighboring region of the origin');
		}
		return region;
	});
}

function readLegacySprite(value: unknown): string {
	const sprite = record(value, 'sprite', 'name index sheet kind paletteIds animation shadowIndex colors extraIndex spriteIndexes');
	const key = token(sprite.name, 'sprite.name', spriteIdentifier);
	if (typeof sprite.kind !== 'string' || ![
		'static', 'palette', 'shadowPalette', 'shadowOnly', 'animation', 'animationShadow', 'colorExtraPal', 'spritesPalette',
	].includes(sprite.kind)) invalid('sprite.kind', 'unsupported sprite descriptor');
	number(sprite.index, 'sprite.index', 0, 1000000);
	number(sprite.sheet, 'sprite.sheet', 0, 1);
	for (const name of ['shadowIndex', 'colors', 'extraIndex']) {
		if (sprite[name] !== undefined) number(sprite[name], 'sprite.' + name, 0, 1000000);
	}
	// Only the key selects graphics. Reference metadata is accepted as bounded data.
	for (const name of ['paletteIds', 'animation', 'spriteIndexes']) {
		const list = sprite[name];
		if (list === undefined) continue;
		if (!Array.isArray(list) || list.length > 256) invalid('sprite.' + name, 'expected up to 256 indices');
		for (const index of list) number(index, 'sprite.' + name, 0, 1000000);
	}
	return key;
}

const layerFields = 'spriteKey ox oy palette fps spring autumn winter first last active hidden';

function readLayer(project: Record<string, unknown>, atlas: SpriteProjectAtlas, key: unknown): SpriteLayer {
	const spriteKey = key === null ? null : token(key, 'spriteKey', spriteIdentifier);
	const asset = spriteKey === null ? { paletteCount: 1, frames: undefined } : atlas(spriteKey);
	if (!asset || !Number.isSafeInteger(asset.paletteCount) || asset.paletteCount < 1)
		invalid('spriteKey', 'sprite is unavailable in the selected atlas');
	const layer: SpriteLayer = {
		spriteKey,
		ox: number(project.ox, 'ox', -8192, 8192),
		oy: number(project.oy, 'oy', -8192, 8192),
		fps: number(project.fps, 'fps', 1, 60, false),
		palette: number(project.palette, 'palette', 0, asset.paletteCount - 1),
	};
	for (const season of ['spring', 'autumn', 'winter'] as const) {
		if (project[season] !== undefined) layer[season] = number(project[season], season, 0, asset.paletteCount - 1);
	}
	if (project.first !== undefined || project.last !== undefined) {
		if (!asset.frames) invalid('frames', 'choose an animated sprite');
		layer.first = number(project.first, 'first', 0, asset.frames - 1);
		layer.last = number(project.last, 'last', layer.first, asset.frames - 1);
	}
	if (project.active !== undefined) {
		if (!asset.frames) invalid('active', 'choose an animated sprite');
		const active = record(project.active, 'active', 'first last');
		const first = number(active.first, 'active.first', 0, asset.frames - 1);
		layer.active = { first, last: number(active.last, 'active.last', first, asset.frames - 1) };
	}
	if (toggle(project.hidden, 'hidden', false)) layer.hidden = true;
	return layer;
}

export function layersOf(project: SpriteProject): SpriteLayer[] {
	return [project, ...(project.layers || [])];
}

export function paintedLayers(project: SpriteProject) {
	return layersOf(project).filter((layer): layer is SpriteLayer & { spriteKey: string } =>
		layer.spriteKey !== null && !layer.hidden);
}

// Version 3 can include the reference preview's UI state. Check the data, then keep the author's local display settings.
function checkPreview(value: unknown) {
	const flags = 'playing light glow shadow halfWalls water reflection outline showBounds showGrip showMinimap facingRight headTurned fly';
	const prefs = record(value, 'preview', flags + ' mode pose floor signWest signEast signNorth signSouth' +
		' time season night itemScale animation headTilt cover spiderHeight signRotation spriteIndex');
	for (const [key, setting] of Object.entries(prefs)) {
		const field = 'preview.' + key;
		switch (key) {
			case 'mode': token(setting, field, /^(object|pony|bat|walk)$/); break;
			case 'pose': token(setting, field, /^(stand|trot|sit|lie)$/); break;
			case 'floor': token(setting, field, /^(studio|grass|stone|snow|water)$/); break;
			case 'signWest': case 'signEast': case 'signNorth': case 'signSouth':
				if (setting !== '') token(setting, field, /^\d+(,\d+)*$/);
				break;
			case 'itemScale': number(setting, field, .1, 4, false); break;
			case 'night': case 'cover': number(setting, field, 0, 1, false); break;
			case 'time': number(setting, field, 0, 86400, false); break;
			case 'animation': number(setting, field, 0, 15); break;
			case 'headTilt': number(setting, field, -5, 5); break;
			case 'season': number(setting, field, 1, 8); break;
			case 'signRotation': number(setting, field, -360, 360, false); break;
			case 'spiderHeight': case 'spriteIndex': number(setting, field, 0, 8192); break;
			default: toggle(setting, field, false);
		}
	}
}

function readBobbing(value: unknown) {
	const motion = record(value, 'bobbing', 'fps values');
	if (!Array.isArray(motion.values) || motion.values.length < 1 || motion.values.length > 32)
		invalid('bobbing.values', 'expected 1–32 heights in pixels');
	return {
		fps: number(motion.fps, 'bobbing.fps', 1, 60, false),
		values: Array.from(motion.values, n => number(n, 'bobbing height', -16, 16)),
	};
}

function readBehavior(value: unknown, result: SpriteProject) {
	const data = record(value, 'behavior', 'order pickable light autoLight bobbing');
	if (toggle(data.autoLight, 'behavior.autoLight', false)) result.autoLight = true;
	if (data.bobbing !== undefined) result.bobbing = readBobbing(data.bobbing);
	const offset = (n: unknown) => number(n, 'behavior.offset', -512, 512);
	if (data.order !== undefined) result.order = number(data.order, 'behavior.order', -128, 127);
	if (data.pickable !== undefined) {
		const grip = record(data.pickable, 'behavior.pickable', 'x y batGrip');
		const bat = grip.batGrip == null ? { x: 0, y: 14 } : record(grip.batGrip, 'behavior.pickable.batGrip', 'x y');
		result.grip = { x: offset(grip.x), y: offset(grip.y), batX: offset(bat.x), batY: offset(bat.y) };
	}
	if (data.light !== undefined) {
		const light = record(data.light, 'behavior.light', 'enabled dx dy w h color');
		const color = number(light.color, 'behavior.light.color', 0, 0xffffffff);
		const width = number(light.w, 'behavior.light.w', 8, 512);
		if (!toggle(light.enabled, 'behavior.light.enabled', true) || (color & 255) !== 255 || width % 2 || light.h !== width * .75)
			invalid('behavior.light', 'expected an enabled opaque 4:3 light with an even width');
		result.light = {
			x: -offset(light.dx) || 0, y: -offset(light.dy) || 0, radius: width / 2,
			color: '#' + (color >>> 8).toString(16).padStart(6, '0'), glow: false,
		};
	}
}

function readProject(value: unknown, atlas: SpriteProjectAtlas, pack?: string): SpriteProject {
	const version = (value as { version?: unknown } | null)?.version;
	const legacy = version === 3;
	if (version !== 1 && !legacy) invalid('version', 'expected Redux version 1 or Sprite Editor version 3');
	const project = record(value, 'project', 'version ox oy palette fps boxes ' + (legacy
		? 'sprite varName strName regType selectedBox gameFunctions extraCode engineSource behavior preview'
		: 'provenance name pack layers order grip light autoLight bobbing ' + layerFields));
	const spriteKey = legacy ? (project.sprite === null ? null : readLegacySprite(project.sprite)) : project.spriteKey;
	const provenance = legacy ? 'sprite-editor-v3' : project.provenance;
	if (provenance !== 'redux' && provenance !== 'sprite-editor-v3') invalid('provenance', 'unsupported origin');
	if (legacy) {
		if (project.engineSource != null) invalid('engineSource', 'external engine references are unsupported');
		if (project.preview !== undefined) checkPreview(project.preview);
		for (const field of ['gameFunctions', 'extraCode']) {
			const list = project[field];
			if (list !== undefined && (!Array.isArray(list) || list.length)) invalid(field, 'imported code is unsupported');
		}
		if (project.varName !== undefined && project.varName !== '') token(project.varName, 'varName', spriteIdentifier);
		if (project.selectedBox != null) token(project.selectedBox, 'selectedBox', boxIdentifier);
		if (project.regType !== undefined && project.regType !== 'doodad' && project.regType !== 'registerMix') {
			invalid('regType', 'unsupported constructor');
		}
	}
	const result: SpriteProject = {
		version: 1, provenance, ...readLayer(project, atlas, spriteKey),
		name: token(legacy ? project.strName : project.name, legacy ? 'strName' : 'name', entityKey),
		boxes: readBoxes(project.boxes, legacy),
	};
	if (legacy && project.behavior !== undefined) readBehavior(project.behavior, result);
	if (project.pack !== undefined) result.pack = token(project.pack, 'pack', /^[a-f0-9]{64}$/);
	if (legacy) {
		if (pack !== undefined) result.pack = pack;
	} else if (pack !== undefined && result.pack !== pack) {
		invalid('pack', 'missing or different asset pack fingerprint');
	}
	if (project.order !== undefined) result.order = number(project.order, 'order', -128, 127);
	if (project.bobbing !== undefined) result.bobbing = readBobbing(project.bobbing);
	if (project.layers !== undefined) {
		if (!Array.isArray(project.layers) || project.layers.length > 7) invalid('layers', 'expected up to seven additional layers');
		result.layers = project.layers.map(entry => {
			const layer = record(entry, 'layer', layerFields);
			return readLayer(layer, atlas, layer.spriteKey);
		});
	}
	const offset = (n: unknown) => number(n, 'offset', -512, 512);
	if (project.grip !== undefined) {
		const grip = record(project.grip, 'grip', 'x y batX batY');
		result.grip = { x: offset(grip.x), y: offset(grip.y), batX: offset(grip.batX), batY: offset(grip.batY) };
	}
	if (project.light !== undefined) {
		const light = record(project.light, 'light', 'x y radius color glow');
		result.light = {
			x: offset(light.x), y: offset(light.y), radius: number(light.radius, 'radius', 4, 256),
			color: token(light.color, 'light color', /^#[0-9a-fA-F]{6}$/), glow: toggle(light.glow, 'glow', false),
		};
	}
	if (toggle(project.autoLight, 'autoLight', false)) result.autoLight = true;
	if (result.autoLight && !result.light) invalid('autoLight', 'choose a light first');
	return result;
}

export function parseSpriteProject(text: string, atlas: SpriteProjectAtlas, pack?: string): SpriteProject {
	if (text.length > MAX_SPRITE_PROJECT_BYTES || new TextEncoder().encode(text).length > MAX_SPRITE_PROJECT_BYTES) {
		invalid('project', 'file exceeds 64 KiB');
	}
	let data: unknown;
	try {
		data = JSON.parse(text);
	} catch {
		invalid('project', 'invalid JSON');
	}
	return readProject(data, atlas, pack);
}

export function exportSpriteProject(project: SpriteProject, atlas: SpriteProjectAtlas): string {
	return JSON.stringify(readProject(project, atlas), null, '\t') + '\n';
}

/** Shared by the live collision mask preview and the emitted catalogue definition. */
export function projectColliders(boxes: SpriteProjectBox[]) {
	return boxes.flatMap(box => {
		if (isAngled(box.type)) return angled[box.type](box.x, box.y, box.w, box.h, box.tall);
		if (box.type === 'colliderRound') return rounded(box);
		if (box.type === 'colliderRect') return [collider(box.x, box.y, box.w, box.h, box.tall, box.exact)];
		return [];
	});
}

export function layerOptions({ ox, oy, palette, fps, first, last, active, spring, autumn, winter, hidden }: SpriteLayer) {
	return { ox, oy, palette, fps, first, last, active, spring, autumn, winter, hidden };
}

function bounds({ x, y, w, h }: Rect) { return { x, y, w, h }; }

export function spriteStyle({ grip, light, bobbing, boxes }: SpriteProject) {
	const cover = boxes.find(box => box.type === 'cover');
	const frame = boxes.find(box => box.type === 'bounds');
	return { grip, light, bobbing, cover: cover && bounds(cover), bounds: frame && bounds(frame) };
}

// Only project fields rebuilt by readProject reach this printer. Strings here are checked hex colors.
function fields(options: object): string {
	return Object.entries(options).filter(([, v]) => v !== undefined).map(([key, v]) => {
		if (Array.isArray(v)) return key + ': [' + v.join(', ') + ']';
		const literal = typeof v === 'object' ? '{ ' + fields(v) + ' }' :
			typeof v === 'string' ? "'" + token(v, 'color', /^#[0-9a-fA-F]{6}$/) + "'" : String(v);
		return key + ': ' + literal;
	}).join(', ');
}

/** Emit reviewable modules for modes/<mode>/shared/studio.ts and client/studio.ts. No source is evaluated. */
export function exportSpriteProjectSource(project: SpriteProject, atlas: SpriteProjectAtlas) {
	const data = readProject(project, atlas);
	const { name, boxes, order } = data;
	const imports = [data.autoLight
		? "import { EntityFlags, MixinEntity } from '../../../common/interfaces';"
		: "import type { MixinEntity } from '../../../common/interfaces';"];
	const parts: string[] = [];
	const segments = projectColliders(boxes);
	if (segments.length) {
		imports.push("import { collider, mixColliders } from '../../../common/colliders';");
		parts.push('mixColliders(\n\t\t\t' + segments.map(({ x, y, w, h, tall, exact }) =>
			'collider(' + [x, y, w, h, tall, exact].join(', ') + ')').join(',\n\t\t\t') + '\n\t\t)');
	}
	const mixins: string[] = [];
	const one = (type: SpriteProjectBox['type'], label: string) => {
		const matches = boxes.filter(b => b.type === type);
		if (matches.length > 1) invalid('boxes', 'Redux supports one ' + label + ' per entity');
		return matches[0];
	};
	const interaction = one('interact', 'interaction region');
	if (interaction) {
		const { x, y, w, h, interactRange } = interaction;
		if (!interactRange) invalid('interactRange', 'set a positive interaction distance for Play');
		mixins.push('mixInteract');
		parts.push('mixInteract(' + [x, y, w, h, interactRange].join(', ') + ')');
	}
	const zone = one('zone', 'trigger area');
	if (zone) {
		const { x, y, w, h, tall } = zone;
		mixins.push('mixTrigger');
		parts.push('mixTrigger(' + [x, y, w, h, tall].join(', ') + ')');
	}
	if (mixins.length) imports.push('import { ' + mixins.join(', ') + " } from '../../../common/mixins';");
	if (order) parts.push('base => { base.order = ' + order + '; }');
	if (data.autoLight) parts.push('base => { base.flags |= EntityFlags.OnOff; }');
	one('cover', 'cover area');
	one('bounds', 'bounds rectangle');
	const platforms = boxes.filter(box => box.type === 'walkable').map(bounds);
	const catalog = [
		...imports, '', 'export const studioObject = {', "\tkey: '" + name + "',",
		'\tmixins: [', ...parts.map(part => '\t\t' + part + ','), '\t] satisfies MixinEntity[],',
		...(platforms.length ? ['\tplatforms: [' + platforms.map(p => '{ ' + fields(p) + ' }').join(', ') + '],'] : []),
		'};', '',
	].join('\n');
	const paints = paintedLayers(data).map(layer => {
		const kind = atlas(layer.spriteKey)?.source;
		if (!kind) invalid('spriteKey', 'this sprite has no supported Redux source declaration');
		if (kind !== 'static' && layer.palette !== 0) invalid('palette', 'this view requires the default palette');
		return '{ sprite: sprites.' + layer.spriteKey + ', ' + fields(layerOptions(layer)) + ' }';
	});
	const view = [
		...(paints.length ? ["import * as sprites from '../../../generated/sprites';"] : []),
		"import { spriteParts } from '../../../client/spriteLayers';",
		"import { studioObject } from '../shared/studio';",
		'', 'export const studioView = {', '\tkey: studioObject.key,',
		'\tparts: spriteParts([' + (paints.length ? '\n\t\t' + paints.join(',\n\t\t') + '\n\t' : '') + '], { ' + fields(spriteStyle(data)) + ' }),',
		'};', '',
	].join('\n');
	return { catalog, view };
}
