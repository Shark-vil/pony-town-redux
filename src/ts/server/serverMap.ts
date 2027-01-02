import { writeFileAsync, readFileAsync, writeFileSync } from 'fs';
import { fromByteArray, toByteArray } from 'base64-js';
import {
	TileType, MapInfo, MapState, MapEnvironment, Season, mapSeasons, mapTimes, defaultMapState, Rect, MapType, ServerFlags, EntityFlags, MapFlags, EntityState
} from '../common/interfaces';
import { getTile } from '../common/worldMap';
import { getRegionGlobal, getRegion } from '../common/region';
import { distanceSquaredXY, containsPoint, hasFlag } from '../common/utils';
import { POSITION_MAX } from '../common/movementUtils';
import { getEntityTypeName, getEntityType, placeableEntities, createEntity } from '../common/entities';
import { deserializeTiles } from '../common/compress';
import { rect } from '../common/rect';
import { snapshotRegionTiles, setRegionTile, createServerRegion, getSizeOfRegion, cloneServerRegion } from './serverRegion';
import { ServerEntity, ServerRegion, ServerMap, MapUsage, IClient } from './serverInterfaces';
import { World } from './world';
import { PONY_TYPE, REGION_SIZE, REGION_HEIGHT, REGION_WIDTH, tileWidth, tileHeight } from '../common/constants';
import { BUILD_WALL_LIMIT, MAP_REGION_LIMIT } from './constants';
import { pathTo } from './paths';
import { setEntityName } from './entityUtils';
import { validFinish, validWall, getFloorColor, floorFinishes } from '../common/buildMaterials';
import { WallController, WallStyles } from './controllers/wallController';

/** Saved entity placement used when reconstructing a map. */
export interface EntityData {
	type: string;
	x: number;
	y: number;
	options?: any;
	name?: string;
}

/** Map dimensions and encoded terrain with optional saved objects and environment. */
export interface MapData {
	width: number;
	height: number;
	tiles?: string;
	entities?: EntityData[];
	walls?: string;
	wallStyles?: WallStyles;
	environment?: MapEnvironment;
	removedIslandScenery?: string[];
}

/** Select which parts of a map to restore and where to place them. */
export interface MapLoadOptions {
	offsetX?: number;
	offsetY?: number;
	loadOnlyTiles?: boolean;
	loadEntities?: boolean;
	loadEntitiesAsEditable?: boolean;
	loadWalls?: boolean;
}

/** Control which parts of a live map enter the saved record. */
export interface MapSaveOptions {
	saveTiles?: boolean;
	saveEntities?: boolean;
	saveOnlyEditableEntities?: boolean;
	saveWalls?: boolean;
}

// Positions travel as signed 16-bit pixels. Bound total collider memory before allocating regions.
/** Check positive tile dimensions against map, region and pixel limits. */
export function validMapSize(width: number, height: number) {
	return Number.isSafeInteger(width) && Number.isSafeInteger(height) && width > 0 && height > 0 &&
		width <= POSITION_MAX && height <= POSITION_MAX && width * tileWidth <= 0x7fff && height * tileHeight <= 0x7fff &&
		width % REGION_SIZE === 0 && height % REGION_SIZE === 0 && width * height <= MAP_REGION_LIMIT * REGION_SIZE ** 2;
}

/**
 * Construct a map in memory. Supply region counts on each axis. The resulting width
 * and height are in tiles. Invalid dimensions throw before regions are allocated.
 * The mode sets the spawn and adds the map to its world.
 * @example
 * ```ts
 * const map = createServerMap('meadow', MapType.None, 4, 4, TileType.Grass);
 * // Four regions per axis give a 32 × 32 tile map.
 * ```
 */
export function createServerMap(
	id: string, type: MapType, regionsX: number, regionsY: number, defaultTile = TileType.None, usage = MapUsage.Public,
	initRegions = true
): ServerMap {
	const width = regionsX * REGION_SIZE;
	const height = regionsY * REGION_SIZE;
	const regions: ServerRegion[] = [];
	const state: MapState = { ...defaultMapState };
	const spawnArea = rect(0, 0, 1, 1);
	const lockedTiles = new Set<number>();

	if (!Number.isInteger(regionsX) || !Number.isInteger(regionsY) || !validMapSize(width, height)) {
		throw new Error('Invalid map parameters');
	}

	if (initRegions) {
		for (let ry = 0; ry < regionsY; ry++) {
			for (let rx = 0; rx < regionsX; rx++) {
				regions.push(createServerRegion(rx, ry, defaultTile));
			}
		}
	}

	return {
		id, usage, type, flags: MapFlags.None, width, height, state, regions, regionsX, regionsY, defaultTile, spawnArea,
		lockedTiles, spawns: new Map(), instance: undefined, lastUsed: Date.now(), controllers: [],
		dontUpdateTilesAndColliders: false, tilesLocked: false, editableEntityLimit: 0, editingLocked: false,
	};
}

