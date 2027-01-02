import { editorEntities, getEntityType } from '../common/entities';
import {
	DELAY_LIMIT, DELAY_MIN, Handler, initialValue, isRuntimeValue, LogicContext, LogicEvent, LOGIC_STEPS, PANEL_LIMIT,
	objectPrefix, PENDING_LIMIT, playerPrefix, referenceKind, sameValue, SPAWN_LIMIT, validReturnSeconds, validSignField, validUseMessage,
	Value, variableActions, Vector,
} from '../common/logic';
import { compileGraph, LogicNode, operationArgument, Trace } from '../common/logicGraph';
import { panelState, UI_PANEL_NAME } from '../common/logicUi';
import type { EditorBounds, MapObject, MapOperation, ObjectLogic } from '../common/mapEditor';
import { roundPositionX, roundPositionY } from '../common/positionUtils';
import { operationExamples } from '../modes/client';

interface Frame extends Trace {
	time: number;
	variables: Record<string, Value>;
	result: string;
	error?: string;
}
interface Target { position: Vector; solid: boolean; logic?: ObjectLogic }
type Copy = Pick<MapObject, 'id'> & Partial<MapObject>;

/** Replay a bounded trace of a single draft. No real clock, player, live entity or operation handler. */
export class LogicPreview {
	readonly events = this.binding.graph.nodes.filter(n => n.op.startsWith('event.'));
	private readonly actions = this.operations.filter(op => this.binding.graph.nodes.some(n => n.op === 'use:' + op.id));
	readonly examples = this.actions.flatMap(op => op.type === 'integer' ? operationExamples(op, op.min) : []);
	readonly hasAssumptions = this.actions.some(op => op.type !== 'integer' || !operationExamples(op, op.min).length);
	event = this.events[0]?.id;
	input = '';
	breakpoint = '';
	example = 0;
	refuse = false;
	step = -1;
	private frames: Frame[] = [];
	get current() { return this.frames[this.step]; }
	get finished() { return this.step >= 0 && this.step === this.frames.length - 1; }
	get acceptsText() {
		const node = this.events.find(n => n.id === this.event);
		return node?.op === 'event.message' || node?.op === 'event.ui' && node.name === 'input';
	}

	constructor(private binding: ObjectLogic, private copy: Copy, private objects: readonly MapObject[],
		private operations: readonly MapOperation[], private bounds?: EditorBounds) {}

	reset() {
		this.frames = [];
		this.step = -1;
	}

	advance(run: boolean) {
		if (!this.event || this.finished) return;
		if (this.step < 0) this.record();
		do this.step++;
		while (run && !this.finished && this.current.node !== this.breakpoint);
	}

