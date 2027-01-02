import { tileWidth, tileHeight, tileElevation } from './constants';
import { Point, Rect } from './interfaces';

/** Floor a horizontal tile coordinate to a map pixel. */
export function toScreenX(x: number) {
	return Math.floor(x * tileWidth) | 0;
}

/** Floor a vertical tile coordinate to a map pixel. */
export function toScreenY(y: number) {
	return Math.floor(y * tileHeight) | 0;
}

/** Apply elevation before rounding the vertical pixel coordinate. */
export function toScreenYWithZ(y: number, z: number) {
	return Math.floor(y * tileHeight - z * tileElevation) | 0;
}

/** Convert horizontal map pixels to tiles. */
export function toWorldX(x: number) {
	return x / tileWidth;
}

/** Convert vertical map pixels to tiles. */
export function toWorldY(y: number) {
	return y / tileHeight;
}

/** Convert a pixel height to elevation units. */
export function toWorldZ(z: number) {
	return z / tileElevation;
}

/** Convert tile coordinates to map pixels without a camera offset. */
export function pointToScreen({ x, y }: Point): Point {
	return {
		x: toScreenX(x),
		y: toScreenY(y),
	};
}

/** Convert map pixels to tile coordinates without a camera offset. */
export function pointToWorld({ x, y }: Point): Point {
	return {
		x: toWorldX(x),
		y: toWorldY(y),
	};
}

/** Convert a tile rectangle to map pixels, flooring each component. */
export function rectToScreen({ x, y, w, h }: Rect): Rect {
	return {
		x: toScreenX(x),
		y: toScreenY(y),
		w: toScreenX(w),
		h: toScreenY(h),
	};
}

/** Snap X down to a pixel boundary and return tiles. */
export function roundPositionX(x: number) {
	return Math.floor(x * tileWidth) / tileWidth;
}

/** Snap Y down to a pixel boundary and return tiles. */
export function roundPositionY(y: number) {
	return Math.floor(y * tileHeight) / tileHeight;
}

/** Return the horizontal center of the containing pixel in tiles. */
export function roundPositionXMidPixel(x: number) {
	return (Math.floor(x * tileWidth) + 0.5) / tileWidth;
}

/** Return the vertical center of the containing pixel in tiles. */
export function roundPositionYMidPixel(y: number) {
	return (Math.floor(y * tileHeight) + 0.5) / tileHeight;
}

/** Snap both tile coordinates in place to the lower pixel boundary. */
export function roundPosition(point: Point) {
	point.x = roundPositionX(point.x);
	point.y = roundPositionY(point.y);
}