/** Construct a separate map instance from a template's configuration. */
export function serverMapInstanceFromTemplate(map: ServerMap): ServerMap {
	const {
		id, usage, type, flags, width, height, state, regionsX, regionsY, defaultTile, spawnArea, lockedTiles,
		editableEntityLimit
	} = map;

	return {
		id, usage, type, flags, width, height, state: { ...state },
		regions: map.regions.map(cloneServerRegion),
		regionsX, regionsY, defaultTile, spawnArea,
		lockedTiles, spawns: new Map(), instance: undefined, lastUsed: Date.now(), controllers: [],
		dontUpdateTilesAndColliders: true, tilesLocked: map.tilesLocked,
		editableEntityLimit, editingLocked: false,
	};
}

/** Copy region tile data from the second map into the first. */
export function copyMapTiles(target: ServerMap, source: ServerMap) {
	for (let i = 0; i < target.regions.length; i++) {
		const srcRegion = source.regions[i];
		const tgtRegion = target.regions[i];
		tgtRegion.tiles.set(srcRegion.tiles);
		tgtRegion.tileIndices.set(srcRegion.tileIndices);
		tgtRegion.encodedTiles = srcRegion.encodedTiles;
		tgtRegion.colliderDirty = true;
	}
}

/** Return the party ID unless the player is solo or using their own map. */
export function privateInstance(client: IClient) {
	return client.party && !client.useOwnMap ? client.party.id : client.accountId;
}

/** Identify non-leader party members using the party's map. */
export function isMapGuest(client: IClient) {
	return !!client.party && !client.useOwnMap && client.party.leader !== client;
}

/** Compare this party map's instance with the client's current private instance key. */
export function ownsMapInstance(map: ServerMap, client: IClient) {
	return map.usage === MapUsage.Party && map.instance === privateInstance(client);
}

/** Build the map description sent to a client on entry. */
export function getMapInfo(map: ServerMap): MapInfo {
	const info: MapInfo = {
		type: map.type,
		flags: map.flags,
		regionsX: map.regionsX,
		regionsY: map.regionsY,
		defaultTile: map.defaultTile,
		editableArea: map.editableArea,
	};
	if (map.woodenDecks?.length) {
		const { offsetX = 0, offsetY = 0 } = map.editor?.layout || {};
		info.woodenDecks = map.editor?.decks || map.woodenDecks.map(deck => ({ ...deck, x: deck.x + offsetX, y: deck.y + offsetY }));
	}
	if (map.lockedTiles.size && map.editableArea) info.lockedTiles = Array.from(map.lockedTiles);
	if (map.editor && map.editableArea) {
		const { layout, baseWidth, baseHeight, paint } = map.editor;
		const bounds = info.floorBounds = rect(layout.offsetX, layout.offsetY, baseWidth, baseHeight);
		if (paint.size) info.protectedFloors = Array.from(paint).filter(i =>
			containsPoint(0, 0, bounds, i % map.width + .5, Math.floor(i / map.width) + .5));
	}
	return info;
}

/** Aggregate region memory estimates and entity counts. */
export function getSizeOfMap(map: ServerMap) {
	const memory = map.regions.reduce((sum, r) => sum + getSizeOfRegion(r), 0);
	const entities = map.regions.reduce((sum, r) => sum + r.entities.length, 0);
	return { memory, entities };
}

/** Write terrain at tile coordinates, accounting for the editor overlay. */
export function setTile(map: ServerMap, x: number, y: number, type: TileType) {
	// Private saves keep their own terrain below the editor layer.
	const layer = map.editor;
	if (layer && map.editableArea) {
		const tx = x - layer.layout.offsetX, ty = y - layer.layout.offsetY;
		if (tx < 0 || tx >= layer.baseWidth || ty < 0 || ty >= layer.baseHeight) return;
		layer.baseTiles[tx + ty * layer.baseWidth] = type;
		if (layer.paint.has(x + y * map.width)) return;
	}
	const region = getRegionGlobal(map, x, y);

	if (region) {
		const regionX = Math.floor(x) - region.x * REGION_SIZE;
		const regionY = Math.floor(y) - region.y * REGION_SIZE;
		setRegionTile(map, region, regionX, regionY, type);
	}
}

