import { EntityView, getRenderableBounds, mixDraw, mixLight } from '../../../client/mixins';
import { EntityFlags, Rect } from '../../../common/interfaces';
import * as art from '../../../generated/sprites';
import type { PaletteRenderable } from '../../../graphics/interfaces';
import { cityKeys } from '../shared/entities';

type Fixture = [sprite: PaletteRenderable, dx: number, dy: number, light?: ReturnType<typeof mixLight>];
const city: Record<keyof typeof cityKeys, Fixture> = {
	grocer: [art.maneGrocer, 81, 132],
	apothecary: [art.maneApothecary, 76, 137],
	tunnelWest: [art.maneViaductWest_2, 63, 107, mixLight(0x92644aff, 52, 58, 192, 154)],
	tunnelEast: [art.maneViaductEast_2, 63, 107, mixLight(0x92644aff, -52, 58, 192, 154)],
	shelf: [art.maneShelf, 33, 35],
	shopSign: [art.maneShopSign_2, 39, 57],
	bin: [art.maneBin, 13, 45],
	rug: [art.maneRug_2, 42, 25, mixLight(0x71412eff, 36, -22, 456, 360)],
	crack: [art.maneCrack_2, 28, 12],
	parapet: [art.maneParapet, 33, 30],
	railBreak: [art.maneRailBreak_2, 32, 12],
	till: [art.maneTill, 24, 45],
	tram: [art.maneTram, 63, 86],
	cart: [art.maneCart, 44, 52],
	streetlamp: [art.maneStreetlamp, 10, 72, mixLight(0x94613bff, 0, 48, 384, 300)],
	sandbags: [art.maneSandbags, 31, 28],
	rubble: [art.maneRubble_2, 20, 18],
	passage: [art.manePassage_2, 29, 46],
	poster: [art.manePoster, 37, 61],
	clock: [art.maneClock, 80, 157],
	ruin: [art.maneRuin, 72, 116],
	memorial: [art.maneMemorial, 37, 86],
};

const layer: EntityView = e => { e.groundLayer = !!(e.flags & EntityFlags.Decal); };
const names = Object.keys(cityKeys) as (keyof typeof cityKeys)[];
export const cityViews = names.map(name => {
	const [sprite, x, y, light] = city[name];
	return { key: cityKeys[name], parts: [mixDraw(sprite, x, y), layer, ...light ? [light] : []] };
});

export function checkCity(bounds: Record<string, Rect | undefined>) {
	for (const name of names) {
		const [sprite, x, y] = city[name];
		const rect = bounds[cityKeys[name]];
		const expected = getRenderableBounds(sprite, x, y);
		if (!rect || !sprite.color || !sprite.palettes?.[0]?.length || rect.x !== expected.x || rect.y !== expected.y ||
			rect.w !== expected.w || rect.h !== expected.h) throw new Error('Invalid street art or anchor: ' + name);
	}
	for (const name of [cityKeys.tunnelWest, cityKeys.tunnelEast]) {
		const rect = bounds[name]!;
		if (rect.x !== -63 || rect.y !== -107 || rect.w !== 126 || rect.h !== 107) throw new Error('Arch must cover the spawn');
	}
}
