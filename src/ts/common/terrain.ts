import { Region, TileType, IMap, MapType, Point } from './interfaces';
import { floorFinishes } from './buildMaterials';
import { getRegionGlobal } from './region';
import { tileWidth, tileHeight, WATER_FPS, REGION_SIZE, WATER_HEIGHT } from './constants';
import { clamp, invalidEnumReturn, loopingFrame } from './utils';
import { toScreenX, toScreenY, toWorldZ } from './positionUtils';

const TILE_COUNTS = [[0, 4], [2, 3], [4, 3], [6, 3], [8, 3], [13, 3], [14, 3], [47, 4]];
export const TILE_COUNT_MAP: number[] = [];
export const TILE_MAP_MAP: number[] = [];

TILE_COUNTS.forEach(([tile, count]) => {
	while (TILE_COUNT_MAP.length < (tile + 1)) {
		TILE_COUNT_MAP.push(1);
	}

	TILE_COUNT_MAP[tile] = count;
});

let tileIndex = 0;

for (let i = 0; i <= 47; i++) {
	TILE_MAP_MAP.push(tileIndex);
	tileIndex += TILE_COUNT_MAP[i];
}

//   1 |  2 |   4
// ----+----+----
//   8 |    |  16
// ----+----+----
//  32 | 64 | 128
export const TILE_MAP = [
	46, 46, 22, 22, 46, 46, 22, 22, 21, 21, // 0-9
	17, 11, 21, 21, 17, 11, 19, 19, 18, 18, // 10-19
	19, 19, 12, 12, 14, 14, 24, 28, 14, 14, // 20-29
	30, 6, 46, 46, 22, 22, 46, 46, 22, 22, // 30-39
	21, 21, 17, 11, 21, 21, 17, 11, 19, 19, // 40-49
	18, 18, 19, 19, 12, 12, 14, 14, 24, 28, // 50-59
	14, 14, 30, 6, 20, 20, 13, 13, 20, 20, // 60-69
	13, 13, 16, 16, 23, 32, 16, 16, 23, 32, // 70-79
	15, 15, 25, 25, 15, 15, 34, 34, 26, 26, // 80-89
	45, 41, 26, 26, 42, 36, 20, 20, 13, 13, // 90-99
	20, 20, 13, 13, 10, 10, 31, 4, 10, 10, // 100-109
	31, 4, 15, 15, 25, 25, 15, 15, 34, 34, // 110-119
	27, 27, 43, 37, 27, 27, 35, 5, 46, 46, // 120-129
	22, 22, 46, 46, 22, 22, 21, 21, 17, 11, // 130-139
	21, 21, 17, 11, 19, 19, 18, 18, 19, 19, // 140-149
	12, 12, 14, 14, 24, 28, 14, 14, 30, 6, // 150-159
	46, 46, 22, 22, 46, 46, 22, 22, 21, 21, // 160-169
	17, 11, 21, 21, 17, 11, 19, 19, 18, 18, // 170-179
	19, 19, 12, 12, 14, 14, 24, 28, 14, 14, // 180-189
	30, 6, 20, 20, 13, 13, 20, 20, 13, 13, // 190-199
	16, 16, 23, 32, 16, 16, 23, 32, 9, 9, // 200-209
	33, 33, 9, 9, 8, 8, 29, 29, 44, 39, // 210-219
	29, 29, 38, 7, 20, 20, 13, 13, 20, 20, // 220-229
	13, 13, 10, 10, 31, 4, 10, 10, 31, 4, // 230-239
	9, 9, 33, 33, 9, 9, 8, 8, 2, 2, // 240-249
	40, 3, 2, 2, 1, 0 // 250-255
];

export const enum TileTypeNumber {
	None = 0,
	Grass = 1,
	Water = 2,
	Wood = 3,
	GrassNew = 4,
	Water2 = 5,
	Water3 = 6,
	Water4 = 7,
	Ice = 8,
	SnowOnIce = 9,
	Stone = 10,
	Stone2 = 11,
	Boat = 12,
}

export function updateTileIndices(region: Region, map: IMap<Region | undefined>) {
	region.frozenTileIndices = undefined;
	for (let y = 0, i = 0; y < REGION_SIZE; y++) {
		for (let x = 0; x < REGION_SIZE; x++ , i++) {
			if (region.tileIndices[i] === -1) {
				region.tileIndices[i] = getTileIndex(region, i, x, y, map);
			}
		}
	}

	region.tilesDirty = false;
}

function tileTypeNumber(type: TileType) {
	switch (type) {
		case TileType.Water:
		case TileType.WalkableWater:
			return TileTypeNumber.Water;
		case TileType.Wood:
			return TileTypeNumber.Wood;
		case TileType.Ice:
		case TileType.WalkableIce:
			return TileTypeNumber.Ice;
		case TileType.SnowOnIce:
			return TileTypeNumber.SnowOnIce;
		case TileType.Stone:
			return TileTypeNumber.Stone;
		case TileType.Stone2:
			return TileTypeNumber.Stone2;
		case TileType.Boat:
			return TileTypeNumber.Boat;
		case TileType.Grass:
		case TileType.Dirt:
		case TileType.ElevatedDirt:
			return TileTypeNumber.Grass;
		case TileType.None:
		case TileType.Sand:
		case TileType.TiledWood:
		case TileType.Tile:
		case TileType.BorderedBrick:
		case TileType.Carpet:
		case TileType.WallH:
		case TileType.WallV:
			return TileTypeNumber.None;
		default:
			return invalidEnumReturn(type, TileTypeNumber.None);
	}
}

