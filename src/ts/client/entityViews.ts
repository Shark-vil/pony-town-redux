import * as sprites from '../generated/sprites';
import { modeViews } from '../modes/client';
import { Rect } from '../common/interfaces';
import { PaletteRenderable, ColorShadow, ColorExtra } from '../graphics/interfaces';
import { WATER_FPS, WATER_HEIGHT } from '../common/constants';
import { WHITE } from '../common/colors';
import { CLOUD_SHADOW_COLOR } from './colors';
import {
	mixDrawSpider, AnimatedRenderable, AnimatedRenderable1, mixDraw, mixPickable,
	mixLight, mixLightSprite, mixDrawShadow, mixAnimation, mixBobbing, mixDrawWall, mixDrawRain, mixDrawSeasonal,
	mixDrawWindow, mixDrawDirectionSign, EntityView, withBounds
} from './mixins';
import { times, repeat, flatten } from '../common/utils';
import { getR, getG, getB, lerpColors, withAlphaFloat } from '../common/color';
import { rect } from '../common/rect';
import { toScreenX, toScreenYWithZ } from '../common/positionUtils';
import { fabricDraw, snowCap, storageBox, cabinet, verticalTable, softFurniture } from './furnitureSprites';

// Keys refer to the shared catalog. Only common/entities assigns network IDs.
export const entityViews = new Map<string, EntityView[]>();

function view(name: string, ...parts: EntityView[]) {
	if (entityViews.has(name)) throw new Error('Duplicate entity view: ' + name);
	entityViews.set(name, parts);
}

function mixCover(x: number, y: number, w: number, h: number): EntityView {
	const bounds = rect(x, y, w, h);
	return base => base.coverBounds = bounds;
}

function caster(height: number): EntityView {
	return base => base.casterHeight = height;
}

function centered(name: string, sprite: PaletteRenderable, palette = 0, ...parts: EntityView[]) {
	doodad(name, sprite, Math.floor(sprite.color!.w / 2), sprite.color!.h - 1, palette, ...parts);
}

function decal(name: string, sprite: PaletteRenderable, palette = 0, ...parts: EntityView[]) {
	doodad(name, sprite, Math.floor((sprite.color!.w + sprite.color!.ox) / 2), sprite.color!.oy, palette, ...parts);
}

function doodad(name: string, sprite: PaletteRenderable, ox: number, oy: number, palette = 0, ...parts: EntityView[]) {
	view(name, mixDraw(sprite, ox, oy, palette), ...parts);
}

function leafPiles(name: string, sprite: PaletteRenderable, ox: number, oy: number) {
	sprite.palettes!.forEach((_, i) => doodad(name + '-' + i, sprite, ox, oy, i));
}

// House

const thatch = [0x946a26ff, 0x9e7431ff, 0xbd934dff, 0xddb75fff, 0xf2d26aff];
const snow = [0x778aaaff, 0x91a7c6ff, 0xb3c9dfff, 0xdcebf6ff, 0xf6fdffff];
const snowHouse = { ...sprites.house, palettes: sprites.house.palettes &&
	sprites.house.palettes.map(p => p.map(c => snow[thatch.indexOf(c)] || c)) };
view('house',
	mixDrawSeasonal({ summer: { sprite: sprites.house, dx: 79, dy: 186, palette: 0 }, winter: { sprite: snowHouse } }),
	caster(128));
view('window-1', base => base.aperture = true, mixDrawWindow(sprites.window_1, 21, 53, 0, 3, 0, 3, 1));
doodad('picture-1', sprites.picture_1, 15, 54, 0);
doodad('picture-2', sprites.picture_1, 15, 54, 1);

// Furniture

const cushionPickable = mixPickable(32, 39);
view('cushion-1', fabricDraw('cushion', sprites.cushion_1, 16, 0, 0), cushionPickable);
view('cushion-2', fabricDraw('cushion', sprites.cushion_1, 16, 0, 1), cushionPickable);
view('cushion-3', fabricDraw('cushion', sprites.cushion_1, 16, 0, 2), cushionPickable);
doodad('bookshelf', sprites.bookshelf, 28, 81, 0);

// Boat and pier

const waterBobbing = mixBobbing(WATER_FPS, WATER_HEIGHT);
doodad('boat', sprites.boat, 95, 4, 0);
doodad('boat-bob', sprites.boat, 95, 18, 0, waterBobbing);
doodad('boat-front-bob', sprites.boat_front, 71, 16, 0, waterBobbing);
doodad('boat-sail', sprites.boat_sail, 77, 173, 0, mixCover(-8, -130, 70, 116));
doodad('rope', sprites.boat_rope, 5, 19, 0, mixPickable(31, 58));
doodad('rope-rack', sprites.rope_rack, 11, 34, 0);
doodad('boat-rope-bob', sprites.boat_rope, 5, 19, 0, waterBobbing);
view('boat-wake', mixAnimation(sprites.boat_wake, WATER_FPS, 93, 0, { useGameTime: true }));
view('pier-leg', mixAnimation(sprites.pier_leg, WATER_FPS, 10, -14));
const plankPal = 1;
doodad('plank-1', sprites.plank_1, 39, -2, plankPal);
doodad('plank-2', sprites.plank_2, 39, -2, plankPal);
doodad('plank-3', sprites.plank_3, 39, -2, plankPal);
doodad('plank-4', sprites.plank_4, 39, -2, plankPal);
doodad('plank-short-1', sprites.plank_short_1, 21, -2, plankPal);
doodad('plank-short-2', sprites.plank_short_2, 21, -2, plankPal);
doodad('plank-short-3', sprites.plank_short_3, 21, -2, plankPal);
view('plank-shadow', mixDrawShadow(sprites.plank_shadow, 39, -12));
view('plank-shadow-2', mixDrawShadow(sprites.plank_shadow2, 39, -12));
view('plank-shadow-short', mixDrawShadow(sprites.plank_shadow_short, 21, -12));

// Food

const applePickable = mixPickable(29, 47);
centered('apple', sprites.apple_1, 0, applePickable);
centered('apple-2', sprites.apple_2, 0, applePickable);
centered('apple-green', sprites.apple_1, 1, applePickable);
centered('apple-green-2', sprites.apple_2, 1, applePickable);
const orangePickable = mixPickable(29, 46);
centered('orange', sprites.orange_1, 0, orangePickable);
centered('orange-2', sprites.orange_2, 0, orangePickable);
centered('pear', sprites.pear, 0, mixPickable(30, 48));
centered('banana', sprites.banana, 0, mixPickable(30, 44));
const lemonPickable = mixPickable(31, 45);
centered('lemon', sprites.lemon_1, 0, lemonPickable);
centered('lime', sprites.lemon_1, 1, lemonPickable);
const carrotPalette = 1;
doodad('carrot-1', sprites.carrot_1, 4, 9, carrotPalette);
doodad('carrot-1b', sprites.carrot_1b, 4, 9, carrotPalette);
doodad('carrot-2', sprites.carrot_2, 4, 9, carrotPalette);
doodad('carrot-2b', sprites.carrot_2b, 4, 9, carrotPalette);
doodad('carrot-3', sprites.carrot_3, 4, 9, carrotPalette);
doodad('carrot-4', sprites.carrot_4, 4, 9, carrotPalette);
doodad('carrot-held', sprites.carrot_hold, 8, 4, carrotPalette, mixPickable(32, 44));
const grapesPickable = mixPickable(32, 54);
centered('grape-purple', sprites.grapes_one, 0, mixPickable(29, 43));
centered('grape-green', sprites.grapes_one, 1, mixPickable(29, 43));
doodad('grapes-purple-1', sprites.grapes_1, 5, 15, 0, grapesPickable);
doodad('grapes-purple-2', sprites.grapes_2, 5, 15, 0, grapesPickable);
doodad('grapes-purple-3', sprites.grapes_3, 5, 15, 0, grapesPickable);
doodad('grapes-purple-4', sprites.grapes_4, 5, 15, 0, grapesPickable);
doodad('grapes-purple-5', sprites.grapes_5, 5, 15, 0, grapesPickable);
doodad('grapes-purple-6', sprites.grapes_6, 5, 15, 0, grapesPickable);
doodad('grapes-purple-7', sprites.grapes_7, 5, 15, 0, grapesPickable);
doodad('grapes-green-1', sprites.grapes_1, 5, 15, 1, grapesPickable);
doodad('grapes-green-2', sprites.grapes_2, 5, 15, 1, grapesPickable);
doodad('grapes-green-3', sprites.grapes_3, 5, 15, 1, grapesPickable);
doodad('grapes-green-4', sprites.grapes_4, 5, 15, 1, grapesPickable);
doodad('grapes-green-5', sprites.grapes_5, 5, 15, 1, grapesPickable);
doodad('grapes-green-6', sprites.grapes_6, 5, 15, 1, grapesPickable);
doodad('grapes-green-7', sprites.grapes_7, 5, 15, 1, grapesPickable);
centered('mango', sprites.mango, 0, mixPickable(31, 46));
centered('candy-cane-1', sprites.candy_cane_1, 0, mixPickable(31, 46));
centered('candy-cane-2', sprites.candy_cane_2, 0, mixPickable(31, 49));
centered('cookie', sprites.cookie, 0, mixPickable(31, 46));
centered('cookie-pony', sprites.cookie_pony, 0, mixPickable(30, 45));
doodad('cookie-table', sprites.cookie_table_1, 13, 28, 0);
doodad('cookie-table-2', sprites.cookie_table_2, 13, 28, 0);
doodad('letter', sprites.letter, 4, 10, 0, mixPickable(30, 50));
doodad('rose', sprites.rose, 8, 1, 0, mixPickable(30, 41));
doodad('hammer', sprites.hammer, 8, 10, 0, mixPickable(25, 46));
doodad('shovel', sprites.shovel, 16, 6, 0, mixPickable(29, 42));

