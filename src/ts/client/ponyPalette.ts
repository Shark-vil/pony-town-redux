import * as sprites from '../generated/sprites';
import { releasePalette, mockPaletteManager } from '../graphics/paletteManager';
import { PonyInfo, SpriteSet, PonyInfoBase, PonyInfoNumber } from '../common/interfaces';
import { PalettePonyInfo, PaletteSpriteSet } from './interfaces';
import { PaletteManager, Palette, ColorExtraSets, ColorExtra } from '../graphics/interfaces';
import { array, toInt, att } from '../common/utils';
import { CM_SIZE } from '../common/constants';
import { parseColorFast, colorToHexRGB } from '../common/color';
import { BLACK, WHITE, TRANSPARENT, darkenForOutline } from '../common/colors';
import { createFallbackPonyNumber, decompressPony } from '../common/compressPony';
import {
	mergedManes, mergedBackManes, mergedFacialHair, mergedEarAccessories, mergedChestAccessories,
	mergedBackAccessories, mergedExtraAccessories, mergedHeadAccessories
} from './ponyUtils';

const frontHooves = sprites.frontLegHooves[1] as ColorExtraSets;
const backHooves = sprites.backLegHooves[1] as ColorExtraSets;
const frontLegAccessories = sprites.frontLegAccessories[1] as ColorExtraSets;
const backLegAccessories = sprites.backLegAccessories[1] as ColorExtraSets;
const frontLegSleeves = sprites.frontLegSleeves[1] as ColorExtraSets;

type Arr<T> = (T | undefined)[] | undefined;
// PalettePonyInfo

function parseFast(color: string | undefined): number {
	return color ? parseColorFast(color) : BLACK;
}

function parseCMColor(color: string): number {
	return color ? parseColorFast(color) : TRANSPARENT;
}

export function toColorList(colors: (string | undefined)[]): Uint32Array {
	const result = new Uint32Array(colors.length + 1);

	for (let i = 0; i < colors.length; i++) {
		result[i + 1] = parseFast(colors[i]);
	}

	return result;
}

function getColorsGeneric(
	fillColors: Arr<string>, outlineColors: Arr<string>, defaultColor: string, length: number, darken: boolean
): string[] {
	const fills = fillColors || [];
	const outlines = outlineColors || [];
	const colors = array(length * 2, defaultColor);

	for (let i = 0; i < length; i++) {
		colors[i * 2] = fills[i] || defaultColor;

		if (darken) {
			colors[i * 2 + 1] = outlines[i] ? colorToHexRGB(darkenForOutline(parseColorFast(outlines[i]!))) : defaultColor;
		} else {
			colors[i * 2 + 1] = outlines[i] || defaultColor;
		}
	}

	return colors;
}

export function getColorsFromSet({ fills, outlines }: SpriteSet<string>, defaultColor: string, darken: boolean): string[] {
	const length = Math.max(fills ? fills.length : 0, outlines ? outlines.length : 0);
	return getColorsGeneric(fills, outlines, defaultColor, length, darken);
}

export function toColorListNumber(colors: (number | undefined)[]): Uint32Array {
	const result = new Uint32Array(colors.length + 1);

	for (let i = 0; i < colors.length; i++) {
		result[i + 1] = colors[i] || BLACK;
	}

	return result;
}

export type GetColorsForSet<T> = (set: SpriteSet<T>, count: number, darken: boolean) => Uint32Array;

export const getColorsForSet: GetColorsForSet<string> = (set, count, darken) => {
	const t = getColorsGeneric(set.fills, set.outlines, '000000', count, darken);
	return toColorList(t);
};

const emptyArray: number[] = [];

export const getColorsForSetNumber: GetColorsForSet<number> = (set, length, darken) => {
	const fills = set.fills || emptyArray;
	const outlines = set.outlines || emptyArray;
	const result = new Uint32Array(length * 2 + 1);

	for (let i = 0; i < length; i++) {
		result[((i << 1) + 1) | 0] = i < fills.length ? (fills[i] || BLACK) : BLACK;

		if (darken) {
			result[((i << 1) + 2) | 0] = i < outlines.length ? darkenForOutline(outlines[i] || BLACK) : BLACK;
		} else {
			result[((i << 1) + 2) | 0] = i < outlines.length ? (outlines[i] || BLACK) : BLACK;
		}
	}

	return result;
};

