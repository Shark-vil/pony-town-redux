import '../lib';
import { expect } from 'chai';
import { copyFileSync, mkdirSync, mkdtempSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { pathTo } from '../../server/paths';
import { ScriptReport as Report } from '../../common/scriptReport';
import { RuleHost } from '../../server/scripts/host';
import { validHarvest } from '../../modes/expedition/server/gathering';

type Host = RuleHost<'tree' | 'branchPine'>;

function script(before = '', use = '', amount = 2) {
	return `import type { Initialize } from '../../../../server/scripts/contract';
import { branch } from './pine';
export const initialize: Initialize<'tree' | 'branchPine'> = (map, warn) => {
	if (map.width !== 32) throw Error('width');
	if (${amount} > 10) warn();
	${before}
	return target => {
		if (target === 'branchPine') return branch();
		${use}
		return { amount: ${amount}, respawnSeconds: 8 };
	};
};`;
}

async function until(test: () => boolean) {
	const deadline = Date.now() + 10000;
	while (!test()) {
		if (Date.now() > deadline) throw new Error('No matching rule report');
		await delay(15);
	}
}

describe('Development script processes', function () {
	this.timeout(50000);
	let project: string;
	let index: string;
	let pine: string;
	let host: Host;
	let reports: Report[];
	const leaf = 'export function branch() { return { amount: 1, respawnSeconds: 8 }; }';
	const workers: Host[] = [];
	const map = { id: 'expedition', width: 32, height: 32 };
	let exitListeners: number;

	function start(log: Report[]) {
		const instance = new RuleHost(map, validHarvest, report => log.push(report), project);
		workers.push(instance);
		instance.initialize();
		return instance;
	}

	beforeEach(async () => {
		exitListeners = process.listenerCount('exit');
		mkdirSync(pathTo('.pony-dev'), { recursive: true });
		project = mkdtempSync(pathTo('.pony-dev', 'test-rules-'));
		const mode = 'src/ts/modes/expedition/server';
		for (const file of ['tsconfig.json', mode + '/ruleWorker.ts', 'src/ts/common/scriptReport.ts',
			'src/ts/server/scripts/contract.ts', 'src/ts/server/scripts/worker.ts']) {
			mkdirSync(dirname(join(project, file)), { recursive: true });
			copyFileSync(pathTo(file), join(project, file));
		}
		index = join(project, mode, 'rules/index.ts');
		pine = join(dirname(index), 'pine.ts');
		mkdirSync(dirname(index));
		writeFileSync(index, script());
		writeFileSync(pine, leaf);
		reports = [];
		host = start(reports);
		await until(() => { host.update(); return !!host.active; });
	});

	afterEach(async () => {
		for (const instance of workers.splice(0)) instance.dispose();
		// Windows may still hold a child's working directory while it exits.
		await rm(project, { recursive: true, force: true, maxRetries: 5 });
		expect(process.listenerCount('exit')).equal(exitListeners);
	});

	async function edit(change: () => void, status: Report['status']) {
		const cursor = reports.length;
		change();
		await until(() => {
			host.update();
			return reports.slice(cursor).some(r => r.status === status);
		});
		return reports[reports.length - 1];
	}

	async function harvest(target: 'tree' | 'branchPine' = 'tree') {
		let result: number | undefined;
		host.request(target, p => result = target === 'tree' ? p.amount : p.respawnSeconds);
		await until(() => result !== undefined);
		return result;
	}

	it('detects helper edits, removal, rename, new files, broken imports and fixes across two worlds', async () => {
		const peerLog: Report[] = [];
		const peer = start(peerLog);
		await until(() => { peer.update(); return !!peer.active; });
		expect(await harvest()).equal(2);
		const saved = await edit(() => writeFileSync(pine, leaf.replace('Seconds: 8', 'Seconds: 5')), 'Success');
		for (const report of reports.slice(-2)) {
			expect(report).include({ mode: 'expedition', revision: saved.revision });
			expect(report.diagnostics[0]).include({ file: 'pine.ts', line: 1, column: 1 });
		}
		expect(await harvest('branchPine')).equal(5);
		const active = host.active;
		const other = join(dirname(pine), 'other.ts');
		await edit(() => renameSync(pine, other), 'Error');
		expect(host.active).equal(active);
		expect(await harvest('branchPine')).equal(5);
		await edit(() => writeFileSync(index, script().replace('./pine', './other')), 'Success');
		await edit(() => unlinkSync(other), 'Error');
		await edit(() => writeFileSync(other, leaf), 'Success');
		expect(await harvest('branchPine')).equal(8);
		await edit(() => writeFileSync(pine, 'export const bad: number = "x";'), 'Error');
		const warning = await edit(() => {
			unlinkSync(pine);
			writeFileSync(index, script('', '', 12).replace('./pine', './other'));
		}, 'Warning');
		expect(warning.diagnostics[0]).include({ file: 'index.ts', line: 5 });
		await until(() => { peer.update(); return peerLog.some(r => r.status === 'Warning'); });
		expect(await harvest()).equal(12);
		host.dispose();
		host.dispose();
		let amount = 0;
		peer.request('tree', p => amount = p.amount);
		await until(() => amount === 12);
	});

	it('maps dotted helper paths for progress, type errors and throws', async () => {
		const helper = join(dirname(pine), 'pine.reward.ts');
		const bad = await edit(() => writeFileSync(helper, 'export const reward: number = "x";'), 'Error');
		for (const report of reports.slice(-2)) expect(report.diagnostics[0].file).equal('pine.reward.ts');
		expect(bad.diagnostics[0].line).equal(1);
		await edit(() => {
			writeFileSync(helper, 'export function branch(): never {\nthrow Error("private-test-value");\n}');
			writeFileSync(index, script().replace('./pine', './pine.reward'));
		}, 'Success');
		host.request('branchPine', () => { throw new Error('Unexpected result'); });
		await until(() => { host.update(); return reports.at(-1)?.status === 'Error'; });
		const error = reports.at(-1)!.diagnostics[0];
		expect(error).include({ file: 'pine.reward.ts', line: 2 });
		expect(error.stack).to.match(/^pine\.reward\.ts:2:\d+\nindex\.ts:/);
	});

	it('reports a stopped watcher without deactivating the working revision', async () => {
		const active = host.active;
		host['watcher']!.emit('error', new Error('private-test-value'));
		expect(reports.at(-1)).include({ status: 'Error', active, revision: active, watcherStopped: true });
		expect(await harvest()).equal(2);
	});

	it('rejects compiler and initialization failures without loading partial output or leaking source', async () => {
		const good = host.active;
		for (const bad of [
			script('', "return require('./missing').branch();"), script('', "return import('./pine').then(p => p.branch());"),
			'export const x = ;', script().replace('amount: 2', 'amount: "private-test-value"'),
			script().replace('./pine', '../outside'), script('throw Error("private-test-value");'),
			script('return Promise.reject(Error("init")) as never;'), script('process.exit(9);'), script('while (true) { }'),
		]) {
			const report = await edit(() => writeFileSync(index, bad), 'Error');
			expect(report.active).equal(good);
			expect(JSON.stringify(report)).not.to.include('private-test-value');
			expect(report.diagnostics[0].line).greaterThan(0);
			expect(await harvest()).equal(2);
		}
	});

	it('keeps a working fallback across untried edits and restores it only on a tick', async () => {
		const good = host.active;
		expect(await harvest()).equal(2);
		await edit(() => writeFileSync(index, script('', 'throw Error("first");')), 'Success');
		const bad = await edit(() => writeFileSync(index, script('', 'throw Error("next");')), 'Success');
		let calls = 0;
		host.request('tree', () => calls++);
		await until(() => !!host['current']?.ready && !!host['current'].recovery);
		expect(host.active).equal(0);
		host.request('tree', () => calls++);
		expect(host['pending']).empty;
		host.update();
		expect(host.active).equal(good);
		expect(reports.at(-1)).include({ status: 'Error', revision: bad.revision, active: good });
		expect(await harvest()).equal(2);
		expect(calls).equal(0);
	});

	it('abandons failed and queued uses, restores the previous snapshot and accepts the next save', async () => {
		let calls = 0;
		for (const use of ['throw Error("private-test-value");', 'return Promise.reject(Error("reject"));',
			'while (true) { }', 'process.exit(9);', 'return { amount: 100, respawnSeconds: 5 };']) {
			const current = host.active;
			const { revision } = await edit(() => writeFileSync(index, script('', use)), 'Success');
			for (let i = 0; i < 32; i++) host.request('tree', () => calls++);
			await until(() => {
				host.update();
				return host.active === current && reports.some(r => r.status === 'Error' && r.revision === revision);
			});
			expect(calls).equal(0);
			expect(await harvest()).equal(2);
		}
		await edit(() => writeFileSync(index, script('', '', 3)), 'Success');
		expect(await harvest()).equal(3);
	});

	it('switches at the next tick, retires the old child and rejects queued results', async () => {
		const active = host.active;
		const old = host['current']!.child;
		writeFileSync(index, script('', '', 3));
		await until(() => !!host['candidate']?.ready);
		expect(host.active).equal(active);
		let calls = 0;
		for (let i = 0; i < 20; i++) host.request('tree', () => calls++);
		expect(host['pending']).length(16);
		host.update();
		expect(host.active).greaterThan(active);
		expect(host['pending']).empty;
		await until(() => old.exitCode !== null || old.signalCode !== null);
		expect(old.listenerCount('message')).equal(0);
		expect(await harvest()).equal(3);
		expect(calls).equal(0);
	});

	it('supersedes unfinished checks and disposes pending work without a late callback', async () => {
		const initial = host.active;
		writeFileSync(index, script('while (true) { }'));
		await until(() => reports.some(r => r.status === 'Compiling' && r.revision > initial));
		await edit(() => writeFileSync(index, script('', 'return new Promise(() => { });')), 'Success');
		expect(reports.filter(r => r.status !== 'Compiling').map(r => r.status)).deep.equal(['Success', 'Success']);
		let late = false;
		host.request('tree', () => late = true);
		host.dispose();
		const count = reports.length;
		writeFileSync(index, script());
		await delay(600);
		expect(reports).length(count);
		expect(late).false;
		expect(host.active).equal(0);
	});
});