// Tools

const mirrorTool: EntityView = (base, input) => {
	if (!input || input.buildDirection !== 1) return;
	const draw = base.draw;
	if (draw) base.draw = function (batch, options) {
		batch.save();
		batch.translate(2 * toScreenX(this.x), 0);
		batch.scale(-1, 1);
		draw.call(this, batch, options);
		batch.restore();
	};
};
doodad('rake', sprites.rake, 16, 6, 0, mirrorTool, mixPickable(30, 42));
doodad('pickaxe', sprites.pickaxe, 10, 8, 0, mirrorTool, mixPickable(28, 42));
doodad('broom', sprites.broom, 16, 6, 0, mixPickable(27, 42));
doodad('saw', sprites.saw, 10, 7, 0, mixPickable(26, 47));

// Lanterns

const jackoLightColor = 0x80281eff;
const jackoLanternPickable = mixPickable(31, 52);
centered('jacko-lantern-off', sprites.jacko_lantern_off, 0, jackoLanternPickable);
centered('jacko-lantern-on',
	sprites.jacko_lantern_on,
	0,
	jackoLanternPickable,
	mixLight(jackoLightColor, 0, 0, 192, 144),
	mixLightSprite(sprites.jacko_lantern_light, WHITE, 6, 9));
centered('jacko-lantern',
	sprites.jacko_lantern_on,
	0,
	jackoLanternPickable,
	mixLight(jackoLightColor, 0, 0, 192, 144),
	mixLightSprite(sprites.jacko_lantern_light, WHITE, 6, 9));
const lanternLightSprite: AnimatedRenderable1 = {
	frames: sprites.lantern_light.frames,
};
const lanternPickable = mixPickable(31, 53);
view('lantern-on',
	mixAnimation(sprites.lantern, 12, 4, 13, { lightSprite: lanternLightSprite }),
	mixLight(0x916a32ff, 0, 0, 384, 288),
	lanternPickable);
view('lantern-on-wall',
	mixAnimation(sprites.lantern, 12, 4, 13 + 24, { lightSprite: lanternLightSprite }),
	mixLight(0x916a32ff, 0, 0, 384, 288));
view('lantern-on-table',
	mixAnimation(sprites.lantern, 12, 4, 13 + 14, { lightSprite: lanternLightSprite }),
	mixLight(0x916a32ff, 0, 0, 384, 288));
doodad('candy', sprites.candy, 4, 2, 0);

// Eggs

centered('egg-1-0', sprites.egg_1, 0);
centered('egg-1-1', sprites.egg_1, 1);
centered('egg-1-2', sprites.egg_1, 2);
centered('egg-2-0', sprites.egg_2, 0);
centered('egg-3-0', sprites.egg_3, 0);
centered('egg-3-1', sprites.egg_3, 3);
centered('egg-3-2', sprites.egg_3, 4);
centered('egg-4-0', sprites.egg_4, 0);
centered('egg-5-0', sprites.egg_5, 0);
centered('egg-5-1', sprites.egg_5, 8);
centered('egg-6-0', sprites.egg_6, 0);
centered('egg-6-1', sprites.egg_6, 5);
centered('egg-7-0', sprites.egg_7, 0);
centered('egg-7-1', sprites.egg_7, 6);
centered('egg-8-0', sprites.egg_8, 0);
centered('egg-8-1', sprites.egg_8, 7);
centered('egg-9-0', sprites.egg_9, 0);
centered('egg-10-0', sprites.egg_10, 0);
centered('egg-11-0', sprites.egg_11, 0);
centered('egg-12-0', sprites.egg_12, 0);
centered('egg-13-0', sprites.egg_13, 0);
centered('egg-14-0', sprites.egg_14, 0);
centered('egg-14-1', sprites.egg_14, 1);
centered('egg-14-2', sprites.egg_14, 2);
centered('egg-15-0', sprites.egg_15, 0);
centered('egg-15-1', sprites.egg_15, 3);
centered('egg-15-2', sprites.egg_15, 4);
centered('egg-16-0', sprites.egg_16, 0);
centered('egg-16-1', sprites.egg_16, 8);
centered('egg-17-0', sprites.egg_17, 0);
centered('egg-17-1', sprites.egg_17, 5);
centered('egg-18-0', sprites.egg_18, 0);
centered('egg-18-1', sprites.egg_18, 7);
centered('egg-19-0', sprites.egg_19, 0);
centered('egg-20-0', sprites.egg_20, 0);
centered('egg-21-0', sprites.egg_21, 0);
centered('egg-22-0', sprites.egg_22, 0);
centered('egg-23-0', sprites.egg_23, 0);
const eggBasketPickable = mixPickable(31, 53);
doodad('egg-basket-1', sprites.egg_basket_1, 6, 13, 0, eggBasketPickable);
doodad('egg-basket-2', sprites.egg_basket_2, 6, 13, 0, eggBasketPickable);
doodad('egg-basket-3', sprites.egg_basket_3, 6, 13, 0, eggBasketPickable);
doodad('egg-basket-4', sprites.egg_basket_4, 6, 13, 0, eggBasketPickable);
doodad('basket-bin', sprites.basket_bin, 21, 31, 0);

// Signs

const signPickable = mixPickable(32, 62);
const signParts = [signPickable, caster(24)];
view('sign',
	mixDrawSeasonal({
		summer: { sprite: sprites.sign_1, dx: 12, dy: 24, palette: 0 },
		winter: { sprite: sprites.sign_winter, dx: 12, dy: 24, palette: 0 },
	}),
	...signParts);
doodad('sign-quest', sprites.sign_2, 12, 24, 0, ...signParts);
doodad('sign-question', sprites.sign_4, 12, 24, 0, ...signParts);
doodad('sign-donate', sprites.sign_3, 12, 24, 0, ...signParts);
doodad('sign-debug', sprites.sign_4, 12, 24, 0, ...signParts);
decal('tile', sprites.tile);
view('direction-sign', mixDrawDirectionSign());

// Containers

const boxPickable = mixPickable(32, 72);
const boxParts = [boxPickable, caster(32)];
doodad('box', sprites.box_empty, 16, 32, 0, snowCap(26, 32), ...boxParts);
doodad('box-lanterns', sprites.box_lanterns, 16, 32, 0, ...boxParts);
doodad('box-baskets', sprites.box_baskets, 16, 32, 0, ...boxParts);
doodad('box-fruits', sprites.box_fruits, 16, 32, 0, ...boxParts);
doodad('box-gifts', sprites.box_gifts, 16, 32, 0, boxPickable);
const toolboxParts = [caster(22), mixPickable(31, 60)];
doodad('toolbox-empty', sprites.toolbox_empty, 16, 22, 0, ...toolboxParts);
doodad('toolbox-full', sprites.toolbox_full, 16, 22, 0, ...toolboxParts);
doodad('barrel', sprites.barrel, 13, 27, 0, snowCap(18, 27));
doodad('bench-1', sprites.bench_1, 37, 20, 0, caster(20));
doodad('bench-seat', sprites.bench_seat, 37, 0);
doodad('bench-back', sprites.bench_back, 37, 22, 0, caster(22));
doodad('bench-seat-h', sprites.bench_seath, 11, 0);
doodad('bench-back-h', sprites.bench_backh, 9, 84, 0, caster(84));
doodad('bench-back-h2', sprites.bench_backh2, 6, 84, 0, caster(84));
doodad('table-1', sprites.table_1, 14, 34, 0, caster(34));
doodad('table-2', sprites.table_2, 24, 29, 0, caster(29));
doodad('table-3', sprites.table_3, 24, 21, 0, caster(21));
doodad('wall-map', sprites.wall_map, 20, 51, 0);
doodad('crate-1a', sprites.crate_1, 16, 45, 0, snowCap(24, 45));
doodad('crate-1b', sprites.crate_1, 16, 45, 1, snowCap(24, 45));
doodad('crate-1a-high', sprites.crate_1, 16, 45 + 25, 0);
doodad('crate-1b-high', sprites.crate_1, 16, 45 + 25, 1);
view('crate-2a', storageBox(0));
view('crate-2b', storageBox(1));
doodad('crate-3a', sprites.crate_3, 15, 23, 0);
view('crate-3b', storageBox(1, true));

