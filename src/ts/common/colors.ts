import { Season, TileType } from './interfaces';
import { colorFromHSVA, colorToHexRGB, parseColorFast, colorToHSVA, getR, getG, getB, getAlpha, colorFromRGBA } from './color';

export const TRANSPARENT = 0;
export const WHITE = 0xffffffff;
export const BLACK = 0x000000ff;
export const PATREON_COLOR = 0xf86754ff;

export function fillToOutline(color: string | undefined): string | undefined {
	return color ? colorToHexRGB(fillToOutlineColor(parseColorFast(color))) : undefined;
}

export function darkenForOutline(color: number) {
	const mult = (159 / 255);
	const r = (mult * getR(color)) | 0;
	const g = (mult * getG(color)) | 0;
	const b = (mult * getB(color)) | 0;
	const a = getAlpha(color);
	return colorFromRGBA(r, g, b, a);
}

export function fillToOutlineWithDarken(color: string | undefined): string | undefined {
	return color ? colorToHexRGB(darkenForOutline(fillToOutlineColor(parseColorFast(color)))) : undefined;
}

export function fillToOutlineColor(color: number): number {
	const { h, s, v, a } = colorToHSVA(color);
	return colorFromHSVA(h, Math.min(s * 1.3, 1), v * 0.7, a);
}

export function getTileColor(tile: TileType, season: Season) {
	switch (tile) {
		case TileType.Dirt:
		case TileType.ElevatedDirt:
			if (season === Season.Autumn) {
				return 0xedd29eff;
			} else if (season === Season.Winter) {
				return 0xd9c2a1ff;
			} else {
				return 0xf5d99bff;
			}
		case TileType.Water:
		case TileType.WalkableWater:
		case TileType.Boat:
			return 0x6dbdecff;
		case TileType.Grass:
			if (season === Season.Autumn) {
				return 0xddcf71ff;
			} else if (season === Season.Winter) {
				return 0xe1ebf8ff;
			} else {
				return season === Season.Summer ? 0x69b67eff : 0x7cc991ff;
			}
		case TileType.Ice:
		case TileType.WalkableIce:
			return 0xc1dcecff;
		case TileType.SnowOnIce:
			return 0xe4eefbff;
		case TileType.Wood:
			return 0xd7ac7eff;
		case TileType.Stone:
			return 0x9da6abff;
		case TileType.Stone2:
			return 0xa0a691ff;
		case TileType.None:
		case TileType.WallH:
		case TileType.WallV:
			return BLACK;
		default:
			return BLACK;
	}
}
