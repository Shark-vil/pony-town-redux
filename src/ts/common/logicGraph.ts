/**
 * Blueprint schema 2. See docs/guide/logic.md for the execution order.
 * Data is pulled when a node needs it, execution follows one wire per output, and wires cannot form cycles.
 */
import {
	addVector, Behavior, DELAY_LIMIT, DELAY_MIN, Handler, isRuntimeValue, isScalar, isValue, lerpVector, LogicContext, LogicEvent, LOGIC_ITERATIONS,
	LOGIC_STEPS, LIST_LIMIT, normalizeVector, referenceKind, sameValue, scaleVector, SIGN_LABEL_LIMIT, subtractVector, TEXT_LIMIT,
	validReturnSeconds, validSignField, validUseMessage, Value, ValueType, Variable, vectorLength, Vector,
} from './logic';
import { stringLengthInBytes } from 'ag-sockets/dist/utf8';
import { validDialogue, validStock } from './trader';
import { panelLimits, UI_PANEL_NAME } from './logicUi';
import { validArgument } from './blueprint';
import type { MapOperation, ObjectLogic, UseValue } from './mapEditor';

export const panelNameHint = 'Start a panel name with a lowercase letter. Use up to 32 letters, digits, _ or -.';

/** Choose the version to write for a new node of this kind. */
export function nodeVersion(spec: NodeSpec) {
	return spec.operation?.version ?? (spec.op === 'ui.show' ? 3 : spec.op === 'ui.hide' ? 2 : 1);
}

/** Maximum text length for a literal input, including shorter panel and sign limits. */
export function literalLimit(op: string, name: string) {
	if (op === 'object.spawnSign' && name === 'label') return SIGN_LABEL_LIMIT;
	return op === 'ui.show' && Object.hasOwn(panelLimits, name) ? panelLimits[name as keyof typeof panelLimits] : TEXT_LIMIT;
}

/** One versioned graph operation. The ID identifies this occurrence in wire endpoints. */
export interface LogicNode {
	id: string;
	op: string;
	version: number;
	moduleVersion?: number;
	/** Variable, message or timer name for nodes that need one. */
	name?: string;
	/** Literal values for data inputs without a wire. */
	values?: Record<string, Value>;
}

/** Schema 2 object behavior. Execution edges select the next step and value edges supply data. */
export interface LogicGraph {
	schema: 2;
	/** Absent in original schema 2 files, where generic pins are checked only at runtime. */
	types?: 1;
	variables: Variable[];
	nodes: LogicNode[];
	/** `[node.output, node.in]` */
	execution: [string, string][];
	/** `[node.output, node.input]` */
	values: [string, string][];
}

/** Type carried by a data pin. Generic ports can accept several types. */
export type PortType = ValueType | 'any';
/** Named data pin with its declared type. */
export interface Port { name: string; type: PortType; }

/** Catalog entry describing available inputs, outputs and execution paths. */
export interface NodeSpec {
	op: string;
	category: 'Event' | 'Flow' | 'Logic' | 'Math' | 'Text' | 'Vector' | 'List' | 'Variable' | 'Object' | 'Player' | 'Use';
	operation?: MapOperation;
	title: string;
	inputs: Port[];
	outputs: Port[];
	/** A UI handler is keyed by the element name. */
	name?: 'variable' | 'name' | 'element' | 'panel';
	/** Execution outputs. A node without `in` and outputs is pure. */
	exec: string[];
	execIn: boolean;
}

type Read = (input: string) => Value;
type Pure = (read: Read, ctx: LogicContext, node: LogicNode, event: LogicEvent) => Record<string, Value>;
type Act = (read: Read, ctx: LogicContext, node: LogicNode, event: LogicEvent) => { out?: string; values?: Record<string, Value> };

type Definition = NodeSpec & { pure?: Pure; act?: Act };
const specs = new Map<string, Definition>();

function ports(list: string): Port[] {
	return list ? list.split(' ').map(p => {
		const [name, ...type] = p.split(':');
		return { name, type: type.join(':') as PortType };
	}) : [];
}

const need = (value: Value): Value => {
	if (value === null) throw new Error('Missing value');
	return value;
};
const bool = (v: Value) => need(v) as boolean;
const num = (v: Value) => need(v) as number;
const str = (v: Value) => need(v) as string;
const vec = (v: Value) => need(v) as Vector;
const items = (v: Value): readonly Value[] => {
	if (!Array.isArray(v)) throw new Error('Expected a list');
	return v;
};
const ref = (v: Value) => v as string | null;

function pure(op: string, category: NodeSpec['category'], title: string, inputs: string, outputs: string, run: Pure, name?: NodeSpec['name']) {
	specs.set(op, { op, category, title, inputs: ports(inputs), outputs: ports(outputs), exec: [], execIn: false, pure: run, name });
}

function act(op: string, category: NodeSpec['category'], title: string, inputs: string, outputs: string, exec: string, run: Act, name?: NodeSpec['name']) {
	specs.set(op, { op, category, title, inputs: ports(inputs), outputs: ports(outputs), exec: exec.split(' ').filter(Boolean), execIn: true, act: run, name });
}

function event(op: string, title: string, name?: NodeSpec['name']) {
	specs.set(op, {
		op, category: 'Event', title, inputs: [], outputs: ports('actor:player source:object value:any'), exec: ['next'], execIn: false, name,
	});
}

event('event.use', 'On Use');
event('event.init', 'On Created');
event('event.destroy', 'On Removed');
event('event.enter', 'On Enter area');
event('event.exit', 'On Exit area');
event('event.death', 'On Death');
event('event.message', 'On Message', 'name');
event('event.timer', 'On Timer', 'name');
event('event.changed', 'On Variable changed', 'variable');
event('event.ui', 'On UI button or input', 'element');