// Walls

function walls(name: string, full: ColorExtra[], half: ColorExtra[]) {
	function wall(suffix: string, i: number, x: number, y: number) {
		view(name + '-' + suffix, mixDrawWall(full[i], half[i], x, y, y - 63, i));
		view(name + '-' + suffix + '-short', mixDrawWall(full[i], half[i], x, y, y - 63, i, true));
	}
	wall('h', 16, 12, 81);
	wall('v', 17, 4, 84);
	view(name + '-cut-l', mixDrawWall(full[18], half[16], 12, 81, 18, 16, true));
	view(name + '-cut-r', mixDrawWall(full[19], half[16], 12, 81, 18, 16, true));
	for (let i = 0; i < 16; i++) wall((i < 10 ? '0' : '') + i, i, 4, 81);
}

walls('wall', sprites.wall_wood_full, sprites.wall_wood_half);
walls('wall-stone', sprites.wall_stone_full, sprites.wall_stone_half);
doodad('rock', sprites.rock_1, 15, 20, 0);
doodad('rock-2', sprites.rock_2, 11, 11, 0, snowCap(11, 11));
doodad('rock-3', sprites.rock_3, 10, 11, 0, snowCap(11, 11));
doodad('rockb', sprites.rock_1, 15, 20, 1);
doodad('rock-2b', sprites.rock_2, 11, 11, 1);
doodad('rock-3b', sprites.rock_3, 10, 11, 1);

// Rocks

const waterRockFPS = WATER_FPS;
view('water-rock-1', mixAnimation(sprites.water_rock_1, waterRockFPS, 10, 12));
view('water-rock-2', mixAnimation(sprites.water_rock_2, waterRockFPS, 11, 8));
view('water-rock-3', mixAnimation(sprites.water_rock_3, waterRockFPS, 12, 9));
view('water-rock-4', mixAnimation(sprites.water_rock_4, waterRockFPS, 11, 12));
view('water-rock-5', mixAnimation(sprites.water_rock_5, waterRockFPS, 11, 11));
view('water-rock-6', mixAnimation(sprites.water_rock_6, waterRockFPS, 13, 11));
view('water-rock-7', mixAnimation(sprites.water_rock_7, waterRockFPS, 10, 10));
view('water-rock-8', mixAnimation(sprites.water_rock_8, waterRockFPS, 11, 9));
view('water-rock-9', mixAnimation(sprites.water_rock_9, waterRockFPS, 10, 15));
view('water-rock-10', mixAnimation(sprites.water_rock_10, waterRockFPS, 10, 12));
view('water-rock-11', mixAnimation(sprites.water_rock_11, waterRockFPS, 10, 13));
doodad('stone-wall-full', sprites.stone_wall_full, 38, 22, 0);
view('stone-wall-pole-1',
	mixDrawSeasonal({
		summer: { sprite: sprites.stone_wall_pole1, dx: 7, dy: 20, palette: 0 },
		winter: { sprite: sprites.stone_wall_winter_pole1, dx: 8, dy: 21, palette: 0 },
	}));
view('stone-wall-beam-h-1',
	mixDrawSeasonal({
		summer: { sprite: sprites.stone_wall_horizontal1, dx: 25, dy: 17, palette: 0 },
		winter: { sprite: sprites.stone_wall_winter_horizontal1, dx: 25, dy: 20, palette: 0 },
	}));
view('stone-wall-beam-v-1',
	mixDrawSeasonal({
		summer: { sprite: sprites.stone_wall_vertical1, dx: 5, dy: 8, palette: 0 },
		winter: { sprite: sprites.stone_wall_winter_vertical1, dx: 5, dy: 8, palette: 0 },
	}));

// Fences

function woodenFencePole(name: string, sprite: PaletteRenderable, spriteWinter: PaletteRenderable) {
	view(name,
		mixDrawSeasonal({
				summer: { sprite: sprite, dx: 4, dy: 25, palette: 0 },
				winter: { sprite: spriteWinter, dx: 4, dy: 26, palette: 0 },
			}),
		caster(18));
}
function woodenFenceBeamH(name: string, sprite: PaletteRenderable, spriteWinter: PaletteRenderable) {
	view(name,
		mixDrawSeasonal({
				summer: { sprite: sprite, dx: 12, dy: 21, palette: 0 },
				winter: { sprite: spriteWinter, dx: 12, dy: 23, palette: 0 },
			}),
		caster(18));
}
function woodenFenceBeamV(name: string, sprite: PaletteRenderable, spriteWinter: PaletteRenderable) {
	view(name,
		mixDrawSeasonal({
				summer: { sprite: sprite, dx: 2, dy: 18, palette: 0 },
				winter: { sprite: spriteWinter, dx: 2, dy: 18, palette: 0 },
			}),
		caster(18));
}
doodad('spawn-pole', sprites.wooden_fence_pole1, 4, 25, 1);
doodad('route-pole', sprites.route_pole, 2, 14, 1);
woodenFencePole('wooden-fence-pole-1',
	sprites.wooden_fence_pole1, sprites.wooden_fence_winter_pole1);
woodenFencePole('wooden-fence-pole-2',
	sprites.wooden_fence_pole2, sprites.wooden_fence_winter_pole2);
woodenFencePole('wooden-fence-pole-3',
	sprites.wooden_fence_pole3, sprites.wooden_fence_winter_pole3);
woodenFencePole('wooden-fence-pole-4',
	sprites.wooden_fence_pole4, sprites.wooden_fence_winter_pole4);
woodenFencePole('wooden-fence-pole-5',
	sprites.wooden_fence_pole5, sprites.wooden_fence_winter_pole5);
woodenFenceBeamH('wooden-fence-beam-h-1',
	sprites.wooden_fence_horizontal1, sprites.wooden_fence_winter_horizontal1);
woodenFenceBeamH('wooden-fence-beam-h-2',
	sprites.wooden_fence_horizontal2, sprites.wooden_fence_winter_horizontal2);
woodenFenceBeamH('wooden-fence-beam-h-3',
	sprites.wooden_fence_horizontal3, sprites.wooden_fence_winter_horizontal3);
woodenFenceBeamH('wooden-fence-beam-h-4',
	sprites.wooden_fence_horizontal4, sprites.wooden_fence_winter_horizontal4);
woodenFenceBeamH('wooden-fence-beam-h-5',
	sprites.wooden_fence_horizontal5, sprites.wooden_fence_winter_horizontal5);
woodenFenceBeamH('wooden-fence-beam-h-6',
	sprites.wooden_fence_horizontal6, sprites.wooden_fence_winter_horizontal6);
woodenFenceBeamV('wooden-fence-beam-v-1',
	sprites.wooden_fence_vertical1, sprites.wooden_fence_winter_vertical1);
woodenFenceBeamV('wooden-fence-beam-v-2',
	sprites.wooden_fence_vertical2, sprites.wooden_fence_winter_vertical2);
woodenFenceBeamV('wooden-fence-beam-v-3',
	sprites.wooden_fence_vertical3, sprites.wooden_fence_winter_vertical3);
view('fence-1',
	mixDrawSeasonal({
		summer: { sprite: sprites.fence_1, dx: 40, dy: 25, palette: 0 },
		winter: { sprite: sprites.fence_winter_1, dx: 40, dy: 25, palette: 0 },
	}),
	mixPickable(30, 62));
view('fence-2',
	mixDrawSeasonal({
		summer: { sprite: sprites.fence_2, dx: 72, dy: 25, palette: 0 },
		winter: { sprite: sprites.fence_winter_2, dx: 72, dy: 25, palette: 0 },
	}));
view('fence-3',
	mixDrawSeasonal({
		summer: { sprite: sprites.fence_3, dx: 104, dy: 25, palette: 0 },
		winter: { sprite: sprites.fence_winter_3, dx: 104, dy: 25, palette: 0 },
	}));

