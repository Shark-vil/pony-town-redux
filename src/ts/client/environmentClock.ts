import { lerpColors } from '../common/color';
import { MapEnvironment, Season, WorldState } from '../common/interfaces';
import { createLightData, DAY_LENGTH, getLightColor, getShadowColor, HOUR_LENGTH, mapTime } from '../common/timeUtils';

// Finish corrections before the next one-second /time stop broadcast.
const transitionMs = 750;

export class EnvironmentClock {
	lightData = createLightData(Season.Summer);
	private worldStart = 0;
	private speed = 1;
	private fixed?: number;
	private changedAt = -transitionMs;
	private correction = 0;
	private startLight = 0;
	private startShadow = 0;

	sync(now: number, env?: MapEnvironment, state?: Pick<WorldState, 'time' | 'timeFrozen' | 'timeSpeed' | 'frozenHour'>,
		immediate = false) {
		const previous = this.read(now);
		// A large time jump can compress all of twilight into one frame. Fade from the colors on screen.
		this.startLight = this.light(now);
		this.startShadow = this.shadow(now);
		if (state) {
			this.speed = state.timeFrozen ? 0 : state.timeSpeed || 1;
			const time = state.timeFrozen && state.frozenHour !== undefined ? state.frozenHour * HOUR_LENGTH : state.time;
			this.worldStart = time - now * this.speed;
		}
		this.fixed = env && env.time ? mapTime(0, env) : undefined;
		this.changedAt = immediate ? now - transitionMs : now;
		const offset = previous - this.target(now);
		// Wrap the error, so 23:59 to 00:01 travels two minutes.
		this.correction = immediate ? 0 : offset - Math.round(offset / DAY_LENGTH) * DAY_LENGTH;
	}

	private target(now: number) {
		const phase = this.fixed === undefined ? (this.worldStart + now * this.speed) % DAY_LENGTH : this.fixed;
		return phase < 0 ? phase + DAY_LENGTH : phase;
	}

	private remaining(now: number) {
		const t = Math.max(0, 1 - (now - this.changedAt) / transitionMs);
		return t * t * (3 - 2 * t);
	}

	light(now: number) {
		const color = getLightColor(this.lightData, this.target(now));
		const weight = this.remaining(now);
		return weight ? lerpColors(color, this.startLight, weight) : color;
	}

	shadow(now: number) {
		const color = getShadowColor(this.lightData, this.target(now));
		const weight = this.remaining(now);
		return weight ? lerpColors(color, this.startShadow, weight) : color;
	}

	read(now: number) {
		const phase = (this.target(now) + this.correction * this.remaining(now)) % DAY_LENGTH;
		return phase < 0 ? phase + DAY_LENGTH : phase;
	}
}