act('flow.branch', 'Flow', 'Branch', 'condition:boolean', '', 'true false', read => ({ out: bool(read('condition')) ? 'true' : 'false' }));
act('flow.sequence', 'Flow', 'Sequence', '', '', 'first second third', () => ({}));
act('flow.for', 'Flow', 'For', 'count:int', 'index:int', 'body done', () => ({}));
act('flow.forEach', 'Flow', 'For each', 'list:any', 'item:any index:int', 'body done', () => ({}));
act('flow.break', 'Flow', 'Break', '', '', '', () => ({}));
act('flow.return', 'Flow', 'Return', '', '', '', () => ({}));
act('flow.delay', 'Flow', 'Delay', 'seconds:number', '', 'next', () => ({}));
act('timer.start', 'Flow', 'Start timer', 'seconds:number', '', 'next', (read, ctx, node) => {
	ctx.startTimer(node.name!, num(read('seconds')));
	return { out: 'next' };
}, 'name');
act('timer.cancel', 'Flow', 'Cancel timer', '', '', 'next', (_, ctx, node) => {
	ctx.cancelTimer(node.name!);
	return { out: 'next' };
}, 'name');

const value = (type: ValueType) => pure('const.' + type, type.startsWith('list:') ? 'List' : type === 'vector' ? 'Vector' : type === 'string' ? 'Text' : type === 'boolean' ? 'Logic' : 'Math',
	'Constant ' + type, 'value:' + type, 'value:' + type, read => ({ value: read('value') }));
for (const type of ['boolean', 'int', 'number', 'string', 'vector'] as const) {
	value(type);
	value(`list:${type}`);
}

pure('logic.and', 'Logic', 'AND', 'a:boolean b:boolean', 'result:boolean', read => ({ result: bool(read('a')) && bool(read('b')) }));
pure('logic.or', 'Logic', 'OR', 'a:boolean b:boolean', 'result:boolean', read => ({ result: bool(read('a')) || bool(read('b')) }));
pure('logic.xor', 'Logic', 'XOR', 'a:boolean b:boolean', 'result:boolean', read => ({ result: bool(read('a')) !== bool(read('b')) }));
pure('logic.not', 'Logic', 'NOT', 'a:boolean', 'result:boolean', read => ({ result: !bool(read('a')) }));
pure('logic.equal', 'Logic', 'Equal', 'a:any b:any', 'result:boolean', read => ({ result: sameValue(read('a'), read('b')) }));
pure('logic.notEqual', 'Logic', 'Not equal', 'a:any b:any', 'result:boolean', read => ({ result: !sameValue(read('a'), read('b')) }));
pure('logic.select', 'Logic', 'Select', 'condition:boolean then:any else:any', 'result:any', read => ({ result: read(bool(read('condition')) ? 'then' : 'else') }));
pure('logic.isMissing', 'Logic', 'Is missing', 'value:any', 'result:boolean', read => ({ result: read('value') === null }));

const compare = (op: string, title: string, run: (a: number, b: number) => boolean) =>
	pure(op, 'Math', title, 'a:number b:number', 'result:boolean', read => ({ result: run(num(read('a')), num(read('b'))) }));
compare('math.less', '<', (a, b) => a < b);
compare('math.lessOrEqual', '<=', (a, b) => a <= b);
compare('math.greater', '>', (a, b) => a > b);
compare('math.greaterOrEqual', '>=', (a, b) => a >= b);

/** Division by zero and overflow are errors. Nothing silently becomes infinity. */
const math = (op: string, title: string, inputs: string, run: (read: Read) => number) =>
	pure(op, 'Math', title, inputs, 'result:number', read => {
		const result = run(read);
		if (!Number.isFinite(result)) throw new Error('Math result is not finite');
		return { result };
	});
math('math.add', 'Add', 'a:number b:number', r => num(r('a')) + num(r('b')));
math('math.subtract', 'Subtract', 'a:number b:number', r => num(r('a')) - num(r('b')));
math('math.multiply', 'Multiply', 'a:number b:number', r => num(r('a')) * num(r('b')));
math('math.divide', 'Divide', 'a:number b:number', r => num(r('a')) / num(r('b')));
math('math.remainder', 'Remainder', 'a:number b:number', r => num(r('a')) % num(r('b')));
math('math.min', 'Min', 'a:number b:number', r => Math.min(num(r('a')), num(r('b'))));
math('math.max', 'Max', 'a:number b:number', r => Math.max(num(r('a')), num(r('b'))));
math('math.clamp', 'Clamp', 'value:number min:number max:number', r => Math.min(Math.max(num(r('value')), num(r('min'))), num(r('max'))));
math('math.abs', 'Abs', 'a:number', r => Math.abs(num(r('a'))));
pure('math.round', 'Math', 'Round', 'a:number', 'result:int', read => ({ result: Math.round(num(read('a'))) }));

pure('text.join', 'Text', 'Join text', 'a:string b:string', 'result:string', read => ({ result: (str(read('a')) + str(read('b'))).slice(0, 96) }));
pure('text.format', 'Text', 'Format value', 'value:any', 'result:string', read => {
	const v = read('value');
	// Legacy temporary lists may be nested. Mask each item before joining and truncating.
	const format = (item: Value): string => Array.isArray(item) ? item.map(format).join(',') : referenceKind(item) || String(item ?? '');
	return { result: (v === null ? 'none' : Array.isArray(v) ? '[' + v.map(format).join(', ') + ']' : format(v)).slice(0, TEXT_LIMIT) };
});

pure('vector.make', 'Vector', 'Make vector', 'x:number y:number', 'result:vector', read => ({ result: [num(read('x')), num(read('y'))] }));
pure('vector.split', 'Vector', 'Split vector', 'value:vector', 'x:number y:number', read => ({ x: vec(read('value'))[0], y: vec(read('value'))[1] }));
pure('vector.add', 'Vector', 'Add vectors', 'a:vector b:vector', 'result:vector', read => ({ result: addVector(vec(read('a')), vec(read('b'))) }));
pure('vector.subtract', 'Vector', 'Subtract vectors', 'a:vector b:vector', 'result:vector', read => ({ result: subtractVector(vec(read('a')), vec(read('b'))) }));
pure('vector.scale', 'Vector', 'Scale vector', 'a:vector by:number', 'result:vector', read => ({ result: scaleVector(vec(read('a')), num(read('by'))) }));
pure('vector.length', 'Vector', 'Length', 'a:vector', 'result:number', read => ({ result: vectorLength(vec(read('a'))) }));
pure('vector.distance', 'Vector', 'Distance', 'a:vector b:vector', 'result:number', read => ({ result: vectorLength(subtractVector(vec(read('a')), vec(read('b')))) }));
pure('vector.normalize', 'Vector', 'Normalize', 'a:vector', 'result:vector', read => ({ result: normalizeVector(vec(read('a'))) }));
pure('vector.lerp', 'Vector', 'Interpolate', 'a:vector b:vector t:number', 'result:vector', read => ({ result: lerpVector(vec(read('a')), vec(read('b')), num(read('t'))) }));

