import type { MapType, Season, TileType, WallStyle } from './interfaces';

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
} & ({ type: 'integer'; min: number; max: number } | { type: 'text'; maxLength: number });

export interface UseBinding {
	event: 'entity.interact';
	operation: string;
	args: Record<string, string | number>;
}

export interface MapObject {
	id: string;
	sprite: string;
	x: number;
	y: number;
	label: string;
	collision: 'sprite' | 'pass' | 'block';
	range: number;
	binding?: UseBinding;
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
}

export type Scenery = [type: number, x: number, y: number, finish?: {
	buildSeason?: Season;
	buildColor?: number;
	buildDirection?: number;
	wall?: WallStyle;
}];

export interface EditorScene {
	width: number;
	height: number;
	tiles: string;
	type: MapType;
	defaultTile: TileType;
	season: Season;
	scenery: Scenery[];
	x: number;
	y: number;
}

export type EditorCommand =
	| { action: 'previewResize' | 'resize'; edge: EditorEdge; regions: number; confirm?: boolean }
	| { action: 'publish' | 'rollback'; confirm: boolean }
	| { action: 'open' | 'close' | 'undo' | 'redo' | 'playtest' | 'people' }
	| { action: 'grant'; id: string; rights: EditorRights }
	| { action: 'paint'; x: number; y: number; w: number; h: number; tile: TileType }
	| { action: 'place'; sprite: string; x: number; y: number }
	| { action: 'change'; object: MapObject }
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