/** Save the current region tiles as the restoration baseline. */
export function snapshotTiles(map: ServerMap) {
	for (const region of map.regions) {
		snapshotRegionTiles(region);
	}
}

/** Add a single tile index to the map's locked set. */
export function lockTile(map: ServerMap, x: number, y: number) {
	const index = ((x | 0) + (y | 0) * map.width) | 0;
	map.lockedTiles.add(index);
}

/** Lock a rectangle specified in tiles. */
export function lockTiles(map: ServerMap, x: number, y: number, w: number, h: number) {
	for (let iy = 0; iy < h; iy++) {
		for (let ix = 0; ix < w; ix++) {
			lockTile(map, x + ix, y + iy);
		}
	}
}

/** Check membership in the locked tile set. */
export function isTileLocked(map: ServerMap, x: number, y: number) {
	const index = ((x | 0) + (y | 0) * map.width) | 0;
	return map.lockedTiles.has(index);
}

/** Flatten live or snapshot terrain into one byte per tile. */
export function mapTiles(map: ServerMap, snapshot = false) {
	const tiles = new Uint8Array(map.width * map.height);
	for (const region of map.regions) {
		const source = snapshot && region.tilesSnapshot || region.tiles;
		for (let y = 0; y < REGION_SIZE; y++) {
			const start = y * REGION_SIZE;
			tiles.set(source.subarray(start, start + REGION_SIZE), region.x * REGION_SIZE + (region.y * REGION_SIZE + y) * map.width);
		}
	}
	return tiles;
}

/** Encode consecutive equal tiles as count and tile pairs. Runs stop at 255. */
export function encodeTiles(tilesData: Uint8Array) {
	const data: number[] = [];
	for (let i = 0; i < tilesData.length; i++) {
		const tile = tilesData[i];
		let count = 1;

		while (tilesData.length > (i + 1) && tilesData[i + 1] === tile && count < 255) {
			count++;
			i++;
		}

		data.push(count, tile);
	}

	return new Uint8Array(data);
}

/** Flatten and run-length encode the map's current terrain. */
export function serializeTiles(map: ServerMap) {
	return encodeTiles(mapTiles(map));
}

/** Return width, height and base64 terrain. Use saveMap to include placed entities. */
export function serializeMap(map: ServerMap): MapData {
	const { width, height } = map;
	const tiles = fromByteArray(serializeTiles(map));
	return { width, height, tiles };
}

/** Decode terrain into an existing map at optional tile offsets. */
export function deserializeMap(map: ServerMap, { tiles, width }: MapData, { offsetX = 0, offsetY = 0 }: MapLoadOptions = {}) {
	const decodedTiles = deserializeTiles(tiles!);

	for (let i = 0; i < decodedTiles.length; i++) {
		const x = i % width;
		const y = Math.floor(i / width);
		setTile(map, x + offsetX, y + offsetY, decodedTiles[i]);
	}
}

// At 24 px per tile, adding and subtracting a region in tile units can lose a pixel on the next floor().
/** Apply a vertical tile offset through pixel space. */
export function translateY(y: number, dy: number) {
	return dy ? (y * tileHeight + dy * tileHeight) / tileHeight : y;
}

