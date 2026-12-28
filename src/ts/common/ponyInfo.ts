import { PonyInfo, SpriteSet, PonyInfoBase, PonyInfoNumber } from './interfaces';
import { array, includes } from './utils';
import { BLACK, fillToOutline, fillToOutlineColor, fillToOutlineWithDarken, darkenForOutline } from './colors';
import { SLEEVED_ACCESSORIES } from './characterRules';

const MAX_COLORS = 6;
const FILLS = ['1e90ff', '32cd32', 'da70d6', 'dc143c', '7fffd4'];

type PonyInfoGeneric<T> = PonyInfoBase<T, SpriteSet<T>>;

export function spriteSet(type: number, lockFirstFill = true, fill = 'ffd700', otherFills = FILLS): SpriteSet<string> {
	if (otherFills.length !== (MAX_COLORS - 1))
		throw new Error('Invalid fills count');

	const fills = [fill, ...otherFills];
	const outlines = fills.map(fillToOutline);

	return {
		type,
		pattern: 0,
		fills,
		outlines,
		lockFills: [lockFirstFill, ...array(MAX_COLORS - 1, false)],
		lockOutlines: array(MAX_COLORS, true),
	};
}

export function createDefaultPony(): PonyInfo {
	const pony = createBasePony();
	pony.mane!.type = 2;
	pony.backMane!.type = 1;
	pony.tail!.type = 1;
	return pony;
}

