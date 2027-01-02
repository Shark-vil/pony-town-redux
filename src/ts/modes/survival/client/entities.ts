import { EntityView, mixDraw, mixLight } from '../../../client/mixins';
import { EntityFlags, Rect } from '../../../common/interfaces';
import * as art from '../../../generated/sprites';
import type { PaletteRenderable } from '../../../graphics/interfaces';
import type { registerCity } from '../shared/entities';

type Fixture = [sprite: PaletteRenderable, dx: number, dy: number, light?: ReturnType<typeof mixLight>];
const city: Record<keyof ReturnType<typeof registerCity>, Fixture> = {
	tower: [art.siegeTower_2, 80, 248],
	hotel: [art.siegeHotel_2, 80, 206],
	tunnelWest: [art.siegeTunnelWest_2, 64, 140, mixLight(0x42686aff, 0, 112, 145, 125)],
	tunnelEast: [art.siegeTunnelEast_2, 64, 140, mixLight(0x42686aff, 0, 112, 145, 125)],
	marketWest: [art.siegeMarketWest_2, 64, 108],
	marketSign: [art.siegeMarketSign_2, 64, 108, mixLight(0x476d5cff, 0, 88, 247, 158)],
	marketEast: [art.siegeMarketEast_2, 64, 108],
	tiles: [art.siegeTiles_2, 64, 24],
	asphalt: [art.siegeAsphalt_2, 64, 48],
	curb: [art.siegeCurb_2, 64, 5],
	line: [art.siegeLine_2, 64, 4],
	register: [art.siegeRegister_2, 34, 41],
	sedan: [art.siegeSedan_2, 61, 58],
	van: [art.siegeVan_2, 61, 73],
	light: [art.siegeLight_2, 24, 94, mixLight(0x97393cff, 0, 82, 124, 92)],
	barrier: [art.siegeBarrier_2, 33, 32],
	litter: [art.siegeLitter_2, 30, 16],
};

const layer: EntityView = e => { e.groundLayer = !!(e.flags & EntityFlags.Decal); };
export const cityViews = Object.entries(city).map(([name, [sprite, x, y, light]]) => ({
	key: 'survival:' + name, parts: [mixDraw(sprite, x, y), layer, ...light ? [light] : []],
}));

export function checkCity(bounds: Record<string, Rect | undefined>) {
	for (const [name, [sprite, x, y]] of Object.entries(city)) {
		const rect = bounds['survival:' + name];
		const { color } = sprite;
		if (!rect || !color || !sprite.palettes?.[0]?.length || rect.x !== color.ox - x || rect.y !== color.oy - y ||
			rect.w !== color.w || rect.h !== color.h) throw new Error('Invalid street art or anchor: ' + name);
	}
	for (const name of ['tunnelWest', 'tunnelEast']) {
		const rect = bounds['survival:' + name]!;
		if (rect.x !== -64 || rect.y !== -140 || rect.w !== 128 || rect.h < 138) throw new Error('Station must cover the spawn');
	}
}
