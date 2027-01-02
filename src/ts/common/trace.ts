import { isColliding, isOutsideMap } from './collision';
import { REGION_HEIGHT, REGION_WIDTH, tileHeight, tileWidth } from './constants';
import { IMap, Point, Region, TileType } from './interfaces';
import { generateRegionCollider } from './region';
import { getTile } from './worldMap';

/** First occupied pixel on a segment, in tile coordinates. A corner touches both adjoining pixels. */
export function obstruction(map: IMap<Region | undefined>, from: Point, to: Point, ground = true): Point | undefined {
	if (![from.x, from.y, to.x, to.y].every(Number.isFinite) || isOutsideMap(from.x, from.y, map) ||
		isOutsideMap(to.x, to.y, map)) return from;
	const x0 = from.x * tileWidth, y0 = from.y * tileHeight;
	const x1 = to.x * tileWidth, y1 = to.y * tileHeight;
	let x = Math.floor(x0), y = Math.floor(y0);
	const endX = Math.floor(x1), endY = Math.floor(y1);
	const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
	const sx = Math.sign(x1 - x0), sy = Math.sign(y1 - y0);
	let crossX = (sx > 0 ? x + 1 - x0 : x0 - x) * dy;
	let crossY = (sy > 0 ? y + 1 - y0 : y0 - y) * dx;
	let previous = -1;
	function blocked(px: number, py: number) {
		const tile = Math.floor(px / tileWidth) + Math.floor(py / tileHeight) * map.width;
		if (previous !== tile) {
			previous = tile;
			if (ground && getTile(map, px / tileWidth, py / tileHeight) === TileType.Water) return true;
			// A placement and a shot can arrive before the next world update.
			const region = map.regions[Math.floor(px / REGION_WIDTH) + Math.floor(py / REGION_HEIGHT) * map.regionsX];
			if (region?.colliderDirty) generateRegionCollider(region, map);
		}
		return isColliding(px, py, 1, map);
	}
	const point = (px: number, py: number) => ({ x: px / tileWidth, y: py / tileHeight });
	while (!blocked(x, y)) {
		if (x === endX && y === endY) return;
		if (x !== endX && y !== endY && crossX === crossY) {
			if (blocked(x + sx, y)) return point(x + sx, y);
			if (blocked(x, y + sy)) return point(x, y + sy);
			x += sx;
			y += sy;
			crossX += dy;
			crossY += dx;
		} else if (y === endY || x !== endX && crossX < crossY) {
			x += sx;
			crossX += dy;
		} else {
			y += sy;
			crossY += dx;
		}
	}
	return point(x, y);
}