// Lists are values: an operation returns a new list and a running For each keeps its original items.
const grow = (list: readonly Value[]) => {
	if (list.length > LIST_LIMIT) throw new Error('List limit reached');
	// Original schema 2 graphs may build nested temporary lists. Bound expanded work, including repeated references.
	let remaining = LOGIC_STEPS;
	function check(values: readonly Value[]) {
		remaining -= values.length;
		if (remaining < 0) throw new Error('Nested list limit reached');
		for (const value of values) if (Array.isArray(value)) check(value);
	}
	if (list.some(Array.isArray)) check(list);
	return list;
};
pure('list.length', 'List', 'Length', 'list:any', 'result:int', read => ({ result: items(read('list')).length }));
pure('list.get', 'List', 'Get item', 'list:any index:int', 'result:any', read => ({ result: items(read('list'))[num(read('index'))] ?? null }));
pure('list.contains', 'List', 'Contains', 'list:any item:any', 'result:boolean', read => {
	const item = read('item');
	return { result: items(read('list')).some(v => sameValue(v, item)) };
});
pure('list.append', 'List', 'Append', 'list:any item:any', 'result:any', read => ({ result: grow([...items(read('list')), need(read('item'))]) }));
pure('list.replace', 'List', 'Replace item', 'list:any index:int item:any', 'result:any', read => {
	const list = [...items(read('list'))], index = num(read('index'));
	if (index < 0 || index >= list.length) throw new Error('List index out of range');
	list[index] = need(read('item'));
	return { result: grow(list) };
});
pure('list.remove', 'List', 'Remove item', 'list:any index:int', 'result:any', read => ({ result: items(read('list')).filter((_, i) => i !== num(read('index'))) }));
pure('list.empty', 'List', 'Empty list', '', 'result:any', () => ({ result: [] }));

pure('var.get', 'Variable', 'Get variable', 'player:player', 'value:any', (read, ctx, node) => ({ value: ctx.get(node.name!, ref(read('player'))) }), 'variable');
const next = { out: 'next' };
act('var.set', 'Variable', 'Set variable', 'value:any player:player', '', 'next', (read, ctx, node) => {
	ctx.set(node.name!, read('value'), ref(read('player')));
	return next;
}, 'variable');
act('var.reset', 'Variable', 'Reset variable', 'player:player', '', 'next', (read, ctx, node) => {
	ctx.reset(node.name!, ref(read('player')));
	return next;
}, 'variable');
act('var.take', 'Variable', 'Take amount', 'amount:number player:player', '', 'taken refused', (read, ctx, node) =>
	({ out: ctx.take(node.name!, num(read('amount')), ref(read('player'))) ? 'taken' : 'refused' }), 'variable');
act('var.compareAndSet', 'Variable', 'Compare and set', 'expected:any value:any player:player', '', 'done refused', (read, ctx, node) =>
	({ out: ctx.compareAndSet(node.name!, read('expected'), read('value'), ref(read('player'))) ? 'done' : 'refused' }), 'variable');

pure('object.self', 'Object', 'Self', '', 'result:object', (_, ctx) => ({ result: ctx.self }));
pure('object.find', 'Object', 'Find by key', 'key:string', 'result:object', (read, ctx) => ({ result: ctx.find(str(read('key'))) }));
pure('object.exists', 'Object', 'Exists', 'target:object', 'result:boolean', (read, ctx) => ({ result: ctx.exists(ref(read('target'))) }));
pure('object.read', 'Object', 'Read property', 'target:object', 'value:any', (read, ctx, node) => ({ value: ctx.read(ref(read('target')), node.name!) }), 'name');
pure('object.position', 'Object', 'Get position', 'target:object', 'result:vector', (read, ctx) => ({ result: ctx.position(ref(read('target'))) }));
pure('object.collision', 'Object', 'Get collision', 'target:object', 'result:boolean', (read, ctx) => ({ result: ctx.collision(ref(read('target'))) }));
const result = (ok: boolean) => ({ out: ok ? 'done' : 'refused' });
act('player.enterCombat', 'Player', 'Enter combat', 'player:player', '', 'done refused', (read, ctx) =>
	result(ctx.enterCombat(ref(read('player')))));
act('player.leaveCombat', 'Player', 'Leave combat', 'player:player', '', 'done refused', (read, ctx) =>
	result(ctx.leaveCombat(ref(read('player')))));
for (const type of ['player', 'object'] as const) {
	const category = type === 'player' ? 'Player' : 'Object';
	pure(type + '.health', category, category + ' health', 'target:' + type, 'result:int', (read, ctx) =>
		({ result: ctx.health(ref(read('target'))) }));
	act(type + '.damage', category, 'Damage ' + type, 'target:' + type + ' amount:int', '', 'done refused', (read, ctx) =>
		result(ctx.damage(ref(read('target')), read('amount') as number)));
}
act('player.respawn', 'Player', 'Respawn', 'player:player spawn:string', '', 'done refused', (read, ctx) =>
	result(ctx.respawn(ref(read('player')), read('spawn') as string)));
act('object.spawnNpc', 'Object', 'Spawn NPC', 'kind:string position:vector', 'created:object', 'done refused', (read, ctx) => {
	const created = ctx.spawnNpc(read('kind') as string, read('position') as Vector);
	return { ...result(created !== null), values: { created } };
});
act('object.moveNpc', 'Object', 'Move NPC', 'target:object position:vector', '', 'done refused', (read, ctx) =>
	result(ctx.moveNpc(ref(read('target')), read('position') as Vector)));