export function createBasePony(): PonyInfo {
	return syncLockedPonyInfo({
		body: spriteSet(0, true, 'ff0000'),
		bodyRight: spriteSet(0, true, 'ff0000'),
		bodyExtra: spriteSet(0, true, 'ff0000'),
		frontLegs: spriteSet(0, true, 'ff0000'),
		frontLegsRight: spriteSet(0, true, 'ff0000'),
		backLegs: spriteSet(0, true, 'ff0000'),
		backLegsRight: spriteSet(0, true, 'ff0000'),
		head: spriteSet(0, true, 'ff0000', ['800000', '32cd32', 'da70d6', 'dc143c', '7fffd4']),
		nose: spriteSet(0, true, 'ff0000', ['800000', '32cd32', 'da70d6', 'dc143c', '7fffd4']),
		ears: spriteSet(0, true, 'ff0000'),
		earsRight: spriteSet(0, true, 'ff0000'),
		horn: spriteSet(0, true, 'ff0000'),
		wings: spriteSet(0, true, 'ff0000'),
		wingsRight: spriteSet(0, true, 'ff0000'),
		frontHooves: spriteSet(0, false, 'ffa500', ['ffff00', '32cd32', 'da70d6', 'dc143c', '7fffd4']),
		frontHoovesRight: spriteSet(0, false, 'ffa500', ['ffff00', '32cd32', 'da70d6', 'dc143c', '7fffd4']),
		backHooves: spriteSet(0, true, 'ffa500'),
		backHoovesRight: spriteSet(0, true, 'ffa500'),

		mane: spriteSet(0, false),
		backMane: spriteSet(0),
		tail: spriteSet(0),
		facialHair: spriteSet(0),

		headAccessory: spriteSet(0, false, 'ee82ee'),
		earAccessory: spriteSet(0, false, '808080'),
		earAccessoryExtra: spriteSet(0, false, '808080'),
		faceAccessory: spriteSet(0, false, '000000'),
		faceAccessoryExtra: spriteSet(0, false, '000000'),
		neckAccessory: spriteSet(0, false, 'ee82ee'),
		frontLegAccessory: spriteSet(0, false, 'ee82ee'),
		backLegAccessory: spriteSet(0, false, 'ee82ee'),
		frontLegAccessoryRight: spriteSet(0, false, 'ee82ee'),
		backLegAccessoryRight: spriteSet(0, false, 'ee82ee'),
		lockBackLegAccessory: true,
		unlockFrontLegAccessory: false,
		unlockBackLegAccessory: false,
		lockBackHooves: true,
		unlockFrontHooves: false,
		unlockBackHooves: false,
		lockBackLegs: true,
		unlockBody: false,
		useExtraBody: false,
		unlockFrontLegs: false,
		unlockBackLegs: false,
		unlockEars: false,
		unlockWings: false,
		backAccessory: spriteSet(0, false, 'ee82ee'),
		waistAccessory: spriteSet(0, false, '95856f', ['674b43', '4f4f4f', '525252', 'c37850', '8a3d34']),
		waistAccessoryRight: spriteSet(0, false, '95856f', ['674b43', '4f4f4f', '525252', 'c37850', '8a3d34']),
		waistAccessoryExtra: spriteSet(0, false, '95856f', ['674b43', '4f4f4f', '525252', 'c37850', '8a3d34']),
		chestAccessory: spriteSet(0, false, 'ee82ee'),
		sleeveAccessory: spriteSet(0, true, 'ee82ee'),
		sleeveAccessoryRight: spriteSet(0, true, 'ee82ee'),
		neckAccessoryExtra: spriteSet(0, false, 'ee82ee'),
		facePatternExtra: spriteSet(0, true, 'ff0000', ['800000', '32cd32', 'da70d6', 'dc143c', '7fffd4']),
		extraAccessory: {
			...spriteSet(0, true, 'ff0000', ['daa520', 'ffd700', 'ffd700', 'ffd700', 'ffd700']),
			lockFills: array(5, true),
		},

		coatFill: 'ff0000',
		coatOutline: '8b0000',
		lockCoatOutline: true,

		eyelashes: 0,
		eyeColorLeft: 'daa520',
		eyeColorRight: 'daa520',
		eyeWhitesLeft: 'ffffff',
		eyeWhites: 'ffffff',
		eyeOpennessLeft: 1,
		eyeOpennessRight: 1,
		eyeshadow: false,
		eyeshadowLeft: false,
		eyeshadowColor: '000000',
		eyeshadowColorLeft: '000000',
		lockEyes: true,
		lockEyeColor: true,
		unlockEyeWhites: false,
		unlockEyeshadowColor: false,
		unlockEyelashColor: false,
		eyelashColor: '000000',
		eyelashColorLeft: '000000',

		fangs: 0,
		muzzle: 0,
		freckles: 0,
		frecklesColor: '8b0000',
		magicColor: 'ffffff',

		cm: [],
		cmFlip: false,
		flip: false,
		headTurned: false,
		headTurn: 0,

		// effect flags
		blush: false,
		blushColor: 'ff89ae',
		sleeping: false,
		tears: false,
		crying: false,
		hearts: false,

		// preview background color (hex without '#')
		previewBackground: '90ee90',

		customOutlines: false,
		freeOutlines: false,
		darkenLockedOutlines: false,
		unlockWaistAccessory: false,
		unlockSleeveAccessory: false,
		useExtraWaistAccessory: false,
		useExtraNeckAccessory: false,
		useExtraFacePattern: false,
	});
}

// sync

type FillToOutline<T> = (fill: T | undefined) => T | undefined;

export function getBaseFill<T>(set?: SpriteSet<T>): T | undefined {
	return set && set.fills && set.fills[0];
}

export function getBaseOutline<T>(set?: SpriteSet<T>): T | undefined {
	return set && set.outlines && set.outlines[0];
}

export function syncLockedSpriteSet<T>(
	set: SpriteSet<T> | undefined, customOutlines: boolean, fillToOutline: FillToOutline<T>, baseFill?: T,
	baseOutline?: T
) {
	if (set === undefined)
		return;

	const fills = set.fills;

	if (!fills)
		return;

	const lockFills = set.lockFills;

	if (lockFills) {
		for (let i = 0; i < lockFills.length; i++) {
			if (lockFills[i]) {
				fills[i] = i === 0 ? baseFill : fills[0];
			}
		}
	}

	const outlines = set.outlines;
	const lockOutlines = set.lockOutlines;

	if (outlines && lockOutlines) {
		for (let i = 0; i < lockOutlines.length; i++) {
			if (!customOutlines) {
				lockOutlines[i] = true;
			}

			if (lockOutlines[i]) {
				if (i === 0 && baseOutline && lockFills && lockFills[i]) {
					outlines[i] = baseOutline;
				} else {
					outlines[i] = fillToOutline(fills[i]);
				}
			}
		}
	}
}

