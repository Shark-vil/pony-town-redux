import { isEqual } from 'lodash';
import { mixDrawSeasonal } from '../../../client/mixins';
import type { Rect } from '../../../common/interfaces';
import { paletteSpriteSheet, pine_2 } from '../../../generated/sprites';
import type { PaletteRenderable, Sprite } from '../../../graphics/interfaces';
import { branchPine } from '../shared/entities';

const summer = { sprite: pine_2, dx: 10, dy: 35, palette: 0 };
export const branchPineView = {
	key: branchPine.key,
	parts: [mixDrawSeasonal({ summer, autumn: { palette: 1 }, winter: { palette: 2 } })],
};

export function checkPine(bounds: { [key: string]: Rect | undefined }, sprite: PaletteRenderable = summer.sprite) {
	const { color, shadow, palettes } = sprite;
	function layer(s: Sprite | undefined, ox: number, oy: number, w: number, h: number) {
		return s && paletteSpriteSheet.sprites.includes(s) && s.ox === ox && s.oy === oy && s.w === w && s.h === h;
	}
	if (!layer(color, 0, 0, 21, 36) || !layer(shadow, 4, 33, 13, 5)) {
		throw new Error('pine_2 must keep its original color and shadow layers and offsets');
	}
	// The renderer clamps unavailable palette indices. A missing winter slot would silently reuse autumn.
	if (!palettes || !palettes[0]?.length || palettes[1]?.length !== palettes[0].length || palettes[2]?.length !== palettes[0].length) {
		throw new Error('pine_2 requires matching summer, autumn and winter palettes');
	}
	for (const key of ['pine2', branchPine.key]) {
		if (!bounds[key]) throw new Error('Missing entity view: ' + key);
		if (!isEqual(bounds[key], { x: -10, y: -35, w: 21, h: 38 })) {
			throw new Error(key + ' must keep the pine_2 origin and bounds');
		}
	}
}
