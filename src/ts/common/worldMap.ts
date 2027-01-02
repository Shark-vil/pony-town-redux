import { IMap, MapType, Rect, Region, TileType } from './interfaces';
import { REGION_SIZE, tileHeight, tileWidth } from './constants';
import { containsPoint } from './utils';
import { getRegionGlobal, getRegionUnsafe, getRegionTile, getRegionTileIndex, setRegionTileDirty } from './region';
import { getTileHeight, isInWater } from './terrain';

/** Mark the region and neighbors sharing the edited tile edge for collision updates. */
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

/** Invalidate cached tile variants in a world-space tile rectangle. */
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

/** Call the action with local tile indices when the region is loaded. */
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

/** Read terrain at an in-map tile position. Missing regions yield TileType.None. */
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

/** Sample terrain height at a tile position and game time. */
export function getMapHeightAt(map: IMap<Region | undefined> & { type: MapType; }, x: number, y: number, gameTime: number) {
	return getTileHeight(getTile(map, x, y), getTileIndex(map, x, y), x, y, gameTime, map.type);
}

/** Project regions use pixels from the object origin. Only tile centers strictly inside a platform count. */
export function paintPlatforms<M extends IMap<Region | undefined>>(
	map: M, x: number, y: number, platforms: readonly Rect[], paint: (map: M, x: number, y: number, tile: TileType) => void
) {
	if (!Number.isFinite(x) || !Number.isFinite(y) || platforms.length > 64 || platforms.some(p =>
		![p.x, p.y, p.w, p.h].every(Number.isSafeInteger) || Math.abs(p.x) > 8192 || Math.abs(p.y) > 8192 ||
		p.w <= 0 || p.h <= 0 || p.w > 2048 || p.h > 2048)) throw new Error('Invalid platform geometry');
	const ox = Math.floor(x * tileWidth), oy = Math.floor(y * tileHeight);
	for (const box of platforms) {
		const right = Math.min(map.width, (ox + box.x + box.w) / tileWidth);
		const bottom = Math.min(map.height, (oy + box.y + box.h) / tileHeight);
		for (let ty = Math.max(0, Math.floor((oy + box.y) / tileHeight)); ty < bottom; ty++) {
			for (let tx = Math.max(0, Math.floor((ox + box.x) / tileWidth)); tx < right; tx++) {
				if (!containsPoint(ox, oy, box, (tx + .5) * tileWidth, (ty + .5) * tileHeight)) continue;
				const tile = getTile(map, tx, ty);
				if (tile === TileType.Water) paint(map, tx, ty, TileType.WalkableWater);
				if (tile === TileType.Ice) paint(map, tx, ty, TileType.WalkableIce);
			}
		}
	}
}

/** Test both the water tile and the shoreline mask at this position. */
export function isInWaterAt(map: IMap<Region | undefined>, x: number, y: number) {
	return getTile(map, x, y) === TileType.Water && isInWater(getTileIndex(map, x, y), x, y);
}
