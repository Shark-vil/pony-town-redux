import type { GraphBinding, MapOperation, UseBinding, UseValue } from './mapEditor';
import { DIALOGUE_LIMIT, STOCK_LIMIT, validOffer } from './trader';

export const signOperation = {
	id: 'core.readSign', name: 'Read sign', field: 'text', type: 'text', maxLength: 96,
} as const satisfies MapOperation;

type Edge = [string, string];
interface Node {
	id: string;
	op: string;
	version: number;
}

/** Use v1 is a closed program. One event, an optional delay, a typed input and one atomic action. */
export interface Blueprint {
	schema: 1;
	id: string;
	requires: { module: string; version: number };
	nodes: Node[];
	execution: Edge[];
	values: Edge[];
	delay: number;
}

/** Build the execution and value wires for a Use v1 recipe, optionally routing through a delay. */
export function usePorts(op?: MapOperation, delay = 0): Pick<Blueprint, 'execution' | 'values'> {
	const values: Edge[] = [['use.actor', 'action.actor'], ['use.target', 'action.target']];
	if (op) values.push(['input.value', 'action.' + op.field]);
	return { execution: delay ? [['use.next', 'wait.exec'], ['wait.next', 'action.exec']] : [['use.next', 'action.exec']], values };
}

/** Describes the same ports for the inspector, validator and server interpreter. */
export function useGraph(id: string, op: MapOperation, delay = 0): Blueprint {
	const nodes: Node[] = [
		{ id: 'use', op: 'entity.interact', version: 1 },
		{ id: 'input', op: op.type, version: 1 },
		{ id: 'action', op: op.id, version: op.version || 1 },
	];
	if (delay) nodes.push({ id: 'wait', op: 'core.delay', version: 1 });
	return {
		schema: 1, id, nodes, delay,
		requires: { module: op.id.split('.')[0], version: op.moduleVersion || 1 },
		...usePorts(op, delay),
	};
}

function exact(value: unknown, keys: string[]) {
	return !!value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype &&
		Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}

/** Check the bounded shape before looking up any operation or traversing edges. */
export function validGraph(graph: Blueprint) {
	return exact(graph, ['schema', 'id', 'requires', 'nodes', 'delay', 'execution', 'values']) && graph.schema === 1 &&
		exact(graph.requires, ['module', 'version']) && typeof graph.requires.module === 'string' &&
		graph.requires.module.length <= 80 && Number.isSafeInteger(graph.requires.version) &&
		typeof graph.id === 'string' && /^[a-zA-Z0-9_-]{1,48}$/.test(graph.id) &&
		Number.isInteger(graph.delay) && graph.delay >= 0 && graph.delay <= 10 &&
		Array.isArray(graph.nodes) && graph.nodes.length === (graph.delay ? 4 : 3) &&
		graph.nodes.every(n => exact(n, ['id', 'op', 'version']) && typeof n.id === 'string' && n.id.length <= 16 &&
			typeof n.op === 'string' && n.op.length <= 80 && Number.isSafeInteger(n.version)) &&
		Array.isArray(graph.execution) && graph.execution.length === (graph.delay ? 2 : 1) &&
		Array.isArray(graph.values) && graph.values.length === 3 &&
		[...graph.execution, ...graph.values].every(edge => Array.isArray(edge) && edge.length === 2 &&
			edge.every(port => typeof port === 'string' && port.length <= 48));
}

/** Every allowed edge is required exactly once. This excludes cycles, aliases and alternate entry points. */
export function graphError(binding: GraphBinding, op: MapOperation) {
	const { graph } = binding;
	if (!validGraph(graph)) return 'Use · Invalid graph shape, version or delay.';
	const expected = useGraph(graph.id, op, graph.delay);
	if (graph.requires.module !== expected.requires.module || graph.requires.version !== expected.requires.version)
		return 'Action · Incompatible module or version.';
	for (const node of expected.nodes) {
		if (!graph.nodes.some(n => n.id === node.id && n.op === node.op && n.version === node.version))
			return node.id + ' · Check operation, type and version.';
	}
	for (const kind of ['execution', 'values'] as const) {
		for (const [from, to] of expected[kind]) {
			if (!graph[kind].some(edge => edge[0] === from && edge[1] === to)) return 'Connect ' + from + ' → ' + to + '.';
		}
	}
	return undefined;
}

export type UseStep = 'use' | 'wait' | 'input' | 'action';

/** Walk the validated execution links. Read the typed value when the terminal node needs it.
 * A partial board can still be drawn without offering a runnable trace. */
export function useSteps(graph: Blueprint): UseStep[] {
	const steps: UseStep[] = ['use'];
	let output = 'use.next';
	for (let i = 0; i < 2; i++) {
		const next = graph.execution.find(([from]) => from === output)?.[1];
		if (next === 'action.exec' && graph.values.some(([from]) => from === 'input.value'))
			return [...steps, 'input', 'action'];
		if (next !== 'wait.exec' || i !== 0) break;
		steps.push('wait');
		output = 'wait.next';
	}
	return [];
}

/** Format accepted stock, text length or integer bounds for the inspector. */
export function argumentRange(op: MapOperation) {
	return op.type === 'offer' ? '1–' + STOCK_LIMIT + ' stock, 1–' + DIALOGUE_LIMIT + ' characters' :
		op.type === 'integer' ? op.min + '–' + op.max : '1–' + op.maxLength + ' characters';
}

/** Summarize the operation, versions, argument limits and claim policy for map authors. */
export function operationHelp(op: MapOperation) {
	return [op.id + ' v' + (op.version ?? 1), 'Module v' + (op.moduleVersion ?? 1), 'Requires On Use',
		op.field + ' (' + op.type + ') ' + argumentRange(op), op.once ? 'Once per map load' : '', op.help].filter(Boolean).join(' · ');
}

/** Seed a draft with minimum stock or integer value and empty text. Complete required fields before binding. */
export function initialValue(op: MapOperation): UseValue {
	return op.type === 'offer' ? { stock: 1, dialogue: '' } : op.type === 'integer' ? op.min : '';
}

/** Direct actions and trader placements pin the same two versions as a Use graph. */
export function directUse(op: MapOperation, value = initialValue(op)): UseBinding {
	return {
		event: 'entity.interact', operation: op.id, operationVersion: op.version ?? 1, moduleVersion: op.moduleVersion ?? 1,
		args: { [op.field]: value },
	};
}

/** Validate the operation's named argument against the registered type and limits. */
export function validArgument(op: MapOperation, args: GraphBinding['args']) {
	if (!args || typeof args !== 'object' || Object.getPrototypeOf(args) !== Object.prototype || Object.keys(args).length !== 1 || !Object.hasOwn(args, op.field))
		return false;
	const value = args[op.field];
	if (op.type === 'offer') return validOffer(value);
	return op.type === 'integer' ? typeof value === 'number' && Number.isSafeInteger(value) && value >= op.min && value <= op.max :
		typeof value === 'string' && !!value.trim() && value.length <= op.maxLength && !/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(value);
}
