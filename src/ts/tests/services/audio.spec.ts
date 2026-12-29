import '../lib';
import { assert, spy } from 'sinon';
import { Audio } from '../../components/services/audio';

describe('Audio effects', () => {
	it('starts a hover sound while another one is still playing', () => {
		const hover = { state: () => 'loaded', playing: () => true, play: spy() };
		const click = { state: () => 'loaded', playing: () => true, play: spy() };
		const audio = new Audio();
		Object.assign(audio, { effects: new Map([['hover', hover], ['click', click]]) });

		audio.playEffect('hover');
		audio.playEffect('hover');
		audio.playEffect('click');

		assert.calledTwice(hover.play);
		assert.notCalled(click.play);
	});
});