act('player.equip', 'Player', 'Equip weapon', 'player:player weapon:string', '', 'done refused', (read, ctx) =>
	result(ctx.equip(ref(read('player')), read('weapon') as string)));
pure('player.ammo', 'Player', 'Ammunition', 'player:player', 'result:int', (read, ctx) =>
	({ result: ctx.ammo(ref(read('player'))) }));
act('player.refill', 'Player', 'Add ammunition', 'player:player rounds:int', '', 'done refused', (read, ctx) =>
	result(ctx.refill(ref(read('player')), read('rounds') as number)));
act('player.shoot', 'Player', 'Shoot NPC', 'player:player weapon:string target:object aim:vector', '', 'done refused', (read, ctx) =>
	result(ctx.shoot(ref(read('player')), read('weapon') as string, ref(read('target')), read('aim') as Vector)));
act('object.send', 'Object', 'Send message', 'target:object value:any', '', 'done refused', (read, ctx, node) =>
	result(ctx.send(ref(read('target')), node.name!, read('value'))), 'name');
act('object.setPosition', 'Object', 'Set position', 'target:object position:vector', '', 'done refused', (read, ctx) =>
	result(ctx.setPosition(ref(read('target')), vec(read('position')))));
act('object.setCollision', 'Object', 'Set collision', 'target:object solid:boolean', '', 'done refused', (read, ctx) =>
	result(ctx.setCollision(ref(read('target')), bool(read('solid')))));
act('object.spawn', 'Object', 'Spawn', 'sprite:string position:vector', 'created:object', 'done refused', (read, ctx) => {
	const created = ctx.spawn(str(read('sprite')), vec(read('position')));
	return { ...result(created !== null), values: { created } };
});
act('object.finishUse', 'Object', 'Finish Use', 'message:string seconds:number', '', 'done refused', (read, ctx) =>
	result(ctx.finishUse({ message: str(read('message')), respawnSeconds: num(read('seconds')) })));
act('object.spawnSign', 'Object', 'Spawn sign', 'position:vector label:string text:string', 'created:object', 'done refused', (read, ctx) => {
	const position = read('position'), label = read('label'), text = read('text');
	const created = position === null || label === null || text === null ? null : ctx.spawnSign(vec(position), str(label), str(text));
	return { ...result(created !== null), values: { created } };
});
pure('player.position', 'Player', 'Player position', 'player:player', 'result:vector', (read, ctx) => ({ result: ctx.position(ref(read('player'))) }));
act('ui.show', 'Player', 'Show panel', 'player:player title:string text:string progress:number button:string input:string enabled:boolean', '', 'done refused', (read, ctx, node) => {
	// Only the title and the player are required. An unwired optional input leaves its part out.
	const progress = read('progress'), text = read('text'), button = read('button');
	const input = read('input'), enabled = read('enabled');
	return result(ctx.showUi(ref(read('player')), node.name!, {
		title: str(read('title')), text: text === null ? undefined : str(text),
		progress: progress === null ? undefined : num(progress), button: button ? str(button) : undefined,
		input: input ? str(input) : undefined, enabled: enabled === null ? true : bool(enabled),
	}));
}, 'panel');
act('ui.hide', 'Player', 'Hide panel', 'player:player', '', 'done refused', (read, ctx, node) =>
	result(ctx.hideUi(ref(read('player')), node.name!)), 'panel');
act('object.remove', 'Object', 'Remove', 'target:object', '', 'done refused', (read, ctx) => result(ctx.remove(ref(read('target')))));
act('player.say', 'Player', 'Private message', 'player:player text:string', '', 'done refused', (read, ctx) =>
	result(ctx.say(ref(read('player')), str(read('text')))));

/** Serialized size of one object's logic, bounded by the editor socket. */
export const LOGIC_BYTES = 3000;
export const nodeSpecs: readonly NodeSpec[] = [...specs.values()];
/** Turn a registered Use action into a node with Done and Refused branches. */
export function operationSpec(operation: MapOperation): NodeSpec {
	const inputs = operation.type === 'offer' ? 'dialogue:string stock:int' : operation.type === 'integer' ? 'value:int' : 'value:string';
	return { op: 'use:' + operation.id, category: 'Use', title: operation.name, operation,
		inputs: ports(inputs), outputs: [], exec: ['done', 'refused'], execIn: true };
}

/** The registered argument has a descriptive name. The graph still stores its scalar input as value. */
export function operationPinName(spec: NodeSpec, name: string) {
	return name === 'value' && spec.operation ? spec.operation.field : name;
}

/** Extract the validated scalar or offer from graph inputs. Invalid arguments return undefined. */
export function operationArgument(op: MapOperation, args: Readonly<Record<string, Value>>): UseValue | undefined {
	if (!plain(args)) return;
	const value = op.type === 'offer' ? args : Object.keys(args).length === 1 && Object.hasOwn(args, 'value') ? args.value : undefined;
	return validArgument(op, { [op.field]: value as UseValue }) ? value as UseValue : undefined;
}

/** Look up a built-in node or an operation supplied by the current mode. */
export function getSpec(op: string, operations?: readonly MapOperation[]): NodeSpec | undefined {
	const builtIn = specs.get(op);
	if (builtIn || typeof op !== 'string' || !op.startsWith('use:')) return builtIn;
	const operation = operations?.find(entry => entry.id === op.slice(4));
	return operation && operationSpec(operation);
}
/** Create an empty, typed schema 2 draft with separate execution and value wires. */
export const emptyGraph = (): LogicGraph => ({ schema: 2, types: 1, variables: [], nodes: [], execution: [], values: [] });

/** Validation failure with optional node and port coordinates for the inspector. */
export interface GraphIssue {
	node?: string;
	port?: string;
	message: string;
}

const scalarTypes = ['boolean', 'int', 'number', 'string', 'vector', 'object', 'player'];
export const valueTypes = [...scalarTypes, ...scalarTypes.map(t => 'list:' + t)] as ValueType[];

