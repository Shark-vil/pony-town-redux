import '../lib';
import { assert, spy, stub } from 'sinon';
import { Audio } from '../../components/services/audio';
import { Howler } from 'howler';
import { expect } from 'chai';
import { Holiday, MapType, Season } from '../../common/interfaces';

describe('Audio effects', () => {
	it('keeps a paused battle quiet on touch and resumes without queuing a delayed stop', () => {
		const audio = new Audio();
		const howl = { play: spy((_id?: number) => 42), once: spy(), pause: spy(), fade: spy(), playing: () => false, volume: spy() };
		audio.setSceneTrack('nightwatch');
		Object.assign(audio['scene']!, { howl });
		audio.setVolume(35);
		audio.play();
		audio.pause();
		audio.touch();
		audio.forcePlay();
		assert.calledOnceWithExactly(howl.pause, 42);
		assert.calledOnce(howl.play);
		audio.play();
		assert.calledTwice(howl.play);
		assert.calledWithExactly(howl.play, 42);
		assert.notCalled(howl.fade);
	});

	it('waits for HTML playback and fades a reused battle track in on every wave', () => {
		const audio = new Audio();
		let nextId = 0;
		const player = () => ({
			play: () => ++nextId, playing: () => true, once: spy(), stop: spy(),
			fade: stub().returnsThis(),
		});
		const battle = player();
		audio.initTracks(Season.Spring, Holiday.None, MapType.Island);
		for (const track of audio['allTracks']) Object.assign(track, { howl: player() });
		audio.setSceneTrack('nightwatch');
		Object.assign(audio['scene']!, { howl: battle });
		audio.setVolume(40);
		audio.play();
		for (const id of [1, 3, 5]) {
			expect(battle.fade.callCount).equal(id - 1);
			expect(battle.once.lastCall.args[0]).equal('play');
			battle.once.lastCall.args[1]();
			assert.calledWithExactly(battle.fade, 0, .4, 1000, id);
			audio.setSceneTrack(undefined);
			expect(battle.once.lastCall.args[0]).equal('fade');
			battle.once.lastCall.args[1]();
			assert.calledWithExactly(battle.stop, id);
			audio.setSceneTrack('nightwatch');
		}
		assert.callCount(battle.fade, 6);
		// The next start resolves after we have already left the scene.
		const lateStart = battle.once.lastCall.args[1];
		audio.setSceneTrack(undefined);
		lateStart();
		assert.calledWithExactly(battle.stop, 7);
	});

	it('keeps Play available across a paused scene change and reuses the same collection on return', () => {
		const audio = new Audio();
		const island = () => audio.initTracks(Season.Spring, Holiday.None, MapType.Island);
		island();
		const tracks = audio['allTracks'];
		const start = spy((track: any) => {
			track.howl = { volume() {}, playing: () => true, pause() {}, stop() {} };
			return { track, id: 1 };
		});
		Object.assign(audio, { playTrack: start, stopInstance() {} });
		audio.setVolume(35);
		audio.play();
		audio.pause();
		audio.setSceneTrack('nightwatch');
		expect(audio.trackName).equal('nightwatch');
		expect(audio.canSkip || audio.isPlaying).false;
		audio.playNextTrack();
		audio.playPreviousTrack();
		assert.calledOnce(start);
		audio.play();
		const battle = start.secondCall.args[0];
		expect(battle.name).equal('nightwatch');
		audio.setSceneTrack('nightwatch');
		assert.calledTwice(start);
		audio.setSceneTrack(undefined);
		expect(audio.trackName).oneOf(['island', 'sunny-island']);
		expect(audio.canSkip).true;
		island();
		expect(audio['allTracks'][0]).equal(tracks[0]);
		audio.setVolume(0);
		audio.setSceneTrack('nightwatch');
		expect(audio.trackName).equal('');
		audio.setVolume(35);
		expect(start.lastCall.args[0]).equal(battle);
	});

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
