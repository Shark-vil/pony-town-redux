import { clamp } from 'lodash';
import * as sprites from '../generated/sprites';
import {
	Rect, getAnimationFromEntityState, EntityState, SignEntityOptions, EntityOptions, EntityWorldState, Season
} from '../common/interfaces';
import { DrawOptions, Entity } from './interfaces';
import { Sprite, SpriteBatch, PaletteManager, Palette, PaletteRenderable, PaletteSpriteBatch } from '../graphics/interfaces';
import { at, att, hasFlag, invalidEnum, loopingFrame } from '../common/utils';
import { multiplyColor } from '../common/color';
import { WHITE, BLACK } from '../common/colors';
import { RED } from './colors';
import { toScreenX, toScreenYWithZ } from '../common/positionUtils';
import { rect, addRects, addRect } from '../common/rect';
import { SECOND } from '../common/constants';
import { LIGHT_VOLUME_SCALE } from './constants';
import { drawWall, tallPatternWallBounds } from './buildPatterns';
import { isTallWall } from '../common/buildMaterials';
import { releasePalette, mockPaletteManager } from '../graphics/paletteManager';

// The sprite build reads these rectangles without creating entities or loading a graphics context.
export interface EntityView {
	(base: Entity, options: EntityOptions, world: EntityWorldState): void;
	bounds?: Rect;
	art?: {
		sprite: PaletteRenderable | AnimatedRenderable;
		dx: number;
		dy: number;
		palette: number;
		fps?: number;
		seasons?: Record<Season, MixDraw>;
	};
}

export function withBounds(bounds: Rect, attach: EntityView, art?: EntityView['art']) {
	// The bounds extractor also runs under Node, before a Tools build exists.
	if (typeof TOOLS !== 'undefined' && TOOLS && art) attach.art = art;
	return Object.assign(attach, { bounds });
}

interface Renderable {
	color?: Sprite;
	shadow?: Sprite;
}

export interface AnimatedRenderable {
	frames: Sprite[];
	shadow?: Sprite;
	palette: Uint32Array;
}

export interface AnimatedRenderable1 {
	frames: (Sprite | undefined)[];
}

let paletteManager: PaletteManager | undefined;

export function createPalette(palette: Uint32Array | undefined): Palette | undefined {
	return palette && paletteManager && paletteManager.addArray(palette);
}

export function setPaletteManager(manager: PaletteManager | undefined) {
	paletteManager = manager;
}

export function fakePaletteManager<T>(action: () => T): T {
	const tempPaletteManager = paletteManager;
	paletteManager = mockPaletteManager;
	try {
		return action();
	} finally {
		paletteManager = tempPaletteManager;
	}
}

function getBounds(sprite: Sprite | undefined, ox: number, oy: number): Rect {
	return sprite ? rect(sprite.ox + ox, sprite.oy + oy, sprite.w, sprite.h) : rect(0, 0, 0, 0);
}

export function getRenderableBounds({ color, shadow }: Renderable, dx: number, dy: number): Rect {
	if (color && shadow) {
		return addRects(getBounds(color, -dx, -dy), getBounds(shadow, -dx, -dy));
	} else if (color) {
		return getBounds(color, -dx, -dy);
	} else if (shadow) {
		return getBounds(shadow, -dx, -dy);
	} else {
		return rect(0, 0, 0, 0);
	}
}

function getBoundsForFrames(frames: (Sprite | undefined)[], dx: number, dy: number) {
	return frames.reduce((bounds, f) => f ? addRects(bounds, getBounds(f, dx, dy)) : bounds, rect(0, 0, 0, 0));
}

export function pickable(pickableX: number, pickableY: number): Partial<Entity> {
	return { pickableX, pickableY };
}

export function mixPickable(pickableX: number, pickableY: number): EntityView {
	return base => {
		base.pickableX = pickableX;
		base.pickableY = pickableY;
	};
}