/** Build a map record using the requested save options without writing a file. */
export function saveMap(map: ServerMap, saveOptions: MapSaveOptions): MapData {
	const layer = saveOptions.saveOnlyEditableEntities ? map.editor : undefined;
	const { offsetX = 0, offsetY = 0 } = layer?.layout || {};
	const data: MapData = { width: layer?.baseWidth || map.width, height: layer?.baseHeight || map.height };

	if (saveOptions.saveTiles) {
		data.tiles = layer ? fromByteArray(encodeTiles(layer.baseTiles)) : serializeMap(map).tiles;
	}

	if (saveOptions.saveEntities) {
		data.entities = [];
		if (saveOptions.saveOnlyEditableEntities && map.islandScenery)
			data.removedIslandScenery = [...map.islandScenery.removed];

		for (const region of map.regions) {
			for (const entity of region.entities) {
				if (!hasFlag(entity.serverFlags, ServerFlags.DoNotSave) && !hasFlag(entity.flags, EntityFlags.Debug)) {
					if (saveOptions.saveOnlyEditableEntities && (!hasFlag(entity.state, EntityState.Editable) || entity.islandSceneryKey))
						continue;

					const options = entity.options && Object.keys(entity.options).length > 0 ? entity.options : undefined;
					const name = entity.name;
					data.entities.push({ type: getEntityTypeName(entity.type), x: entity.x - offsetX, y: translateY(entity.y, -offsetY), options, name });
				}
			}
		}
	}

	if (map.state.environment) data.environment = { ...map.state.environment };

	if (saveOptions.saveWalls) {
		const controller = map.controllers.find(c => c.toggleWall) as WallController | undefined;

		if (controller) {
			data.walls = controller.serialize();
			data.wallStyles = controller.serializeStyles();
		}
	}

	return data;
}

/** Write the selected map data to a UTF-8 JSON file. */
export async function saveMapToFile(map: ServerMap, fileName: string, options: MapSaveOptions) {
	const data = saveMap(map, options);
	const json = JSON.stringify(data, null, 2);
	await writeFileAsync(fileName, json, 'utf8');
}

/** Write little-endian dimensions followed by run-length encoded terrain. */
export async function saveMapToFileBinary(map: ServerMap, fileName: string) {
	const tiles = serializeTiles(map);
	const buffer = new Uint8Array(4 + 4 + tiles.byteLength);
	const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
	view.setInt32(0, map.width, true);
	view.setInt32(4, map.height, true);
	buffer.set(tiles, 8);
	await writeFileAsync(fileName, Buffer.from(buffer.buffer, buffer.byteOffset, buffer.byteLength));
}

/** Write little-endian dimensions followed by uncompressed tile bytes. */
export async function saveMapToFileBinaryAlt(map: ServerMap, fileName: string) {
	const buffer = Buffer.alloc(4 + 4 + map.width * map.height);
	buffer.writeUInt32LE(map.width, 0);
	buffer.writeUInt32LE(map.height, 4);

	for (let y = 0, i = 8; y < map.height; y++) {
		for (let x = 0; x < map.width; x++ , i++) {
			buffer.writeUInt8(getTile(map, x, y), i);
		}
	}

	await writeFileAsync(fileName, buffer);
}

/** Export entity type names and tile positions as text. */
export async function saveEntitiesToFile(map: ServerMap, fileName: string) {
	const lines: string[] = [];

	for (const region of map.regions) {
		for (const entity of region.entities) {
			lines.push(`${getEntityTypeName(entity.type)} ${entity.x} ${entity.y}`);
		}
	}

	await writeFileAsync(fileName, lines.join('\n'), 'utf8');
}

function missingObject(type: string) {
	// Save data can be malformed. Echo only a bounded catalog key in chat.
	const key = typeof type === 'string' && /^[-a-zA-Z0-9_:]{1,64}$/.test(type) ? ` "${type}"` : '';
	return `Missing map object${key}. Restore the matching build and retry.`;
}

