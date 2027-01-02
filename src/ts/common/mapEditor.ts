import { tileHeight, tileWidth } from './constants';
import { houseTiles, TileType } from './interfaces';
import type { MapType, Point, Season, WallStyle } from './interfaces';
import type { Offer } from './trader';
import type { Blueprint } from './blueprint';
import type { LogicGraph } from './logicGraph';

export const EDITOR_PAINT_LIMIT = 4096;
export const EDITOR_COPY_LIMIT = 150;
export const editorTiles = [...houseTiles, { type: TileType.ElevatedDirt, name: 'Elevated dirt' }];
export const baseSceneryId = /^base:[a-z0-9][a-z0-9-]{0,58}$/;

export interface EditorRights {
	edit: boolean;
	bind: boolean;
	publish: boolean;
}

export interface EditorGrant extends EditorRights {
	id: string;
	name: string;
}

export interface EditorTarget {
	key: string;
	revision: number;
}

export interface EditorAccess extends EditorTarget, EditorRights {
	server: string;
	map: string;
	instance: string;
	manage: boolean;
	rollback: boolean;
	issue?: string;
}

/** The inspector gets one argument field, its bounds and the operation’s permanent ID. */
export type MapOperation = {
	id: string;
	name: string;
	field: string;
	once?: boolean;
	version?: number;
	moduleVersion?: number;
	help?: string;
} & ({ type: 'integer'; min: number; max: number } | { type: 'text'; maxLength: number } | { type: 'offer' });

export type UseValue = string | number | Offer;

export interface UseBinding {
	event: 'entity.interact';
	operation: string;
	/** Original direct bindings without versions use v1 of both the operation and module. */
	operationVersion?: number;
	moduleVersion?: number;
	graph?: never;
	args: Record<string, UseValue>;
}

export interface GraphBinding {
	event: 'entity.interact';
	graph: Blueprint;
	operation?: never;
	args: Record<string, UseValue>;
}

export interface MapObject {
	id: string;
	sprite: string;
	x: number;
	y: number;
	label: string;
	collision: 'sprite' | 'pass' | 'block';
	range: number;
	binding?: UseBinding | GraphBinding;
	/** Blueprint schema 2. An object has either this or a Use binding. */
	logic?: ObjectLogic;
}

/** Only a registered template can supply the parts of a scenery object. */
export interface SceneryObject extends MapObject {
	source: string;
	version: 1;
	/** Hide the registered dock sign and stop departures and arrivals. */
	disabled?: true;
	/** Reserve mounted decorations even out of season. Older overrides stay undecorated. */
	holly?: true;
	/** Stop planting and clear this plot on publication. */
	fallow?: true;
	/** Optional single-line replacement for a registered information sign. */
	signText?: string;
	signKind?: SignInfo['kind'];
}

/** Version 5 shares this record between signs and fixed item sources. Original signs reach five tiles. */
export interface SignInfo {
	name: string;
	kind: 'text' | 'item';
	maxRange?: number;
}

export interface DockInfo {
	id: string;
	route?: string;
	attachment?: string;
}

/** A barrel with a pre-existing, independent edit no longer follows its pier. */
export function projectScenery(originals: Map<string, SceneryObject>, layout: EditorLayout, docks?: Iterable<DockInfo>) {
	const visible = new Map(originals);
	for (const id of layout.removedScenery || []) visible.delete(id);
	for (const item of layout.scenery || []) visible.set(item.id, item);
	for (const { id, attachment } of docks || []) {
		if (!attachment) continue;
		const barrel = originals.get(attachment);
		if (!barrel || visible.get(attachment) !== barrel) continue;
		const pier = visible.get(id);
		if (!pier) visible.delete(attachment);
		else visible.set(attachment, { ...barrel, ...sceneryPosition(pier, originals.get(id)!, barrel) });
	}
	return visible;
}

// Registered travel groups put the trigger and sign last. A duplicate owns its own barrel.
/** Choose visible group parts for seasonal, disabled and duplicated scenery. */
export function groupParts<T>(item: SceneryObject, parts: T[], attachment?: T[], holly?: T[]) {
	if (item.holly && holly?.length) return parts.concat(holly);
	const shown = item.disabled ? parts.slice(0, -2) : parts;
	return attachment && item.id !== item.source ? shown.concat(attachment) : shown;
}

// The Town builder samples cosmetic variants on each load. Save the common post shape.
/** Normalize wooden fence pole variants to the same anchor key. */
export function sceneryAnchorKey(sprite: string) {
	return /^wooden-fence-pole-[1-5]$/.test(sprite) ? 'wooden-fence-pole-1' : sprite;
}

/** Create a version 1 base scenery record. The original uses its own ID as the source. */
export function sceneryRoot(id: string, sprite: string, x: number, y: number, sign?: SignInfo, holly = false): SceneryObject {
	const root: SceneryObject = { id, source: id, version: 1, sprite: sceneryAnchorKey(sprite), x, y, label: '', collision: 'sprite', range: sign ? sign.maxRange ?? 5 : 4 };
	if (sign) root.signKind = sign.kind;
	if (holly) root.holly = true;
	return root;
}