export interface AnimatedMixinOptions {
	color?: number;
	repeat?: boolean;
	animations?: number[][];
	lightSprite?: AnimatedRenderable1;
	useGameTime?: boolean;
	flipped?: boolean;
}

export function mixAnimation(
	anim: AnimatedRenderable, fps: number, dx: number, dy: number,
	{ color = WHITE, repeat = true, animations, lightSprite, useGameTime, flipped = false }: AnimatedMixinOptions = {}
): EntityView {
	const bounds = getBoundsForFrames(anim.frames, -dx, -dy);
	const lightSpriteBounds = lightSprite ? getBoundsForFrames(lightSprite.frames, -dx, -dy) : rect(0, 0, 0, 0);

	return withBounds(bounds, base => {
		const defaultPalette = anim.shadow && createPalette(sprites.defaultPalette);
		const palette = createPalette(anim.palette);

		let time = repeat ? Math.random() * 5 : 0;
		let animation = 0;
		let lastFrame = 0;

		// Studio can scrub either way without running live updates or inheriting a random start.
		if (typeof TOOLS !== 'undefined' && TOOLS) {
			base.seekAnimation = function (ms) {
				const state = getAnimationFromEntityState(this.state);
				animation = animations?.[state] ? state : 0;
				const frames = animations?.[animation].length ?? anim.frames.length;
				time = (loopingFrame(ms, fps, frames) + .5) / fps;
				return { fps, frames };
			};
		}

		const getFrame = (options: DrawOptions, state: EntityState) => {
			let frameNumber = Math.floor(time * fps);

			if (useGameTime) {
				if (repeat) {
					if (!animations) return loopingFrame(options.gameTime, fps, anim.frames.length);
					const clip = animations[getAnimationFromEntityState(state)] || animations[0];
					return clip[loopingFrame(options.gameTime, fps, clip.length)];
				}
				frameNumber = Math.floor((options.gameTime / 1000) * fps);
			}

			if (animations) {
				if (repeat) {
					frameNumber = frameNumber % animations[animation].length;
				}

				return at(animations[animation], frameNumber) || 0;
			} else {
				return repeat ? (frameNumber % anim.frames.length) : Math.min(frameNumber, anim.frames.length - 1);
			}
		};

		base.palettes = [];
		defaultPalette && base.palettes.push(defaultPalette);
		palette && base.palettes.push(palette);

		base.update = function (delta: number) {
			time += delta;

			const anim = getAnimationFromEntityState(this.state);

			if (animations && anim !== animation) {
				animation = anim;
				time = 0;
			}

			const frameNumber = Math.floor(time * fps);

			if (lastFrame !== frameNumber) {
				lastFrame = frameNumber;
				return true;
			} else {
				return false;
			}
		};

		base.draw = function (batch: PaletteSpriteBatch, options: DrawOptions) {
			const frame = getFrame(options, this.state);
			const frameSprite = anim.frames[frame];
			const x = toScreenX(this.x);
			const y = toScreenYWithZ(this.y, this.z);

			batch.save();
			batch.translate(x, y);

			if (hasFlag(this.state, EntityState.FacingRight) || flipped) {
				batch.scale(-1, 1);
			}

			batch.translate(-dx, -dy);
			anim.shadow && batch.drawSprite(anim.shadow, options.shadowColor, defaultPalette, 0, 0);
			frameSprite && batch.drawSprite(frameSprite, color, palette, 0, 0);
			batch.restore();
		};

		if (lightSprite) {
			base.lightSpriteColor = WHITE;
			base.lightSpriteBounds = lightSpriteBounds;
			base.drawLightSprite = function (batch, options) {
				const frame = getFrame(options, this.state);
				const frameSprite = lightSprite.frames[frame];
				const x = toScreenX(this.x);
				const y = toScreenYWithZ(this.y, this.z);

				batch.save();
				batch.translate(x, y);

				if (hasFlag(this.state, EntityState.FacingRight) || flipped) {
					batch.scale(-1, 1);
				}

				batch.translate(-dx, -dy);
				const color = this.lightOpacity === undefined ? this.lightSpriteColor! : multiplyColor(this.lightSpriteColor!, this.lightOpacity);
				batch.drawSprite(frameSprite, color, 0, 0);
				batch.restore();
			};
		}
	}, { sprite: anim, dx, dy, palette: 0, fps });
}