function normalizeTile(type: TileType, base: TileType) {
	switch (type) {
		case TileType.SnowOnIce:
			return base === TileType.SnowOnIce ? type : TileType.Ice;
		case TileType.WalkableIce:
			return TileType.Ice;
		case TileType.WalkableWater:
		case TileType.Boat:
			return TileType.Water;
		case TileType.ElevatedDirt:
			return TileType.Dirt;
		default:
			return type;
	}
}

function normalizeTileBase(type: TileType) {
	switch (type) {
		case TileType.WalkableIce:
			return TileType.Ice;
		case TileType.WalkableWater:
		case TileType.Boat:
			return TileType.Water;
		case TileType.ElevatedDirt:
			return TileType.Dirt;
		default:
			return type;
	}
}

export function getTileNormal(
	tiles: Uint8Array, baseX: number, baseY: number, x: number, y: number, map: IMap<Region | undefined>, base: TileType
) {
	if (x >= 0 && y >= 0 && x < REGION_SIZE && y < REGION_SIZE) {
		return normalizeTile(tiles[x | (y << 3)], base);
	} else {
		const mapX = clamp(x + baseX, 0, map.width - 1);
		const mapY = clamp(y + baseY, 0, map.height - 1);
		const region = getRegionGlobal(map, mapX, mapY);

		if (region !== undefined) {
			const regionX = mapX - region.x * REGION_SIZE;
			const regionY = mapY - region.y * REGION_SIZE;
			return normalizeTile(region.tiles[regionX | (regionY << 3)], base);
		} else {
			return TileType.None;
		}
	}
}

export function getTileIndex(region: Region, index: number, x: number, y: number, map: IMap<Region | undefined>, frozen = false): number {
	const tiles = region.tiles;
	const type = tiles[x | (y << 3)] as TileType;
	if (floorFinishes[type]) {
		const baseX = region.x * REGION_SIZE;
		const baseY = region.y * REGION_SIZE;
		const edge = (dx: number, dy: number) => getTileNormal(tiles, baseX, baseY, x + dx, y + dy, map, type) !== type;
		return (edge(0, -1) ? 1 : 0) | (edge(1, 0) ? 2 : 0) | (edge(0, 1) ? 4 : 0) | (edge(-1, 0) ? 8 : 0);
	}
	const tileType = frozen ? TileTypeNumber.Ice : tileTypeNumber(type);
	let baseTileIndex = 0;

	if (type === TileType.Dirt || type === TileType.ElevatedDirt) {
		baseTileIndex = 47;
	} else if (type !== TileType.None) {
		let topLeft = 0, top = 0, topRight = 0, left = 0, right = 0, bottomLeft = 0, bottom = 0, bottomRight = 0;

		if (x > 1 && y > 1 && x < (REGION_SIZE - 1) && y < (REGION_SIZE - 1)) {
			topLeft = normalizeTile(tiles[(x - 1) | (y - 1) << 3], type);
			top = normalizeTile(tiles[(x) | (y - 1) << 3], type);
			topRight = normalizeTile(tiles[(x + 1) | (y - 1) << 3], type);
			left = normalizeTile(tiles[(x - 1) | (y) << 3], type);
			right = normalizeTile(tiles[(x + 1) | (y) << 3], type);
			bottomLeft = normalizeTile(tiles[(x - 1) | (y + 1) << 3], type);
			bottom = normalizeTile(tiles[(x) | (y + 1) << 3], type);
			bottomRight = normalizeTile(tiles[(x + 1) | (y + 1) << 3], type);
		} else {
			const baseX = (region.x * REGION_SIZE) | 0;
			const baseY = (region.y * REGION_SIZE) | 0;
			topLeft = getTileNormal(tiles, baseX, baseY, x - 1, y - 1, map, type);
			top = getTileNormal(tiles, baseX, baseY, x, y - 1, map, type);
			topRight = getTileNormal(tiles, baseX, baseY, x + 1, y - 1, map, type);
			left = getTileNormal(tiles, baseX, baseY, x - 1, y, map, type);
			right = getTileNormal(tiles, baseX, baseY, x + 1, y, map, type);
			bottomLeft = getTileNormal(tiles, baseX, baseY, x - 1, y + 1, map, type);
			bottom = getTileNormal(tiles, baseX, baseY, x, y + 1, map, type);
			bottomRight = getTileNormal(tiles, baseX, baseY, x + 1, y + 1, map, type);
		}

		const normalized = frozen ? TileType.Ice : normalizeTileBase(type);
		const matches = (neighbor: TileType) => neighbor === normalized || (frozen && neighbor === TileType.Water);
		const index = 0
			| (matches(topLeft) ? 1 : 0)
			| (matches(top) ? 2 : 0)
			| (matches(topRight) ? 4 : 0)
			| (matches(left) ? 8 : 0)
			| (matches(right) ? 16 : 0)
			| (matches(bottomLeft) ? 32 : 0)
			| (matches(bottom) ? 64 : 0)
			| (matches(bottomRight) ? 128 : 0);

		baseTileIndex = TILE_MAP[index];
	}

	const tileCount = type !== TileType.None ? TILE_COUNT_MAP[baseTileIndex] : 1;
	const tileIndex = TILE_MAP_MAP[baseTileIndex] + (tileCount > 1 ? region.randoms[index] % tileCount : 0);
	return (tileType << 8) | tileIndex;
}

