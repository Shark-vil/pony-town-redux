import { IMap, MapType, Region, TileType } from './interfaces';
import { REGION_SIZE } from './constants';
import { getRegionGlobal, getRegionUnsafe, getRegionTile, getRegionTileIndex, setRegionTileDirty } from './region';
import { getTileHeight, isInWater } from './terrain';

export function setColliderDirty(map: IMap<Region | undefined>, region: Region, x: number, y: number) {
	region.colliderDirty = true;

	if (x === 0) {
		const r = getRegionUnsafe(map, region.x - 1, region.y);
		r && (r.colliderDirty = true);
	} else if (x === (REGION_SIZE - 1)) {
		const r = getRegionUnsafe(map, region.x + 1, region.y);
		r && (r.colliderDirty = true);
	}

	if (y === 0) {
		const r = getRegionUnsafe(map, region.x, region.y - 1);
		r && (r.colliderDirty = true);
	} else if (y === (REGION_SIZE - 1)) {
		const r = getRegionUnsafe(map, region.x, region.y + 1);
		r && (r.colliderDirty = true);
	}
}

export function setTilesDirty(map: IMap<Region | undefined>, ox: number, oy: number, w: number, h: number) {
	for (let y = 0; y < h; y++) {
		for (let x = 0; x < w; x++) {
			doRelativeToRegion(map, x + ox, y + oy, (region, x, y) => setRegionTileDirty(region, x, y));
		}
	}
}

function getTileIndex(map: IMap<Region | undefined>, x: number, y: number) {
	const region = getRegionGlobal(map, x, y);
	return region ? getRegionTileIndex(region, x - region.x * REGION_SIZE, y - region.y * REGION_SIZE) : 0;
}

export function doRelativeToRegion(
	map: IMap<Region | undefined>, x: number, y: number, action: (region: Region, x: number, y: number) => void
) {
	const region = getRegionGlobal(map, x, y);

	if (region) {
		const regionX = Math.floor(x - region.x * REGION_SIZE);
		const regionY = Math.floor(y - region.y * REGION_SIZE);
		action(region, regionX, regionY);
	}
}

export function getTile(map: IMap<Region | undefined>, x: number, y: number): TileType {
	const region = getRegionGlobal(map, x, y);

	if (region) {
		const regionX = Math.floor(x - region.x * REGION_SIZE);
		const regionY = Math.floor(y - region.y * REGION_SIZE);
		return getRegionTile(region, regionX, regionY);
	} else {
		return TileType.None;
	}
}

export function getMapHeightAt(map: IMap<Region | undefined> & { type: MapType; }, x: number, y: number, gameTime: number) {
	return getTileHeight(getTile(map, x, y), getTileIndex(map, x, y), x, y, gameTime, map.type);
}

export function isInWaterAt(map: IMap<Region | undefined>, x: number, y: number) {
	return getTile(map, x, y) === TileType.Water && isInWater(getTileIndex(map, x, y), x, y);
}