export function mixDrawWindow(
	sprite: PaletteRenderable, dx: number, dy: number, paletteIndex: number,
	padLeft: number, padTop: number, padRight: number, padBottom: number,
): EntityView {
	const bounds = getRenderableBounds(sprite, dx, dy);

	return withBounds(bounds, base => {
		const defaultPalette = sprite.shadow && createPalette(sprites.defaultPalette);
		const palette = createPalette(att(sprite.palettes, paletteIndex));
		base.palettes = [];
		defaultPalette && base.palettes.push(defaultPalette);
		palette && base.palettes.push(palette);

		base.draw = function (batch, options) {
			const baseX = toScreenX(this.x + (this.ox || 0));
			const baseY = toScreenYWithZ(this.y + (this.oy || 0), this.z + (this.oz || 0));
			const x = baseX - dx;
			const y = baseY - dy;

			if (sprite.shadow !== undefined) {
				batch.drawSprite(sprite.shadow, options.shadowColor, defaultPalette, x, y);
			}

			if (sprite.color !== undefined) {
				batch.drawRect(options.lightColor,
					x + padLeft, y + padTop, sprite.color.w - (padLeft + padRight), sprite.color.h - (padTop + padBottom));
				batch.drawSprite(sprite.color, WHITE, palette, x, y);
			}
		};
	}, { sprite, dx, dy, palette: paletteIndex });
}

export function mixDraw(sprite: PaletteRenderable, dx: number, dy: number, paletteIndex = 0) {
	const bounds = getRenderableBounds(sprite, dx, dy);

	return withBounds(bounds, base => {
		const defaultPalette = sprite.shadow && createPalette(sprites.defaultPalette);
		const palette = createPalette(att(sprite.palettes, paletteIndex));
		base.palettes = [];
		defaultPalette && base.palettes.push(defaultPalette);
		palette && base.palettes.push(palette);

		base.draw = function (batch: PaletteSpriteBatch, options: DrawOptions) {
			const x = toScreenX(this.x + (this.ox || 0)) - dx;
			const y = toScreenYWithZ(this.y + (this.oy || 0), this.z + (this.oz || 0)) - dy;
			const opacity = 1 - 0.6 * (this.coverLifting || 0);

			if (sprite.shadow !== undefined) {
				batch.drawSprite(sprite.shadow, options.shadowColor, defaultPalette, x, y);
			}

			batch.globalAlpha = opacity;

			if (sprite.color !== undefined) {
				batch.drawSprite(sprite.color, WHITE, palette, x, y);
			}

			batch.globalAlpha = 1;
		};
	}, { sprite, dx, dy, palette: paletteIndex });
}

export interface MixDraw {
	sprite: PaletteRenderable;
	dx: number;
	dy: number;
	palette: number;
}

export interface MixDrawSeasonal {
	summer: MixDraw;
	autumn?: Partial<MixDraw>;
	winter?: Partial<MixDraw>;
	spring?: Partial<MixDraw>;
}

function addBounds(bounds: Rect, setup: MixDraw) {
	addRect(bounds, getRenderableBounds(setup.sprite, setup.dx, setup.dy));
}

