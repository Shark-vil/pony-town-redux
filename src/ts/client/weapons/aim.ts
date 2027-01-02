import { tileElevation, tileHeight, tileWidth } from '../../common/constants';
import type { Point } from '../../common/interfaces';
import { toScreenX, toScreenYWithZ } from '../../common/positionUtils';
import type { Pony } from '../interfaces';

export const chest = 23;
export const turnUnit = Math.PI / 128;

export function cursorHeight(pony?: Pony) {
	return chest + (pony?.z || 0) * tileElevation;
}

export function bearing(from: Pony, at: Point, cursor = false) {
	const dy = (at.y - from.y) * tileHeight + (cursor ? cursorHeight(from) : 0);
	return Math.atan2(dy, (at.x - from.x) * tileWidth);
}

// Keep the grip outside the mane on high shots. The sprite, flash, light and tracer share this origin.
export function levitate(pony: Pony, angle: number, length: number, recoil: number) {
	const dy = Math.sin(angle);
	const reach = 18 + length + Math.round(Math.max(0, -dy) * 19) - recoil;
	return {
		x: toScreenX(pony.x) + Math.round(Math.cos(angle) * reach),
		y: toScreenYWithZ(pony.y, pony.z) - chest + Math.round(dy * reach),
		angle,
	};
}