// Rain

const rainColor = 0xffffff77;
view('rain', mixAnimation(sprites.rain, 12, 16, 512, { color: rainColor }));
view('raindrop', mixAnimation(sprites.raindrop, 12, 4, 0, { color: rainColor }));
view('weather-rain', mixDrawRain());

// Flowers

decal('flower-1', sprites.flower_1);
decal('flower-2', sprites.flower_2);
decal('flower-3', sprites.flower_3);
decal('flowers-1', sprites.flower_patch1);
decal('flowers-2', sprites.flower_patch2);
decal('flowers-3', sprites.flower_patch3);
decal('flowers-4', sprites.flower_patch4);
decal('flowers-5', sprites.flower_patch5);
decal('flowers-6', sprites.flower_patch6);
decal('flowers-7', sprites.flower_patch7);
decal('flower-3-pickable', sprites.flower_3, 0);
decal('flower-pick', sprites.flower_pick, 0, mixPickable(31, 39));
decal('clover-1', sprites.clover_1);
decal('clover-2', sprites.clover_2);
decal('clover-3', sprites.clover_3);
decal('clover-4', sprites.clover_5);
decal('four-leaf-clover', sprites.clover_4, 0);
decal('clovers-3', sprites.clover_patch3);
decal('clovers-4', sprites.clover_patch4);
decal('clovers-5', sprites.clover_patch5);
decal('clovers-6', sprites.clover_patch6);
decal('clovers-7', sprites.clover_patch7);
doodad('clover-pick', sprites.clover_mouth, 5, 0, 0, mixPickable(29, 39));
doodad('clover-pick-2', sprites.clover_pick, 5, 0, 0, mixPickable(31, 39));
decal('leaves-1', sprites.leaves_1);
decal('leaves-2', sprites.leaves_2);
decal('leaves-3', sprites.leaves_3);
decal('leaves-4', sprites.leaves_4);
decal('leaves-5', sprites.leaves_5);
leafPiles('leafpile-small', sprites.leafpile_small, 18, 16);
leafPiles('leafpile-stick', sprites.leafpile_stick, 18, 16);
leafPiles('leafpile-medium', sprites.leafpile_medium, 35, 23);
leafPiles('leafpile-mediumalt', sprites.leafpile_mediumalt, 35, 23);
leafPiles('leafpile-big', sprites.leafpile_big, 43, 34);
leafPiles('leafpile-bigstick', sprites.leafpile_bigstick, 43, 34);

// Gifts

const giftPickable = mixPickable(32, 52);
const giftOffsetX = 7;
const giftOffsetY = 15;
doodad('gift-1', sprites.gift_1, giftOffsetX, giftOffsetY, 0, giftPickable);
doodad('gift-2', sprites.gift_2, giftOffsetX, giftOffsetY, 0, giftPickable);
doodad('gift-3', sprites.gift_2, giftOffsetX, giftOffsetY, 1, giftPickable);
doodad('giftpile-sign', sprites.giftpile_sign, 47, 39, 0);
doodad('giftpile-tree', sprites.giftpile_tree, 42, 21, 0);
doodad('giftpile-pine', sprites.giftpile_pine, 56, 24, 0);
doodad('giftpile-1', sprites.giftpile_1, 28, 26, 0, caster(26));
doodad('giftpile-2', sprites.giftpile_2, 30, 27, 0, caster(27));
doodad('giftpile-3', sprites.giftpile_3, 29, 23, 0, caster(23));
doodad('giftpile-4', sprites.giftpile_4, 26, 16, 0, caster(16));
doodad('giftpile-5', sprites.giftpile_5, 20, 20, 0, caster(20));
doodad('giftpile-6', sprites.giftpile_6, 19, 23, 0, caster(23));
doodad('giftpile-5-interactive', sprites.giftpile_5, 20, 20, 0, caster(20));
doodad('snowpony-1', sprites.snowpony_1, 13, 36, 0);
doodad('snowpony-2', sprites.snowpony_2, 16, 46, 0);
doodad('snowpony-3', sprites.snowpony_3, 20, 45, 0);
doodad('snowpony-4', sprites.snowpony_4, 20, 45, 0);
doodad('snowpony-5', sprites.snowpony_5, 20, 45, 0);
doodad('snowpony-6', sprites.snowpony_6, 12, 31, 0);
doodad('snowpony-7', sprites.snowpony_7, 12, 31, 0);
doodad('snowpony-8', sprites.snowpony_8, 12, 31, 0);
doodad('snowpony-9', sprites.snowpony_9, 12, 31, 0);
doodad('mistletoe', sprites.mistletoe, 5, 65);
doodad('holly', sprites.holly, 5, 25, 0);
decal('snowpile-tinier', sprites.snowpile_tinier);
decal('snowpile-tiny', sprites.snowpile_tiny);
doodad('snowpile-small', sprites.snowpile_small, 22, 15, 0);
doodad('snowpile-medium', sprites.snowpile_medium, 33, 20, 0);
doodad('snowpile-big', sprites.snowpile_big, 43, 28, 0);
decal('sandpile-tinier', sprites.snowpile_tinier, 1);
decal('sandpile-tiny', sprites.snowpile_tiny, 1);
doodad('sandpile-small', sprites.snowpile_small, 22, 15, 1);
doodad('sandpile-medium', sprites.snowpile_medium, 33, 20, 1);
doodad('sandpile-big', sprites.snowpile_big, 43, 28, 1);

// Pumpkins

const pumpkinOffOnSprites: AnimatedRenderable = {frames: [sprites.pumpkin_off.color, sprites.pumpkin_on.color],
	palette: sprites.pumpkin_on.palettes![0],
	shadow: sprites.pumpkin_on.shadow};
const pumpkinLightSprite: AnimatedRenderable1 = {frames: [undefined, sprites.pumpkin_light]};
const pumpkinPickable = mixPickable(26, 50);
const pumpkinParts = [pumpkinPickable, caster(15)];
const pumpkinDX = 11;
const pumpkinDY = 15;
const pumpkinAnimOff = [0];
const pumpkinAnimOn = [1];
doodad('pumpkin', sprites.pumpkin_default, pumpkinDX, pumpkinDY, 0, ...pumpkinParts);
doodad('jacko-off', sprites.pumpkin_off, pumpkinDX, pumpkinDY, 0, ...pumpkinParts);
doodad('jacko-on',
	sprites.pumpkin_on,
	pumpkinDX,
	pumpkinDY,
	0,
	...pumpkinParts,
	mixLight(jackoLightColor, 0, 0, 256, 192),
	mixLightSprite(sprites.pumpkin_light, WHITE, pumpkinDX, pumpkinDY));
view('jacko',
	mixAnimation(pumpkinOffOnSprites, 8, pumpkinDX, pumpkinDY, {
		lightSprite: pumpkinLightSprite,
		animations: [pumpkinAnimOff, pumpkinAnimOn],
	}),
	...pumpkinParts,
	mixLight(jackoLightColor, 0, 0, 256, 192));
doodad('tombstone-1', sprites.tombstone_1, 14, 18, 0);
doodad('tombstone-2', sprites.tombstone_2, 11, 27, 0);

// Torches

const torchDX = 4;
const torchDY = 34;
const torchSprites = sprites.torch2;
const torchAnimOff = [0];
const torchAnimOn = torchSprites.frames.map((_, i) => i).slice(1);
const torchUnlitSprite: PaletteRenderable = {
	color: torchSprites.frames[0],
	shadow: torchSprites.shadow,
	palettes: [torchSprites.palette],
};
const torchSpriteOn: AnimatedRenderable = {
	frames: torchSprites.frames.slice(1),
	shadow: torchSprites.shadow,
	palette: torchSprites.palette,
};
const torchLightSpriteOn: AnimatedRenderable1 = {
	frames: sprites.torch2_light.frames.slice(1),
};
doodad('torch-off', torchUnlitSprite, torchDX, torchDY, 0, caster(torchDY));
view('torch-on',
	mixAnimation(torchSpriteOn, 8, torchDX, torchDY, { lightSprite: torchLightSpriteOn }),
	caster(torchDY),
	mixLight(0x926923ff, 0, 0, 440, 332));
view('torch',
	mixAnimation(torchSprites, 8, torchDX, torchDY, {
		lightSprite: sprites.torch2_light,
		animations: [torchAnimOff, torchAnimOn],
	}),
	caster(torchDY),
	mixLight(0x926923ff, 0, 0, 440, 332));