export function mixDrawSeasonal(setup: MixDrawSeasonal): EntityView {
	const bounds = rect(0, 0, 0, 0);
	const summer = setup.summer;
	const autumn = { ...summer, ...setup.autumn };
	const winter = { ...summer, ...setup.winter };
	const spring = { ...summer, ...setup.spring };

	addBounds(bounds, summer);
	addBounds(bounds, autumn);
	addBounds(bounds, winter);
	addBounds(bounds, spring);

	const view = withBounds(bounds, (base, _input, worldState) => {
		const manager = paletteManager;
		let { sprite, dx, dy, palette: paletteIndex } = setup.summer;
		let defaultPalette: Palette | undefined = undefined;
		let palette: Palette | undefined = undefined;

		const setupSeason = (season: Season) => {
			let set: MixDraw;

			switch (season) {
				case Season.Summer:
					set = summer;
					break;
				case Season.Autumn:
					set = autumn;
					break;
				case Season.Winter:
					set = winter;
					break;
				case Season.Spring:
					set = spring;
					break;
				default:
					invalidEnum(season);
					return;
			}

			sprite = set.sprite;
			dx = set.dx;
			dy = set.dy;
			paletteIndex = set.palette;

			if (base.palettes) {
				for (const palette of base.palettes) {
					releasePalette(palette);
				}
			}

			defaultPalette = sprite.shadow && manager && manager.addArray(sprites.defaultPalette);
			const colors = att(sprite.palettes, paletteIndex);
			palette = colors && manager && manager.addArray(colors);
			base.palettes = [];
			defaultPalette && base.palettes.push(defaultPalette);
			palette && base.palettes.push(palette);
		};

		const override = base.options && base.options.buildSeason;
		if (!override) base.prepareSeason = setupSeason;
		setupSeason(override || worldState.surfaceSeason || worldState.season);

		base.draw = function (batch: PaletteSpriteBatch, options: DrawOptions) {
			const x = toScreenX(this.x + (this.ox || 0)) - dx;
			const y = toScreenYWithZ(this.y + (this.oy || 0), this.z + (this.oz || 0)) - dy;
			const opacity = 1 - 0.6 * (this.coverLifting || 0);

			if (sprite.shadow !== undefined) {
				batch.drawSprite(sprite.shadow, options.shadowColor, defaultPalette, x, y);
			}

			batch.globalAlpha = opacity;

			if (sprite.color !== undefined) {
				batch.drawSprite(sprite.color, WHITE, palette, x, y);
			}

			batch.globalAlpha = 1;
		};
	}, summer);
	if (view.art) {
		view.art = { ...summer, seasons: {
			[Season.Spring]: spring, [Season.Summer]: summer, [Season.Autumn]: autumn, [Season.Winter]: winter,
		} };
	}
	return view;
}

function splitSprite(sprite: Sprite, x: number, w: number, h: number) {
	const result: Sprite[] = [];

	for (let y = 0; y < sprite.h; y += h) {
		result.push({ x: sprite.x + x, y: sprite.y + y, w, h, ox: sprite.ox, oy: sprite.oy, type: sprite.type });
	}

	return result;
}

const poles = [
	{ sprite: sprites.direction_pole_3, dy: -39 },
	{ sprite: sprites.direction_pole_4, dy: -50 },
	{ sprite: sprites.direction_pole_5, dy: -61 },
];

const shadowLeft = sprites.direction_shadow_left.shadow;
const shadowRight = sprites.direction_shadow_right.shadow;
const leftSprites = splitSprite(sprites.direction_left_right.color, 0, 17, 10);
const rightSprites = splitSprite(sprites.direction_left_right.color, 17, 17, 10);

const dirUpDown = [
	{
		shadowUp: sprites.direction_shadow_up_left.shadow,
		shadowDown: sprites.direction_shadow_down_right.shadow,
		spriteUp: sprites.direction_up_left.color,
		spriteDown: sprites.direction_down_right.color,
		shadowUpDX: -6, shadowUpDY: -9,
		shadowDownDX: -1, shadowDownDY: 3,
		upDX: -6, upDY: -7,
		downDX: -1, downDY: 5,
	},
	{
		shadowUp: sprites.direction_shadow_up_right.shadow,
		shadowDown: sprites.direction_shadow_down_left.shadow,
		spriteUp: sprites.direction_up_right.color,
		spriteDown: sprites.direction_down_left.color,
		shadowUpDX: 1, shadowUpDY: -9,
		shadowDownDX: -4, shadowDownDY: 3,
		upDX: 1, upDY: -7,
		downDX: -5, downDY: 4,
	},
];

