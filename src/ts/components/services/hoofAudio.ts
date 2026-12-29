import { Howler } from 'howler';
import { getUrl } from '../../client/rev';
import type { Contact, hoofMix, hoofSurface } from '../../client/hoofSounds';
import { MapType } from '../../common/interfaces';

type Mix = NonNullable<ReturnType<typeof hoofMix>>;
type Surface = NonNullable<ReturnType<typeof hoofSurface>>;

const banks = [
	'dirt_walk', 'dirt_run', 'dirt_land', 'grass_walk', 'grass_run', 'snow_walk', 'snow_run',
	'squeakywood_walk', 'concrete_walk', 'concrete_run', 'water_through', 'water_wander', 'hooves',
];

export class HoofAudio {
	private samples = new Map<string, AudioBuffer[]>();
	private last = new Map<string, AudioBuffer>();
	private voices = new Set<AudioBufferSourceNode>();
	private remoteVoices = 0;
	private reverb?: ConvolverNode;
	private resuming?: Promise<void>;

	stop() {
		this.resuming = undefined;
		for (const source of this.voices) {
			source.onended = null;
			source.stop();
			source.disconnect();
		}
		this.voices.clear();
		this.remoteVoices = 0;
		this.reverb?.disconnect();
		this.reverb = undefined;
	}

	private room(context: AudioContext, map: MapType) {
		if (this.reverb) return this.reverb;
		const cave = map === MapType.Cave;
		const length = Math.round(context.sampleRate * (cave ? 1.25 : .45));
		const impulse = context.createBuffer(2, length, context.sampleRate);
		for (let channel = 0; channel < 2; channel++) {
			const samples = impulse.getChannelData(channel);
			for (let i = 0; i < length; i++) {
				samples[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3;
			}
		}
		const wet = context.createGain();
		wet.gain.value = cave ? .32 : .17;
		this.reverb = context.createConvolver();
		this.reverb.buffer = impulse;
		this.reverb.connect(wet).connect(Howler.masterGain);
		return this.reverb;
	}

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

	async play(surface: Surface, contact: Contact, running: boolean, mix: Mix, map: MapType) {
		const context = Howler.ctx;
		if (!context) return;
		if (context.state === 'suspended') {
			// Howler suspends idle audio. Keep the first hit only if playback resumes within one sprite frame.
			if (this.resuming) return;
			const started = performance.now();
			const resume = this.resuming = context.resume();
			try {
				await resume;
				if (this.resuming !== resume || performance.now() - started > 1000 / 24) return;
			} catch {
				return;
			} finally {
				if (this.resuming === resume) this.resuming = undefined;
			}
		}
		if (surface === 'water') {
			this.hit(contact === 'swim' ? 'water_wander' : 'water_through', mix, map);
		} else if (contact === 'land' && surface === 'dirt') {
			this.hit('dirt_land', mix, map);
		} else {
			const fast = (running || contact === 'land') && surface !== 'squeakywood';
			this.hit(surface + (fast ? '_run' : '_walk'), mix, map);
			if (surface === 'concrete' || surface === 'squeakywood') this.hit('hooves', mix, map);
		}
	}

	private hit(bank: string, mix: Mix, map: MapType) {
		if (mix.remote && this.remoteVoices >= 8) return;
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
		gain.gain.value = mix.gain * (bank === 'hooves' ? .8 : 1);
		source.connect(gain);
		let output: AudioNode = gain;
		if (mix.pan) {
			const panner = context.createStereoPanner();
			panner.pan.value = mix.pan;
			output = gain.connect(panner);
		}
		output.connect(Howler.masterGain);
		if (map === MapType.House || map === MapType.Cave) output.connect(this.room(context, map));
		this.voices.add(source);
		if (mix.remote) this.remoteVoices++;
		source.onended = () => {
			this.voices.delete(source);
			if (mix.remote) this.remoteVoices--;
			source.disconnect();
		};
		// The three clops have 38–49 ms of lead-in before the attack.
		source.start(0, bank === 'hooves' ? .035 : 0);
	}
}
