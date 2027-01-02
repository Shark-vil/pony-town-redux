import { Injectable } from '@angular/core';
import { Howl } from 'howler';
import { random, sample } from 'lodash';
import { Season, Holiday, MapType } from '../../common/interfaces';
import { getUrl } from '../../client/rev';
import { HoofAudio } from './hoofAudio';

const soundEffects = ['place', 'undo', 'rotate', 'click', 'hover'] as const;
export type SoundEffect = typeof soundEffects[number];

interface Track {
	name: string;
	src: string[];
	howl?: Howl;
}

function musicTrack(name: string): Track {
	return { name, src: [getUrl(`music/${name}.webm`), getUrl(`music/${name}.mp3`)] };
}

function getTracks(season: Season, holiday: Holiday, map: MapType) {
	switch (map) {
		case MapType.Island:
			return [
				'island',
				'sunny-island',
			];
		case MapType.House:
			return [
				'happy-house',
				'sweet-home',
			];
		case MapType.Cave:
			return [
				'cave-crystals',
				'cave-secrets',
			];
		default:
			return [
				//'largo',
				//'musicbox',
				//'unrest',
				'bossanova',
				'clop',
				'fivefour',
				'hypnosis',
				'scherzo',
				'trills',
				'waltzalt',
				...(season === Season.Winter ? [
					'trees-winter',
					'reindeer-winter',
				] : [
						'trees',
						'reindeer',
					]),
				'season',
				'ambient',
				'building',
				'school',
				'falling',
				'tio',
				'orchid',
				...(season === Season.Winter ? [
					'xmas-air',
					'xmas-horns',
					'xmas-presents',
				] : []),
				...(holiday === Holiday.Halloween ? [
					'ghost',
					'pumpkin',
				] : []),
			];
	}
}

const FADE_TRACKS = true;

function fadeOut(track: Track, id: number, volume: number) {
	const howl = track && track.howl;

	if (howl) {
		if (FADE_TRACKS) {
			howl
				.fade(volume, 0, 1000, id)
				.once('fade', () => howl.pause(id).stop(id), id);
		} else {
			howl
				.volume(0, id)
				.pause(id)
				.stop(id);
		}
	}
}

function fadeIn(track: Track, id: number, volume: number) {
	if (track && track.howl) {
		track.howl.fade(0, volume, 1000, id);
	}
}

interface Instance {
	id: number;
	track: Track;
}

@Injectable({ providedIn: 'root' })
export class Audio {
	readonly hooves = new HoofAudio();
	private effects?: Map<SoundEffect, Howl>;
	private scene?: Track;
	private library = new Map<string, Track>();
	private volume = 0;
	private loops = 0;
	private playing = false;
	private stopped: Instance[] = [];
	private instance?: Instance;
	private allTracks: Track[] = [];

	get trackName() {
		return this.volume ? (this.instance?.track || this.scene || this.allTracks[0])?.name || '' : '';
	}

	get canSkip() {
		return this.playing && !this.scene && this.allTracks.length > 1;
	}

	get currentTrackIndex() {
		return this.instance ? this.allTracks.findIndex(t => t === this.instance!.track) : -1;
	}

	get isPlaying() {
		return this.playing;
	}

	get currentTime(): number {
		if (this.instance) {
			const howl = this.instance.track.howl;
			if (howl && howl.playing(this.instance.id)) {
				return howl.seek(this.instance.id) as number;
			}
		}
		return 0;
	}

	get duration(): number {
		if (this.instance && this.instance.track.howl) {
			return this.instance.track.howl.duration();
		}
		return 0;
	}

	get progress(): number {
		const dur = this.duration;
		return dur ? (this.currentTime / dur) * 100 : 0;
	}

	prepareEffects() {
		if (!this.effects) {
			this.effects = new Map(soundEffects.map(effect => [effect, new Howl({
				src: [getUrl(`sounds/${effect}.wav`)],
			})]));
		}
	}
	playEffect(effect: SoundEffect) {
		this.prepareEffects();
		const sound = this.effects!.get(effect)!;
		// Each button entry can start its own quiet hover sound.
		if (sound.state() === 'loaded' && (effect === 'hover' || !sound.playing())) sound.play();
	}