function syncLockedSpritesSet2<T>(
	set: SpriteSet<T> | undefined, fillToOutline: FillToOutline<T>, baseFills: (T | undefined)[],
	baseOutlines: (T | undefined)[]
) {
	if (set && set.fills && set.lockFills) {
		set.lockFills.forEach((locked, i) => {
			if (locked) {
				set.fills![i] = baseFills[i];
			}
		});
	}

	if (set && set.fills && set.outlines && set.lockOutlines) {
		set.lockOutlines.forEach((locked, i) => {
			if (locked) {
				if (baseOutlines[i] && set.lockFills && set.lockFills[i]) {
					set.outlines![i] = baseOutlines[i];
				} else {
					set.outlines![i] = fillToOutline(set.fills![i]);
				}
			}
		});
	}
}

function getFillOf2<T>(set: SpriteSet<T> | undefined, defaultColor: T): T | undefined {
	return set && set.type && set.fills && set.fills[0] || defaultColor;
}

function getOutlineOf2<T>(set: SpriteSet<T> | undefined, defaultColor: T): T | undefined {
	return set && set.type && set.outlines && set.outlines[0] || defaultColor;
}

function copySpriteSet<T>(target: SpriteSet<T> | undefined, source: SpriteSet<T> | undefined): SpriteSet<T> | undefined {
	if (!source) {
		return undefined;
	}

	const next = target || {};
	next.type = source.type;
	next.pattern = source.pattern;
	next.fills = source.fills ? source.fills.slice() : undefined;
	next.outlines = source.outlines ? source.outlines.slice() : undefined;
	next.lockFills = source.lockFills ? source.lockFills.slice() : undefined;
	next.lockOutlines = source.lockOutlines ? source.lockOutlines.slice() : undefined;
	return next;
}

function createDefaultMarkingSet<T>(fill: T | undefined, outline: T | undefined): SpriteSet<T> {
	return {
		type: 0,
		pattern: 0,
		fills: [fill, fill, fill, fill, fill, fill],
		outlines: [outline, outline, outline, outline, outline, outline],
		lockFills: [true, true, true, true, true, true],
		lockOutlines: [true, true, true, true, true, true],
	};
}

function ensureMarkingSet<T>(set: SpriteSet<T> | undefined, fill: T | undefined, outline: T | undefined): SpriteSet<T> {
	return set || createDefaultMarkingSet(fill, outline);
}