// Validate both encoded layers before replacing any live furniture.
/** Validate saved JSON against the destination map. Keep the original record if this returns undefined. */
export function parseSavedMap(map: ServerMap, saved: string, onMissing?: (message: string) => void): MapData | undefined {
	try {
		const data: MapData = JSON.parse(saved);
		const env = data.environment;
		if (env !== undefined && (!env || !mapSeasons.includes(env.season) ||
			!Number.isInteger(env.time) || env.time < 0 || env.time >= mapTimes.length ||
			typeof env.tall !== 'boolean' || !Number.isFinite(env.pausedAt) || env.pausedAt < 0 || env.pausedAt >= 24)) return;
		const width = map.editor?.baseWidth || map.width, height = map.editor?.baseHeight || map.height;
		if (!validMapSize(data.width, data.height) || data.width !== width || data.height !== height ||
			!Array.isArray(data.entities) || data.entities.length > map.editableEntityLimit ||
			typeof data.tiles !== 'string' || !data.tiles || data.tiles.length > 4 * width * height ||
			typeof data.walls !== 'string' || data.walls.length > 4 * width * height ||
			toByteArray(data.walls).length !== 2 * Math.ceil((width + 1) * (height + 1) / 8))
			return;
		const removed = data.removedIslandScenery;
		if (removed !== undefined && (!map.islandScenery || !Array.isArray(removed) ||
			removed.length > map.islandScenery.groups.size || removed.some(key => !map.islandScenery!.groups.has(key)))) return;

		const size = (width + 1) * (height + 1);
		const tiles = deserializeTiles(data.tiles);
		if (tiles.length !== width * height || tiles.some(tile => !Number.isInteger(tile) ||
			(tile > TileType.ElevatedDirt && !floorFinishes[tile]))) return;
		const walls = toByteArray(data.walls);
		let count = 0;
		for (let mask of walls) {
			while (mask) {
				mask &= mask - 1;
				if (++count > BUILD_WALL_LIMIT) return;
			}
		}
		if (data.wallStyles !== undefined) {
			if (!data.wallStyles || typeof data.wallStyles !== 'object' || Array.isArray(data.wallStyles)) return;
			for (const key of Object.keys(data.wallStyles)) {
				const id = Number(key);
				if (!Number.isInteger(id) || id < 0 || id >= 2 * size || String(id) !== key || !validWall(data.wallStyles[id])) return;
				const index = id % size;
				const offset = id >= size ? Math.ceil(size / 8) : 0;
				if (!(walls[offset + (index >> 3)] & (1 << (index & 7)))) return;
			}
		}
		for (const { x, y, type, options, name } of data.entities) {
			if (name !== undefined && typeof name !== 'string') return;
			const id = getEntityType(type);
			if (!id) {
				if (onMissing) onMissing(missingObject(type));
				return;
			}
			if (options !== undefined) {
				if (!options || typeof options !== 'object' || Array.isArray(options) || options.editor !== undefined || options.nativeRange !== undefined) return;
				const { buildSeason, buildColor = 0, buildDirection = 0 } = options;
				const item = placeableEntities.find(item => item.type === id);
				if (!validFinish(item, buildColor, buildDirection)) return;
				if (buildSeason !== undefined && (!item || !item.seasonal ||
					(buildSeason !== Season.Summer && buildSeason !== Season.Winter && !(item.autumn && buildSeason === Season.Autumn)))) return;
			}
			if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0 || x >= width || y >= height) return;
		}
		return data;
	} catch {
		return undefined;
	}
}

/** Apply seasonal visibility and saved removals to island scenery groups. */
export function refreshIslandScenery(world: World, map: ServerMap) {
	const scenery = map.islandScenery;
	if (!scenery) return;
	const season = map.state.environment && map.state.environment.season || world.season;
	for (const [key, group] of scenery.groups) {
		const visible = !scenery.removed.has(key) && (!group.season || group.season === season ||
			(group.season === Season.Summer && season === Season.Spring));
		for (const entity of group.entities) {
			const present = world.getEntityById(entity.id) === entity;
			if (visible && !present) world.addEntity(entity, map);
			if (!visible && present) world.removeEntity(entity, map);
		}
	}
}

/** Apply the selected parts of a map record to the running world. */
export function loadMap(world: World, map: ServerMap, data: MapData, loadOptions: MapLoadOptions) {
	// Templates and file loads can bypass parseSavedMap.
	if (!loadOptions.loadOnlyTiles && loadOptions.loadEntities && data.entities) {
		const missing = data.entities.find(entity => !getEntityType(entity.type));
		if (missing) throw new Error(missingObject(missing.type));
	}
	map.buildHistory = undefined;
	const layer = loadOptions.loadEntitiesAsEditable ? map.editor?.layout : undefined;
	if (data.tiles) {
		deserializeMap(map, data, layer || loadOptions);
	}

	if (loadOptions.loadOnlyTiles)
		return;

	if (loadOptions.loadEntitiesAsEditable) {
		const entitiesToRemove: ServerEntity[] = [];

		for (const region of map.regions) {
			for (const entity of region.entities) {
				if (hasFlag(entity.state, EntityState.Editable) && !entity.islandSceneryKey) {
					entitiesToRemove.push(entity);
				}
			}
		}

		for (const entity of entitiesToRemove) {
			world.removeEntity(entity, map);
		}
	}

	if (loadOptions.loadEntities && data.entities) {
		for (const { x, y, type, name, options } of data.entities) {
			const typeNumber = getEntityType(type);
			const entity = createEntity(typeNumber, 0, x + (layer?.offsetX || 0), translateY(y, layer?.offsetY || 0), options, world);

			if (name) {
				setEntityName(entity, name);
			}

			if (loadOptions.loadEntitiesAsEditable) {
				entity.state |= EntityState.Editable;
			}

			world.addEntity(entity, map);
		}
	}

	if (loadOptions.loadWalls && data.walls) {
		const controller = map.controllers.find(c => c.toggleWall) as WallController | undefined;

		if (controller) {
			controller.deserialize(data.width, data.height, data.walls, data.wallStyles);
		}
	}
	if (loadOptions.loadEntitiesAsEditable && (map.state.environment || data.environment))
		updateMapState(map, { environment: data.environment });
	if (loadOptions.loadEntitiesAsEditable && map.islandScenery) {
		map.islandScenery.removed = new Set(data.removedIslandScenery);
		refreshIslandScenery(world, map);
	}
	refreshBuilding(map);
}