const plain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype;
const only = (v: unknown, keys: string[]) => plain(v) && Object.keys(v).every(k => keys.includes(k));
const id = (v: unknown) => typeof v === 'string' && /^[a-zA-Z][a-zA-Z0-9_]{0,31}$/.test(v) && !(v in Object.prototype);

/** The editor and server validate the complete binding, including its lookup key, area and wire budget. */
export function objectLogicError(logic: ObjectLogic, operations?: readonly MapOperation[]): GraphIssue | undefined {
	if (!only(logic, ['graph', 'key', 'area'])) return { message: 'Invalid object logic.' };
	const { key, area } = logic;
	if (key !== undefined && (typeof key !== 'string' || !/^[a-zA-Z0-9_-]{1,48}$/.test(key))) return { message: 'Invalid logic key.' };
	if (area !== undefined && (!only(area, ['w', 'h']) || ![area.w, area.h].every(n => Number.isFinite(n) && n > 0 && n <= 16)))
		return { message: 'Area width and height must be greater than 0 and at most 16 tiles.' };
	if (stringLengthInBytes(JSON.stringify(logic)) > LOGIC_BYTES) return { message: 'Logic is over ' + LOGIC_BYTES + ' bytes.' };
	return logicError(logic.graph, operations);
}

/** Check up to 24 uniquely named declarations, their initial values and storage constraints. */
export function validVariables(variables: readonly Variable[]) {
	return Array.isArray(variables) && variables.length <= 24 && new Set(variables.map(v => v?.name)).size === variables.length &&
		Array.from(variables).every(v => only(v, ['name', 'type', 'scope', 'initial', 'persist', 'public']) && id(v.name) && valueTypes.includes(v.type) &&
			['object', 'map', 'player'].includes(v.scope) && isValue(v.type, v.initial) &&
			[v.persist, v.public].every(f => f === undefined || typeof f === 'boolean') &&
			!(v.persist && /object|player/.test(v.type)) && !(v.public && v.scope !== 'object'));
}

type Inferred = PortType | 'list:any' | 'mixed' | 'intPair' | 'numberPair';

function asList(type: Inferred) {
	return type === 'intPair' ? 'list:int' : type === 'numberPair' ? 'list:number' : type;
}

function compatible(from: Inferred, to: Inferred) {
	if (from === 'intPair' || from === 'numberPair') {
		if (to === 'vector' || to === 'numberPair' || to === from) return true;
		from = asList(from);
	}
	return from === 'any' || to === 'any' || from === to || (from === 'int' && to === 'number') || (from === 'list:int' && to === 'list:number') ||
		(from === 'list:any' && to.startsWith('list:')) || (to === 'list:any' && from.startsWith('list:'));
}

/** Type of one port after variable and constant declarations are applied. */
export function portType(graph: LogicGraph, node: LogicNode, port: Port): PortType {
	if (port.type !== 'any') return port.type;
	if (!graph.types && !node.op.startsWith('var.')) return port.type;
	if (node.op === 'event.ui' && node.name === 'input') return 'string';
	if (!node.op.startsWith('var.') && node.op !== 'event.changed') return port.type;
	return graph.variables.find(v => v.name === node.name)?.type ?? 'any';
}

// Old graphs may still read the empty fields of a generic event. Keep them readable on import.
/** Check conditional pins against the event kind and variable scope. */
export function availablePort(graph: LogicGraph, node: LogicNode, name: string) {
	if (node.op.startsWith('var.') && name === 'player')
		return graph.variables.some(v => v.name === node.name && v.scope === 'player');
	if (!node.op.startsWith('event.')) return true;
	if (name === 'actor') return !['event.init', 'event.destroy', 'event.timer'].includes(node.op);
	if (node.op === 'event.death') return name === 'source';
	if (name === 'value' && node.op === 'event.ui') return node.name === 'input';
	return node.op === 'event.message' || node.op === 'event.changed';
}

// Resolve a chain of list operations only after rejecting cycles and malformed endpoints.
function inferredTypes(graph: LogicGraph, nodes: Map<string, LogicNode>) {
	const sources = new Map(graph.values.map(([from, to]) => [to, from]));
	const cache = new Map<string, Inferred>();
	const source = (node: LogicNode, name: string): Inferred => {
		const end = sources.get(node.id + '.' + name);
		if (!end) {
			const value = node.values?.[name];
			if (value == null) return 'any';
			// A two-number literal is a list on a list port, but can also be a vector elsewhere.
			if (name === 'list' && Array.isArray(value)) {
				if (!value.length) return 'list:any';
				return valueTypes.find(t => t.startsWith('list:') && isValue(t, value)) || 'list:any';
			}
			if (node.op === 'logic.select' && isScalar('vector', value)) return isValue('list:int', value) ? 'intPair' : 'numberPair';
			return valueTypes.find(t => isValue(t, value)) || 'any';
		}
		const cached = cache.get(end);
		if (cached) return cached;
		const [id, pin] = end.split('.');
		const other = nodes.get(id)!;
		const output = getSpec(other.op)!.outputs.find(p => p.name === pin)!;
		const type = resolve(other, output, true);
		cache.set(end, type);
		return type;
	};
	function resolve(node: LogicNode, port: Port, output: boolean): Inferred {
		const type = portType(graph, node, port);
		if (type !== 'any') return type;
		if (output && node.op === 'logic.select') {
			const a = source(node, 'then'), b = source(node, 'else');
			if (a === 'any' || b === 'any') return 'any';
			return compatible(a, b) ? b : compatible(b, a) ? a : 'mixed';
		}
		if (!(node.op.startsWith('list.') || node.op === 'flow.forEach')) return type;
		if (port.name === 'list') return 'list:any';
		let list = asList(source(node, 'list'));
		// Append and Replace produce a new value. The original integer list remains unchanged.
		if (list === 'list:int' && source(node, 'item') === 'number') list = 'list:number';
		if (port.name === 'item' || node.op === 'list.get') return list.startsWith('list:') ? list.slice(5) as PortType : 'any';
		if (output && (list === 'any' || list === 'list:any')) {
			const item = source(node, 'item');
			if (item === 'intPair' || item === 'numberPair') return 'list:vector';
			return item === 'any' || item === 'mixed' || item.startsWith('list:') ? 'list:any' : 'list:' + item as Inferred;
		}
		return list;
	}
	return resolve;
}