view('poof',
	mixAnimation({
		frames: [...sprites.poof.frames, sprites.emptySprite2],
		palette: sprites.poof.palette
	}, 12, 13, 30, { repeat: false }));
view('poof-2',
	mixAnimation({
		frames: [...sprites.poof2.frames, sprites.emptySprite2],
		palette: sprites.poof2.palette
	}, 12, 50, 120, { repeat: false }));
view('splash',
	mixAnimation({
		frames: [...sprites.splash.frames, sprites.emptySprite2],
		palette: sprites.splash.palette
	}, 20, 25, 22, { repeat: false }));
const boopSplashFrames = [
	...repeat(3, sprites.emptySprite2),
	...sprites.splash_boop.frames,
	sprites.emptySprite2,
];
const boopSlashFps = 20;
const boopSlashDX = 11;
const boopSlashDY = 55;
view('boop-splash-right',
	mixAnimation({
		frames: boopSplashFrames,
		palette: sprites.splash_boop.palette
	}, boopSlashFps, boopSlashDX, boopSlashDY, { repeat: false }));
view('boop-splash-left',
	mixAnimation({
		frames: boopSplashFrames,
		palette: sprites.splash_boop.palette
	}, boopSlashFps, boopSlashDX, boopSlashDY, { repeat: false, flipped: true }));

// Critters

view('butterfly', mixAnimation(sprites.butterfly, 8, 5, 50));
view('firefly',
	mixAnimation(sprites.firefly, 24, 4, 44),
	mixLight(0x446a27ff, 0, 37, 128, 128),
	mixLightSprite(sprites.firefly_light, WHITE, 2, 40));
view('bat', mixAnimation(sprites.bat, 8, 10, 65));
view('spider', mixDrawSpider(sprites.spider, 2, 2));

// Cat

const cat = { ...sprites.cat, frames: [...sprites.cat.frames, sprites.emptySprite2] };
const catLight = { frames: [...sprites.cat_light.frames, sprites.emptySprite] };
const catSit = [9];
const catEnter = [0, 1, 1, 1, 2, 2, 2, 3, 3, 4, 4, 9];
const catExit = [9, 4, 4, 4, 5, 5, 5, 6, 6, 6, 7, 7, 8, 17];
const catBlink = [9, 10, 10, 9];
const catWag = [9, 11, 11, 12, 12, 13, 13, 14, 14, 14, 15, 15, 16, 16, 9];
view('cat',
	mixAnimation(cat, 24, 17, 39, {
		repeat: false,
		animations: [catSit, catEnter, catExit, catBlink, catWag],
		lightSprite: catLight,
	}),
	base => base.chatY = -5);

// Bunny

const bunnySit = [7];
const bunnyWalk = [0, 1, 2, 3, 4, 5, 6];
const bunnyBlink = [7, 8, ...repeat(35, 7)];
const bunnyClean = [7, 9, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, ...repeat(30, 7)];
const bunnyLook = [7, 9, 25, 26, 27, 28, 29, 30, 31, 32, 33, 9, ...repeat(30, 7)];
view('bunny',
	mixAnimation(sprites.bunny, 14, 12, 23, {
		animations: [bunnySit, bunnyWalk, bunnyBlink, bunnyClean, bunnyLook],
	}));
const spritesEyes: AnimatedRenderable = {
	frames: [sprites.emptySprite2],
	palette: sprites.defaultPalette,
};
view('eyes',
	mixAnimation(spritesEyes, 24, 16, 8, {
		repeat: false,
		animations: [[9], [10]],
		lightSprite: catLight,
	}));

// Ghosts

const ghostSprite: AnimatedRenderable = {
	frames: [
		sprites.emptySprite2,
		...sprites.ghost1.frames,
	],
	palette: sprites.ghost1.palette,
};
const ghostHoovesSprite: AnimatedRenderable = {
	frames: [
		sprites.emptySprite2,
		...sprites.ghost1_hooves.frames,
		...repeat(17, sprites.emptySprite2),
	],
	palette: sprites.ghost1_hooves.palette,
};
const ghostLightSprite: AnimatedRenderable1 = {
	frames: [
		sprites.emptySprite,
		...sprites.ghost1_light.frames,
	],
};
const ghostHoovesLightSprite: AnimatedRenderable1 = {
	frames: [
		sprites.emptySprite,
		...sprites.ghost1_hooves_light.frames,
	],
};
const ghostFPS = 20;
const ghostDX = 28;
const ghostDYBase = 40;
const ghostDY = [ghostDYBase, ghostDYBase + 7];
const ghostColor = withAlphaFloat(WHITE, 0.7);
const ghostLightColor = 0x777777ff;
const ghostNone = [0];
const ghostAnim1 = [
	0,
	1, 1,
	2, 2,
	3, 3,
	4, 4,
	5, 5,
	6, 6,
	7, 7,
	8, 8,
	...repeat(10, 9),
	10,
	...repeat(3, 11),
	12,
	...repeat(14, 13),
	14, 14,
	...repeat(10, 15),
	16,
	17,
	18,
	19,
	20,
	0,
];
const ghostAnim2 = [
	0,
	21, 21,
	22, 22,
	23, 23,
	24, 24,
	25, 25,
	...repeat(10, 26),
	27,
	28,
	...repeat(4, 29),
	30,
	31,
	32,
	...repeat(10, 33),
	34,
	35,
	36,
	37,
	0,
];
const ghostAnim3 = [
	0,
	38, 38,
	39, 39,
	40, 40,
	41, 41,
	42, 42,
	43, 43,
	44, 44,
	45, 45,
	46, 46,
	47, 47,
	48, 48,
	...repeat(10, 49),
	50,
	51, 51,
	52, 52,
	53, 53,
	54, 54,
	55, 55,
	56, 56,
	57, 57,
	58,
	59,
	60,
	61,
	62,
	63,
	64,
	65,
	66,
	67,
	0,
];
const createGhost = (tomb: number) => {
	const anim = mixAnimation(ghostSprite, ghostFPS, ghostDX, ghostDY[tomb], {
		color: ghostColor,
		repeat: false,
		animations: [ghostNone, ghostAnim1, ghostAnim2, ghostAnim3],
		lightSprite: ghostLightSprite,
	});

	view(`ghost-${tomb + 1}`,
		anim,
		base => base.lightSpriteColor = ghostLightColor);
};
const createGhostHooves = (tomb: number) => {
	const anim = mixAnimation(ghostHoovesSprite, ghostFPS, ghostDX, ghostDY[tomb], {
		color: ghostColor,
		repeat: false,
		animations: [ghostNone, ghostAnim1, ghostAnim2, ghostAnim3],
		lightSprite: ghostHoovesLightSprite,
	});

	view(`ghost-hooves-${tomb + 1}`,
		anim,
		base => base.lightSpriteColor = ghostLightColor);
};
createGhost(0);
createGhost(1);
createGhostHooves(0);
createGhostHooves(1);

// Clouds

const cloudSprite = sprites.cloud.shadow;
view('cloud', mixDrawShadow(sprites.cloud, Math.floor(cloudSprite.w / 2), cloudSprite.h, CLOUD_SHADOW_COLOR));

// Vegetation

function fallLeaves(sprite: PaletteRenderable) {
	const palettes = sprite.palettes;
	if (!palettes || !palettes[0]) return sprite;
	return { ...sprite, palettes: [palettes[0].map((color, i) => i ? lerpColors(color, 0xdb652bff, .55) : color)] };
}
view('large-leafed-bush-1',
	mixDrawSeasonal({
		summer: { sprite: sprites.large_leafed_bush_1, dx: 17, dy: 23, palette: 0 },
		autumn: { sprite: fallLeaves(sprites.large_leafed_bush_1) },
		winter: { palette: 1 },
	}));
view('large-leafed-bush-2',
	mixDrawSeasonal({
		summer: { sprite: sprites.large_leafed_bush_2, dx: 17, dy: 23, palette: 0 },
		autumn: { sprite: fallLeaves(sprites.large_leafed_bush_2) },
		winter: { palette: 1 },
	}));
view('large-leafed-bush-3',
	mixDrawSeasonal({
		summer: { sprite: sprites.large_leafed_bush_3, dx: 12, dy: 17, palette: 0 },
		winter: { palette: 1 },
	}));
view('large-leafed-bush-4',
	mixDrawSeasonal({
		summer: { sprite: sprites.large_leafed_bush_4, dx: 12, dy: 17, palette: 0 },
		winter: { palette: 1 },
	}));

// Cliffs and caves

function cliffOffset(name: string, sprite: PaletteRenderable, dx: number, dy: number) {
	view(name, mixDrawSeasonal({
		summer: { sprite, dx, dy, palette: 0 },
		autumn: { palette: 1 },
		winter: { palette: 2 },
	}));
}

