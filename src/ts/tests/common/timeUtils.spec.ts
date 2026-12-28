import '../lib';
import { expect } from 'chai';
import { formatHourMinutes, HOUR_LENGTH, isDay, isNight } from '../../common/timeUtils';

describe('timeUtils', () => {
	describe('formatHourMinutes()', () => {
		it('formats hour and minute for the in-game day', () => {
			expect(formatHourMinutes(948765)).equal('07:54');
		});
	});

	describe('isDay()', () => {
		it('returns true if daytime', () => {
			expect(isDay(12 * HOUR_LENGTH)).true;
		});

		it('returns falst if not daytime', () => {
			expect(isDay(0)).false;
		});
	});

	describe('isNight()', () => {
		it('returns true if not daytime', () => {
			expect(isNight(12 * HOUR_LENGTH)).false;
		});

		it('returns falst if daytime', () => {
			expect(isNight(0)).true;
		});
	});
});
