import { ChildProcess, fork } from 'node:child_process';
import { FSWatcher, mkdtempSync, rm, rmSync, watch } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { root } from '../paths';
import type { ScriptReport } from '../../common/scriptReport';
import { CompileRequest, CompileResult, diagnostic, Diagnostic, Proposal, RequestRule, ScriptMap, WorkerReply, WorkerRequest } from './contract';

interface Revision {
	id: number;
	child: ChildProcess;
	timer?: NodeJS.Timeout;
	ready: boolean;
	recovery?: { failed: number; error: Diagnostic };
	warning?: Diagnostic;
}

interface Pending<T> {
	id: number;
	target: T;
	until: number;
	accept: (proposal: Proposal) => void;
}

function child(file: string, cwd: string, role: 'compiler' | 'worker') {
	const loader = file.endsWith('.ts') ? ['-r', require.resolve('ts-node/register/transpile-only')] : [];
	const compiler = role === 'compiler';
	return fork(file, [], {
		cwd, env: {}, stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
		// The compiler needs IPC disconnect after Ctrl+C or a Windows host exit.
		// On POSIX the manager stops its group and removes its own temporary directory.
		detached: compiler && (process.platform === 'win32' || !process.env.PONY_DEV_RUNTIME), windowsHide: true,
		execArgv: [...loader, '--enable-source-maps', '--max-old-space-size=' + (compiler ? 384 : 64)],
	});
}

function stop(process: ChildProcess) {
	process.removeAllListeners();
	process.on('error', () => { });
	process.kill('SIGKILL');
}

export class RuleHost<T extends string> {
	private directory?: string;
	private watcher?: FSWatcher;
	private watcherStopped = false;
	private compiler?: ChildProcess;
	private debounce?: NodeJS.Timeout;
	private checking?: { revision: number; timer: NodeJS.Timeout };
	private latest = 0;
	private source = 'index.ts';
	private queued = false;
	private candidate?: Revision;
	private current?: Revision;
	// The null key keeps one revision that handled every target.
	private readonly backups = new Map<T | null, number>();
	// A revision can prove different targets before and after a recovery.
	private readonly proven = new Map<number, Set<T>>();
	private sequence = 0;
	private pending: Pending<T>[] = [];
	private closed = false;

	constructor(
		private readonly map: ScriptMap,
		private readonly targets: readonly T[],
		private readonly validate: (target: T, proposal: Proposal) => boolean,
		private readonly notify: (report: ScriptReport) => void,
		private readonly project = root,
	) { }

	initialize() {
		if (this.closed || this.watcher) return;
		const source = join(this.project, 'src/ts/modes', this.map.id, 'server');
		this.watcher = watch(source, { recursive: true }, (event, name) => {
			// Windows can send a later directory timestamp change for the same save.
			if (event === 'change' && name && !name.endsWith('.ts')) return;
			if (!name || /^rules([\\/]|$)|^ruleWorker\.ts$/.test(name)) this.changed(name);
		});
		this.watcher.on('error', () => {
			this.watcher?.close();
			this.watcherStopped = true;
			this.report(this.latest, 'Error', diagnostic('Watcher stopped.'));
		});
		process.once('exit', this.dispose);
		this.changed();
	}

	get active() {
		return this.current?.ready && !this.current.recovery ? this.current.id : 0;
	}

	private report(revision: number, status: ScriptReport['status'], ...diagnostics: Diagnostic[]) {
		if (!diagnostics.length) {
			diagnostics.push(diagnostic(status === 'Compiling' ? 'Checking rule.' : 'Changes applied.', this.source));
		}
		this.notify({ mode: this.map.id, revision, active: this.active, status, diagnostics, watcherStopped: this.watcherStopped });
	}