function cliff(name: string, sprite: PaletteRenderable) {
	cliffOffset(name, sprite, Math.floor((sprite.color!.w + sprite.color!.ox) / 2), sprite.color!.oy);
}
cliff('cliff-sw', sprites.cliffs_grass_sw);
cliff('cliff-se', sprites.cliffs_grass_se);
cliff('cliff-s1', sprites.cliffs_grass_s1);
cliff('cliff-s2', sprites.cliffs_grass_s2);
cliff('cliff-s3', sprites.cliffs_grass_s3);
cliff('cliff-sb', sprites.cliffs_grass_sb);
cliff('cliff-sb-entrance', sprites.cliffs_grass_sb);
cliff('cliff-top-nw', sprites.cliffs_grass_top_nw);
cliff('cliff-top-n', sprites.cliffs_grass_top_n);
cliff('cliff-top-ne', sprites.cliffs_grass_top_ne);
cliffOffset('cliff-top-w', sprites.cliffs_grass_top_w, 16, 0);
cliff('cliff-top-e', sprites.cliffs_grass_top_e);
cliff('cliff-top-sw', sprites.cliffs_grass_top_sw);
cliff('cliff-top-se', sprites.cliffs_grass_top_se);
cliff('cliff-top-s1', sprites.cliffs_grass_top_s1);
cliff('cliff-top-s2', sprites.cliffs_grass_top_s2);
cliff('cliff-top-s3', sprites.cliffs_grass_top_s3);
cliff('cliff-top-sb', sprites.cliffs_grass_top_sb);
cliff('cliff-mid-s1', sprites.cliffs_grass_mid_s1);
cliff('cliff-mid-s2', sprites.cliffs_grass_mid_s2);
cliff('cliff-mid-s3', sprites.cliffs_grass_mid_s3);
cliff('cliff-mid-sb', sprites.cliffs_grass_mid_sb);
cliff('cliff-mid-sw1', sprites.cliffs_grass_mid_sw1);
cliff('cliff-mid-se1', sprites.cliffs_grass_mid_se1);
cliff('cliff-mid-sw2', sprites.cliffs_grass_mid_sw2);
cliff('cliff-mid-se2', sprites.cliffs_grass_mid_se2);
cliff('cliff-bot-s1', sprites.cliffs_grass_bot_s1);
cliff('cliff-bot-s2', sprites.cliffs_grass_bot_s2);
cliff('cliff-bot-s3', sprites.cliffs_grass_bot_s3);
cliff('cliff-bot-sb', sprites.cliffs_grass_bot_sb);
cliff('cliff-bot-sw', sprites.cliffs_grass_bot_sw);
cliff('cliff-bot-se', sprites.cliffs_grass_bot_se);
cliffOffset('cliff-top-trim-left', sprites.cliffs_grass_top_trim_left, 16, 0);
cliffOffset('cliff-mid-trim-left', sprites.cliffs_grass_mid_trim_left, 16, 0);
cliffOffset('cliff-bot-trim-left', sprites.cliffs_grass_bot_trim_left, 16, 0);
cliffOffset('cliff-top-trim-right', sprites.cliffs_grass_top_trim_right, 16, 0);
cliffOffset('cliff-mid-trim-right', sprites.cliffs_grass_mid_trim_right, 16, 0);
cliffOffset('cliff-bot-trim-right', sprites.cliffs_grass_bot_trim_right, 16, 0);
cliffOffset('cliff-decal-1', sprites.cliffs_grass_decal_1, 14, 1);
cliffOffset('cliff-decal-2', sprites.cliffs_grass_decal_2, 14, 1);
cliffOffset('cliff-decal-3', sprites.cliffs_grass_decal_3, 16, -2);
cliffOffset('cliff-decal-l', sprites.cliffs_grass_decal_l, 15, 1);
cliffOffset('cliff-decal-r', sprites.cliffs_grass_decal_r, 16, 1);
cliff('cave-sw', sprites.cave_walls_sw);
cliff('cave-se', sprites.cave_walls_se);
cliff('cave-s1', sprites.cave_walls_s1);
cliff('cave-s2', sprites.cave_walls_s2);
cliff('cave-s3', sprites.cave_walls_s3);
cliff('cave-sb', sprites.cave_walls_sb);
cliff('cave-top-nw', sprites.cave_walls_top_nw);
cliff('cave-top-n', sprites.cave_walls_top_n);
cliff('cave-top-ne', sprites.cave_walls_top_ne);
cliffOffset('cave-top-w', sprites.cave_walls_top_w, 16, 0);
cliff('cave-top-e', sprites.cave_walls_top_e);
cliff('cave-top-sw', sprites.cave_walls_top_sw);
cliff('cave-top-se', sprites.cave_walls_top_se);
cliff('cave-top-s1', sprites.cave_walls_top_s1);
cliff('cave-top-s2', sprites.cave_walls_top_s2);
cliff('cave-top-s3', sprites.cave_walls_top_s3);
cliff('cave-top-sb', sprites.cave_walls_top_sb);
cliff('cave-mid-s1', sprites.cave_walls_mid_s1);
cliff('cave-mid-s2', sprites.cave_walls_mid_s2);
cliff('cave-mid-s3', sprites.cave_walls_mid_s3);
cliff('cave-mid-sb', sprites.cave_walls_mid_sb);
cliff('cave-mid-sw1', sprites.cave_walls_mid_sw1);
cliff('cave-mid-se1', sprites.cave_walls_mid_se1);
cliff('cave-mid-sw2', sprites.cave_walls_mid_sw2);
cliff('cave-mid-se2', sprites.cave_walls_mid_se2);
cliff('cave-bot-s1', sprites.cave_walls_bot_s1);
cliff('cave-bot-s2', sprites.cave_walls_bot_s2);
cliff('cave-bot-s3', sprites.cave_walls_bot_s3);
cliff('cave-bot-sb', sprites.cave_walls_bot_sb);
cliff('cave-bot-sw', sprites.cave_walls_bot_sw);
cliff('cave-bot-se', sprites.cave_walls_bot_se);
cliffOffset('cave-top-trim-left', sprites.cave_walls_top_trim_left, 16, 0);
cliffOffset('cave-mid-trim-left', sprites.cave_walls_mid_trim_left, 16, 0);
cliffOffset('cave-bot-trim-left', sprites.cave_walls_bot_trim_left, 16, 0);
cliffOffset('cave-top-trim-right', sprites.cave_walls_top_trim_right, 16, 0);
cliffOffset('cave-mid-trim-right', sprites.cave_walls_mid_trim_right, 16, 0);
cliffOffset('cave-bot-trim-right', sprites.cave_walls_bot_trim_right, 16, 0);
cliffOffset('cave-decal-1', sprites.cave_walls_decal_1, 14, 1);
cliffOffset('cave-decal-2', sprites.cave_walls_decal_2, 14, 1);
cliffOffset('cave-decal-3', sprites.cave_walls_decal_3, 16, -2);
cliffOffset('cave-decal-l', sprites.cave_walls_decal_l, 15, 1);
cliffOffset('cave-decal-r', sprites.cave_walls_decal_r, 16, 1);
view('cave-fill', mixDraw(sprites.tile_none, 0, 0));
view('cave-cover', mixDraw(sprites.tile_none, 0, 24));
doodad('stalactite-1', sprites.stalactite_1, 4, 15, 0);
doodad('stalactite-2', sprites.stalactite_2, 5, 31, 0);
doodad('stalactite-3', sprites.stalactite_3, 6, 51, 0);

// Crystals