	private track(name: string) {
		let track = this.library.get(name);
		if (!track) {
			track = musicTrack(name);
			this.library.set(name, track);
		}
		return track;
	}
	initTracks(season: Season, holiday: Holiday, map: MapType) {
		this.scene = undefined;
		this.allTracks = getTracks(season, holiday, map).map(name => this.track(name));
		this.loops = 0;
	}
	/** Use a single loop for a temporary scene, preserving the player's volume and pause state. */
	setSceneTrack(name?: string) {
		if (name === this.scene?.name) return;
		this.scene = name ? this.track(name) : undefined;
		if (this.playing && this.volume) this.playRandomTrack();
		else {
			if (this.instance) this.instance.track.howl?.stop(this.instance.id);
			this.instance = undefined;
		}
	}
	setVolume(volume: number) {
		this.volume = volume / 100;

		if (this.playing) {
			if (this.instance) {
				this.setInstanceVolume(this.instance, this.volume);
			} else if (this.volume) {
				this.playRandomTrack();
			}
		}
	}
	play() {
		try {
			if (!this.playing) {
				this.playing = true;

				if (this.volume) {
					if (this.instance) {
						this.resumeInstance(this.instance);
					} else {
						this.playRandomTrack();
					}
				}
			}
		} catch (e) {
			console.error(e);
		}
	}
	playOrSwitchToRandomTrack() {
		if (FADE_TRACKS) {
			if (this.playing && this.volume) {
				this.playRandomTrack();
			} else {
				this.play();
			}
		} else {
			this.play();
		}
	}
	pause() {
		// A fade-out schedules a stop that can silence a rapid resume of the same Howler ID.
		this.playing = false;
		if (this.instance) this.instance.track.howl!.pause(this.instance.id);
	}
	stop() {
		this.playing = false;
		this.stopInstance(this.instance);
		this.instance = undefined;
	}
	forcePlay() {
		if (!this.playing) return;
		if (!this.instance || !this.instance.track.howl!.playing(this.instance.id)) {
			this.playRandomTrack();
		}
	}
	touch() {
		this.stopInstances();
		if (this.playing) this.setInstanceVolume(this.instance, this.volume);
	}
	private switchToTrack(track: Track) {
		if (this.instance && this.instance.track === track) {
			return false;
		} else {
			this.stopInstance(this.instance);
			this.instance = this.playTrack(track);
			return true;
		}
	}
	playRandomTrack() {
		if (this.scene) {
			this.switchToTrack(this.scene);
			this.loops = Infinity;
			return;
		}
		const choices = this.allTracks.filter(track => track !== this.instance?.track);
		if (choices.length) this.switchToTrack(sample(choices)!);
		this.loops = random(4, 7);
	}

	playNextTrack() {
		if (!this.canSkip) return;
		const currentIndex = this.currentTrackIndex;
		if (currentIndex >= 0 && currentIndex < this.allTracks.length - 1) {
			this.switchToTrack(this.allTracks[currentIndex + 1]);
		} else {
			this.playRandomTrack();
		}
	}

	playPreviousTrack() {
		if (!this.canSkip) return;
		const currentIndex = this.currentTrackIndex;
		if (currentIndex > 0) {
			this.switchToTrack(this.allTracks[currentIndex - 1]);
		} else {
			this.playRandomTrack();
		}
	}
	private playTrack(track: Track): Instance {
		this.prepareTrack(track);
		const id = track.howl!.play();
		fadeIn(track, id, this.volume);
		return { id, track };
	}
	private resumeInstance({ track, id }: Instance) {
		track.howl!.play(id);
		fadeIn(track, id, this.volume);
	}
	private stopInstance(instance: Instance | undefined) {
		if (instance) {
			this.stopped.push(instance);
		}

		this.stopInstances();
	}
	private stopInstances() {
		this.stopped.forEach(({ track, id }) => fadeOut(track, id, this.volume));
		this.stopped = this.stopped.filter(({ track, id }) => track.howl!.playing(id));
	}
	private setInstanceVolume(instance: Instance | undefined, volume: number) {
		if (instance) {
			const howl = instance.track.howl!;
			howl.volume(volume, instance.id);

			if (volume && !howl.playing(instance.id)) {
				howl.play(instance.id);
			} else if (!volume && howl.playing(instance.id)) {
				howl.pause(instance.id);
			}
		}
	}
	private prepareTrack(track: Track) {
		if (!track.howl) {
			track.howl = new Howl({
				src: track.src,
				loop: true,
				html5: true,
			});

			track.howl.on('end', id => this.onEnd(id));
		}
	}
	private handlingOnEnd = 0;
	private handlingOnEndAt = 0;
	private onEnd(id: number) {
		if (
			this.instance && this.instance.id === id && --this.loops < 0 &&
			(this.handlingOnEnd !== id || this.handlingOnEndAt < performance.now())
		) {
			this.handlingOnEnd = id;
			this.handlingOnEndAt = performance.now() + 500;

			if (this.volume && this.playing) {
				this.playRandomTrack();
			} else {
				this.stopInstance(this.instance);
			}
		}
	}
}