// Derive positions from the original anchors in pixels so repeated moves never separate attachments.
/** Translate a part relative to its anchor on the pixel grid. Returns tile coordinates. */
export function sceneryPosition(root: Point, anchor: Point, part: Point) {
	return {
		x: (Math.floor(root.x * tileWidth) + Math.round((part.x - anchor.x) * tileWidth)) / tileWidth,
		y: (Math.floor(root.y * tileHeight) + Math.round((part.y - anchor.y) * tileHeight)) / tileHeight,
	};
}

export interface CropInfo {
	name: string;
	soil?: TileType;
}

/** Keep mature crops during ordinary editing. Only transplants need a new soil check. */
export function plantPosition(field: SceneryObject | undefined, offset: Point, before: Point, soil: TileType | undefined,
	tile: (x: number, y: number) => TileType) {
	if (!field || field.fallow) return;
	const pos = sceneryPosition(field, { x: 0, y: 0 }, offset);
	return pos.x === before.x && pos.y === before.y || soil === undefined || tile(pos.x, pos.y) === soil ? pos : undefined;
}

/** Count placed objects and duplicate scenery, excluding original scenery. */
export function copyCount(layout: EditorLayout) {
	return layout.objects.length + (layout.scenery?.reduce((count, item) => count + Number(item.id !== item.source), 0) || 0);
}

export interface ObjectLogic {
	graph: LogicGraph;
	/** Unique name in the map for Find by key. */
	key?: string;
	/** Trigger rectangle in tiles for On Enter area and On Exit area. */
	area?: { w: number; h: number };
}

export type EditorEdge = 'north' | 'south' | 'east' | 'west';

export interface EditorBounds {
	width: number;
	height: number;
	// World coordinates of the original template's (0, 0).
	offsetX: number;
	offsetY: number;
}

export interface EditorImpact {
	bounds: EditorBounds;
	removedTiles: number;
	removedPaint: number;
	removedObjects: string[];
	blocked: string[];
}

export interface EditorLayout extends EditorBounds {
	tiles: [x: number, y: number, tile: TileType][];
	objects: MapObject[];
	removedScenery?: string[];
	/** Changed originals and independent duplicates. */
	scenery?: SceneryObject[];
	/** Sorted row-major indices. The overlay leaves the material underneath intact. */
	raised?: number[];
	steps?: number[];
}

export type Scenery = [type: number, x: number, y: number, finish?: {
	buildSeason?: Season;
	buildColor?: number;
	buildDirection?: number;
	wall?: WallStyle;
	height?: number;
	time?: number;
}, id?: string];

export interface EditorScene {
	baseWidth: number;
	baseHeight: number;
	width: number;
	height: number;
	tiles: string;
	reserved: string;
	type: MapType;
	defaultTile: TileType;
	season: Season;
	scenery: Scenery[];
	/** Code-installed Blueprint sources keyed by their fixed scene entity. */
	scripts?: Record<string, MapObject>;
	docks?: DockInfo[];
	/** Public labels of native groups. Callbacks and session state stay on the server. */
	sites?: Record<string, string[]>;
	signs?: Record<string, SignInfo>;
	/** Registered sites are present year-round, with an empty list outside Christmas. */
	holly?: Record<string, Scenery[]>;
	crops?: Record<string, CropInfo & { parts: number }>;
	plants?: Record<string, (Point & { type: number; offset: Point })[]>;
	x: number;
	y: number;
}

export interface ElevationStroke {
	action: 'elevate';
	version: 1;
	tool: 'raise' | 'lower' | 'step';
	x: number;
	y: number;
	w: number;
	h: number;
}

export type EditorCommand =
	| ElevationStroke
	| { action: 'previewResize' | 'resize'; edge: EditorEdge; regions: number; confirm?: boolean }
	| { action: 'publish' | 'rollback' | 'defaults' | 'revert'; confirm: boolean }
	| { action: 'restore'; id: string; confirm: boolean }
	| { action: 'open' | 'close' | 'undo' | 'redo' | 'playtest' | 'people' }
	| { action: 'grant'; id: string; rights: EditorRights }
	| { action: 'unpaint'; x: number; y: number; w: number; h: number }
	| { action: 'paint'; x: number; y: number; w: number; h: number; tile: TileType }
	| { action: 'place'; sprite: string; x: number; y: number }
	| { action: 'duplicate'; id: string }
	| { action: 'change'; object: MapObject | SceneryObject }
	| { action: 'remove'; id: string };

export type EditorRequest = EditorTarget & EditorCommand & { token?: string };

export interface EditorResult {
	error?: string;
	token?: string;
	scene?: EditorScene;
	impact?: EditorImpact;
	layout?: EditorLayout;
	people?: EditorGrant[];
	operations?: MapOperation[];
	selected?: string;
	dirty?: boolean;
	undo?: boolean;
	redo?: boolean;
}
