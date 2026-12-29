import '../lib';
import { assert, spy } from 'sinon';
import { Audio } from '../../components/services/audio';
import { Howler } from 'howler';
import { expect } from 'chai';
import { MapType } from '../../common/interfaces';

describe('Audio effects', () => {
	it('resumes a suspended context and cancels a pending hit when muted', async () => {
		const hooves = new Audio().hooves;
		const hit = spy();
		Object.assign(hooves, { hit });
		const original = Howler.ctx;
		try {
			Howler.ctx = { state: 'suspended', resume: () => Promise.resolve() } as AudioContext;
			const mix = { gain: 1, pan: 0, remote: false };
			await hooves.play('grass', 'step', false, mix, MapType.None);
			assert.calledOnce(hit);
			const pending = hooves.play('grass', 'step', false, mix, MapType.None);
			hooves.stop();
			await pending;
			assert.calledOnce(hit);
		} finally {
			Howler.ctx = original;
		}
	});

	it('reserves local hoof playback in a crowd and releases all voices on map changes', () => {
		const hooves = new Audio().hooves;
		Object.assign(hooves, { samples: new Map([['grass_walk', [{}]]]) });
		const start = spy();
		const stop = spy();
		const original = Howler.ctx;
		const context = {
			createBufferSource: () => ({ start, stop, playbackRate: {}, connect() {}, disconnect() {} }),
			createGain: () => ({ gain: {}, connect() {} }),
		};
		try {
			Howler.ctx = context as unknown as AudioContext;
			const mix = { gain: .3, pan: 0, remote: true };
			for (let i = 0; i < 12; i++) hooves.play('grass', 'step', false, mix, MapType.None);
			expect(start.callCount).equal(8);
			hooves.play('grass', 'step', false, { ...mix, remote: false }, MapType.None);
			expect(start.callCount).equal(9);
			hooves.stop();
			expect(stop.callCount).equal(9);
			hooves.play('grass', 'step', false, mix, MapType.None);
			expect(start.callCount).equal(10);
		} finally {
			Howler.ctx = original;
		}
	});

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