/** Read a JSON map file and apply the requested load options. */
export async function loadMapFromFile(world: World, map: ServerMap, fileName: string, options: MapLoadOptions) {
	const json = await readFileAsync(fileName, 'utf8');
	const data = JSON.parse(json);
	loadMap(world, map, data, options);
}

/** Render the region collision grid for inspection. */
export function saveRegionCollider(region: ServerRegion) {
	const { createCanvas } = require('canvas') as typeof import('canvas');
	const canvas = createCanvas(REGION_WIDTH, REGION_HEIGHT);
	const context = canvas.getContext('2d')!;
	context.fillStyle = 'white';
	context.fillRect(0, 0, canvas.width, canvas.height);

	context.fillStyle = '#eee';

	for (let y = 0, i = 0; y < REGION_SIZE; y++ , i++) {
		for (let x = 0; x < REGION_SIZE; x++ , i++) {
			if ((i % 2) === 0) {
				context.fillRect(x * tileWidth, y * tileHeight, tileWidth, tileHeight);
			}
		}
	}

	context.globalAlpha = 0.8;
	context.fillStyle = 'red';

	for (let y = 0; y < REGION_HEIGHT; y++) {
		for (let x = 0; x < REGION_WIDTH; x++) {
			if (region.collider[x + y * REGION_WIDTH]) {
				context.fillRect(x, y, 1, 1);
			}
		}
	}

	writeFileSync(pathTo('store', 'collider.png'), canvas.toBuffer());
}

function distanceSquaredToRegion(x: number, y: number, region: ServerRegion) {
	const left = region.x * REGION_SIZE;
	const top = region.y * REGION_SIZE;
	const right = left + REGION_SIZE;
	const bottom = top + REGION_SIZE;
	const dx = x < left ? (left - x) : (x > right ? (x - right) : 0);
	const dy = y < left ? (top - y) : (y > bottom ? (y - bottom) : 0);
	return dx * dx + dy * dy;
}

/** Search outward from a tile position for a matching entity. Returns undefined if none is found. */
export function findClosestEntity(
	map: ServerMap, originX: number, originY: number, predicate: (entity: ServerEntity) => boolean
): ServerEntity | undefined {
	let minX = Math.floor(originX / REGION_SIZE);
	let minY = Math.floor(originY / REGION_SIZE);
	let maxX = minX;
	let maxY = minY;

	let closest: ServerEntity | undefined = undefined;
	let closestDist = Number.MAX_VALUE;

	while (minX >= 0 || minY >= 0 || maxX < map.regionsX || maxY < map.regionsY) {
		let regionsChecked = 0;

		for (let y = minY; y <= maxY; y++) {
			for (let x = minX; x <= maxX; x = (x === maxX || y === minY || y === maxY) ? x + 1 : maxX) {
				if (x >= 0 && y >= 0 && x < map.regionsX && y < map.regionsY) {
					const region = getRegion(map, x, y);

					if (distanceSquaredToRegion(originX, originY, region) < closestDist) {
						regionsChecked++;

						for (const entity of region.entities) {
							if (predicate(entity)) {
								const dist = distanceSquaredXY(originX, originY, entity.x, entity.y);

								if (dist < closestDist) {
									closest = entity;
									closestDist = dist;
								}
							}
						}
					}
				}
			}
		}

		if (!regionsChecked) {
			break;
		}

		minX -= 1;
		minY -= 1;
		maxX += 1;
		maxY += 1;
	}

	return closest;
}