/** Try a replacement on a copy. Unfinished fields can be completed after wiring. */
export function connectLogic(graph: LogicGraph, output: string, input: string, operations?: readonly MapOperation[]): LogicGraph | GraphIssue {
	const wire: [string, string] = [output, input];
	const candidate: LogicGraph = input.endsWith('.in') ?
		{ ...graph, execution: [...graph.execution.filter(([from]) => from !== output), wire] } :
		{ ...graph, values: [...graph.values.filter(([, to]) => to !== input), wire] };
	return checkGraph(candidate, operations, wire) || candidate;
}

/** The first problem with its node and port. An unfinished graph can be edited but never compiled. */
export function logicError(graph: LogicGraph, operations?: readonly MapOperation[]): GraphIssue | undefined {
	return checkGraph(graph, operations);
}

/** Report structural problems while allowing unfinished wiring. Use logicError before compiling. */
export function draftError(graph: LogicGraph, operations?: readonly MapOperation[]) {
	return checkGraph(graph, operations, true);
}

function liveLiteral(value: Value) {
	return Array.isArray(value) ? value.some(referenceKind) : !!referenceKind(value);
}

function checkGraph(graph: LogicGraph, operations: readonly MapOperation[] | undefined, editing?: true | [string, string]): GraphIssue | undefined {
	const wiring = editing === true ? undefined : editing;
	if (!only(graph, ['schema', 'types', 'variables', 'nodes', 'execution', 'values']) || graph.schema !== 2 ||
		(graph.types !== undefined && graph.types !== 1)) return { message: 'Unknown graph schema or type version.' };
	if (!validVariables(graph.variables) || graph.variables.some(v => liveLiteral(v.initial))) return { message: 'Check variable names, types, scopes and initial values.' };
	if (!Array.isArray(graph.nodes) || graph.nodes.length > 96 || !Array.isArray(graph.execution) || graph.execution.length > 160 ||
		!Array.isArray(graph.values) || graph.values.length > 192) return { message: 'Graph size limit exceeded.' };
	const nodes = new Map<string, LogicNode>();
	const handlers = new Set<string>();
	for (const node of graph.nodes) {
		if (!only(node, ['id', 'op', 'version', 'moduleVersion', 'name', 'values']) || !id(node.id) || nodes.has(node.id)) return { message: 'Duplicate or invalid node ID.' };
		nodes.set(node.id, node);
		const spec = getSpec(node.op, operations);
		const op = spec?.operation;
		// Earlier panels accepted a graph identifier. Keep their original refusal path on reload.
		const oldPanel = spec?.name === 'panel' && (node.version === 1 || node.op === 'ui.show' && node.version === 2);
		if (!spec || !oldPanel && node.version !== nodeVersion(spec) || node.moduleVersion !== (op ? op.moduleVersion ?? 1 : undefined))
			return { node: node.id, message: 'Unknown node or version: ' + (typeof node.op === 'string' ? node.op.slice(0, 80) : '?') + '.' };
		if (!spec.name && node.name !== undefined) return { node: node.id, message: spec.title + ' does not take a name.' };
		if (!editing && spec.name === 'panel' && !oldPanel) {
			if (typeof node.name !== 'string' || !UI_PANEL_NAME.test(node.name))
				return { node: node.id, message: panelNameHint };
		} else if (!editing && spec.name && !id(node.name)) return { node: node.id, message: spec.title + ' needs a name.' };
		if (!editing && spec.name === 'variable' && !graph.variables.some(v => v.name === node.name)) return { node: node.id, message: 'Unknown variable ' + node.name + '.' };
		if (!editing && spec.name === 'element' && !['button', 'input'].includes(node.name!)) return { node: node.id, message: 'UI element must be button or input.' };
		if (spec.category === 'Event') {
			const key = node.op + ':' + (node.name || '');
			if (handlers.has(key)) return { node: node.id, message: 'This event already has a handler. Use Sequence.' };
			handlers.add(key);
		}
		if (editing) continue;
		if (node.values !== undefined && !plain(node.values)) return { node: node.id, message: 'Invalid values.' };
		for (const [key, v] of Object.entries(node.values || {})) {
			const port = spec.inputs.find(p => p.name === key);
			const type = port && portType(graph, node, port);
			const ok = type && (type === 'any' ? valueTypes.some(t => isValue(t, v)) : isValue(type, v));
			if (!ok || liveLiteral(v)) return { node: node.id, port: key, message: 'Value does not match ' + (type || 'any port') + '.' };
		}
	}
	const split = (end: string) => {
		const [node, port] = typeof end === 'string' ? end.split('.') : [];
		return { node: nodes.get(node), port };
	};
	const links = new Map<string, string[]>();
	const data: { from: LogicNode; output: Port; to: LogicNode; input: Port; bad: GraphIssue }[] = [];
	const used = new Set<string>();
	for (const [kind, edges] of [['exec', graph.execution], ['data', graph.values]] as const) {
		for (const edge of edges) {
			if (!Array.isArray(edge) || edge.length !== 2 || edge.some(end => typeof end !== 'string' || end.split('.').length !== 2))
				return { message: 'Invalid wire.' };
			const from = split(edge[0]), to = split(edge[1]);
			if (!from.node || !to.node) return { message: 'Wire points to a missing node.' };
			const a = getSpec(from.node.op, operations)!, b = getSpec(to.node.op, operations)!;
			const bad = { node: to.node.id, port: to.port, message: 'Incompatible wire ' + edge[0] + ' → ' + edge[1] + '.' };
			if (kind === 'exec') {
				if (!a.exec.includes(from.port) || !b.execIn || to.port !== 'in' || used.has(edge[0])) return bad;
				used.add(edge[0]);
			} else {
				const output = a.outputs.find(p => p.name === from.port), input = b.inputs.find(p => p.name === to.port);
				if (!output || !input || used.has('>' + edge[1])) return bad;
				if (wiring === edge && (!availablePort(graph, from.node, output.name) || !availablePort(graph, to.node, input.name)))
					return { ...bad, message: 'This pin has no value in the selected event or variable scope.' };
				if (graph.types || wiring === edge) data.push({ from: from.node, output, to: to.node, input, bad });
				else if (!compatible(portType(graph, from.node, output), portType(graph, to.node, input))) return bad;
				used.add('>' + edge[1]);
			}
			const list = links.get(from.node.id) || [];
			list.push(to.node.id);
			links.set(from.node.id, list);
		}
	}
	const state = new Map<string, number>();
	const cyclic = (node: string): boolean => {
		if (state.get(node)) return state.get(node) === 1;
		state.set(node, 1);
		if ((links.get(node) || []).some(cyclic)) return true;
		state.set(node, 2);
		return false;
	};
	const cycle = graph.nodes.find(n => cyclic(n.id));
	if (cycle) return { node: cycle.id, message: 'Wires form a cycle. Use For or For each to repeat.' };
	const requiresUse = (n: LogicNode) => n.op.startsWith('use:') || n.op === 'object.finishUse' || n.op === 'player.enterCombat';
	if (wiring?.[1].endsWith('.in') && graph.nodes.some(requiresUse)) {
		const reachable = (roots: string[]) => {
			const seen = new Set(roots);
			for (const id of seen) {
				for (const [from, to] of graph.execution) if (from.startsWith(id + '.')) seen.add(to.split('.')[0]);
			}
			return seen;
		};
		const downstream = reachable([wiring[1].split('.')[0]]);
		const use = reachable(graph.nodes.filter(n => n.op === 'event.use').map(n => n.id));
		const other = reachable(graph.nodes.filter(n => n.op.startsWith('event.') && n.op !== 'event.use').map(n => n.id));
		for (const id of downstream) {
			if (requiresUse(nodes.get(id)!) && other.has(id) && !use.has(id))
				return { node: id, message: 'Only On Use can authorize this action.' };
		}
	}
	const resolve = inferredTypes(graph, nodes);
	for (const { from, output, to, input, bad } of data) {
		const type = resolve(from, output, true);
		const expected = resolve(to, input, false);
		if (!compatible(type, expected) || (input.name === 'item' && to.op.startsWith('list.') && type.startsWith('list:'))) {
			const spec = getSpec(to.op, operations)!;
			return { ...bad, message: 'Incompatible wire to ' + spec.title + ' · ' +
				operationPinName(spec, input.name) + '. Expected ' + expected + ', got ' + type + '.' };
		}
	}
	// A delayed continuation cannot resume a loop, so reject Delay anywhere under a loop body.
	const after = (from: string): string[] => graph.execution.filter(([a]) => a.startsWith(from + '.')).map(([, b]) => b.split('.')[0]);
	const memo = new Map<string, boolean>();
	const delays = (node: string): boolean => {
		let found = memo.get(node);
		if (found === undefined) memo.set(node, found = nodes.get(node)!.op === 'flow.delay' || after(node).some(delays));
		return found;
	};
	for (const [from, to] of graph.execution) {
		const [node, port] = from.split('.');
		if (port === 'body' && delays(to.split('.')[0])) return { node, port, message: 'Delay is not supported inside a loop. Use a timer.' };
	}
	for (const node of graph.nodes) {
		const spec = getSpec(node.op, operations)!;
		for (const port of spec.inputs) {
			if (used.has('>' + node.id + '.' + port.name)) continue;
			const value = node.values?.[port.name];
			const infer = graph.types || wiring?.[1].startsWith(node.id + '.');
			if (infer && port.name === 'list' && value != null && !Array.isArray(value))
				return { node: node.id, port: port.name, message: 'Expected a list.' };
			if (infer && port.name === 'item' && node.op.startsWith('list.') && value != null) {
				const type = asList(resolve(node, port, false));
				if (Array.isArray(value) && !isScalar('vector', value) || type !== 'any' && type !== 'list:any' && type !== 'mixed' && !isValue(type, value))
					return { node: node.id, port: port.name, message: 'Check the list item type.' };
			}
			if (editing) continue;
			if (node.op === 'object.finishUse') {
				if (port.name === 'message' && !validUseMessage(value))
					return { node: node.id, port: port.name, message: 'Enter a private message.' };
				if (port.name === 'seconds' && !validReturnSeconds(value))
					return { node: node.id, port: port.name, message: 'Use zero or ' + DELAY_MIN + ' to ' + DELAY_LIMIT + ' seconds.' };
			}
			if (node.op === 'object.spawnSign' && port.type === 'string' && !validSignField(port.name, value))
				return { node: node.id, port: port.name, message: 'Enter ' + port.name + ' for the sign (up to ' + literalLimit(node.op, port.name) + ' characters).' };
			// Version 1 allowed long saved labels, including inactive literals behind a wire.
			if (node.op === 'ui.show' && (node.version >= 2 || port.name === 'input') && typeof value === 'string') {
				const limit = literalLimit(node.op, port.name);
				if (value.length > limit) return { node: node.id, port: port.name, message: port.name + ' accepts at most ' + limit + ' characters.' };
			}
			if (spec.operation) {
				const valid = spec.operation.type !== 'offer' ? operationArgument(spec.operation, node.values || {}) !== undefined :
					port.name === 'stock' ? typeof value === 'number' && validStock(value) : typeof value === 'string' && validDialogue(value);
				if (!valid) return { node: node.id, port: port.name, message: 'Check ' + operationPinName(spec, port.name) + ' for ' + spec.title + '.' };
			}
			// An unwired player input on a variable node means "not a player variable".
			if (port.name === 'player' && node.op.startsWith('var.') && graph.variables.find(v => v.name === node.name)!.scope !== 'player') continue;
			// A message and a UI panel can carry no payload.
			if ((node.op === 'object.send' && port.name === 'value') ||
				(node.op === 'ui.show' && ['text', 'progress', 'button', 'input', 'enabled'].includes(port.name))) continue;
			if (value === undefined || node.op === 'object.spawnSign' && value === null)
				return { node: node.id, port: port.name, message: 'Connect or enter ' + port.name + '.' };
		}
	}
	return undefined;
}

