import '../lib';
import { expect } from 'chai';
import { useFakeTimers } from 'sinon';
import { MINUTE } from '../../common/constants';
import { measureTick, summarizeSamples } from '../../server/perfRecording';
import {
	getTimingEnabled, setTimingEnabled, setTimingRecording, timingEnd, timingEntries, timingReset, timingSnapshot, timingStart, timingUpdate,
} from '../../server/timing';

describe('local tick recording', () => {
	it('uses nearest-rank percentiles and handles an empty sample', () => {
		expect(summarizeSamples([100, 1, 3, 2])).eql({ count: 4, p50: 2, p95: 100, p99: 100, max: 100 });
		expect(summarizeSamples([])).eql({ count: 0, p50: 0, p95: 0, p99: 0, max: 0 });
	});

	it('distinguishes a late start with a short callback from a slow callback', () => {
		expect(measureTick(205, 210, 0, 100)).eql({
			callbackMs: 5, intervalMs: 205, startDelayMs: 105, missedDeadline: true,
		});
		expect(measureTick(100, 210, 0, 100)).eql({
			callbackMs: 110, intervalMs: 100, startDelayMs: 0, missedDeadline: true,
		});
	});

	it('records sparse work without extending the admin sampling timeout', () => {
		const clock = useFakeTimers();
		try {
			setTimingRecording(true);
			timingReset();
			timingStart('sparse update');
			timingEnd();
			expect(timingSnapshot().map(entry => entry.name)).eql(['sparse update', undefined]);
			expect(getTimingEnabled()).false;
			expect(timingEntries()).empty;
			expect(getTimingEnabled()).true;
			clock.tick(MINUTE + 1);
			timingUpdate();
			expect(getTimingEnabled()).false;
			expect(timingSnapshot()).length(2);
			setTimingRecording(false);
			expect(timingSnapshot()).empty;
		} finally {
			setTimingRecording(false);
			setTimingEnabled(false);
			clock.restore();
		}
	});
});