function getExtraPalette(pattern: ColorExtra | undefined, manager: PaletteManager): Palette | undefined {
	const extraPalette = pattern && pattern.palettes && pattern.palettes[0];
	return extraPalette && manager.addArray(new Uint32Array(extraPalette));
}

export function toPaletteSet<T>(
	set: SpriteSet<T>, sets: ColorExtraSets, manager: PaletteManager, getColorsForSet: GetColorsForSet<T>,
	hasExtra: boolean, darken: boolean
): PaletteSpriteSet | undefined {
	const pattern = att(att(sets, set.type), set.pattern);
	const colorCount = pattern !== undefined && pattern.colors !== undefined ? ((pattern.colors - 1) >> 1) : 0;
	const colors = getColorsForSet(set, colorCount, darken);

	return {
		type: toInt(set.type),
		pattern: toInt(set.pattern),
		palette: manager.addArray(colors),
		extraPalette: hasExtra ? getExtraPalette(pattern, manager) : undefined,
	};
}

function createCMPalette<T>(
	cm: T[] | undefined, manager: PaletteManager, parseColor: (color: T) => number
): Palette | undefined {
	const size = CM_SIZE * CM_SIZE;

	if (cm === undefined || cm.length === 0 || cm.length > size)
		return undefined;

	const result = new Uint32Array(size);

	for (let i = 0; i < cm.length; i++) {
		result[i] = parseColor(cm[i]);
	}

	return manager.addArray(result);
}

export type ToSet<T> = (set: SpriteSet<T> | undefined, sets: ColorExtraSets, extra?: boolean) => PaletteSpriteSet | undefined;

const defaultPalette = new Uint32Array(sprites.defaultPalette);

export const createToPaletteSet =
	<T>(manager: PaletteManager, getColorsForSet: GetColorsForSet<T>, extra: boolean, darken: boolean): ToSet<T> =>
		(set, sets) => set === undefined ? undefined : toPaletteSet(set, sets, manager, getColorsForSet, extra, darken);