	private changed(name?: string | null) {
		if (this.closed) return;
		this.source = name?.replace(/\\/g, '/').replace(/^rules\//, '') || 'index.ts';
		if (this.candidate) this.retire(this.candidate);
		this.candidate = undefined;
		this.queued = false;
		if (!this.debounce) this.latest++;
		clearTimeout(this.debounce);
		this.debounce = setTimeout(() => {
			this.debounce = undefined;
			this.report(this.latest, 'Compiling');
			this.compile();
		}, 90);
	}

	private compile() {
		if (this.closed) return;
		if (this.checking) {
			this.queued = true;
			return;
		}
		const revision = this.latest;
		this.queued = false;
		try {
			this.directory ??= mkdtempSync(join(process.env.PONY_DEV_RUNTIME || tmpdir(), 'redux-rules-'));
		} catch {
			return this.report(revision, 'Error', diagnostic('Cannot create the temporary rules directory. Check write access and save again.'));
		}
		if (!this.compiler) {
			const compiler = this.compiler = child(require.resolve('./compiler'), this.project, 'compiler');
			compiler.on('error', this.compilerFailed);
			compiler.on('exit', this.compilerFailed);
			compiler.on('message', ({ revision: done, errors }: CompileResult) => {
				if (done !== this.checking?.revision) return;
				clearTimeout(this.checking.timer);
				this.checking = undefined;
				if (done !== this.latest || errors.length) {
					this.remove(done);
					if (done === this.latest) this.report(done, 'Error', ...errors);
				} else {
					this.launch(done);
				}
				if (this.queued) this.compile();
			});
		}
		const output = join(this.directory, String(revision));
		this.checking = { revision, timer: setTimeout(this.compilerFailed, 15000) };
		this.compiler.send({ mode: this.map.id, revision, output } satisfies CompileRequest);
	}

	private compilerFailed = () => {
		if (!this.compiler) return;
		stop(this.compiler);
		this.compiler = undefined;
		const failed = this.checking;
		clearTimeout(failed?.timer);
		this.checking = undefined;
		if (failed) this.remove(failed.revision);
		if (this.queued) this.compile();
		else if (failed?.revision === this.latest) this.report(this.latest, 'Error', diagnostic('Compiler stopped or timed out.'));
	};

	private launch(id: number, recovery?: Revision['recovery']) {
		const file = join(this.directory!, String(id), 'modes', this.map.id, 'server/ruleWorker.js');
		const worker: Revision = { id, ready: false, recovery, child: child(file, this.project, 'worker') };
		const proven = this.proven.get(id) || new Set<T>();
		this.proven.set(id, proven);
		if (recovery) this.current = worker;
		else this.candidate = worker;

		const failed = () => this.fail(worker, diagnostic('Script process stopped.'));
		worker.child.on('error', failed);
		worker.child.on('exit', failed);
		worker.child.on('message', (reply: WorkerReply) => {
			if (!reply || typeof reply !== 'object') return failed();
			if ('error' in reply) return this.fail(worker, reply.error);
			if ('ready' in reply) {
				if (worker.ready) return failed();
				clearTimeout(worker.timer);
				worker.timer = undefined;
				worker.ready = true;
				worker.warning = reply.warning;
				return;
			}
			const request = this.pending[0];
			if (worker !== this.current || !request || reply.id !== request.id) return;
			if (!this.validate(request.target, reply.proposal)) {
				return this.fail(worker, diagnostic('Invalid proposal. No reward applied.'));
			}
			clearTimeout(worker.timer);
			proven.add(request.target);
			this.pending.shift();
			if (request.until >= Date.now()) request.accept(reply.proposal);
			this.next(worker);
		});
		worker.timer = setTimeout(() => this.fail(worker, diagnostic('Initialization timed out.')), 2500);
		worker.child.send({ map: this.map } satisfies WorkerRequest);
	}

	// Map controllers run synchronously once per tick. Never replace a handler in an IPC callback.
	update() {
		const current = this.current;
		const recovery = current?.recovery;
		const next = this.candidate;
		if (!next?.ready || next.id !== this.latest) {
			if (current?.ready && recovery) {
				current.recovery = undefined;
				this.report(recovery.failed, 'Error', recovery.error);
			}
			return;
		}
		if (current) {
			// Partial revisions can fail on opposite targets. Keep one last complete fallback too.
			const old = new Set(this.backups.values());
			const proven = this.proven.get(current.id)!;
			for (const target of this.targets) {
				if (!this.backups.has(target) || proven.has(target)) this.backups.set(target, current.id);
			}
			if (this.targets.every(target => proven.has(target))) this.backups.set(null, current.id);
			const keep = new Set(this.backups.values());
			for (const id of old) if (!keep.has(id)) this.remove(id);
			this.retire(current, keep.has(current.id));
		}
		this.current = next;
		this.candidate = undefined;
		if (recovery) this.report(recovery.failed, 'Error', recovery.error);
		if (next.warning) this.report(next.id, 'Warning', next.warning);
		else this.report(next.id, 'Success');
	}

	readonly request: RequestRule<T> = (target, accept) => {
		const active = this.current;
		if (!active || !this.active || this.pending.length >= 16 || !this.targets.includes(target)) return;
		this.pending.push({ id: ++this.sequence, target, accept, until: Date.now() + 1000 });
		if (this.pending.length === 1) this.next(active);
	};

	private next(worker: Revision) {
		while (this.pending.length && this.pending[0].until < Date.now()) this.pending.shift();
		if (!this.pending.length) return;
		const { id, target } = this.pending[0];
		worker.timer = setTimeout(() => this.fail(worker, diagnostic('Use timed out. No reward applied.')), 500);
		worker.child.send({ id, target } satisfies WorkerRequest);
	}

	private fail(worker: Revision, error: Diagnostic) {
		if (worker === this.candidate) {
			this.candidate = undefined;
		} else if (worker !== this.current) {
			return;
		}
		const target = this.pending[0]?.target;
		this.retire(worker);
		if (worker.recovery) this.report(worker.recovery.failed, 'Error', worker.recovery.error);
		for (const [key, id] of this.backups) if (id === worker.id) this.backups.delete(key);
		const previous = this.backups.get(target) || Math.max(0, ...this.backups.values());
		if (!this.current && previous) {
			this.launch(previous, { failed: worker.id, error });
		} else {
			this.report(worker.id, 'Error', error);
		}
	}

	private retire(worker: Revision, retain = false) {
		if (this.current === worker) {
			this.pending = [];
			this.current = undefined;
		}
		clearTimeout(worker.timer);
		stop(worker.child);
		if (!retain) this.remove(worker.id);
	}

	private remove(id: number) {
		this.proven.delete(id);
		rm(join(this.directory!, String(id)), { recursive: true, force: true }, () => { });
	}

	readonly dispose = () => {
		if (this.closed) return;
		this.closed = true;
		process.off('exit', this.dispose);
		this.watcher?.close();
		clearTimeout(this.debounce);
		clearTimeout(this.checking?.timer);
		if (this.compiler) stop(this.compiler);
		if (this.current) this.retire(this.current, true);
		if (this.candidate) this.retire(this.candidate, true);
		this.candidate = undefined;
		this.backups.clear();
		this.proven.clear();
		if (this.directory) rmSync(this.directory, { recursive: true, force: true, maxRetries: 2 });
	};
}