const tileIndices = [
	47, 47, 0, 0, 13, 19, 21, 20, 15, 16,
	47, 47, 0, 0, 13, 13, 45, 22, 18, 17,
	9, 2, 2, 2, 10, 14, 14, 14, 35, 36,
	8, 5, null, 7, 4, 27, 26, 29, 37, 38,
	8, null, 46, null, 4, 28, 24, 30, 39, 40,
	8, 3, null, 1, 4, 23, 31, 32, 41, 42,
	12, 6, 6, 6, 11, 25, 33, 34, 43, 44,
];

const tileHeightMaps = new Map<number, number[]>();
let tileHeightMapsInitialized = false;

function valueToHeight(value: number, bottom: number, top: number) {
	return bottom + ((value / 255) * (top - bottom));
}

export function initializeTileHeightmaps(
	sheetData: { width: number, data: Uint8ClampedArray }, water: Point, ice: Point, cave: Point
) {
	if (tileHeightMapsInitialized)
		return;

	function createTileHeightMaps(sprite: Point, tileType: TileTypeNumber, bottom: number, top: number) {
		const tiles: number[][] = [];

		for (let ty = 0; ty < 7; ty++) {
			for (let tx = 0; tx < 10; tx++) {
				const tile: number[] = [];
				const baseX = tx * tileWidth + sprite.x;
				const baseY = ty * tileHeight + sprite.y;

				for (let y = 0, i = 0; y < tileHeight; y++) {
					for (let x = 0; x < tileWidth; x++ , i++) {
						const sx = baseX + x;
						const sy = baseY + y;
						const value = sheetData.data[(sx + sy * sheetData.width) * 4];
						tile.push(valueToHeight(value, bottom, top));
					}
				}

				tiles.push(tile);
			}
		}

		tileHeightMapsInitialized = true;

		const counts = new Uint8Array(100);

		for (let i = 0; i < tileIndices.length; i++) {
			const index = tileIndices[i];

			if (index !== null) {
				const key = (tileType << 8) | (TILE_MAP_MAP[index] + counts[index]);
				tileHeightMaps.set(key, tiles[i]);
				counts[index]++;
			}
		}
	}

	createTileHeightMaps(water, TileTypeNumber.Water, -0.25, 0);
	createTileHeightMaps(ice, TileTypeNumber.Ice, -0.2, 0);
	createTileHeightMaps(cave, TileTypeNumber.Grass, 0.2, 0);
}

const waterHeight = WATER_HEIGHT.map(toWorldZ);

export function isInWater(tileIndex: number, x: number, y: number) {
	const tileType = (tileIndex & 0xff00) >> 8;

	if (tileType === TileTypeNumber.Water) {
		const heightMaps = tileHeightMaps.get(tileIndex);

		if (heightMaps !== undefined) {
			const tx = clamp(toScreenX(x - Math.floor(x)), 0, tileWidth - 1) | 0;
			const ty = clamp(toScreenY(y - Math.floor(y)), 0, tileHeight - 1) | 0;
			return heightMaps[tx + ty * tileWidth] === -0.25;
		}
	}

	return false;
}

export function getTileHeight(
	tileType: TileType, tileIndex: number, x: number, y: number, gameTime: number, mapType: MapType
) {
	const typeNumber = (tileIndex & 0xff00) >> 8;

	if (
		typeNumber === TileTypeNumber.Ice ||
		typeNumber === TileTypeNumber.Water ||
		(mapType === MapType.Cave && tileType === TileType.Grass)
	) {
		if (tileType !== TileType.WalkableWater && tileType !== TileType.WalkableIce) {
			const heightMaps = tileHeightMaps.get(tileIndex);

			if (heightMaps !== undefined) {
				const tx = clamp(toScreenX(x - Math.floor(x)), 0, tileWidth - 1) | 0;
				const ty = clamp(toScreenY(y - Math.floor(y)), 0, tileHeight - 1) | 0;
				return heightMaps[tx + ty * tileWidth];
			}
		}
	} else if (typeNumber === TileTypeNumber.SnowOnIce) {
		return -0.2;
	} else if (tileType === TileType.ElevatedDirt) {
		return 0.5;
	} else if (typeNumber === TileTypeNumber.Boat) {
		return waterHeight[loopingFrame(gameTime, WATER_FPS, waterHeight.length)];
	}

	return 0;
}
