import { MINUTE } from './constants';
import { MapEnvironment } from './interfaces';

export const DAY_START = 4.75; // 04:45
export const DAY_END = 20.25; // 20:15
const SUN_EASE = 1.5; // 01:30
export const SUN_HALF = SUN_EASE / 2;

export const HOUR_LENGTH = 2 * MINUTE; // 48 min -> 24 hours
export const DAY_LENGTH = HOUR_LENGTH * 24;

const getTimeOfDay = (time: number) => time % DAY_LENGTH;
const getHourOfDay = (timeOfDay: number) => timeOfDay * 24 / DAY_LENGTH;

export function mapTime(time: number, env?: MapEnvironment) {
	if (!env || !env.time) return time;
	switch (env.time) {
		case 1: return 12 * HOUR_LENGTH;
		case 2: return 0;
		case 3: return DAY_START * HOUR_LENGTH;
		case 4: return DAY_END * HOUR_LENGTH;
		default: return env.pausedAt * HOUR_LENGTH;
	}
}

export function getHour(time: number) {
	const timeOfDay = getTimeOfDay(time);
	const hourOfDay = getHourOfDay(timeOfDay);
	return hourOfDay;
}

export function formatHourMinutes(time: number): string {
	const timeOfDay = getTimeOfDay(time);
	const minutesInDay = 60 * 24;
	const totalMinutes = Math.floor(timeOfDay * minutesInDay / DAY_LENGTH);
	const minutes = totalMinutes % 60;
	const hours = Math.floor(totalMinutes / 60);
	return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
}

const isHour = (test: (hour: number) => boolean) => (time: number) => {
	return test(getHour(time));
};

export const isDay = isHour(hour => hour > DAY_START && hour <= DAY_END);
export const isNight = (time: number) => !isDay(time);

export const isFullDay = isHour(hour => hour > (DAY_START + SUN_HALF) && hour <= (DAY_END - SUN_HALF));
export const isFullNight = isHour(hour => hour < (DAY_START - SUN_HALF) || hour >= (DAY_END + SUN_HALF));

export const isSunRaising = isHour(hour => hour > (DAY_START - SUN_HALF) && hour <= (DAY_START + SUN_HALF));
export const isSunSetting = isHour(hour => hour > (DAY_END - SUN_HALF) && hour <= (DAY_END + SUN_HALF));

export const isDayTime = isHour(hour => hour > DAY_START && hour < (DAY_END - SUN_HALF));
export const isNightTime = isHour(hour => hour < (DAY_START - SUN_HALF) || hour > DAY_END);
