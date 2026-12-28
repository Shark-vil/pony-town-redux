import { lerpColors, withAlphaFloat } from '../common/color';
import { WHITE, BLACK } from '../common/colors';
import { SHADOW_COLOR } from './colors';
import { MapEnvironment, Season, WorldState } from '../common/interfaces';
import { DAY_END, DAY_LENGTH, DAY_START, getHour, HOUR_LENGTH, mapTime, SUN_HALF } from '../common/timeUtils';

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

const SUN_GAP = SUN_HALF / 2;

export interface LightData {
	lightColors: number[];
	shadowColors: number[];
	lightStops: number[];
}

export function createLightData(season: Season): LightData {
	const lightDay = WHITE;
	const lightNight = season === Season.Winter ? 0x253f76ff : 0x2b3374ff;

	const sunrise1 = 0x853d7dff;
	const sunrise2 = 0xc96161ff;
	const sunrise3 = 0xeeb7a0ff;

	const sunset1 = sunrise3;
	const sunset2 = sunrise2;
	const sunset3 = sunrise1;

	const shadowAlphaMultiplier = season === Season.Winter ? 0.7 : 1;
	const shadowDay = withAlphaFloat(BLACK, 0.3 * shadowAlphaMultiplier);
	const shadowNight = withAlphaFloat(BLACK, 0.2 * shadowAlphaMultiplier);
	const shadowSunset = withAlphaFloat(BLACK, 0.25 * shadowAlphaMultiplier);
	const shadowSunrise = withAlphaFloat(BLACK, 0.25 * shadowAlphaMultiplier);

	const lightPoints = [
		// night
		{ time: 0, light: lightNight, shadow: shadowNight },

		// transition to day
		{ time: DAY_START - SUN_HALF, light: lightNight, shadow: shadowNight },
		{ time: DAY_START - SUN_HALF + SUN_GAP, light: sunrise1, shadow: shadowSunrise },
		{ time: DAY_START - SUN_HALF + SUN_GAP * 2, light: sunrise2, shadow: shadowSunrise },
		{ time: DAY_START - SUN_HALF + SUN_GAP * 3, light: sunrise3, shadow: shadowSunrise },
		{ time: DAY_START + SUN_HALF, light: 0xffeedaff, shadow: shadowDay },
		{ time: 12, light: lightDay, shadow: shadowDay },

		// transition to night
		{ time: DAY_END - SUN_HALF, light: 0xffe6caff, shadow: shadowDay },
		{ time: DAY_END - SUN_HALF + SUN_GAP, light: sunset1, shadow: shadowSunset },
		{ time: DAY_END - SUN_HALF + SUN_GAP * 2, light: sunset2, shadow: shadowSunset },
		{ time: DAY_END - SUN_HALF + SUN_GAP * 3, light: sunset3, shadow: shadowSunset },
		{ time: DAY_END + SUN_HALF, light: lightNight, shadow: shadowNight },

		// night
		{ time: 24, light: lightNight, shadow: shadowNight },
	];

	const lightColors = lightPoints.map(l => l.light);
	const shadowColors = lightPoints.map(l => l.shadow);
	const lightStops = lightPoints.map(l => l.time);

	return { lightColors, shadowColors, lightStops };
}

export function getLightColor(data: LightData, time: number): number {
	return getColorForTime(time, data.lightStops, data.lightColors, WHITE);
}

export function getShadowColor(data: LightData, time: number): number {
	return getColorForTime(time, data.lightStops, data.shadowColors, SHADOW_COLOR);
}

function getColorForTime(time: number, stops: number[], colors: number[], defaultColor: number) {
	const hourOfDay = getHour(time);

	for (let i = 1; i < stops.length; i++) {
		if (stops[i] >= hourOfDay) {
			const from = stops[i - 1];
			const to = stops[i];
			const fromLight = colors[i - 1];
			const toLight = colors[i];
			const t = (hourOfDay - from) / (to - from);
			return lerpColors(fromLight, toLight, t * t * (3 - 2 * t));
		}
	}

	return defaultColor;
}