export function toPaletteGeneric<T>(
	info: PonyInfoBase<T, SpriteSet<T>>, manager: PaletteManager, toColorList: (color: (T | undefined)[]) => Uint32Array,
	getColorsForSet: GetColorsForSet<T>, blackColor: T, whiteColor: T, parseCMColor: (color: T) => number
): any {
	const darken = !info.freeOutlines;
	const toSet = createToPaletteSet(manager, getColorsForSet, false, darken);
	const toSetExtra = createToPaletteSet(manager, getColorsForSet, true, darken);

	const defaultSet = { type: 0, pattern: 0, fills: [info.coatFill], outlines: [info.coatOutline] };
	const bodySet = info.body || defaultSet;
	const bodyRightSet = info.unlockBody ? (info.bodyRight || bodySet) : bodySet;
	const frontLegsSet = info.frontLegs || defaultSet;
	const frontLegsRightSet = info.unlockFrontLegs ? (info.frontLegsRight || frontLegsSet) : frontLegsSet;
	const backLegsSet = (info.lockBackLegs !== false) ? frontLegsSet : (info.backLegs || frontLegsSet);
	const backLegsRightSet = info.lockBackLegs !== false ?
		frontLegsRightSet :
		(info.unlockBackLegs ? (info.backLegsRight || backLegsSet) : backLegsSet);
	// const defaultSet = { type: 0, pattern: 1, fills: [info.coatFill, whiteColor], outlines: [info.coatOutline, blackColor] };

	return ({
		body: toSet(bodySet, sprites.body[1]),
		bodyRight: toSet(bodyRightSet, sprites.body[1]),
		bodyExtra: toSet(info.useExtraBody ? info.bodyExtra : undefined, sprites.body[1]),
		head: toSet(info.head || defaultSet, sprites.head0[1]),
		nose: toSet(info.nose, sprites.noses[0]),
		ears: toSet(info.ears || defaultSet, sprites.ears),
		earsRight: toSet((info.unlockEars ? info.earsRight : info.ears) || defaultSet, sprites.ears),
		horn: toSet(info.horn, sprites.horns),
		wings: toSet(info.wings, sprites.wings[0]),
		wingsRight: toSet(info.unlockWings ? info.wingsRight : info.wings, sprites.wings[0]),
		frontLegs: toSet(frontLegsSet, sprites.frontLegs[1]),
		frontLegsRight: toSet(frontLegsRightSet, sprites.frontLegs[1]),
		backLegs: toSet(backLegsSet, sprites.backLegs[1]),
		backLegsRight: toSet(backLegsRightSet, sprites.backLegs[1]),
		frontHooves: toSet(info.frontHooves, frontHooves),
		frontHoovesRight: toSet(info.unlockFrontHooves ? info.frontHoovesRight : info.frontHooves, frontHooves),
		backHooves: toSet(info.lockBackHooves ? info.frontHooves : info.backHooves, backHooves),
		backHoovesRight: toSet(
			info.lockBackHooves ?
				(info.unlockFrontHooves ? info.frontHoovesRight : info.frontHooves) :
				(info.unlockBackHooves ? info.backHoovesRight : info.backHooves), backHooves),

		mane: toSet(info.mane, mergedManes),
		backMane: toSet(info.backMane, mergedBackManes),
		tail: toSet(info.tail, sprites.tails[0]),
		facialHair: toSet(info.facialHair, mergedFacialHair),

		headAccessory: toSet(info.headAccessory, mergedHeadAccessories),
		earAccessory: toSet(info.earAccessory, mergedEarAccessories),
		earAccessoryExtra: toSet(info.earAccessoryExtra, mergedEarAccessories),
		faceAccessory: toSetExtra(info.faceAccessory, sprites.faceAccessories),
		faceAccessoryExtra: toSetExtra(info.faceAccessoryExtra, sprites.faceAccessories),
		// faceAccessoryExtraPalette: getExtraPartPalette(info.faceAccessory, sprites.faceAccessoriesExtra, manager),
		neckAccessory: toSet(info.neckAccessory, sprites.neckAccessories[1]),
		neckAccessoryExtra: toSet(info.useExtraNeckAccessory ? info.neckAccessoryExtra : undefined, sprites.neckAccessories[1]),
		frontLegAccessory: toSet(
			info.frontLegAccessory, frontLegAccessories),
		backLegAccessory: toSet(
			info.lockBackLegAccessory ? info.frontLegAccessory : info.backLegAccessory, backLegAccessories),
		frontLegAccessoryRight: toSet(
			info.unlockFrontLegAccessory ? info.frontLegAccessoryRight : info.frontLegAccessory, frontLegAccessories),
		backLegAccessoryRight: toSet(
			info.lockBackLegAccessory ?
				(info.unlockFrontLegAccessory ? info.frontLegAccessoryRight : info.frontLegAccessory) :
				(info.unlockBackLegAccessory ? info.backLegAccessoryRight : info.backLegAccessory), backLegAccessories),
		lockBackLegAccessory: info.lockBackLegAccessory,
		unlockFrontLegAccessory: info.unlockFrontLegAccessory,
		unlockBackLegAccessory: info.unlockBackLegAccessory,
		lockBackHooves: info.lockBackHooves,
		unlockFrontHooves: info.unlockFrontHooves,
		unlockBackHooves: info.unlockBackHooves,
		lockBackLegs: info.lockBackLegs,
		unlockBody: info.unlockBody,
		useExtraBody: info.useExtraBody,
		unlockFrontLegs: info.unlockFrontLegs,
		unlockBackLegs: info.unlockBackLegs,
		unlockEars: info.unlockEars,
		unlockWings: info.unlockWings,
		backAccessory: toSet(info.backAccessory, mergedBackAccessories),
		waistAccessory: toSet(info.waistAccessory, sprites.waistAccessories[1]),
		waistAccessoryExtra: toSet(
			info.useExtraWaistAccessory ? info.waistAccessoryExtra : undefined, sprites.waistAccessories[1]),
		waistAccessoryRight: toSet(
			info.unlockWaistAccessory ? info.waistAccessoryRight : info.waistAccessory, sprites.waistAccessories[1]),
		chestAccessory: toSet(info.chestAccessory, mergedChestAccessories),
		sleeveAccessory: toSet(info.sleeveAccessory, frontLegSleeves),
		sleeveAccessoryRight: toSet(
			info.unlockSleeveAccessory ? info.sleeveAccessoryRight : info.sleeveAccessory, frontLegSleeves),
		extraAccessory: toSet(info.extraAccessory, mergedExtraAccessories),
		facePatternExtra: toSet(info.useExtraFacePattern ? info.facePatternExtra : undefined, sprites.head0[1]),
		unlockWaistAccessory: info.unlockWaistAccessory,
		unlockSleeveAccessory: info.unlockSleeveAccessory,
		useExtraWaistAccessory: info.useExtraWaistAccessory,
		useExtraNeckAccessory: info.useExtraNeckAccessory,
		useExtraFacePattern: info.useExtraFacePattern,

		coatPalette: manager.addArray(toColorList([info.coatFill, info.coatOutline])),
		coatFill: undefined,
		coatOutline: undefined,
		lockCoatOutline: !!info.lockCoatOutline,

		eyelashes: toInt(info.eyelashes),
		eyePaletteLeft: manager.addArray(toColorList([
			info.eyeWhitesLeft || whiteColor,
			info.eyelashColor || blackColor
		])),
		eyePalette: manager.addArray(toColorList([
			info.eyeWhites || whiteColor,
			(info.unlockEyelashColor ? info.eyelashColorLeft : info.eyelashColor) || blackColor
		])),
		eyeColorLeft: manager.addArray(toColorList([info.eyeColorLeft])),
		eyeColorRight: manager.addArray(toColorList([info.eyeColorRight])),
		eyeWhitesLeft: undefined,
		eyeWhites: undefined,
		eyeOpennessLeft: toInt(info.eyeOpennessLeft),
		eyeOpennessRight: toInt(info.eyeOpennessRight),
		eyeshadow: info.eyeshadow,
		eyeshadowLeft: info.unlockEyeshadowColor ? info.eyeshadowLeft : info.eyeshadow,
		eyeshadowColor: manager.addArray(toColorList([info.eyeshadowColor])),
		eyeshadowColorLeft: manager.addArray(toColorList([info.eyeshadowColorLeft])),
		blush: !!info.blush,
		lockEyes: !!info.lockEyes,
		lockEyeColor: !!info.lockEyeColor,
		unlockEyeWhites: !!info.unlockEyeWhites,
		unlockEyeshadowColor: !!info.unlockEyeshadowColor,
		unlockEyelashColor: !!info.unlockEyelashColor,
		eyelashColor: undefined,
		eyelashColorLeft: undefined,
		blushColor: manager.addArray(toColorList([info.blushColor])),

		fangs: toInt(info.fangs),
		muzzle: toInt(info.muzzle),
		freckles: 0, // remove
		frecklesColor: undefined, // TODO: remove
		magicColor: undefined,
		magicColorValue: typeof info.magicColor === 'string' ? parseColorFast(info.magicColor) : toInt(info.magicColor),

		cm: undefined,
		cmFlip: !!info.cmFlip,
		flip: !!info.flip,
		headTurned: !!info.headTurned,
		headTurn: toInt(info.headTurn),
		cmPalette: createCMPalette<T>(info.cm, manager, parseCMColor),

		customOutlines: !!info.customOutlines,
		freeOutlines: !!info.freeOutlines,
		darkenLockedOutlines: !!info.darkenLockedOutlines,
		defaultPalette: manager.addArray(defaultPalette),
		waterPalette: manager.addArray(sprites.pony_wake_1.palette),
	} as any);
}