/** One visited node and its values for the preview debugger. */
export interface Trace { node: string; values: Record<string, Value>; }

interface Run {
	ctx: LogicContext;
	event: LogicEvent;
	steps: number;
	locals: Map<string, Record<string, Value>>;
}

type Signal = 'break' | 'return' | undefined;

/** Compile a valid graph to the same Behavior shape used by TypeScript authors. */
export function compileGraph(graph: LogicGraph, trace?: (entry: Trace) => void, operations?: readonly MapOperation[]): Behavior {
	const issue = logicError(graph, operations);
	if (issue) throw new Error((issue.node ? issue.node + ' · ' : '') + issue.message);
	const source: LogicGraph = JSON.parse(JSON.stringify(graph));
	const nodes = new Map(source.nodes.map(n => [n.id, n]));
	const definitions = new Map<string, Definition>(source.nodes.map(n => [n.id, getSpec(n.op, operations)!]));
	const inputs = new Map(source.values.map(([from, to]) => [to, from]));
	const wires = new Map(source.execution.map(([from, to]) => [from, to.split('.')[0]]));

	const spend = (run: Run) => {
		if (++run.steps > LOGIC_STEPS) throw new Error('Step limit reached');
	};

	// Name the innermost failing node once. Effects already committed stay committed.
	function failure(id: string, error: Error & { node?: string }): never {
		if (error.node) throw error;
		throw Object.assign(new Error(id + ' · ' + error.message), { node: id });
	}

	function reader(run: Run, node: LogicNode): Read {
		return name => {
			const from = inputs.get(node.id + '.' + name);
			let result: Value;
			if (from) {
				const [id, port] = from.split('.');
				const other = nodes.get(id)!;
				const spec = definitions.get(other.id)!;
				if (spec.pure) {
					// Pure nodes are recomputed on every pull, so they always see current state.
					try {
						spend(run);
						result = spec.pure(reader(run, other), run.ctx, other, run.event)[port];
						trace?.({ node: id, values: { [port]: result } });
					} catch (error) {
						failure(id, error);
					}
				} else if (spec.category === 'Event') {
					result = run.event[port as keyof LogicEvent];
				} else {
					result = run.locals.get(id)?.[port] ?? null;
				}
			} else {
				result = node.values?.[name] ?? null;
			}
			// A dynamically supplied item can bypass the static single-level list check.
			if (source.types && name === 'item' && Array.isArray(result) && !isScalar('vector', result))
				throw new Error('Expected a scalar or vector');
			// Untyped sources are checked where they meet a typed input.
			const port = definitions.get(node.id)!.inputs.find(p => p.name === name)!;
			const type = portType(source, node, port);
			if (type !== 'any' && !isRuntimeValue(type, result)) throw new Error(name + ' expects ' + type);
			// A generic message can carry a real reference. Text must never reach the SDK's character ID alias.
			if ((port.type === 'player' || port.type === 'object') && !referenceKind(result)) return null;
			return result;
		};
	}

	function follow(run: Run, from: string, out: string): Signal {
		const target = wires.get(from + '.' + out);
		return target ? execute(run, nodes.get(target)!) : undefined;
	}

	function execute(run: Run, node: LogicNode): Signal {
		try {
			spend(run);
			const read = reader(run, node);
			trace?.({ node: node.id, values: {} });
			switch (node.op) {
				case 'flow.break': return 'break';
				case 'flow.return': return 'return';
				case 'flow.sequence':
					for (const out of ['first', 'second', 'third']) {
						const signal = follow(run, node.id, out);
						if (signal) return signal;
					}
					return;
				case 'flow.for':
				case 'flow.forEach': {
					const list = node.op === 'flow.forEach' ? items(read('list')).slice() : undefined;
					const count = list ? list.length : num(read('count'));
					if (count > LOGIC_ITERATIONS) throw new Error('Loop limit is ' + LOGIC_ITERATIONS);
					for (let index = 0; index < count; index++) {
						spend(run);
						run.locals.set(node.id, { index, item: list?.[index] ?? null });
						const signal = follow(run, node.id, 'body');
						if (signal === 'return') return signal;
						if (signal === 'break') break;
					}
					return follow(run, node.id, 'done');
				}
				case 'flow.delay': {
					const seconds = num(read('seconds'));
					if (!(seconds >= DELAY_MIN && seconds <= DELAY_LIMIT)) throw new Error('Delay must be ' + DELAY_MIN + ' to ' + DELAY_LIMIT + ' seconds');
					run.ctx.after(seconds, () => { follow(run, node.id, 'next'); });
					return;
				}
				default: {
					const spec = definitions.get(node.id)!;
					if (spec.operation) {
						const args = Object.fromEntries(spec.inputs.map(p => [p.name, read(p.name)]));
						// Only the outcome is graph data. The server delivers the private reply itself.
						const reply = run.ctx.run(spec.operation.id, node.version, node.moduleVersion!, args);
						return follow(run, node.id, reply === null ? 'refused' : 'done');
					}
					const { out, values } = spec.act!(read, run.ctx, node, run.event);
					if (values) run.locals.set(node.id, values);
					return out ? follow(run, node.id, out) : undefined;
				}
			}
		} catch (e) {
			failure(node.id, e);
		}
	}

	const handler = (node: LogicNode): Handler => (ctx, event) => {
		follow({ ctx, event, steps: 0, locals: new Map() }, node.id, 'next');
	};
	const behavior: any = { variables: source.variables };
	for (const node of source.nodes) {
		if (definitions.get(node.id)!.category !== 'Event') continue;
		const kind = node.op.slice('event.'.length);
		if (node.name) (behavior[kind] ||= Object.create(null))[node.name] = handler(node);
		else behavior[kind] = handler(node);
	}
	return behavior;
}
