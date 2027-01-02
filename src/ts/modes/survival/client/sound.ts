import type { PonyTownGame } from '../../../client/game';
import type { ModePanel } from '../../../client/modeNetwork';
import { weaponSound } from '../../../client/weapons/sound';
import type { Point } from '../../../common/interfaces';
import { distance } from '../../../common/utils';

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
	const sounds = weaponSound(game);
	let nextCall = 0;
	let snarl = false;
	function prepare() {
		sounds.prepare();
		sounds.prepare(['bite', 'knock', 'boards', 'snarl', 'groan', 'purchase', 'build']);
	}
	prepare();
	return {
		prepare,
		play: sounds.play,
		wave(defending: boolean, targets: number[]) {
			prepare();
			game.audio.setSceneTrack(defending ? 'nightwatch' : undefined);
			if (!defending) {
				nextCall = 0;
				sounds.stop('groan');
				sounds.stop('snarl');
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
				sounds.play(snarl ? 'snarl' : 'groan', nearest);
				nextCall = now + (snarl ? 1650 : 2950) + Math.random() * 750;
			}
		},
		close() {
			sounds.close();
			game.audio.setSceneTrack(undefined);
		},
	};
}
