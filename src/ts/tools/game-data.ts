import { createHash } from 'crypto';
import { writeFileSync } from 'fs';
import { join } from 'path';
import { mapValues } from 'lodash';
import { Rect } from '../common/interfaces';
import { ColorExtraSet } from '../graphics/interfaces';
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
	const counts = mapValues(sets, (types: ColorExtraSet[]) => types.map(patterns => patterns && patterns.map(getColorCount)));

	writeFileSync(join(directory, 'terrain.bin'), terrain);
	writeFileSync(join(directory, 'gameplay.ts'), [
		'// generated file',
		'/* tslint:disable */',
		"import { Rect } from '../common/interfaces';",
		'export const entityBounds: { [name: string]: Rect | undefined } = ' + JSON.stringify(bounds) + ';',
		"export const terrainHash = '" + hash + "';",
		'export const cloudWidth = ' + sprites.cloud.shadow!.w + ';',
		'export const characterColors = ' + JSON.stringify(counts) + ';',
		'',
	].join('\n'));
}