export function mixDrawDirectionSign(): EntityView {
	const poleDX = -4;
	const leftDX = -20;
	const rightDX = 3;
	const plateDY = 2;
	const leftRightStep = 11;
	const upDownStep = 11;

	return (base, options = {}) => {
		const { sign: { r = 0, w = [], e = [], s = [], n = [] } = {} } = options as SignEntityOptions;
		const max = clamp(Math.max(w.length, e.length, s.length, n.length), 3, 5);

		const {
			shadowUp, shadowDown, spriteUp, spriteDown, upDX, upDY, downDX, downDY,
			shadowUpDX, shadowUpDY, shadowDownDX, shadowDownDY,
		} = dirUpDown[r];
		const leftShadow = !!w.length;
		const rightShadow = !!e.length;
		const upShadow = !!n.length;
		const downShadow = !!s.length;
		const pole = poles[max - 3];

		const defaultPalette = pole.sprite.shadow && createPalette(sprites.defaultPalette);
		const palette = createPalette(att(pole.sprite.palettes, 0));
		base.palettes = [];
		defaultPalette && base.palettes.push(defaultPalette);
		palette && base.palettes.push(palette);

		base.draw = function (batch, options) {
			const x = toScreenX(this.x);
			const y = toScreenYWithZ(this.y, this.z);

			batch.drawSprite(pole.sprite.shadow, options.shadowColor, defaultPalette, x + poleDX, y + pole.dy);
			leftShadow && batch.drawSprite(shadowLeft, options.shadowColor, defaultPalette, x - 18, y - 1);
			rightShadow && batch.drawSprite(shadowRight, options.shadowColor, defaultPalette, x + 4, y - 1);
			upShadow && batch.drawSprite(shadowUp, options.shadowColor, defaultPalette, x + shadowUpDX, y + shadowUpDY);
			downShadow && batch.drawSprite(shadowDown, options.shadowColor, defaultPalette, x + shadowDownDX, y + shadowDownDY);

			for (let i = n.length - 1; i >= 0; i--) {
				if (n[i] !== -1) {
					batch.drawSprite(spriteUp, WHITE, palette, x + upDX, y + pole.dy + upDY + i * upDownStep);
				}
			}

			batch.drawSprite(pole.sprite.color, WHITE, palette, x + poleDX, y + pole.dy);

			for (let i = 0; i < w.length; i++) {
				if (w[i] !== -1) {
					const sprite = leftSprites[w[i]];
					sprite && batch.drawSprite(sprite, WHITE, palette, x + leftDX, y + pole.dy + plateDY + i * leftRightStep);
				}
			}

			for (let i = 0; i < e.length; i++) {
				if (e[i] !== -1) {
					const sprite = rightSprites[e[i]];
					sprite && batch.drawSprite(rightSprites[e[i]], WHITE, palette, x + rightDX, y + pole.dy + plateDY + i * leftRightStep);
				}
			}

			for (let i = s.length - 1; i >= 0; i--) {
				if (s[i] !== -1) {
					batch.drawSprite(spriteDown, WHITE, palette, x + downDX, y + pole.dy + downDY + i * upDownStep);
				}
			}
		};
	};
}

