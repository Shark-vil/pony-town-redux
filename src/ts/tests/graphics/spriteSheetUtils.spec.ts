import '../lib';
import { expect } from 'chai';
import { stub, assert } from 'sinon';
import { createTexturesForSpriteSheets, SpriteSheet } from '../../graphics/spriteSheetUtils';
import { createPalettes } from '../../generated/sprites';
import { createCanvas } from '../../client/canvasUtils';

function createImageData() {
	return createCanvas(10, 10).getContext('2d')!.getImageData(0, 0, 10, 10);
}

describe('spriteSheetUtils', () => {
	it('keeps transparent, RGB and RGBA entries in the order given by the generated palette', () => {
		const [first, second] = createPalettes('0 8fa804 20304050', [[0, 1, 2], [2, 1, 0]]);
		expect(Array.from(first)).deep.equal([0, 0x8fa804ff, 0x20304050]);
		expect(Array.from(second)).deep.equal([0x20304050, 0x8fa804ff, 0]);
	});

	describe('createTexturesForSpriteSheets()', () => {
		it('creates texture from image', () => {
			const gl = {} as any;
			const data = createImageData();
			const tex = {} as any;
			const createTexture = stub().returns(tex);
			const sheet: SpriteSheet[] = [
				{ sprites: [], src: 'foo', data, texture: undefined, isSingleChannel: false, palette: false },
			];

			createTexturesForSpriteSheets(gl, sheet, createTexture);

			assert.calledWith(createTexture, gl, data);
			expect(sheet[0].texture).equal(tex);
		});

		it('creates single channel texture from image', () => {
			const gl = {} as any;
			const data = createImageData();
			const tex = {} as any;
			const createTexture = stub().returns(tex);
			const sheet: SpriteSheet[] = [
				{ sprites: [], src: 'foo', data, texture: undefined, isSingleChannel: true, palette: false },
			];

			createTexturesForSpriteSheets(gl, sheet, createTexture);

			assert.calledWith(createTexture, gl, data);
			expect(sheet[0].texture).equal(tex);
		});

		it('handles empty sprites', () => {
			const createTexture = stub().returns({});
			const sheet: SpriteSheet[] = [
				{ sprites: [undefined] as any, src: 'foo', data: createImageData(),
				isSingleChannel: false, texture: undefined, palette: false },
			];

			createTexturesForSpriteSheets({} as any, sheet, createTexture);
		});
	});

	// describe('releaseTexturesForSpriteSheets()', () => {
	// 	it('disposes textures', () => {
	// 		const deleteTexture = stub();
	// 		const sheet: SpriteSheet[] = [
	// 			{ sprites: [], src: 'foo', texture: { gl: { deleteTexture } } as any, palette: false },
	// 		];

	// 		disposeTexturesForSpriteSheets(sheet);

	// 		assert.calledOnce(deleteTexture);
	// 		expect(sheet[0].texture).undefined;
	// 	});

	// 	it('handles empty texture', () => {
	// 		const sheet: SpriteSheet[] = [
	// 			{ sprites: [], src: 'foo', texture: undefined, palette: false },
	// 		];

	// 		disposeTexturesForSpriteSheets(sheet);
	// 	});

	// 	it('handles empty sprites', () => {
	// 		const sheet: SpriteSheet[] = [
	// 			{ sprites: [undefined], src: 'foo', texture: undefined, palette: false },
	// 		];

	// 		disposeTexturesForSpriteSheets(sheet);
	// 	});

	// 	it('does nothing for empty list', () => {
	// 		disposeTexturesForSpriteSheets([]);
	// 	});
	// });
});
