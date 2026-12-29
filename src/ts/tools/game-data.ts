import { createHash } from 'crypto';
import { writeFileSync } from 'fs';
import { join } from 'path';
import { isEqual, isMatch, mapValues } from 'lodash';
import { Rect } from '../common/interfaces';
import { ColorExtraSet, PaletteRenderable } from '../graphics/interfaces';
import { entityViews } from '../client/entityViews';
import { extractTerrainData } from '../client/terrainData';
import {
	frontHooves, getColorCount, mergedManes, mergedBackManes, mergedFacialHair, mergedHeadAccessories,
	mergedBackAccessories, toyAccessories
} from '../client/ponyUtils';
import * as sprites from '../generated/sprites';

const sets = {
	mergedExtraAccessories: toyAccessories,
	noses: sprites.noses[0]!,
	ears: sprites.ears!,
	mergedManes,
	mergedBackManes,
	tails: sprites.tails[0]!,
	horns: sprites.horns!,
	wings: sprites.wings[0]!,
	frontHooves: frontHooves[1]!,
	backLegHooves: sprites.backLegHooves[1]!,
	mergedFacialHair,
	mergedHeadAccessories,
	earAccessories: sprites.earAccessories!,
	faceAccessories: sprites.faceAccessories!,
	neckAccessories: sprites.neckAccessories[1]!,
	frontLegAccessories: sprites.frontLegAccessories[1]!,
	backLegAccessories: sprites.backLegAccessories[1]!,
	mergedBackAccessories,
	waistAccessories: sprites.waistAccessories[1]!,
	chestAccessories: sprites.chestAccessories[1]!,
	frontLegSleeves: sprites.frontLegSleeves[1]!,
	head0: sprites.head0[1]!,
	body: sprites.body[1]!,
	frontLegs: sprites.frontLegs[1]!,
	backLegs: sprites.backLegs[1]!,
};

export function checkEntityViews(keys: readonly string[]) {
	// Ponies have a separate renderer. The other exceptions have no visual representation.
	const logical = /^(null$|pony$|trigger-|collider-|direction-sign-.*-\d+$)/;
	const missing = new Set(keys.filter(key => !logical.test(key)));
	for (const key of entityViews.keys()) {
		if (!missing.delete(key)) throw new Error('Unexpected entity view: ' + key);
	}
	if (missing.size) throw new Error('Missing entity view: ' + [...missing].join(', '));
}

export function checkPine({ color, shadow, palettes }: PaletteRenderable, bounds: { [name: string]: Rect | undefined }) {
	const atlas = sprites.paletteSpriteSheet.sprites;
	if (!color || !atlas.includes(color) || !isMatch(color, { ox: 0, oy: 0, w: 21, h: 36 }) ||
		!shadow || !atlas.includes(shadow) || !isMatch(shadow, { ox: 4, oy: 33, w: 13, h: 5 })) {
		throw new Error('pine_2 must keep its original color and shadow layers and offsets');
	}
	// The renderer clamps unavailable palette indices. A missing winter slot would silently reuse autumn.
	if (!palettes || !palettes[0]?.length || palettes[1]?.length !== palettes[0].length || palettes[2]?.length !== palettes[0].length) {
		throw new Error('pine_2 requires matching summer, autumn and winter palettes');
	}
	for (const key of ['pine2', 'expedition:branch_pine']) {
		if (entityViews.has(key) && !isEqual(bounds[key], { x: -10, y: -35, w: 21, h: 38 })) {
			throw new Error(key + ' must keep the pine_2 origin and bounds');
		}
	}
}

export function generateGameData(directory: string, canvas: HTMLCanvasElement) {
	const sheet = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
	const terrain = extractTerrainData(sheet);
	const hash = createHash('sha256').update(terrain).digest('hex');
	const bounds: { [key: string]: Rect } = {};
	entityViews.forEach((parts, name) => {
		for (const part of parts) {
			if (part.bounds) bounds[name] = part.bounds;
		}
	});
	checkPine(sprites.pine_2, bounds);
	const counts = mapValues(sets, (types: ColorExtraSet[]) => types.map(patterns => patterns && patterns.map(getColorCount)));

	writeFileSync(join(directory, 'terrain.bin'), terrain);
	writeFileSync(join(directory, 'gameplay.ts'), [
		'// generated file',
		"import { Rect } from '../common/interfaces';",
		'export const entityBounds: { [name: string]: Rect | undefined } = ' + JSON.stringify(bounds) + ';',
		"export const terrainHash = '" + hash + "';",
		'export const cloudWidth = ' + sprites.cloud.shadow!.w + ';',
		'export const characterColors = ' + JSON.stringify(counts) + ';',
		'',
	].join('\n'));
	// The shared catalog imports gameplay.ts, which does not exist before a clean generation.
	checkEntityViews(require('../common/entities').getEntityKeys());
}
