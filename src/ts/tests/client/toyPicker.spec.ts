import '../lib';
import { expect } from 'chai';
import { spy, assert } from 'sinon';
import { mock } from '../mocks';
import { initializeToys } from '../../client/ponyDraw';
import { PonyTownGame } from '../../client/game';
import { mockPaletteManager } from '../../graphics/paletteManager';
import { Action } from '../../common/interfaces';
import { Model } from '../../components/services/model';
import { SelectToyModal } from '../../components/shared/select-toy-modal/select-toy-modal';

describe('Toy picker', () => {
	it('keeps the original ID when searching by label or number and clearing', () => {
		initializeToys(mockPaletteManager);
		const actionParam = spy();
		const model = mock(Model, { pony: {}, account: { state: { toys: '2147483648' } } });
		const game = mock(PonyTownGame, { send: (run: Function) => run({ actionParam }) });
		const picker = new SelectToyModal(model, game);
		expect(picker.results.length).equal(32);
		picker.filter('Missing');
		expect(picker.results).empty;
		picker.filter(' HALO ');
		expect(picker.results.map(t => t.id)).deep.equal([32]);
		picker.selectedToy = picker.results[0].id;
		picker.filter('#1');
		expect(picker.results.map(t => t.id)).deep.equal([1]);
		picker.filter('');
		expect(picker.results.length).equal(32);
		picker.confirmSelection();
		picker.selectedToy = 1;
		picker.confirmSelection();
		assert.calledOnce(actionParam);
		assert.calledWithExactly(actionParam, Action.DropToy, 32);
	});
});