	private record() {
		const { graph } = this.binding;
		const self = objectPrefix + 'draft', player = playerPrefix + 'test';
		const targets = new Map<string, Target>();
		const keys = new Map<string, string>();
		const owned = new Set<string>(), panels = new Set<string>();
		const position = ([x, y]: Vector): Vector => [roundPositionX(x), roundPositionY(y)];
		const add = (ref: string, copy: Copy, logic?: ObjectLogic) => {
			targets.set(ref, { position: position([copy.x ?? 0, copy.y ?? 0]), solid: copy.collision !== 'pass', logic });
			if (logic?.key) keys.set(logic.key, ref);
		};
		add(self, this.copy, this.binding);
		const playerPosition = targets.get(self)!.position;
		for (const copy of this.objects) if (copy.id !== this.copy.id && copy.logic?.key) add(objectPrefix + copy.id, copy, copy.logic);
		let variables: Record<string, Value> = Object.fromEntries(graph.variables.map(v => [v.name, initialValue(v)]));
		let time = 0, result = '', panel = '', spawned = 0, attempted = false, replaced = false, removing = false;
		const live = () => targets.has(self);
		let returnAt = 0;
		const away = (ref: string | null) => ref === self && time < returnAt;
		const inside = ([x, y]: Vector) => x >= 0 && y >= 0 && (!this.bounds || x < this.bounds.width && y < this.bounds.height);
		const record = ({ node, values }: Trace) => {
			if (this.frames.length >= LOGIC_STEPS - 1) throw new Error('Preview trace limit reached');
			this.frames.push({ node, values, time, variables, result });
		};
		const pending: { due: number; delay: boolean; timer?: string; run: () => void }[] = [];
		const schedule = (run: () => void, seconds = 0, timer?: string) => {
			if (pending.length >= 64) throw new Error('Preview queue limit reached');
			pending.push({ due: time + seconds, delay: seconds > 0 && !timer, run, timer });
		};
		const cancel = (name: string) => {
			const index = pending.findIndex(job => job.timer === name && job.due > time);
			if (index >= 0) pending.splice(index, 1);
		};
		const lookup = (name: string) => {
			const variable = graph.variables.find(v => v.name === name);
			if (!variable) throw new Error('Unknown variable ' + name);
			return variable;
		};
		const get = (name: string, viewer?: string | null) => {
			if (!live()) return null;
			if (lookup(name).scope === 'player' && viewer !== player) throw new Error(name + ' needs a current player');
			return variables[name];
		};
		let active = this.event;
		try {
			if (this.acceptsText && referenceKind(this.input)) throw new Error('Enter plain text here.');
			const compiled = compileGraph(graph, trace => { active = trace.node; record(trace); }, this.operations);
			const dispatch = (node: LogicNode, actor: string | null, value: Value = null) => {
				const name = node.name!;
				const event: LogicEvent = { actor, source: ['event.message', 'event.changed'].includes(node.op) ? self : null, value };
				active = node.id;
				record({ node: node.id, values: { ...event } });
				let handler: Handler | undefined;
				switch (node.op) {
					case 'event.use': handler = compiled.use; break;
					case 'event.init': handler = compiled.init; break;
					case 'event.destroy': handler = compiled.destroy; break;
					case 'event.enter': handler = compiled.enter; break;
					case 'event.exit': handler = compiled.exit; break;
					case 'event.death': handler = compiled.death; break;
					case 'event.message': handler = compiled.message?.[name]; break;
					case 'event.timer': handler = compiled.timer?.[name]; break;
					case 'event.changed': handler = compiled.changed?.[name]; break;
					case 'event.ui': handler = compiled.ui?.[name]; break;
				}
				const set: LogicContext['set'] = (key, next, viewer) => {
					if (!live()) return;
					const variable = lookup(key);
					if (!isRuntimeValue(variable.type, next)) throw new Error(key + ' expects ' + variable.type);
					if (sameValue(get(key, viewer), next)) return;
					variables = { ...variables, [key]: next };
					const changed = this.events.find(n => n.op === 'event.changed' && n.name === key);
					if (changed) schedule(() => dispatch(changed, variable.scope === 'player' ? player : actor, next));
				};
				const attempt = () => {
					if (!live() || removing || replaced || node.op !== 'event.use' || attempted) return false;
					attempted = true;
					return true;
				};
				const serverOnly = () => {
					result = 'Combat needs a live map with registered definitions. Following refused.';
					return false;
				};
				const ctx: LogicContext = {
					self, ...variableActions(get, set, lookup, live),
					enterCombat: serverOnly, leaveCombat: serverOnly, health: () => null, ammo: () => null,
					spawnNpc: () => { serverOnly(); return null; }, moveNpc: serverOnly, damage: serverOnly,
					respawn: serverOnly, shoot: serverOnly, equip: serverOnly, refill: serverOnly,
					find: key => live() && targets.has(keys.get(key)!) ? keys.get(key)! : null,
					exists: ref => live() && targets.has(ref!),
					position: ref => !live() || away(ref) ? null : ref === player ? playerPosition : targets.get(ref!)?.position ?? null,
					setPosition: (ref, at) => {
						const target = targets.get(ref!);
						if (!target || !live() || away(ref) || !inside(at)) return false;
						if (ref === self) replaced = true;
						target.position = position(at);
						return true;
					},
					collision: ref => live() && !away(ref) ? targets.get(ref!)?.solid ?? null : null,
					setCollision: (ref, solid) => {
						const target = targets.get(ref!);
						if (!target || !live() || away(ref)) return false;
						if (ref === self && target.solid !== solid) replaced = true;
						target.solid = solid;
						return true;
					},
					spawn: (sprite, at) => {
						if (!live() || owned.size >= SPAWN_LIMIT || !inside(at) || !editorEntities.some(e => e.type === getEntityType(sprite))) return null;
						const ref = objectPrefix + 'copy' + ++spawned;
						owned.add(ref);
						targets.set(ref, { position: position(at), solid: false });
						return ref;
					},
					spawnSign: (at, label, text) => validSignField('label', label) && validSignField('text', text) ? ctx.spawn('sign', at) : null,
					remove: ref => {
						if (!live() || !ref || !targets.has(ref)) return false;
						if (ref === self) return retire();
						owned.delete(ref);
						return targets.delete(ref);
					},
					read: (ref, key) => {
						const v = targets.get(ref!)?.logic?.graph.variables.find(v => v.name === key && v.public);
						return !v || !live() ? null : ref === self ? get(key) : initialValue(v);
					},
					send: (ref, key, payload = null) => {
						const message = this.events.find(n => n.op === 'event.message' && n.name === key);
						if (ref !== self || !message || !live()) return false;
						schedule(() => dispatch(message, actor, payload));
						return true;
					},
					after: (seconds, resume) => {
						if (pending.filter(j => j.delay && j.due > time).length >= PENDING_LIMIT) throw new Error('Too many pending delays');
						if (live()) schedule(resume, seconds);
					},
					startTimer: (key, seconds) => {
						if (!(seconds >= DELAY_MIN && seconds <= DELAY_LIMIT)) throw new Error('Invalid timer duration');
						cancel(key);
						const timer = this.events.find(n => n.op === 'event.timer' && n.name === key);
						if (pending.filter(j => j.timer && j.due > time).length >= PENDING_LIMIT) throw new Error('Too many timers');
						if (live()) schedule(() => { if (timer) dispatch(timer, null); }, seconds, key);
					},
					cancelTimer: cancel,
					say: (who, text) => {
						if (!live() || who !== player) return false;
						result = 'Private message · ' + text;
						return true;
					},
					showUi: (who, key, content) => {
						const clean = panelState(content, 'test');
						if (!live() || who !== player || !clean || !UI_PANEL_NAME.test(key)) return false;
						if (!panels.has(key) && panels.size >= PANEL_LIMIT) return false;
						panels.add(key);
						panel = key;
						result = 'Panel · ' + clean.title + ' ' + clean.text;
						return true;
					},
					hideUi: (who, key) => {
						if (!live() || who !== player || panel !== key) return false;
						result = 'Panel hidden';
						panel = '';
						return true;
					},
					finishUse: ({ message, respawnSeconds = 0 }) => {
						if (!attempt() || !validUseMessage(message) || !validReturnSeconds(respawnSeconds)) {
							result = 'Finish Use · Use refused';
							return false;
						}
						returnAt = time + respawnSeconds;
						result = 'Private message · ' + message + (respawnSeconds ? ' · Return at ' + returnAt + ' s if clear' : '');
						return true;
					},
					run: (id, version, moduleVersion, args) => {
						const op = this.operations.find(o => o.id === id);
						if (!op || (op.version ?? 1) !== version || (op.moduleVersion ?? 1) !== moduleVersion) throw new Error('Unavailable operation');
						const input = operationArgument(op, args);
						if (input === undefined) throw new Error('Invalid argument for ' + op.id);
						if (!attempt()) {
							result = op.name + ' · Use refused';
							return null;
						}
						const example = operationExamples(op, input)[this.example];
						const accepted = example ? example.accepted : !this.refuse;
						result = op.name + ' · ' + (example?.outcome ?? (accepted ? 'Assumed success' : 'Assumed refusal'));
						return accepted ? result : null;
					},
				};
				handler?.(ctx, event);
			};
			const retire = (): boolean => {
				if (removing) return true;
				removing = true;
				const removed = this.events.find(n => n.op === 'event.destroy');
				if (removed) dispatch(removed, null);
				pending.length = 0;
				return targets.delete(self);
			};
			const start = this.events.find(n => n.id === this.event)!;
			const actor = ['event.init', 'event.destroy', 'event.timer'].includes(start.op) ? null : player;
			if (start.op === 'event.destroy') retire();
			else dispatch(start, actor, this.acceptsText ? this.input : start.op === 'event.changed' ? get(start.name!, player) : null);
			while (pending.length && live()) {
				// MapLogic runs ready continuations before pumping queued timer handlers.
				const job = pending.sort((a, b) => a.due - b.due || Number(b.delay) - Number(a.delay)).shift()!;
				time = job.due;
				job.run();
			}
			this.frames.push({ node: '', values: {}, variables, time, result });
		} catch (error) {
			this.frames.push({ node: error.node || active, values: {}, variables, time, result, error: error.message });
		}
	}
}
