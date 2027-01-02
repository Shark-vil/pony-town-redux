import { Howl } from 'howler';
import type { Point } from '../../common/interfaces';
import { distance } from '../../common/utils';
import type { PonyTownGame } from '../game';
import { getUrl } from '../rev';

const levels = {
	pistol: .74, rifle: .78, swing: .58, impact: .8, equip: .52, bite: .62, snarl: .47, groan: .4,
	purchase: .44, build: .72, knock: .66, boards: .76,
};
type Cue = keyof typeof levels;

export function weaponSound(game: PonyTownGame) {
	const sounds = new Map<Cue, Howl>();
	function prepare(cues: Cue[] = ['pistol', 'rifle', 'swing', 'impact', 'equip']) {
		if (!game.uiSoundsEnabled) return;
		for (const cue of cues) {
			if (!sounds.has(cue)) sounds.set(cue, new Howl({ src: [getUrl(`sounds/survival/${cue}.wav`)] }));
		}
	}
	function play(cue: Cue, at: Point) {
		const player = game.player;
		if (!player || !game.uiSoundsEnabled || document.hidden) return;
		const range = distance(player, at);
		if (range >= 16) return;
		prepare([cue]);
		const sound = sounds.get(cue)!;
		const gun = cue === 'rifle' || cue === 'pistol';
		if (sound.state() !== 'loaded' || (!gun && sound.playing())) return;
		const id = sound.play();
		sound.volume(levels[cue] * (1 - range / 16), id);
		if (at.x !== player.x) sound.stereo((at.x - player.x) / 16, id);
		sound.rate(1 + (Math.random() - .5) * (gun ? .075 : .28), id);
	}
	return {
		prepare, play,
		stop(cue: Cue) { sounds.get(cue)?.stop(); },
		close() { for (const sound of sounds.values()) sound.unload(); },
	};
}