export function mixLight(color: number, dx: number, dy: number, w: number, h: number): EntityView {
	return base => {
		base.lightOn = true;
		base.lightColor = color;
		base.lightScale = 1;
		base.lightTarget = 1;
		base.lightScaleAdjust = 1;
		const adjustedScale = base.lightScale * LIGHT_VOLUME_SCALE;
		base.lightBounds = rect(-(dx + w * adjustedScale / 2), -(dy + h * adjustedScale / 2), w * adjustedScale, h * adjustedScale);
		base.drawLight = function (batch: SpriteBatch) {
			if (!this.lightOn && !this.lightOpacity)
				return;

			const x = toScreenX(this.x);
			const y = toScreenYWithZ(this.y, this.z);
			const scale = adjustedScale * this.lightScaleAdjust!;
			const width = w * scale;
			const height = h * scale;
			const color = this.lightOpacity === undefined ? this.lightColor! : multiplyColor(this.lightColor!, this.lightOpacity);

			batch.drawImage(color, -1, -1, 2, 2, x - (dx + width / 2), y - (dy + height / 2), width, height);
		};
	};
}

export function mixLightSprite(sprite: Sprite, color: number, dx: number, dy: number): EntityView {
	return base => {
		base.lightSpriteOn = true;
		base.lightSpriteX = dx;
		base.lightSpriteY = dy;
		base.lightSpriteColor = color;
		base.lightSpriteBounds = getBounds(sprite, -dx, -dy);
		base.drawLightSprite = function (batch: SpriteBatch) {
			if (!this.lightSpriteOn && !this.lightOpacity)
				return;

			const x = toScreenX(this.x) - this.lightSpriteX!;
			const y = toScreenYWithZ(this.y, this.z) - this.lightSpriteY!;

			const color = this.lightSpriteColor || BLACK;
			batch.drawSprite(sprite, this.lightOpacity === undefined ? color : multiplyColor(color, this.lightOpacity), x, y);
		};
	};
}

export function mixDrawRain(): EntityView {
	const sprite = sprites.rainfall.color; // 110x477
	const bounds = rect(toScreenX(-4), -sprite.h, toScreenX(8), sprite.h);

	return withBounds(bounds, base => {
		let time = 0;
		const palette = createPalette(sprites.defaultPalette);
		base.palettes = [palette];

		// update(delta: number) {
		// 	time += delta * 1000;

		// 	if (time > 200) {
		// 		time -= 200;
		// 	}
		// },

		base.draw = function (batch: PaletteSpriteBatch) {
			const x = toScreenX(this.x) + bounds.x;
			const y = toScreenYWithZ(this.y, this.z) - sprite.h + Math.floor(time);
			batch.drawImage(sprite.type, RED, palette, sprite.x, sprite.y, sprite.w, sprite.h, x, y, sprite.w, sprite.h);
		};
	});
}

export function mixDrawShadow(sprite: PaletteRenderable, dx: number, dy: number, shadowColor?: number): EntityView {
	const bounds = getRenderableBounds(sprite, dx, dy);

	return withBounds(bounds, base => {
		const defaultPalette = createPalette(sprites.defaultPalette);
		base.palettes = [defaultPalette];
		base.draw = function (batch: PaletteSpriteBatch, options: DrawOptions) {
			const x = toScreenX(this.x + (this.ox || 0)) - dx;
			const y = toScreenYWithZ(this.y + (this.oy || 0), this.z) - dy;
			const color = shadowColor === undefined ? options.shadowColor : shadowColor;
			sprite.shadow && batch.drawSprite(sprite.shadow, color, defaultPalette, x, y);
		};
	}, { sprite, dx, dy, palette: 0 });
}

export function mixBobbing(bobsFps: number, bobs: number[]): EntityView {
	return base => {
		base.bobsFps = bobsFps;
		base.bobs = bobs;
	};
}

let fullWalls = true;

export function toggleWalls() {
	fullWalls = !fullWalls;
}