const crystalLight = 0x299ad5ff;
const mixCrystalLight = mixLight(crystalLight, 0, 0, 200, 200);
const waterCrystalFPS = WATER_FPS;
view('crystals-1', mixDraw(sprites.crystals_1, 8, 16), mixLightSprite(sprites.light_crystals_1, WHITE, 8, 16), mixCrystalLight);
view('crystals-2', mixDraw(sprites.crystals_2, 11, 19), mixLightSprite(sprites.light_crystals_2, WHITE, 11, 19), mixCrystalLight);
view('crystals-3', mixDraw(sprites.crystals_3, 13, 18), mixLightSprite(sprites.light_crystals_3, WHITE, 13, 18), mixCrystalLight);
view('crystals-4', mixDraw(sprites.crystals_4, 11, 15), mixLightSprite(sprites.light_crystals_4, WHITE, 11, 15), mixCrystalLight);
view('crystals-5', mixDraw(sprites.crystals_5, 12, 18), mixLightSprite(sprites.light_crystals_5, WHITE, 12, 18), mixCrystalLight);
view('crystals-6', mixDraw(sprites.crystals_6, 11, 13), mixLightSprite(sprites.light_crystals_6, WHITE, 11, 13), mixCrystalLight);
view('crystals-7', mixDraw(sprites.crystals_7, 13, 16), mixLightSprite(sprites.light_crystals_7, WHITE, 13, 16), mixCrystalLight);
view('crystals-8', mixDraw(sprites.crystals_8, 8, 17), mixLightSprite(sprites.light_crystals_8, WHITE, 8, 17), mixCrystalLight);
view('crystals-9', mixDraw(sprites.crystals_9, 8, 11), mixLightSprite(sprites.light_crystals_9, WHITE, 8, 11), mixCrystalLight);
view('crystals-10', mixDraw(sprites.crystals_10, 5, 12), mixLightSprite(sprites.light_crystals_10, WHITE, 5, 12), mixCrystalLight);
view('crystals-cart-pile',
	mixDraw(sprites.crystals_cart_pile, 21, 28),
	mixLightSprite(sprites.light_crystals_cart_pile, WHITE, 21, 28),
	mixCrystalLight);
view('crystal-held',
	mixDraw(sprites.crystals_held, 7, 4),
	mixLightSprite(sprites.light_crystals_held, WHITE, 7, 4),
	mixLight(crystalLight, 0, 0, 160, 160),
	mixPickable(31, 44));
view('crystal-lantern',
	mixDraw(sprites.crystal_lantern, 4, 15),
	mixLightSprite(sprites.light_crystal_lantern, WHITE, 4, 15),
	mixLight(crystalLight, 0, 0, 192, 144),
	mixPickable(31, 55));
view('water-crystal-1',
	mixAnimation(sprites.water_crystal_1, waterCrystalFPS, 4, 12, {
		lightSprite: sprites.water_crystal_1_light,
	}),
	mixCrystalLight);
view('water-crystal-2',
	mixAnimation(sprites.water_crystal_2, waterCrystalFPS, 9, 11, {
		lightSprite: sprites.water_crystal_2_light,
	}),
	mixCrystalLight);
view('water-crystal-3',
	mixAnimation(sprites.water_crystal_3, waterCrystalFPS, 5, 10, {
		lightSprite: sprites.water_crystal_3_light,
	}),
	mixCrystalLight);
view('mine-entrance', mixDraw(sprites.mine_entrance, 49, 0));
view('mine-closed', mixDraw(sprites.mine_closed, 36, -24));
doodad('mine-cart', sprites.mine_cart, 26, 32, 0);
doodad('mine-cart-front', sprites.mine_cart_front, 26, 52, 0);
doodad('mine-cart-back', sprites.mine_cart_back, 26, 30, 0);
decal('mine-rails-h', sprites.mine_rails_h, 0);
decal('mine-rails-v', sprites.mine_rails_v, 0);
doodad('mine-rails-se', sprites.mine_rails_se, 16, 0, 0);
doodad('mine-rails-sw', sprites.mine_rails_sw, 16, 0, 0);
doodad('mine-rails-ne', sprites.mine_rails_ne, 16, 0, 0);
doodad('mine-rails-nw', sprites.mine_rails_nw, 16, 0, 0);
doodad('mine-rails-nsw', sprites.mine_rails_nsw, 16, 1, 0);
doodad('mine-rails-nse', sprites.mine_rails_nse, 16, 1, 0);
doodad('mine-rails-nwe', sprites.mine_rails_nwe, 16, 0, 0);
doodad('mine-rails-swe', sprites.mine_rails_swe, 16, 0, 0);
doodad('mine-rails-end-left', sprites.mine_rails_end_left, 17, 30, 0);
doodad('mine-rails-end-right', sprites.mine_rails_end_right, 16, 30, 0);
doodad('mine-rails-end-top', sprites.mine_rails_end_top, 16, 32, 0);
decal('mine-rails-fade-up', sprites.mine_rail_fade_up, 0);

// Trees

const treeAutumnPals = [2, 3, 4];
doodad('web', sprites.web, -6, 39, 0, mixCover(-50, -135, 110, 120));
view('xmas-lights', mixLightSprite(sprites.light6, WHITE, 75, 180));
view('xmas-light', mixLight(0x926923ff, 0, 0, 50, 50));
const tree1Options = { sprite: sprites.tree_1, dx: 5, dy: 9 };
const tree2Options = { sprite: sprites.tree_2, dx: 10, dy: 32 };
const tree3Options = { sprite: sprites.tree_3, dx: 21, dy: 59 };
for (let i = 0; i < 3; i++) {
	view(`tree1-${i}`,
		mixDrawSeasonal({
			summer: { ...tree1Options, palette: 0 },
			autumn: { ...tree1Options, palette: treeAutumnPals[i] },
			winter: { ...tree1Options, palette: 1 },
		}));
}
for (let i = 0; i < 3; i++) {
	view(`tree2-${i}`,
		mixDrawSeasonal({
			summer: { ...tree2Options, palette: 0 },
			autumn: { ...tree2Options, palette: treeAutumnPals[i] },
			winter: { ...tree2Options, palette: 1 },
		}));
}
for (let i = 0; i < 3; i++) {
	view(`tree3-${i}`,
		base => { base.canopyOffset = 0; base.casterHeight = tree3Options.dy; },
		mixDrawSeasonal({
			summer: { ...tree3Options, palette: 0 },
			autumn: { ...tree3Options, palette: treeAutumnPals[i] },
			winter: { ...tree3Options, palette: 1 },
		}));
}
tree('tree4', 31, 92, 12, rect(-20, -77, 42, 60), times(3, i =>
	({
		stump: sprites.tree_4Stump0,
		trunk: sprites.tree_4Trunk0,
		crown: sprites.tree_4Crown0_0,
		palette: 0,
		paletteAutumn: treeAutumnPals[i],
		paletteWinter: 1,
	})));
tree('tree5', 43, 128, 24, rect(-30, -106, 64, 80), times(3, i =>
	({
		stump: sprites.tree_5Stump0,
		trunk: sprites.tree_5Trunk0,
		crown: sprites.tree_5Crown0_0,
		palette: 0,
		paletteAutumn: treeAutumnPals[i],
		paletteWinter: 1,
	})));
tree('tree', 80, 162, 30, rect(-50, -135, 110, 120), flatten(times(3, i => [
	{
		stump: sprites.tree_6Stump0,
		stumpWinter: sprites.tree_6StumpWinter0,
		trunk: sprites.tree_6Trunk0,
		crown: sprites.tree_6Crown0_0,
		palette: 0, paletteWinter: 1, paletteAutumn: treeAutumnPals[i],
	},
	{
		stump: sprites.tree_6Stump1,
		stumpWinter: sprites.tree_6StumpWinter1,
		trunk: sprites.tree_6Trunk1,
		crown: sprites.tree_6Crown0_1,
		palette: 0, paletteWinter: 1, paletteAutumn: treeAutumnPals[i],
	},
	{
		stump: sprites.tree_6Stump0,
		stumpWinter: sprites.tree_6StumpWinter0,
		trunk: sprites.tree_6Trunk0,
		crown: sprites.tree_6Crown1_0,
		palette: 0, paletteWinter: 1, paletteAutumn: treeAutumnPals[i],
	},
	{
		stump: sprites.tree_6Stump1,
		stumpWinter: sprites.tree_6StumpWinter1,
		trunk: sprites.tree_6Trunk1,
		crown: sprites.tree_6Crown1_1,
		palette: 0, paletteWinter: 1, paletteAutumn: treeAutumnPals[i],
	},
])));
const pine1Options = { sprite: sprites.pine_1, dx: 7, dy: 18 };
const pine2Options = { sprite: sprites.pine_2, dx: 10, dy: 35 };
view('pine1',
	mixDrawSeasonal({
		summer: { ...pine1Options, palette: 0 },
		autumn: { ...pine1Options, palette: 1 },
		winter: { ...pine1Options, palette: 2 },
	}));
