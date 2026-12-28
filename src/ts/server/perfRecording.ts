import { writeFileSync } from 'fs';
import { performance, monitorEventLoopDelay, PerformanceObserver } from 'perf_hooks';
import { TimingEntryType, WorldPerfStats } from '../common/adminInterfaces';
import { setTimingRecording, timingSnapshot } from './timing';

const MAX_DURATION_MS = 120000;
const LOAD_FIELDS = ['clients', 'movingEntities', 'regionsCount', 'mapsCount', 'clientQueue'] as const;

export function summarizeSamples(samples: number[]) {
	const sorted = samples.slice().sort((a, b) => a - b);
	const percentile = (p: number) => sorted[Math.ceil(sorted.length * p) - 1] || 0;
	return { count: sorted.length, p50: percentile(0.50), p95: percentile(0.95), p99: percentile(0.99), max: percentile(1) };
}

export function measureTick(start: number, end: number, previous: number, budgetMs: number) {
	const intervalMs = start - previous;
	const startDelayMs = Math.max(0, intervalMs - budgetMs);
	const callbackMs = end - start;
	return { callbackMs, intervalMs, startDelayMs, missedDeadline: end > previous + 2 * budgetMs };
}

export function createPerfRecording(local: boolean, budgetMs: number) {
	const file = process.env.PONY_PERF_FILE;
	if (!file || !local) return undefined;

	const durationMs = Number(process.env.PONY_PERF_DURATION_MS || 20000);
	const warmupMs = Number(process.env.PONY_PERF_WARMUP_MS || 5000);
	if (!Number.isInteger(durationMs) || durationMs < 1000 || durationMs > MAX_DURATION_MS ||
		!Number.isInteger(warmupMs) || warmupMs < 0 || warmupMs > MAX_DURATION_MS) {
		throw new Error('Invalid local performance recording duration or warm-up');
	}

	const detailed = process.env.PONY_PERF_SECTIONS !== '0';
	const ticks: ReturnType<typeof measureTick>[] = [];
	const load: { [field: string]: number[] } = {};
	for (const field of LOAD_FIELDS) load[field] = [];
	const network = { sentBytes: 0, receivedBytes: 0, sentPackets: 0, receivedPackets: 0 };
	const sections = new Map<string, { count: number; totalMs: number; maxMs: number; }>();
	const startAfter = performance.now() + warmupMs;
	const eventLoop = monitorEventLoopDelay({ resolution: 10 });
	const gc = { count: 0, totalMs: 0, maxMs: 0 };
	const observer = new PerformanceObserver(list => {
		for (const { duration } of list.getEntries()) {
			gc.count++;
			gc.totalMs += duration;
			gc.maxMs = Math.max(gc.maxMs, duration);
		}
	});
	const memoryBytes: ({ elapsedMs: number; } & NodeJS.MemoryUsage)[] = [];
	let lastStart = performance.now();
	let started = 0;
	let startedAt = '';
	let cpu = process.cpuUsage();
	let finished = false;
	let failedCallbacks = 0;

	return {
		begin() {
			const now = performance.now();
			if (now < startAfter) {
				lastStart = now;
				return undefined;
			}
			if (finished) return undefined;
			if (!ticks.length) {
				started = now;
				startedAt = new Date().toISOString();
				cpu = process.cpuUsage();
				eventLoop.enable();
				observer.observe({ entryTypes: ['gc'] });
				setTimingRecording(detailed);
			}
			return performance.now();
		},
		end(start: number, stats: WorldPerfStats | undefined, sparseMs: number | undefined) {
			const end = performance.now();
			ticks.push(measureTick(start, end, lastStart, budgetMs));
			lastStart = start;
			if (stats) {
				for (const field of LOAD_FIELDS) load[field].push(stats[field]);
				network.sentBytes += stats.sent;
				network.receivedBytes += stats.received;
				network.sentPackets += stats.sentPackets;
				network.receivedPackets += stats.receivedPackets;
			} else {
				failedCallbacks++;
			}
			if (sparseMs !== undefined) recordSection('sparse callback', sparseMs);

			if (detailed) {
				const stack: { name?: string; time: number; }[] = [];
				for (const entry of timingSnapshot()) {
					if (entry.type === TimingEntryType.Start) {
						stack.push(entry);
					} else {
						const opened = stack.pop();
						if (opened && opened.name) recordSection(opened.name, entry.time - opened.time);
					}
				}
			}

			const elapsedMs = end - started;
			if (!memoryBytes.length || elapsedMs - memoryBytes[memoryBytes.length - 1].elapsedMs >= 1000) {
				memoryBytes.push({ elapsedMs, ...process.memoryUsage() });
			}
			if (elapsedMs >= durationMs || ticks.length >= Math.ceil(durationMs / budgetMs) + 2) {
				finished = true;
				setTimingRecording(false);
				eventLoop.disable();
				const { user, system } = process.cpuUsage(cpu);
				setImmediate(() => {
					observer.disconnect();
					const report = {
						startedAt, durationMs: elapsedMs, warmupMs, budgetMs, detailed, failedCallbacks,
						callbackMs: summarizeSamples(ticks.map(t => t.callbackMs)),
						intervalMs: summarizeSamples(ticks.map(t => t.intervalMs)),
						startDelayMs: summarizeSamples(ticks.map(t => t.startDelayMs)),
						missedDeadlines: ticks.filter(t => t.missedDeadline).length,
						overBudgetCallbacks: ticks.filter(t => t.callbackMs > budgetMs).length,
						eventLoopDelayMs: { p95: eventLoop.percentile(95) / 1e6, p99: eventLoop.percentile(99) / 1e6, max: eventLoop.max / 1e6 },
						gc, memoryBytes, cpuMs: { user: user / 1000, system: system / 1000 },
						load: Object.keys(load).map(field => ({ field, ...summarizeSamples(load[field]) })),
						network,
						sections: Array.from(sections, ([name, stats]) => ({ name, ...stats })),
					};
					try {
						writeFileSync(file, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
					} catch (error) {
						console.error('Could not write local performance recording', error.code || error.message);
					}
				});
			}
		},
	};

	function recordSection(name: string, ms: number) {
		let stats = sections.get(name);
		if (!stats) {
			stats = { count: 0, totalMs: 0, maxMs: 0 };
			sections.set(name, stats);
		}
		stats.count++;
		stats.totalMs += ms;
		stats.maxMs = Math.max(stats.maxMs, ms);
	}
}
