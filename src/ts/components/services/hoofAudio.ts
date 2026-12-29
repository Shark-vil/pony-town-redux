import { Howler } from 'howler';
import { getUrl } from '../../client/rev';
import type { Contact, hoofSurface } from '../../client/hoofSounds';

const banks = [
	'dirt_walk', 'dirt_run', 'dirt_land', 'grass_walk', 'grass_run', 'snow_walk', 'snow_run',
	'squeakywood_walk', 'concrete_walk', 'concrete_run', 'water_through', 'water_wander', 'hooves',
];

export class HoofAudio {
	private samples = new Map<string, AudioBuffer[]>();
	private last = new Map<string, AudioBuffer>();

	prepare() {
		if (this.samples.size) return;
		// Howler creates its shared context lazily, including when UI sounds are off.
		Howler.volume();
		const context = Howler.ctx;
		if (!context) return;
		for (const bank of banks) {
			const buffers: AudioBuffer[] = [];
			this.samples.set(bank, buffers);
			const path = bank === 'hooves' ? bank : bank.split('_')[0] + '/' + bank;
			for (let i = 1; i <= 3; i++) {
				const url = getUrl(`sounds/hooves/${path}${i}.ogg`);
				fetch(url).then(response => {
					if (!response.ok) throw new Error(response.statusText);
					return response.arrayBuffer();
				}).then(data => context.decodeAudioData(data))
					.then(buffer => buffers.push(buffer))
					.catch(() => console.warn('Could not load hoof sound', url));
			}
		}
	}

	play(surface: NonNullable<ReturnType<typeof hoofSurface>>, contact: Contact, running: boolean, volume: number) {
		const context = Howler.ctx;
		if (!context) return;
		if (context.state === 'suspended') {
			context.resume().catch(() => {});
			return;
		}
		if (surface === 'water') {
			this.hit(contact === 'swim' ? 'water_wander' : 'water_through', volume);
		} else if (contact === 'land' && surface === 'dirt') {
			this.hit('dirt_land', volume);
		} else {
			const fast = (running || contact === 'land') && surface !== 'squeakywood';
			this.hit(surface + (fast ? '_run' : '_walk'), volume);
			if (surface === 'concrete' || surface === 'squeakywood') this.hit('hooves', volume * .8);
		}
	}

	private hit(bank: string, volume: number) {
		const buffers = this.samples.get(bank);
		if (!buffers?.length) return;
		let index = Math.floor(Math.random() * buffers.length);
		if (buffers[index] === this.last.get(bank)) index = (index + 1) % buffers.length;
		const buffer = buffers[index];
		this.last.set(bank, buffer);
		const context = Howler.ctx;
		const source = context.createBufferSource();
		source.buffer = buffer;
		source.playbackRate.value = .97 + Math.random() * .06;
		const gain = context.createGain();
		gain.gain.value = volume;
		source.connect(gain).connect(Howler.masterGain);
		// The three clops have 38–49 ms of lead-in before the attack.
		source.start(0, bank === 'hooves' ? .035 : 0);
	}
}
