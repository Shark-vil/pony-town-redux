import { Howl } from 'howler';
import type { PonyTownGame } from '../../../client/game';
import type { ModePanel } from '../../../client/modeNetwork';
import { getUrl } from '../../../client/rev';
import type { Point } from '../../../common/interfaces';
import { distance } from '../../../common/utils';

const levels = { pistol: .74, rifle: .78, bite: .62, boards: .55, snarl: .47, groan: .4 };
type Cue = keyof typeof levels;

/** Reuse the game's browser settings. New installations start with both channels muted. */
export function offerSound(game: PonyTownGame, panel: ModePanel, prepare: () => void) {
	if (game.uiSoundsEnabled && game.volume) return;
	const label = game.volume ? 'Enable sound effects' : game.uiSoundsEnabled ? 'Enable music' : 'Enable sound effects & music';
	const action = { label, run() {
		const { settings, audio } = game;
		if (!game.uiSoundsEnabled) {
			settings.browser.soundEffects = settings.browser.uiSounds = true;
			audio.prepareEffects();
			if (game.playerSoundsEnabled) audio.hooves.prepare();
		}
		if (!game.volume) {
			settings.browser.volume = 40;
			audio.setVolume(game.volume);
			audio.play();
		}
		prepare();
		settings.saveBrowserSettings();
		panel.actions.splice(panel.actions.indexOf(action), 1);
	} };
	panel.actions.push(action);
}

export function combatSound(game: PonyTownGame) {
	const sounds = new Map<Cue, Howl>();
	let nextCall = 0;
	let snarl = false;
	function prepare() {
		if (!game.uiSoundsEnabled || sounds.size) return;
		for (const cue of Object.keys(levels) as Cue[]) {
			sounds.set(cue, new Howl({ src: [getUrl(`sounds/survival/${cue}.wav`)] }));
		}
	}
	function play(cue: Cue, at: Point) {
		const player = game.player;
		if (!player || !game.uiSoundsEnabled || document.hidden) return;
		const range = distance(player, at);
		if (range >= 16) return;
		prepare();
		const sound = sounds.get(cue)!;
		const gun = cue === 'rifle' || cue === 'pistol';
		if (sound.state() !== 'loaded' || (!gun && sound.playing())) return;
		const id = sound.play();
		sound.volume(levels[cue] * (1 - range / 16), id);
		if (at.x !== player.x) sound.stereo((at.x - player.x) / 16, id);
		sound.rate(1 + (Math.random() - .5) * (gun ? .075 : .28), id);
	}
	prepare();
	return {
		prepare,
		play,
		wave(defending: boolean, targets: number[]) {
			prepare();
			game.audio.setSceneTrack(defending ? 'nightwatch' : undefined);
			if (!defending) {
				nextCall = 0;
				sounds.get('groan')?.stop();
				sounds.get('snarl')?.stop();
				return;
			}
			const now = performance.now();
			if (now < nextCall || !game.player || !game.uiSoundsEnabled) return;
			let nearest: Point | undefined;
			for (const id of targets) {
				const enemy = game.map.entitiesById.get(id);
				if (enemy && (!nearest || distance(game.player, enemy) < distance(game.player, nearest))) nearest = enemy;
			}
			if (nearest) {
				snarl = !snarl;
				play(snarl ? 'snarl' : 'groan', nearest);
				nextCall = now + (snarl ? 1650 : 2950) + Math.random() * 750;
			}
		},
		close() {
			for (const sound of sounds.values()) sound.unload();
			game.audio.setSceneTrack(undefined);
		},
	};
}
