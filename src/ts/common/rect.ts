import { Rect, Point } from './interfaces';
import { intersect } from './utils';

/** Create a rectangle from its top-left corner, width and height. */
export function rect(x: number, y: number, w: number, h: number): Rect {
	return { x, y, w, h };
}

/** Return the midpoint, retaining fractional coordinates. */
export function centerPoint(rect: Rect): Point {
	return { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 };
}

/** Overwrite all four fields of the destination with the source rectangle. */
export function copyRect(dst: Rect, src: Rect) {
	dst.x = src.x;
	dst.y = src.y;
	dst.w = src.w;
	dst.h = src.h;
}

/** Return a rectangle expanded equally on all sides. */
export function withBorder({ x, y, w, h }: Rect, border: number) {
	return rect(x - border, y - border, w + border * 2, h + border * 2);
}

/** Expand dimensions by opposing padding values. The current implementation subtracts top from X and left from Y. */
export function withPadding({ x, y, w, h }: Rect, top: number, right: number, bottom: number, left: number) {
	return rect(x - top, y - left, w + left + right, h + top + bottom);
}

/** Test two rectangles for overlap in the same coordinate system. */
export function rectsIntersect(a: Rect, b: Rect): boolean {
	return intersect(a.x, a.y, a.w, a.h, b.x, b.y, b.w, b.h);
}

/** Expand the first rectangle in place to enclose both. */
export function addRect(a: Rect, b: Rect) {
	const x = Math.min(a.x, b.x);
	const y = Math.min(a.y, b.y);

	a.w = Math.max(a.x + a.w, b.x + b.w) - x;
	a.h = Math.max(a.y + a.h, b.y + b.h) - y;
	a.x = x;
	a.y = y;
}

/** Return the bounding rectangle of both inputs without changing either. */
export function addRects(a: Rect, b: Rect): Rect {
	const x = Math.min(a.x, b.x);
	const y = Math.min(a.y, b.y);

	return {
		x, y,
		w: Math.max(a.x + a.w, b.x + b.w) - x,
		h: Math.max(a.y + a.h, b.y + b.h) - y,
	};
}
