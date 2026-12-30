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
}

export interface MapObject {
	id: string;
	sprite: string;
	x: number;
	y: number;
	label: string;
	collision: 'sprite' | 'pass' | 'block';
	range: number;
}

export interface EditorLayout {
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
	layout?: EditorLayout;
	people?: EditorGrant[];
	selected?: string;
	dirty?: boolean;
	undo?: boolean;
	redo?: boolean;
}