function syncLockedBasePonyInfo<T>(
	info: PonyInfoGeneric<T>, fillToOutline: FillToOutline<T>, defaultColor: T
): PonyInfoGeneric<T> {
	const customOutlines = !!info.customOutlines;

	if (!customOutlines || info.lockCoatOutline) {
		info.coatOutline = fillToOutline(info.coatFill);
	}

	info.body = ensureMarkingSet(info.body, info.coatFill, info.coatOutline);

	if (!info.unlockBody) {
		info.bodyRight = copySpriteSet(info.bodyRight, info.body);
	} else {
		info.bodyRight = ensureMarkingSet(info.bodyRight, info.coatFill, info.coatOutline);
	}

	info.frontLegs = ensureMarkingSet(info.frontLegs, info.coatFill, info.coatOutline);

	if (!info.unlockFrontLegs) {
		info.frontLegsRight = copySpriteSet(info.frontLegsRight, info.frontLegs);
	} else {
		info.frontLegsRight = ensureMarkingSet(info.frontLegsRight, info.coatFill, info.coatOutline);
	}

	if (info.lockBackLegs !== false) {
		info.backLegs = copySpriteSet(info.backLegs, info.frontLegs);
		const sourceRight = info.unlockFrontLegs ? info.frontLegsRight : info.frontLegs;
		info.backLegsRight = copySpriteSet(info.backLegsRight, sourceRight);
	} else {
		info.backLegs = ensureMarkingSet(info.backLegs, info.coatFill, info.coatOutline);

		if (!info.unlockBackLegs) {
			info.backLegsRight = copySpriteSet(info.backLegsRight, info.backLegs);
		} else {
			info.backLegsRight = ensureMarkingSet(info.backLegsRight, info.coatFill, info.coatOutline);
		}
	}

	if (info.lockEyes) {
		info.eyeOpennessLeft = info.eyeOpennessRight;
	}

	if (info.lockEyeColor) {
		info.eyeColorLeft = info.eyeColorRight;
	}

	if (!info.unlockEyeWhites) {
		info.eyeWhitesLeft = info.eyeWhites;
	}

	if (!info.unlockEyeshadowColor) {
		info.eyeshadowLeft = info.eyeshadow;
		info.eyeshadowColorLeft = info.eyeshadowColor;
	} else if (info.eyeshadowLeft === undefined) {
		// Backward compatibility for ponies saved before per-side eyeshadow toggle existed.
		info.eyeshadowLeft = info.eyeshadow;
	}

	if (!info.unlockEyelashColor) {
		info.eyelashColorLeft = info.eyelashColor;
	}

	if (!info.unlockFrontHooves) {
		info.frontHoovesRight = copySpriteSet(info.frontHoovesRight, info.frontHooves);
	} else if (info.frontHoovesRight === info.frontHooves) {
		info.frontHoovesRight = copySpriteSet(undefined, info.frontHooves);
	}

	if (info.lockBackHooves) {
		info.backHooves = copySpriteSet(info.backHooves, info.frontHooves);
		const sourceRight = info.unlockFrontHooves ? info.frontHoovesRight : info.frontHooves;
		info.backHoovesRight = copySpriteSet(info.backHoovesRight, sourceRight);
	} else {
		if (!info.unlockBackHooves) {
			info.backHoovesRight = copySpriteSet(info.backHoovesRight, info.backHooves);
		} else if (info.backHoovesRight === info.backHooves) {
			info.backHoovesRight = copySpriteSet(undefined, info.backHooves);
		}
	}

	if (!info.unlockEars) {
		info.earsRight = copySpriteSet(info.earsRight, info.ears);
	} else if (info.earsRight === info.ears) {
		info.earsRight = copySpriteSet(undefined, info.ears);
	}

	if (!info.unlockWings) {
		info.wingsRight = copySpriteSet(info.wingsRight, info.wings);
	} else if (info.wingsRight === info.wings) {
		info.wingsRight = copySpriteSet(undefined, info.wings);
	}

	if (!info.unlockWaistAccessory) {
		info.waistAccessoryRight = copySpriteSet(info.waistAccessoryRight, info.waistAccessory);
	} else if (info.waistAccessoryRight === info.waistAccessory) {
		info.waistAccessoryRight = copySpriteSet(undefined, info.waistAccessory);
	}

	if (!info.unlockSleeveAccessory) {
		info.sleeveAccessoryRight = copySpriteSet(info.sleeveAccessoryRight, info.sleeveAccessory);
	} else if (info.sleeveAccessoryRight === info.sleeveAccessory) {
		info.sleeveAccessoryRight = copySpriteSet(undefined, info.sleeveAccessory);
	}

	syncLockedSpriteSet<T>(info.head, customOutlines, fillToOutline, info.coatFill, info.coatOutline);
	syncLockedSpriteSet<T>(info.body, customOutlines, fillToOutline, info.coatFill, info.coatOutline);
	syncLockedSpriteSet<T>(
		info.bodyRight,
		customOutlines,
		fillToOutline,
		getBaseFill(info.unlockBody ? info.bodyRight : info.body),
		getBaseOutline(info.unlockBody ? info.bodyRight : info.body));
	syncLockedSpriteSet<T>(info.bodyExtra, customOutlines, fillToOutline, info.coatFill, info.coatOutline);
	syncLockedSpriteSet<T>(info.frontLegs, customOutlines, fillToOutline, info.coatFill, info.coatOutline);
	syncLockedSpriteSet<T>(
		info.frontLegsRight,
		customOutlines,
		fillToOutline,
		getBaseFill(info.unlockFrontLegs ? info.frontLegsRight : info.frontLegs),
		getBaseOutline(info.unlockFrontLegs ? info.frontLegsRight : info.frontLegs));
	syncLockedSpriteSet<T>(
		info.backLegs,
		customOutlines,
		fillToOutline,
		getBaseFill(info.lockBackLegs !== false ? info.frontLegs : info.backLegs),
		getBaseOutline(info.lockBackLegs !== false ? info.frontLegs : info.backLegs));
	syncLockedSpriteSet<T>(
		info.backLegsRight,
		customOutlines,
		fillToOutline,
		getBaseFill(info.lockBackLegs !== false ? (info.unlockFrontLegs ? info.frontLegsRight : info.frontLegs) : (info.unlockBackLegs ? info.backLegsRight : info.backLegs)),
		getBaseOutline(info.lockBackLegs !== false ? (info.unlockFrontLegs ? info.frontLegsRight : info.frontLegs) : (info.unlockBackLegs ? info.backLegsRight : info.backLegs)));
	syncLockedSpriteSet<T>(info.nose, customOutlines, fillToOutline, info.coatFill, info.coatOutline);
	syncLockedSpriteSet<T>(info.ears, customOutlines, fillToOutline, info.coatFill, info.coatOutline);
	syncLockedSpriteSet<T>(info.earsRight, customOutlines, fillToOutline, info.coatFill, info.coatOutline);
	syncLockedSpriteSet<T>(info.horn, customOutlines, fillToOutline, info.coatFill, info.coatOutline);
	syncLockedSpriteSet<T>(info.wings, customOutlines, fillToOutline, info.coatFill, info.coatOutline);
	syncLockedSpriteSet<T>(info.wingsRight, customOutlines, fillToOutline, info.coatFill, info.coatOutline);
	syncLockedSpriteSet<T>(info.frontHooves, customOutlines, fillToOutline, info.coatFill, info.coatOutline);
	syncLockedSpriteSet<T>(info.frontHoovesRight, customOutlines, fillToOutline, info.coatFill, info.coatOutline);
	syncLockedSpriteSet<T>(
		info.backHooves, customOutlines, fillToOutline,
		getBaseFill(info.frontHooves),
		getBaseOutline(info.frontHooves));
	syncLockedSpriteSet<T>(
		info.backHoovesRight, customOutlines, fillToOutline,
		getBaseFill(info.unlockFrontHooves ? info.frontHoovesRight : info.frontHooves),
		getBaseOutline(info.unlockFrontHooves ? info.frontHoovesRight : info.frontHooves));

	syncLockedSpriteSet<T>(info.mane, customOutlines, fillToOutline);

	const baseManeFill = getBaseFill(info.mane);
	const baseManeOutline = getBaseOutline(info.mane);

	syncLockedSpriteSet<T>(info.backMane, customOutlines, fillToOutline, baseManeFill, baseManeOutline);
	syncLockedSpriteSet<T>(info.tail, customOutlines, fillToOutline, baseManeFill, baseManeOutline);
	syncLockedSpriteSet<T>(info.facialHair, customOutlines, fillToOutline, baseManeFill, baseManeOutline);

	syncLockedSpriteSet<T>(info.headAccessory, customOutlines, fillToOutline);
	syncLockedSpriteSet<T>(info.earAccessory, customOutlines, fillToOutline);
	syncLockedSpriteSet<T>(info.earAccessoryExtra, customOutlines, fillToOutline);
	syncLockedSpriteSet<T>(info.faceAccessory, customOutlines, fillToOutline);
	syncLockedSpriteSet<T>(info.faceAccessoryExtra, customOutlines, fillToOutline);
	syncLockedSpriteSet<T>(info.neckAccessory, customOutlines, fillToOutline);
	syncLockedSpriteSet<T>(info.frontLegAccessory, customOutlines, fillToOutline);
	syncLockedSpriteSet<T>(info.backLegAccessory, customOutlines, fillToOutline);
	syncLockedSpriteSet<T>(info.frontLegAccessoryRight, customOutlines, fillToOutline);
	syncLockedSpriteSet<T>(info.backLegAccessoryRight, customOutlines, fillToOutline);
	syncLockedSpriteSet<T>(info.backAccessory, customOutlines, fillToOutline);
	syncLockedSpriteSet<T>(info.waistAccessory, customOutlines, fillToOutline);
	syncLockedSpriteSet<T>(info.waistAccessoryRight, customOutlines, fillToOutline);
	syncLockedSpriteSet<T>(info.waistAccessoryExtra, customOutlines, fillToOutline);
	syncLockedSpriteSet<T>(info.chestAccessory, customOutlines, fillToOutline);
	syncLockedSpriteSet<T>(info.neckAccessoryExtra, customOutlines, fillToOutline);
	syncLockedSpriteSet<T>(info.facePatternExtra, customOutlines, fillToOutline, info.coatFill, info.coatOutline);

	if (info.chestAccessory && !info.sleeveAccessory && includes(SLEEVED_ACCESSORIES, info.chestAccessory.type)) {
		info.sleeveAccessory = {
			type: 0,
			pattern: 0,
			fills: [],
			outlines: [],
			lockFills: array(MAX_COLORS, true),
			lockOutlines: array(MAX_COLORS, true),
		};
	}

	syncLockedSpriteSet<T>(
		info.sleeveAccessory, customOutlines, fillToOutline, getBaseFill(info.chestAccessory), getBaseOutline(info.chestAccessory));
	syncLockedSpriteSet<T>(
		info.sleeveAccessoryRight, customOutlines, fillToOutline, getBaseFill(info.chestAccessory), getBaseOutline(info.chestAccessory));

	syncLockedSpritesSet2<T>(info.extraAccessory, fillToOutline, [
		info.coatFill,
		info.eyeColorRight,
		getFillOf2(info.mane, defaultColor),
		getFillOf2(info.backMane, defaultColor),
		getFillOf2(info.tail, defaultColor),
	], [
			info.coatOutline,
			info.eyeColorRight,
			getOutlineOf2(info.mane, defaultColor),
			getOutlineOf2(info.backMane, defaultColor),
			getOutlineOf2(info.tail, defaultColor),
		]);

	return info;
}

export function syncLockedPonyInfo(info: PonyInfo): PonyInfo {
	const darkenLocked = !!info.freeOutlines && !!info.darkenLockedOutlines;
	const fillToOutlineFunc = darkenLocked ? fillToOutlineWithDarken : fillToOutline;
	return syncLockedBasePonyInfo<string>(info, fillToOutlineFunc, '000000');
}

function fillToOutlineSafe(color: number | undefined) {
	return fillToOutlineColor((color === undefined || color === 0) ? BLACK : color);
}

function fillToOutlineSafeWithDarken(color: number | undefined) {
	return darkenForOutline(fillToOutlineColor((color === undefined || color === 0) ? BLACK : color));
}

export function syncLockedPonyInfoNumber(info: PonyInfoNumber): PonyInfoNumber {
	const darkenLocked = !!info.freeOutlines && !!info.darkenLockedOutlines;
	const fillToOutlineFunc = darkenLocked ? fillToOutlineSafeWithDarken : fillToOutlineSafe;
	return syncLockedBasePonyInfo<number>(info, fillToOutlineFunc, BLACK);
}
