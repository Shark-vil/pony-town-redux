import '../lib';
import { expect } from 'chai';
import { PonyTownGame } from '../../client/game';
import { MAX_SCALE, MIN_SCALE } from '../../client/constants';

describe('World zoom', () => {
	it('steps once, persists changes and stops at both limits without wrapping', () => {
		const saved: number[] = [];
		const browser = { scale: MIN_SCALE };
		const saveBrowserSettings = () => saved.push(browser.scale);
		// Exercise the real zoom methods without initializing the renderer or audio.
		const game: PonyTownGame = Object.assign(Object.create(PonyTownGame.prototype), {
			scale: MIN_SCALE, settings: { browser, saveBrowserSettings },
		});
		game.zoomOut();
		expect(saved).empty;
		for (let scale = MIN_SCALE + 1; scale <= MAX_SCALE; scale++) {
			game.zoomIn();
			expect(game.scale).equal(scale);
			expect(browser.scale).equal(scale);
		}
		game.zoomIn();
		expect(game.scale).equal(MAX_SCALE);
		game.zoomOut();
		expect(game.scale).equal(MAX_SCALE - 1);
		expect(saved).deep.equal([2, 3, 4, 5, 6, 7, 8, 7]);
	});
});