const smallPine = mixDrawSeasonal({
	summer: { ...pine2Options, palette: 0 },
	autumn: { ...pine2Options, palette: 1 },
	winter: { ...pine2Options, palette: 2 },
});
view('pine2', smallPine);
// Keep the generated bounds in their original order.
for (const { key, parts } of modeViews) view(key, ...parts);
tree('pine3', 25, 68, 2, rect(-17, -41, 35, 40), [
	{ stump: sprites.pine_3Stump0, crown: sprites.pine_3Crown0_0, palette: 0, paletteAutumn: 1, paletteWinter: 2 },
]);
tree('pine4', 41, 95, 8, rect(-23, -68, 46, 70), [
	{ stump: sprites.pine_4Stump0, crown: sprites.pine_4Crown0_0, palette: 0, paletteAutumn: 1, paletteWinter: 2 },
]);
tree('pine5', 53, 136, 5, rect(-38, -95, 80, 100), [
	{ stump: sprites.pine_5Stump0, crown: sprites.pine_5Crown0_0, palette: 0, paletteAutumn: 1, paletteWinter: 2 },
]);
const xmasCrown: ColorShadow = {
	color: sprites.christmastree.color,
	shadow: sprites.pine_6Crown0_0.shadow,
	palettes: sprites.christmastree.palettes,
};
tree('pine', 75, 180, 17, rect(-55, -120, 110, 133), [
	{ stump: sprites.pine_6Stump0, crown: sprites.pine_6Crown0_0, palette: 0, paletteAutumn: 1, paletteWinter: 2 },
	{ stump: sprites.pine_6Stump0, crown: xmasCrown, palette: 0 },
]);
interface TreeVariant {
	stump: PaletteRenderable;
	stumpWinter?: PaletteRenderable;
	trunk?: PaletteRenderable;
	crown: PaletteRenderable;
	palette?: number;
	paletteWinter?: number;
	paletteAutumn?: number;
}

function tree(name: string, x: number, y: number, offset: number, cover: Rect, variants: TreeVariant[]) {
	const crownCover = mixCover(cover.x, cover.y - offset, cover.w, cover.h);
	const trunkCover: EntityView = base => {
		base.coverBounds = cover;
		base.trunk = true;
		base.casterHeight = y;
	};

	function summerCrown(crown: PaletteRenderable) {
		return { ...crown, palettes: crown.palettes && crown.palettes.map(p => p.map(c =>
			getG(c) > getR(c) && getG(c) > getB(c) ? lerpColors(c, 0x216b34ff, .21) : c)) };
	}

	variants.forEach((v, i) => {
		const summer = { dx: x, dy: y, palette: v.palette || 0 };
		const autumn = { palette: v.paletteAutumn || summer.palette };
		const winter = { palette: v.paletteWinter || summer.palette };
		const stump = mixDrawSeasonal({
			summer: { ...summer, sprite: v.stump }, autumn, winter: { ...winter, sprite: v.stumpWinter || v.stump },
		});
		view(name + '-stump-' + i, stump, caster(y));
		view(name + '-stump-tall-' + i, stump, base => { base.trunk = true; base.casterHeight = y; });
		if (v.trunk) view(name + '-trunk-' + i, mixDrawSeasonal({ summer: { ...summer, sprite: v.trunk }, autumn, winter }), trunkCover);
		view(name + '-crown-' + i, mixDrawSeasonal({
			spring: { sprite: v.crown },
			summer: { ...summer, dy: y + offset, sprite: summerCrown(v.crown) },
			autumn: { ...autumn, sprite: v.crown },
			winter: { ...winter, sprite: v.crown },
		}), base => { base.canopyOffset = offset; base.casterHeight = y; }, crownCover);
	});
}

// Buildable objects

view('linden-chair-rose', fabricDraw('chair', sprites.linden_chair_rose, 17, 37, 0));
view('linden-chair-lagoon', fabricDraw('chair', sprites.linden_chair_lagoon, 17, 37, 0));
view('linden-chair-plum', fabricDraw('chair', sprites.linden_chair_plum, 17, 37, 0));
view('linden-sofa-rose', fabricDraw('sofa', sprites.linden_sofa_rose, 30, 37, 0));
view('linden-sofa-lagoon', fabricDraw('sofa', sprites.linden_sofa_lagoon, 30, 37, 0));
view('linden-sofa-plum', fabricDraw('sofa', sprites.linden_sofa_plum, 30, 37, 0));
view('linden-bed-rose', fabricDraw('bed', sprites.linden_bed_rose, 19, 53, 0));
view('linden-bed-lagoon', fabricDraw('bed', sprites.linden_bed_lagoon, 19, 53, 0));
view('linden-bed-plum', fabricDraw('bed', sprites.linden_bed_plum, 19, 53, 0));
view('linden-nightstand', cabinet('nightstand', sprites.linden_nightstand, 13, 33, 21));
view('linden-dresser', cabinet('dresser', sprites.linden_dresser, 24, 33, 21));
view('linden-desk', cabinet('desk', sprites.linden_desk, 27, 34, 17));
view('linden-hutch', cabinet('hutch', sprites.linden_hutch, 20, 51, 40));
view('linden-bench', cabinet('bench', sprites.linden_bench, 26, 25, 12));
doodad('linden-planter', sprites.linden_planter, 14, 32, 0);
doodad('linden-tea', sprites.linden_tea, 14, 15);
view('garden-lantern-post',
	mixAnimation(sprites.lantern, 12, 4, 42, { lightSprite: lanternLightSprite }),
	mixLight(0x916a32ff, 0, 0, 384, 288),
	withBounds(rect(-6, -44, 12, 46), base => {
		base.casterHeight = 42;
		const draw = base.draw;
		if (draw) base.draw = function (batch, options) {
			const x = toScreenX(this.x), y = toScreenYWithZ(this.y, this.z);
			batch.drawRect(0x492e2bff, x - 3, y - 33, 6, 34);
			batch.drawRect(0xba7951ff, x - 2, y - 32, 3, 32);
			batch.drawRect(0x603635ff, x - 5, y - 30, 10, 3);
			batch.drawRect(0x603635ff, x - 4, y - 4, 8, 5);
			draw.call(this, batch, options);
		};
	}));
view('small-table-v', verticalTable(24, 36));
view('large-table-v', verticalTable(42, 54));
view('long-table-v', verticalTable(18, 48));
doodad('display-hammer', sprites.hammer, 8, 10, 0, mirrorTool);
doodad('display-saw', sprites.saw, 10, 7, 0, mirrorTool);
doodad('display-shovel', sprites.shovel, 16, 6, 0, mirrorTool);
view('cushioned-seat',
	fabricDraw('cushion', sprites.cushion_1, 16, 23, 0),
	withBounds(rect(-16, -23, 32, 24), base => {
		const draw = base.draw;
		if (draw) base.draw = function (batch, options) {
			const x = toScreenX(this.x), y = toScreenYWithZ(this.y, this.z);
			for (const dx of [-13, 8]) {
				batch.drawRect(0x58323bff, x + dx, y - 9, 5, 10);
				batch.drawRect(0xa55b3aff, x + dx + 1, y - 7, 3, 6);
			}
			batch.drawRect(0x7d403aff, x - 15, y - 9, 30, 6);
			draw.call(this, batch, options);
		};
	}));
doodad('display-toolbox', sprites.toolbox_full, 16, 22, 0);
doodad('display-empty-toolbox', sprites.toolbox_empty, 16, 22, 0);
centered('display-apple', sprites.apple_1);
centered('display-green-apple', sprites.apple_1, 1);
centered('display-orange', sprites.orange_1);
centered('display-pear', sprites.pear);
centered('display-banana', sprites.banana);
centered('display-mango', sprites.mango);
centered('display-lemon', sprites.lemon_1);
centered('display-lime', sprites.lemon_1, 1);
centered('display-carrot', sprites.carrot_hold, carrotPalette);
centered('display-grapes', sprites.grapes_1);
centered('display-green-grapes', sprites.grapes_1, 1);
centered('display-cookie', sprites.cookie);
centered('display-pony-cookie', sprites.cookie_pony);
centered('display-cane', sprites.candy_cane_1);
centered('display-candy', sprites.candy);
centered('display-gift', sprites.gift_1);
centered('display-box-gift', sprites.gift_2);
centered('display-striped-gift', sprites.gift_2, 1);
centered('display-basket', sprites.egg_basket_1);
centered('display-egg-basket', sprites.egg_basket_2);
centered('display-egg-basket-3', sprites.egg_basket_3);
centered('display-egg-basket-4', sprites.egg_basket_4);
view('linden-small-pillow', softFurniture('small-pillow'));
view('linden-large-pillow', softFurniture('large-pillow'));
view('linden-pillow-seat', softFurniture('pillow-seat'));
view('linden-pillow-blanket', softFurniture('pillow-blanket'));
view('linden-pillow-blanket-trim', softFurniture('pillow-blanket-trim'));
view('linden-small-sofa', softFurniture('small-sofa'));
view('linden-small-armless', softFurniture('small-armless'));
view('linden-large-sofa', softFurniture('large-sofa'));
view('linden-large-armless', softFurniture('large-armless'));
view('linden-corner-sofa', softFurniture('corner-sofa'));
