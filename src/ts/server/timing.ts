import { TimingEntry, TimingEntryType } from '../common/adminInterfaces';
import { MINUTE } from '../common/constants';

const hrtime = process.hrtime;
const getNanoSeconds = () => {
	const hr = hrtime();
	return hr[0] * 1e9 + hr[1];
};
const nodeLoadTime = getNanoSeconds() - process.uptime() * 1e9;
export const counterNow = () => (getNanoSeconds() - nodeLoadTime) / 1e6;

const ENTRIES_LIMIT = 20000;

let entries: TimingEntry[] = [];
let entriesCount = 0;
let isProfilingEnabled = false;
let isRecording = false;
let lastFetchTime = Date.now();

export function getTimingEnabled() {
	return isProfilingEnabled;
}

export function setTimingEnabled(isEnabled: boolean) {
	isProfilingEnabled = isEnabled;
	updateTimingBuffer();
}

export function setTimingRecording(enabled: boolean) {
	isRecording = enabled;
	updateTimingBuffer();
}

function updateTimingBuffer() {
	if ((isProfilingEnabled || isRecording) && !entries.length) {
		for (let i = 0; i < ENTRIES_LIMIT; i++) {
			entries.push({ type: 0, time: 0, name: undefined });
		}
	} else if (!isProfilingEnabled && !isRecording) {
		entries = [];
		entriesCount = 0;
	}
}

export function timingStart(name: string) {
	if (isProfilingEnabled || isRecording) {
		if (entriesCount < ENTRIES_LIMIT) {
			const entry = entries[entriesCount];
			entry.type = TimingEntryType.Start;
			entry.time = counterNow();
			entry.name = name;
			entriesCount++;
		} else {
			console.warn(`exceeded timing entry limit`);
		}
	}
}

export function timingEnd() {
	if (isProfilingEnabled || isRecording) {
		if (entriesCount < ENTRIES_LIMIT) {
			const entry = entries[entriesCount];
			entry.type = TimingEntryType.End;
			entry.time = counterNow();
			entry.name = undefined;
			entriesCount++;
		} else {
			console.warn(`exceeded timing entry limit`);
		}
	}
}

export function timingReset() {
	entriesCount = 0;
}

export function timingEntries() {
	lastFetchTime = Date.now();
	if (!isProfilingEnabled) {
		setTimingEnabled(true);
		return [];
	}
	return timingSnapshot();
}

export function timingSnapshot() {
	return entries.slice(0, entriesCount);
}

export function timingUpdate() {
	if (isProfilingEnabled) {
		if (Date.now() - lastFetchTime > MINUTE) {
			setTimingEnabled(false);
		}
	}
}