/** Collect matches across the entire map. For a local query use findEntitiesInBounds. */
export function findEntities(map: ServerMap, predicate: (entity: ServerEntity) => boolean): ServerEntity[] {
	const entities: ServerEntity[] = [];

	for (const region of map.regions) {
		for (const entity of region.entities) {
			if (predicate(entity)) {
				entities.push(entity);
			}
		}
	}

	return entities;
}

// TODO: maybe only regions in bounds, instead of adding 1 region border ?
/** Visit candidate regions around a tile rectangle, including a margin. Filter individual entities separately. */
export function forEachRegionInBounds(map: ServerMap, bounds: Rect, callback: (region: ServerRegion) => void) {
	const minX = Math.max(0, Math.floor(bounds.x / REGION_SIZE) - 1) | 0;
	const minY = Math.max(0, Math.floor(bounds.y / REGION_SIZE) - 1) | 0;
	const maxX = Math.min(Math.floor((bounds.x + bounds.w) / REGION_SIZE) + 1, map.regionsX - 1) | 0;
	const maxY = Math.min(Math.floor((bounds.y + bounds.h) / REGION_SIZE) + 1, map.regionsY - 1) | 0;

	for (let ry = minY; ry <= maxY; ry++) {
		for (let rx = minX; rx <= maxX; rx++) {
			const region = getRegion(map, rx, ry);
			callback(region);
		}
	}
}

/** Return entities whose origin lies inside the tile rectangle. Sprite bounds do not count. */
export function findEntitiesInBounds(map: ServerMap, bounds: Rect) {
	const result: ServerEntity[] = [];

	forEachRegionInBounds(map, bounds, region => {
		for (const entity of region.entities) {
			if (containsPoint(0, 0, bounds, entity.x, entity.y)) {
				result.push(entity);
			}
		}
	});

	return result;
}

/** Recount building objects for a map with editable entities. */
export function refreshBuilding(map: ServerMap) {
	if (!hasFlag(map.flags, MapFlags.EditableEntities)) return;
	let objects = 0;
	for (const region of map.regions) {
		for (const entity of region.entities) {
			if (hasFlag(entity.state, EntityState.Editable) && (!entity.islandSceneryKey ||
				map.islandScenery!.groups.get(entity.islandSceneryKey)!.entities[0] === entity)) objects++;
		}
	}
	const controller = map.controllers.find(c => c instanceof WallController) as WallController | undefined;
	const walls = controller ? controller.count : 0;
	const current = map.state.building;
	const objectLimit = map.editableEntityLimit;
	if (!current || current.objects !== objects || current.walls !== walls || current.objectLimit !== objectLimit) {
		updateMapState(map, { building: { objects, objectLimit, walls, wallLimit: BUILD_WALL_LIMIT } });
	}
}

/** Merge top-level settings and send the complete state once to each client subscribed to any region of this map instance. */
export function updateMapState(map: ServerMap, update: Partial<MapState>) {
	Object.assign(map.state, update);

	const sent = new Set<IClient>();
	for (const region of map.regions) {
		for (const client of region.clients) {
			if (sent.has(client)) continue;
			sent.add(client);
			client.mapUpdate(map.state);
		}
	}
}

/** Check whether any region has subscribed clients. */
export function hasAnyClients(map: ServerMap) {
	for (const region of map.regions) {
		if (region.clients.length > 0) {
			return true;
		}
	}

	return false;
}

/** Build the terrain overview for the supplied world and map. */
export function createMinimap(world: World, map: ServerMap) {
	const { width, height } = map;
	const buffer = new Uint32Array(width * height);

	for (let y = 0; y < map.height; y++) {
		for (let x = 0; x < map.width; x++) {
			const tile = getTile(map, x, y);
			buffer[x + y * width] = getFloorColor(tile, map.state.environment && map.state.environment.season || world.season);
		}
	}

	const landmarks = findEntities(map, e => e.type !== PONY_TYPE && !!e.minimap);
	for (const order of [1, 2]) {
		for (const entity of landmarks) {
			const { color, rect, order: layer } = entity.minimap!;
			if (layer !== order) continue;
			const left = Math.round(entity.x + rect.x);
			const top = Math.round(entity.y + rect.y);
			for (let y = Math.max(0, top); y < Math.min(height, top + rect.h); y++) {
				for (let x = Math.max(0, left); x < Math.min(width, left + rect.w); x++) {
					buffer[y * width + x] = color;
				}
			}
		}
	}

	return new Uint8Array(buffer.buffer);
}