export function toPalette(info: PonyInfo, manager = mockPaletteManager): PalettePonyInfo {
	return toPaletteGeneric(info, manager, toColorList, getColorsForSet, '000000', 'ffffff', parseCMColor);
}

export function toPaletteNumber(info: PonyInfoNumber, manager = mockPaletteManager): PalettePonyInfo {
	return toPaletteGeneric<number>(info, manager, toColorListNumber, getColorsForSetNumber, BLACK, WHITE, x => x);
}

export function releasePalettes(info: PalettePonyInfo): void {
	for (const key of Object.keys(info)) {
		const value = (info as any)[key]; // undefined | number | string | PaletteSpriteSet | Palette;

		if (value && typeof value === 'object') {
			if ('refs' in value) {
				const palette = value as Palette;
				releasePalette(palette);
			} else if ('palette' in value) {
				const set = value as PaletteSpriteSet;
				releasePalette(set.palette);
				releasePalette(set.extraPalette);
			}
		}
	}
}

export function decodePonyInfo(info: string | Uint8Array, paletteManager: PaletteManager): PalettePonyInfo {
	try {
		return toPaletteNumber(decompressPony(info), paletteManager);
	} catch (error) {
		if (typeof console !== 'undefined' && console.warn) {
			console.warn('Failed to decode pony info, using default pony. Original error:', error);
		}
		return toPaletteNumber(createFallbackPonyNumber(), paletteManager);
	}
}