export function mixDrawWall(
	full: PaletteRenderable, half: PaletteRenderable, dx: number, dy: number, dy2: number, part: number, interior = false
): EntityView {
	const fullBounds = getRenderableBounds(full, dx, dy);
	const faceBounds = getBounds(full.color, -dx, -dy);
	const patternBounds = tallPatternWallBounds(part);

	return withBounds(fullBounds, (base, input) => {
		base.wallPart = part;
		const style = input && input.wall;
		base.coverBounds = style && style.material !== 2 ? patternBounds : faceBounds;

		const fullPalette = createPalette(att(full.palettes, 0));
		const halfPalette = createPalette(att(half.palettes, 0));

		base.palettes = [];
		fullPalette && base.palettes.push(fullPalette);
		halfPalette && base.palettes.push(halfPalette);

		base.draw = function (batch: PaletteSpriteBatch, options: DrawOptions) {
			const tall = fullWalls && (!style || style.material >= 2) &&
				isTallWall(style ? style.height : 0, !interior || !!options.tallWalls);
			// Horizontal wall anchors are three pixels below the floor edge.
			if (part === 16) this.wallFaceHeight = (tall ? dy : dy2) - 3;
			const alpha = batch.globalAlpha;
			const fade = tall ? this.coverLifting || 0 : 0;
			const center = this.wallFadeX;
			const opacity = (x: number) => {
				const t = center === undefined ? 1 : Math.max(0, Math.min(1, (28 - Math.abs(x - center)) / 18));
				return alpha * (1 - .78 * fade * t * t * (3 - 2 * t));
			};
			if (style && style.material !== 2) {
				// Only split the wall near the player. Sample in world coordinates so adjacent edges meet.
				const target = !fade ? batch : {
					drawRect(color: number, x: number, y: number, w: number, h: number) {
						for (let i = 0; i < w; i += 4) {
							const width = Math.min(w - i, 4);
							batch.globalAlpha = opacity(x + i + width / 2);
							batch.drawRect(color, x + i, y, width, h);
						}
					},
				};
				drawWall(target, style, part, toScreenX(this.x), toScreenYWithZ(this.y, this.z), tall, options.season);
			} else {
				const sprite = tall ? full : half;
				const palette = tall ? fullPalette : halfPalette;
				const x = toScreenX(this.x) - dx;
				const y = toScreenYWithZ(this.y, this.z) - (tall ? dy : dy2);
				const s = sprite.color;
				if (s && fade) {
					for (let i = 0; i < s.w; i += 4) {
						const w = Math.min(s.w - i, 4);
						batch.globalAlpha = opacity(x + s.ox + i + w / 2);
						batch.drawImage(s.type, WHITE, palette, s.x + i, s.y, w, s.h, x + s.ox + i, y + s.oy, w, s.h);
					}
				} else if (s) batch.drawSprite(s, WHITE, palette, x, y);
			}
			batch.globalAlpha = alpha;
		};
	});
}

export function mixDrawSpider(
	sprite: PaletteRenderable, dx: number, dy: number
): EntityView {
	const heightOffset = 30;
	const spriteColor = sprite.color;
	const bounds = getRenderableBounds(sprite, dx, dy);
	bounds.y -= heightOffset;

	if (!spriteColor)
		throw new Error('Missing sprite');

	return withBounds(bounds, base => {
		const { height, time } = base.options as { height: number; time: number; };

		const palette = createPalette(sprite.palettes && sprite.palettes[0]);
		base.palettes = [palette];

		base.draw = function (batch: PaletteSpriteBatch, options: DrawOptions) {
			const t = options.gameTime / SECOND - time;
			const h = clamp(Math.sin(t / 4) * 4, 0, 1) * height;

			if (h < height) {
				const lineLength = height - h - 4;
				const x = toScreenX(this.x) - dx;
				const y = toScreenYWithZ(this.y, this.z) - dy - heightOffset - h;

				batch.drawRect(0x181818ff, x + 2, y - lineLength, 1, lineLength + 1);
				batch.drawSprite(spriteColor, WHITE, palette, x, y);
			}
		};
	});
}
