import { AfterViewInit, ChangeDetectorRef, ChangeDetectionStrategy, Component, ElementRef, EventEmitter, HostListener, Input, OnDestroy, OnInit, Output, ViewChild } from '@angular/core';
import { saveAs } from 'file-saver';
import {
	availablePort, connectLogic, draftError, emptyGraph, getSpec, GraphIssue, literalLimit, LogicGraph, LogicNode, nodeSpecs, NodeSpec, nodeVersion, objectLogicError, operationSpec, Port, portType, valueTypes,
} from '../../../common/logicGraph';
import { isValue, Value, ValueType, Variable } from '../../../common/logic';
import { faFlag, faCog, faHashtag } from '../../../client/icons';
import type { MapObject, MapOperation, ObjectLogic } from '../../../common/mapEditor';

interface Point { x: number; y: number }
interface Pin extends Omit<Port, 'type'> { port: string; type: string; label: string }
interface ViewNode { id: string; op: string; version: number; name?: string; values?: Record<string, Value>; spec: NodeSpec; inputs: Pin[]; outputs: Pin[]; rows: number; fields: number }
interface FieldRow { name: string; label: string; kind: 'number' | 'boolean' | 'text'; max?: number; value: any }
interface CatalogEntry { key: string; spec: NodeSpec; detail: string; variable?: string; pin?: string }
const NODE_WIDTH = 210, HEADER = 28, ROW = 26;
/** One input field with its label, measured in the browser at 43 to 46 px. */
const FIELD = 48;

@Component({
	standalone: false,
	changeDetection: ChangeDetectionStrategy.Eager,
	selector: 'logic-editor',
	templateUrl: 'logic-editor.pug',
	styleUrls: ['logic-editor.scss'],
})
export class LogicEditor implements OnInit, AfterViewInit, OnDestroy {
	@Input() resume?: ObjectLogic;
	@Input() item!: { id: string; logic?: ObjectLogic };
	@Input() objects: readonly MapObject[] = [];
	targetsByKey: { key: string; label: string }[] = [];
	@Input() operations: readonly MapOperation[] = [];
	@Output() legacy = new EventEmitter<void>();
	@Output() bind = new EventEmitter<ObjectLogic>();
	@Output() back = new EventEmitter<void>();
	@ViewChild('pickerSearch') set pickerSearch(input: ElementRef<HTMLInputElement> | undefined) {
		this.pickerInput = input?.nativeElement;
		this.pickerInput?.focus({ preventScroll: true });
	}
	private pickerInput?: HTMLInputElement;
	private read = 0;
	private disposed = false;
	constructor(private cd: ChangeDetectorRef, private host: ElementRef) {}
	readonly valueTypes = valueTypes;
	search = '';
	pickerQuery = '';
	picker?: { x: number; y: number; width: number; height: number; at?: Point; opener: HTMLElement | null };
	error = '';
	history: ObjectLogic[] = [];
	index = -1;
	zoom = 1;
	panX = 24;
	panY = 100;
	panelOpen = true;
	inspectorOpen = true;
	nodes: ViewNode[] = [];
	moved: Record<string, Point> = {};
	link: string | undefined;
	cursor: Point | undefined;
	selection = new Set<string>();
	multi = false;
	private frames: { at: Record<string, Point>; selected: string[] }[] = [];
	clipboard?: { nodes: LogicNode[]; execution: LogicGraph['execution']; values: LogicGraph['values']; at: Record<string, Point> };
	get selected() { return [...this.selection].pop(); }
	set selected(id: string | undefined) { this.selection = new Set(id ? [id] : []); }
	private shortcut?: string;
	private draggingVariable?: string;
	private adjusted = false;
	private endGesture?: () => void;
	private resize?: ResizeObserver;
	private dragged = false;
	get binding(): ObjectLogic { return this.history[this.index] || { graph: emptyGraph() }; }
	get graph() { return this.binding.graph; }
	get wires() { return [...this.graph.execution, ...this.graph.values]; }
	issue?: GraphIssue;
	get selectedNode() {
		const id = this.selected;
		return this.graph.nodes.find(n => n.id === id);
	}
	nodeSpec(node: Pick<LogicNode, 'op'>) { return getSpec(node.op, this.operations); }
	catalog: CatalogEntry[] = [];
	private matches?: CatalogEntry[];
	private refreshCatalog() {
		this.catalog = [...nodeSpecs, ...this.operations.map(operationSpec)].flatMap(spec => {
			const op = spec.operation;
			const detail = op ? ['Requires On Use', op.id, 'v' + (op.version ?? 1), op.field,
				op.type === 'integer' ? op.min + '–' + op.max : op.type === 'text' ? '1–' + op.maxLength + ' characters' : '1–99 stock, 1–64 characters',
				op.once ? 'Once per map load' : '', op.help].filter(Boolean).join(' · ') :
				spec.inputs.map(p => p.name + ': ' + p.type).join(', ') || 'No inputs';
			const entry: CatalogEntry = { key: spec.op, spec, detail };
			if (spec.name === 'variable' && this.graph.variables.length)
				return this.graph.variables.filter(v => spec.op !== 'var.take' || v.type === 'int' || v.type === 'number').map(v => ({ ...entry, key: spec.op + ':' + v.name, variable: v.name }));
			return [entry];
		});
	}
	operationHelp(spec: NodeSpec) { return this.catalog.find(entry => entry.key === spec.op)?.detail; }
	icon(spec: NodeSpec) { return spec.category === 'Event' ? faFlag : spec.execIn ? faCog : faHashtag; }
	filterCatalog(query: string) {
		const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
		if (this.link && !this.matches) {
			this.matches = [];
			for (const entry of this.catalog) {
				if (entry.spec.name === 'variable' && !entry.variable) continue;
				const candidate = this.candidate(entry);
				if ('graph' in candidate) this.matches.push({ ...entry, pin: candidate.pin });
			}
		}
		return (this.matches || this.catalog).filter(entry => {
			const text = [entry.spec.category, entry.spec.title, entry.key, entry.spec.operation?.help,
				entry.spec.category === 'List' ? 'array' : ''].join(' ').toLowerCase();
			return words.every(word => text.includes(word));
		});
	}
	trackEntry(_i: number, entry: CatalogEntry) { return entry.key; }
	trackNode(_i: number, node: ViewNode) { return node.id; }
	trackPin(_i: number, pin: Pin) { return pin.port; }
	trackWire(_i: number, edge: string[]) { return edge.join(); }
	trackRow(_i: number, row: { name: string }) { return row.name; }
	trackVariable(_i: number, v: Variable) { return v.name; }
	ngOnInit() {
		this.targetsByKey = this.objects.flatMap(o => o.logic?.key && o.id !== this.item.id
			? [{ key: o.logic.key, label: (o.label || o.sprite) + ' · ' + o.logic.key }] : []);
		const binding: ObjectLogic = this.item.logic ? JSON.parse(JSON.stringify(this.item.logic)) : { graph: emptyGraph() };
		this.push(binding.graph, binding);
		if (this.resume) this.push(this.resume.graph, this.resume);
	}
	ngAfterViewInit() {
		const viewport = this.viewport();
		viewport?.focus({ preventScroll: true });
		if (!viewport || typeof ResizeObserver === 'undefined') return;
		this.resize = new ResizeObserver(() => {
			if (this.picker) this.closePicker(false);
			if (this.adjusted) return;
			this.fit();
			this.cd.markForCheck();
		});
		this.resize.observe(viewport);
	}
	ngOnDestroy() {
		this.closePicker(false);
		this.cancelLink();
		this.endGesture?.();
		this.resize?.disconnect();
		this.disposed = true;
		this.read++;
	}
	private clone(): LogicGraph { return JSON.parse(JSON.stringify(this.graph)); }
	private push(graph: LogicGraph, binding: ObjectLogic = { ...this.binding, graph }) {
		this.history.length = this.index + 1;
		this.history.push(binding);
		this.frames.length = this.index + 1;
		this.frames.push({ at: { ...this.moved }, selected: [...this.selection] });
		if (this.history.length > 32) {
			this.history.splice(1, 1);
			this.frames.splice(1, 1);
		}
		this.go(this.history.length - 1);
	}
	go(index: number) {
		if (!this.history[index]) return;
		this.read++;
		this.endGesture?.();
		this.closePicker(false);
		this.index = index;
		this.moved = { ...this.frames[index].at };
		this.selection = new Set(this.frames[index].selected);
		this.issue = objectLogicError(this.binding, this.operations);
		if (!this.issue && this.targetsByKey.some(o => o.key === this.binding.key))
			this.issue = { message: 'Another object already uses this key.' };
		this.refreshCatalog();
		this.error = '';
		this.cancelLink();
		for (const id of this.selection) if (!this.graph.nodes.some(n => n.id === id)) this.selection.delete(id);
		this.buildNodes();
	}
	private buildNodes() {
		const before = this.nodes.length;
		this.nodes = this.graph.nodes.map(node => {
			const spec = this.nodeSpec(node) || { op: node.op, category: 'Event' as const, title: 'Unknown', inputs: [], outputs: [], exec: [], execIn: false };
			const visible = (p: Port, side: number) => availablePort(this.graph, node, p.name) ||
				this.graph.values.some(edge => edge[side] === node.id + '.' + p.name);
			const inputs: Pin[] = [
				...(spec.execIn ? [{ name: 'in', type: 'exec' as const, port: node.id + '.in', label: 'Run' }] : []),
				...spec.inputs.filter(p => visible(p, 1)).map(p => ({ ...p, type: portType(this.graph, node, p), port: this.inputPort(node.id, spec, p.name), label: p.name })),
			];
			const outputs: Pin[] = [
				...spec.outputs.filter(p => visible(p, 0)).map(p => ({ ...p, type: portType(this.graph, node, p), port: node.id + '.' + p.name, label: p.name })),
				...spec.exec.map(name => ({ name, type: 'exec' as const, port: node.id + '.' + name, label: name })),
			];
			return { ...node, spec, inputs, outputs, rows: Math.max(inputs.length, outputs.length), fields: this.fields(node as ViewNode).length };
		});
		if (before && before !== this.nodes.length && !this.adjusted) this.fit();
	}
	fields(node: ViewNode): FieldRow[] {
		const spec = this.nodeSpec(node);
		if (!spec || spec.category === 'Event') return [];
		const rows: FieldRow[] = [];
		for (const port of spec.inputs) {
			if (this.wires.some(([, to]) => to === node.id + '.' + port.name)) continue;
			const value = node.values?.[port.name] ?? null;
			const type = portType(this.graph, node, port);
			if (port.name === 'player' && node.op.startsWith('var.')) continue;
			if (type === 'boolean') rows.push({ name: port.name, label: port.name, kind: 'boolean', value: value ?? (node.op === 'ui.show' && port.name === 'enabled') });
			else if (type === 'int' || type === 'number') rows.push({ name: port.name, label: port.name, kind: 'number', value });
			else if (type === 'string') rows.push({ name: port.name, label: port.name, kind: 'text', max: literalLimit(node.op, port.name), value: value ?? '' });
		}
		return rows;
	}
	literalInputs(node: LogicNode) {
		const spec = this.nodeSpec(node);
		return (spec?.inputs || []).flatMap(p => {
			if (this.graph.values.some(([, to]) => to === node.id + '.' + p.name)) return [];
			const type = portType(this.graph, node, p);
			if (type !== 'any' && type !== 'vector' && !type.startsWith('list:')) return [];
			return [{ name: p.name, type: p.name === 'list' ? 'list' as const : type, value: node.values?.[p.name] }];
		});
	}
	setKey(key: string) {
		const next = { ...this.binding };
		if (key) next.key = key;
		else delete next.key;
		this.push(this.graph, next);
	}
	setArea(area?: ObjectLogic['area']) {
		const next = { ...this.binding };
		if (area) next.area = area;
		else delete next.area;
		this.push(this.graph, next);
	}
	setValue(id: string, name: string, value: Value) {
		const graph = this.clone();
		const node = graph.nodes.find(n => n.id === id);
		if (!node) return;
		const values = { ...(node.values || {}) };
		if (value === null) delete values[name];
		else values[name] = value;
		if (Object.keys(values).length) node.values = values;
		else delete node.values;
		this.push(graph);
	}
	setName(id: string, name: string) {
		const graph = this.clone();
		const node = graph.nodes.find(n => n.id === id);
		if (!node) return;
		if (name) node.name = name;
		else delete node.name;
		this.push(graph);
	}
	addVariableNode(name: string, set: boolean, at?: Point) {
		const entry = this.catalog.find(e => e.key === (set ? 'var.set:' : 'var.get:') + name);
		if (entry) {
			this.cancelLink();
			this.selectEntry(entry, at);
		}
	}
	startVariable(event: DragEvent, name: string) {
		if (!event.dataTransfer) return;
		this.draggingVariable = name;
		event.dataTransfer.effectAllowed = 'copy';
		event.dataTransfer.setData('text/plain', name);
	}
	endVariable() { this.draggingVariable = undefined; }
	overVariable(event: DragEvent) {
		if (this.draggingVariable && (event.ctrlKey || event.altKey)) event.preventDefault();
	}
	dropVariable(event: DragEvent) {
		if (!this.draggingVariable || !event.ctrlKey && !event.altKey) return;
		event.preventDefault();
		this.addVariableNode(this.draggingVariable, event.altKey, this.toWorld(event));
		this.endVariable();
	}
	renameVariable(previous: string, raw: string) {
		const name = raw.trim();
		if (name === previous) return;
		if (!this.validName(name)) return;
		const graph = this.clone();
		const variable = graph.variables.find(v => v.name === previous);
		if (!variable) return;
		variable.name = name;
		for (const node of graph.nodes) {
			if (node.name === previous && this.nodeSpec(node)?.name === 'variable') node.name = name;
		}
		this.push(graph);
	}
	private validName(name: string) {
		if (!/^[a-zA-Z][a-zA-Z0-9_]{0,31}$/.test(name) || name in Object.prototype) {
			this.error = 'Variable names start with a letter and use letters, digits or _.';
			return false;
		}
		if (this.graph.variables.some(v => v.name === name)) {
			this.error = 'That variable already exists.';
			return false;
		}
		return true;
	}
	addVariable(raw: string) {
		const name = raw.trim();
		if (!this.validName(name)) return;
		if (this.graph.variables.length >= 24) { this.error = 'The variable list is full.'; return; }
		const graph = this.clone();
		graph.variables.push({ name, type: 'boolean', scope: 'object', initial: false });
		this.push(graph);
	}
	setVariable(name: string, patch: Partial<Variable>) {
		const graph = this.clone();
		const variable = graph.variables.find(v => v.name === name);
		if (!variable) return;
		Object.assign(variable, patch);
		if (variable.scope !== 'object') delete variable.public;
		if (/object|player/.test(variable.type)) delete variable.persist;
		if (patch.type && !isValue(variable.type, variable.initial)) variable.initial = null;
		this.push(graph);
	}
	removeVariable(name: string) {
		const graph = this.clone();
		graph.variables = graph.variables.filter(v => v.name !== name);
		for (const node of graph.nodes) if (node.name === name && this.nodeSpec(node)?.name === 'variable') delete node.name;
		this.push(graph);
	}
	removeNode(id: string) { this.removeSelection(new Set([id])); }
	removeSelection(ids = this.selection) {
		if (!ids.size) return;
		const graph = this.clone();
		graph.nodes = graph.nodes.filter(n => !ids.has(n.id));
		this.frames[this.index].selected = [...this.selection];
		for (const id of ids) delete this.moved[id];
		const keep = ([a, b]: string[]) => !ids.has(a.split('.')[0]) && !ids.has(b.split('.')[0]);
		graph.execution = graph.execution.filter(keep);
		graph.values = graph.values.filter(keep);
		this.push(graph);
	}
	private snapshot() {
		const internal = ([a, b]: string[]) => this.selection.has(a.split('.')[0]) && this.selection.has(b.split('.')[0]);
		return {
			nodes: this.graph.nodes.filter(n => this.selection.has(n.id)),
			execution: this.graph.execution.filter(internal), values: this.graph.values.filter(internal),
			at: Object.fromEntries([...this.selection].map(id => [id, this.position(id)])),
		};
	}
	copy() {
		if (this.selection.size) this.clipboard = this.snapshot();
	}
	duplicate() { this.paste(this.snapshot()); }
	paste(source = this.clipboard) {
		if (!source?.nodes.length) return;
		const graph = this.clone();
		const aliases = new Map<string, string>();
		for (const node of source.nodes) {
			if (this.nodeSpec(node)?.name === 'variable' && !graph.variables.some(v => v.name === node.name)) {
				this.error = 'Recreate the variable before pasting ' + node.name + '.';
				return;
			}
			const id = this.newId(graph, node.id);
			aliases.set(node.id, id);
			graph.nodes.push({ ...node, id });
		}
		const rename = (port: string) => {
			const [id, name] = port.split('.');
			return aliases.get(id)! + '.' + name;
		};
		for (const kind of ['execution', 'values'] as const) {
			for (const [from, to] of source[kind]) graph[kind].push([rename(from), rename(to)]);
		}
		const issue = draftError(graph, this.operations);
		if (issue) { this.error = issue.message; return; }
		const bottom = Math.max(0, ...this.nodes.map(n => this.position(n.id).y + this.height(n)));
		const offset = bottom + 24 - Math.min(...source.nodes.map(n => source.at[n.id].y));
		for (const [old, id] of aliases) {
			const { x, y } = source.at[old];
			this.moved[id] = { x, y: y + offset };
		}
		this.frames[this.index].selected = [...this.selection];
		this.selection = new Set(aliases.values());
		this.push(graph);
		if (this.adjusted) this.fit(true);
	}
	private candidate(entry: CatalogEntry): { graph: LogicGraph; id: string; pin?: string } | GraphIssue {
		const { spec } = entry;
		const graph = { ...this.graph, nodes: this.graph.nodes.slice() };
		if (graph.nodes.length >= 96) return { message: 'Graph size limit reached.' };
		const base = spec.op.split('.').pop()!.replace(/[^a-zA-Z0-9]/g, '');
		const id = this.newId(graph, /^[a-zA-Z]/.test(base) ? base : 'node');
		const op = spec.operation;
		const node: LogicNode = { id, op: spec.op, version: nodeVersion(spec) };
		if (entry.variable && !graph.variables.some(v => v.name === entry.variable))
			return { message: 'Variable no longer available.' };
		if (op) {
			node.moduleVersion = op.moduleVersion ?? 1;
			node.values = op.type === 'offer' ? { stock: 1, dialogue: '' } : { value: op.type === 'integer' ? op.min : '' };
		}
		if (entry.variable) node.name = entry.variable;
		if (entry.spec.name === 'element') node.name = this.link && this.pinType(this.link) !== 'exec' ? 'input' : 'button';
		if (entry.spec.name === 'name') node.name = 'main';
		if (spec.op.startsWith('const.list:')) node.values = { value: [] };
		if (spec.op === 'const.vector') node.values = { value: [0, 0] };
		if (entry.spec.op === 'flow.for') node.values = { count: 4 };
		if (entry.spec.op === 'flow.delay') node.values = { seconds: 1 };
		if (entry.spec.op === 'timer.start') node.values = { seconds: 1 };
		if (entry.spec.op === 'var.take') node.values = { amount: 1 };
		if (entry.spec.op === 'object.find') node.values = { key: '' };
		if (entry.spec.op === 'ui.show') node.values = { title: 'Panel' };
		if (spec.category === 'Event' && graph.nodes.some(n => n.op === spec.op && n.name === node.name)) {
			if (!spec.name || entry.variable) return { message: 'This event already has a handler. Use Sequence.' };
			if (spec.name === 'element') {
				node.name = node.name === 'button' ? 'input' : 'button';
				if (graph.nodes.some(n => n.op === spec.op && n.name === node.name)) return { message: 'Both UI events already exist.' };
			} else {
				for (let i = 2; graph.nodes.some(n => n.op === spec.op && n.name === node.name); i++) node.name = 'main' + i;
			}
		}
		graph.nodes.push(node);
		if (!this.link) return { graph, id };
		const fromOutput = this.isOutput(this.link);
		const pins = fromOutput ? [...(spec.execIn ? ['in'] : []), ...spec.inputs.map(p => p.name)] :
			[...spec.exec, ...spec.outputs.map(p => p.name)];
		for (const pin of pins) {
			const end = id + '.' + pin;
			const source = this.endpoint(this.link);
			const next = connectLogic(graph, fromOutput ? source : end, fromOutput ? end : source, this.operations);
			if ('schema' in next) return { graph: next, id, pin };
		}
		return { message: 'No compatible pin on ' + spec.title + '.' };
	}
	selectEntry(entry: CatalogEntry, at = this.picker?.at) {
		const fromInput = this.link && !this.isOutput(this.link);
		const next = this.candidate(entry);
		if (!('graph' in next)) { this.error = next.message; return; }
		this.closePicker(true);
		const { graph, id } = next;
		const origin = at || this.defaultPosition(graph.nodes.length - 1);
		const x = origin.x - (at && fromInput ? NODE_WIDTH : 0);
		let y = origin.y;
		// Toolbar picks can share the same anchor. Leave room for the previous node and its pins.
		for (const node of this.nodes.slice().sort((a, b) => this.position(a.id).y - this.position(b.id).y)) {
			const pos = this.position(node.id);
			if (Math.abs(x - pos.x) < NODE_WIDTH + 12 && y >= pos.y - HEADER && y < pos.y + this.height(node) + 12)
				y = pos.y + this.height(node) + 12;
		}
		this.moved[id] = { x, y };
		this.selected = id;
		this.push(graph);
		if (this.literalInputs(this.selectedNode!).length) this.inspectorOpen = true;
	}
	private newId(graph: LogicGraph, base: string) {
		for (let i = 1; ; i++) {
			const id = (base.charAt(0).toLowerCase() + base.slice(1)).slice(0, 24) + (i === 1 ? '' : i);
			if (!(id in Object.prototype) && !graph.nodes.some(n => n.id === id)) return id;
		}
	}
	private defaultPosition(index: number): Point {
		return { x: 24 + (index % 4) * 240, y: 40 + Math.floor(index / 4) * 170 };
	}
	position(id: string): Point {
		const index = this.graph.nodes.findIndex(n => n.id === id);
		return this.moved[id] || this.defaultPosition(Math.max(0, index));
	}
	height(node: ViewNode) { return HEADER + 4 + node.rows * ROW + node.fields * FIELD + 8; }
	nodeTitle(node: Pick<LogicNode, 'op' | 'name'>) {
		const spec = this.nodeSpec(node);
		return (spec?.title || node.op) + (node.name ? ' · ' + node.name : '');
	}
	isReference(type: ValueType) { return /object|player/.test(type); }
	pinType(port: string): string {
		for (const node of this.nodes) {
			const pin = [...node.inputs, ...node.outputs].find(p => p.port === port);
			if (pin) return pin.type;
		}
		return 'any';
	}
	wireType(edge: string[]) { return this.pinType(edge[1]); }
	wireLabel(edge: string[]) {
		const a = this.pinPosition(edge[0]), b = this.pinPosition(edge[1], true);
		return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - 6, text: edge[1].split('.')[1] };
	}
	// A constant has both an input and output called value. Only the view needs a direction marker.
	private inputPort(id: string, spec: NodeSpec, name: string) {
		return (spec.outputs.some(p => p.name === name) ? '<' : '') + id + '.' + name;
	}
	endpoint(port: string) { return port.replace(/^</, ''); }
	pinPosition(port: string, input = false): Point {
		const [id, name] = this.endpoint(port).split('.');
		const node = this.nodes.find(n => n.id === id)!;
		const at = this.position(node.id);
		if (input) port = this.inputPort(id, node.spec, name);
		const out = node.outputs.findIndex(p => p.port === port);
		const row = out >= 0 ? out : node.inputs.findIndex(p => p.port === port);
		return { x: at.x + (out >= 0 ? NODE_WIDTH : 0), y: at.y + HEADER + 4 + row * ROW + ROW / 2 };
	}
	private curve(a: Point, b: Point) {
		const bend = Math.max(40, Math.abs(b.x - a.x) / 2);
		return 'M ' + a.x + ' ' + a.y + ' C ' + (a.x + bend) + ' ' + a.y + ', ' + (b.x - bend) + ' ' + b.y + ', ' + b.x + ' ' + b.y;
	}
	wirePath(edge: string[]) { return this.curve(this.pinPosition(edge[0]), this.pinPosition(edge[1], true)); }
	linkPath() {
		if (!this.link || !this.cursor) return '';
		const pin = this.pinPosition(this.link);
		return this.isOutput(this.link) ?
			this.curve(pin, this.cursor) : this.curve(this.cursor, pin);
	}
	private isOutput(port: string) {
		return this.nodes.some(n => n.outputs.some(pin => pin.port === port));
	}
	pinConnected(port: string) {
		const side = this.isOutput(port) ? 0 : 1;
		return this.wires.some(e => e[side] === this.endpoint(port));
	}
	private connection(from: string, to: string) {
		if (this.isOutput(from) === this.isOutput(to)) return { message: 'Choose one input and one output.' };
		const [output, input] = this.isOutput(from) ? [from, to] : [to, from];
		return connectLogic(this.graph, output, this.endpoint(input), this.operations);
	}
	private targets = new Map<string, boolean>();
	linkable(port: string) {
		if (!this.link || this.link === port) return false;
		if (!this.targets.has(port)) this.targets.set(port, 'schema' in this.connection(this.link, port));
		return this.targets.get(port);
	}
	cancelLink() {
		this.link = undefined;
		this.cursor = undefined;
		this.matches = undefined;
		this.targets.clear();
	}
	disconnect(edge: string[]) {
		const graph = this.clone();
		for (const kind of ['execution', 'values'] as const) {
			graph[kind] = graph[kind].filter(([a, b]) => a !== edge[0] || b !== edge[1]) as any;
		}
		this.push(graph);
	}
	wireKey(event: KeyboardEvent, edge: string[]) {
		if (['Enter', ' ', 'Delete', 'Backspace'].includes(event.key)) {
			event.preventDefault();
			this.disconnect(edge);
		}
	}
	connect(from: string, to: string) {
		const next = this.connection(from, to);
		this.cancelLink();
		if ('schema' in next) this.push(next);
		else this.error = next.message;
	}
	breakPin(port: string) {
		const graph = this.clone();
		const side = this.isOutput(port) ? 0 : 1;
		const keep = (edge: string[]) => edge[side] !== this.endpoint(port);
		graph.execution = graph.execution.filter(keep);
		graph.values = graph.values.filter(keep);
		if (graph.values.length + graph.execution.length !== this.wires.length) this.push(graph);
		else this.cancelLink();
	}
	pinActivate(port: string) {
		this.error = '';
		if (!this.link) this.link = port;
		else if (this.link === port) this.cancelLink();
		else this.connect(this.link, port);
	}
	private gesture(start: PointerEvent, move: (e: PointerEvent) => void, end?: (e: PointerEvent) => void, cancel?: () => void) {
		this.endGesture?.();
		const onMove = (e: PointerEvent) => { if (e.pointerId === start.pointerId) { move(e); this.cd.markForCheck(); } };
		const stop = () => {
			window.removeEventListener('pointermove', onMove);
			window.removeEventListener('pointerup', onUp);
			window.removeEventListener('pointercancel', onCancel);
			window.removeEventListener('blur', abort);
			this.endGesture = undefined;
		};
		const onUp = (e: PointerEvent) => { if (e.pointerId === start.pointerId) { stop(); end?.(e); this.cd.markForCheck(); } };
		const onCancel = (e: PointerEvent) => { if (e.pointerId === start.pointerId) abort(); };
		const abort = () => { stop(); this.cancelLink(); cancel?.(); this.cd.markForCheck(); };
		window.addEventListener('pointermove', onMove);
		window.addEventListener('pointerup', onUp);
		window.addEventListener('pointercancel', onCancel);
		window.addEventListener('blur', abort);
		this.endGesture = abort;
	}
	private moveSelection(dx: number, dy: number, before: Record<string, Point>) {
		this.moved = { ...before };
		for (const id of this.selection) {
			const at = this.position(id);
			this.moved[id] = { x: at.x + dx, y: at.y + dy };
		}
	}
	headerDown(event: PointerEvent, id: string) {
		event.stopPropagation();
		if (event.button !== 0 || this.endGesture) return;
		const before = this.moved;
		const selected = this.selection;
		(event.currentTarget as HTMLElement).focus({ preventScroll: true });
		this.dragged = false;
		this.gesture(event, e => {
			const dx = e.clientX - event.clientX, dy = e.clientY - event.clientY;
			if (!this.dragged && Math.hypot(dx, dy) < 5) return;
			if (!this.selection.has(id)) this.selected = id;
			this.dragged = this.adjusted = true;
			this.moveSelection(dx / this.zoom, dy / this.zoom, before);
		}, () => {
			if (this.dragged) this.push(this.graph);
		}, () => {
			this.moved = before;
			this.selection = selected;
			this.dragged = false;
		});
	}
	headerClick(event: MouseEvent, id: string) {
		if (!this.dragged || !event.detail) {
			if (event.ctrlKey || event.metaKey || event.shiftKey || this.multi) {
				if (!this.selection.delete(id)) this.selection.add(id);
			} else this.selected = id;
		}
		this.dragged = false;
	}
	nodeKey(event: KeyboardEvent, id: string) {
		const move = this.arrow(event);
		if (!move) return;
		this.frames[this.index].selected = [...this.selection];
		if (!this.selection.has(id)) this.selected = id;
		this.adjusted = true;
		this.moveSelection(move.x, move.y, this.moved);
		this.push(this.graph);
	}
	private arrow(event: KeyboardEvent): Point | undefined {
		const step = event.shiftKey ? 32 : 8;
		const x = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0;
		const y = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0;
		if (!x && !y) return undefined;
		event.preventDefault();
		return { x, y };
	}
	pinDown(event: PointerEvent, port: string) {
		event.stopPropagation();
		if (event.button !== 0) return;
		event.preventDefault();
		(event.currentTarget as HTMLElement).focus({ preventScroll: true });
		this.error = '';
		if (this.endGesture) return;
		const first = this.link;
		if (event.altKey || first && first !== port) {
			this.gesture(event, () => {}, up => {
				const hit = document.elementFromPoint(up.clientX, up.clientY);
				if (!this.viewport()?.contains(hit) || hit?.closest('[data-port]')?.getAttribute('data-port') !== port) this.cancelLink();
				else if (event.altKey) this.breakPin(port);
				else this.connect(first!, port);
			});
			return;
		}
		this.link = port;
		let dragging = false;
		this.gesture(event, e => {
			dragging ||= Math.hypot(e.clientX - event.clientX, e.clientY - event.clientY) >= 5;
			if (dragging) this.cursor = this.toWorld(e);
		}, e => {
			this.cursor = undefined;
			if (!dragging) {
				if (first === port) this.cancelLink();
				return;
			}
			const hit = document.elementFromPoint(e.clientX, e.clientY);
			const target = hit?.closest('[data-port]')?.getAttribute('data-port');
			if (target && target !== port) this.connect(port, target);
			else if (hit && this.viewport()?.contains(hit) && !hit.closest('.node, .wire-hit, .node-picker')) this.openPicker(e);
			else this.cancelLink();
		});
	}
	pinClick(event: MouseEvent, port: string) { if (!event.detail) this.pinActivate(port); }
	panDown(event: PointerEvent) {
		if (event.button !== 0 && event.button !== 1 && event.button !== 2) return;
		if ((event.target as Element).closest('.node, .wire-hit, .node-picker')) return;
		event.preventDefault();
		this.viewport()?.focus({ preventScroll: true });
		this.cancelLink();
		if (!event.button && this.shortcut && !event.ctrlKey && !event.metaKey && !event.altKey) {
			const entry = this.catalog.find(item => item.key === this.shortcut);
			if (entry) this.selectEntry(entry, this.toWorld(event));
			return;
		}
		const panX = this.panX, panY = this.panY;
		let moved = false;
		this.gesture(event, e => {
			if (!moved && Math.hypot(e.clientX - event.clientX, e.clientY - event.clientY) < 5) return;
			moved = this.adjusted = true;
			this.panX = panX + e.clientX - event.clientX;
			this.panY = panY + e.clientY - event.clientY;
		}, e => {
			if (event.button === 2 && !moved) this.openPicker(e);
			else if (!event.button && !moved && !this.multi) this.selected = undefined;
		}, () => { this.panX = panX; this.panY = panY; });
	}
	panKey(event: KeyboardEvent) {
		if (event.target !== event.currentTarget) return;
		const move = this.arrow(event);
		if (!move) return;
		this.adjusted = true;
		this.panX -= move.x * 4;
		this.panY -= move.y * 4;
	}
	scrolled(viewport: HTMLElement) {
		this.panX -= viewport.scrollLeft;
		this.panY -= viewport.scrollTop;
		viewport.scrollLeft = viewport.scrollTop = 0;
	}
	private toWorld(e: Pick<MouseEvent, 'clientX' | 'clientY'>): Point {
		const rect = this.viewport()!.getBoundingClientRect();
		return { x: (e.clientX - rect.left - this.panX) / this.zoom, y: (e.clientY - rect.top - this.panY) / this.zoom };
	}
	wheel(event: WheelEvent) {
		if ((event.target as Element).closest('.node-picker') || event.ctrlKey || event.metaKey) return;
		event.preventDefault();
		const rect = this.viewport()!.getBoundingClientRect();
		this.setZoom(this.zoom * (event.deltaY < 0 ? 1.15 : 1 / 1.15), event.clientX - rect.left, event.clientY - rect.top);
	}
	setZoom(zoom: number, px?: number, py?: number) {
		const next = Math.min(2.5, Math.max(.4, zoom));
		const viewport = this.viewport();
		const cx = px ?? (viewport?.clientWidth || 0) / 2;
		const cy = py ?? (viewport?.clientHeight || 0) / 2;
		this.panX = cx - (cx - this.panX) / this.zoom * next;
		this.panY = cy - (cy - this.panY) / this.zoom * next;
		this.zoom = next;
		this.adjusted = true;
	}
	zoomBy(factor: number) { this.setZoom(this.zoom * factor); }
	fit(onlySelected = false) {
		const viewport = this.viewport();
		if (!viewport?.clientWidth) return;
		if (!this.nodes.length) { this.zoom = 1; this.panX = 24; this.panY = 100; return; }
		const nodes = onlySelected && this.selection.size ? this.nodes.filter(n => this.selection.has(n.id)) : this.nodes;
		const boxes = nodes.map(node => ({ ...this.position(node.id), height: this.height(node) }));
		const minX = Math.min(...boxes.map(b => b.x)), minY = Math.min(...boxes.map(b => b.y));
		const width = Math.max(...boxes.map(b => b.x)) + NODE_WIDTH - minX;
		const height = Math.max(...boxes.map(b => b.y + b.height)) - minY;
		this.zoom = Math.min(1.4, Math.max(.4, Math.min((viewport.clientWidth - 40) / width, (viewport.clientHeight - 40) / height)));
		this.panX = (viewport.clientWidth - width * this.zoom) / 2 - minX * this.zoom;
		this.panY = (viewport.clientHeight - height * this.zoom) / 2 - minY * this.zoom;
	}
	private viewport(): HTMLElement | null { return (this.host.nativeElement as HTMLElement).querySelector('.viewport'); }
	contextMenu(event: MouseEvent) {
		const target = event.target as Element;
		if (target.closest('input, select, textarea, [contenteditable], .node-picker')) return;
		event.preventDefault();
		// Right pointer-up distinguishes a click from a pan on both Windows and Linux.
		if (event.button !== 2 && !target.closest('.node, .wire-hit')) this.openPicker();
	}
	openPicker(event?: MouseEvent, opener?: HTMLElement) {
		const view = this.viewport()!;
		this.endGesture?.();
		this.closePicker(false);
		if (opener) view.scrollIntoView({ block: 'nearest' });
		const rect = view.getBoundingClientRect();
		const left = Math.max(rect.left, 0), top = Math.max(rect.top, 0);
		const right = Math.min(rect.right, document.documentElement.clientWidth);
		const bottom = Math.min(rect.bottom, document.documentElement.clientHeight);
		const width = Math.min(320, right - left), height = Math.min(320, bottom - top);
		if (width <= 0 || height <= 0) return this.cancelLink();
		const clientX = event?.clientX ?? (left + right) / 2;
		const clientY = event?.clientY ?? (top + bottom) / 2;
		this.pickerQuery = '';
		if (this.link) this.cursor = this.toWorld({ clientX, clientY });
		this.picker = {
			x: Math.max(left, Math.min(clientX, right - width)) - rect.left,
			y: Math.max(top, Math.min(clientY, bottom - height)) - rect.top,
			width, height, at: event || this.adjusted ? this.toWorld({ clientX, clientY }) : undefined, opener: opener || view,
		};
		document.addEventListener('pointerdown', this.outsidePicker, true);
	}
	private outsidePicker = (event: PointerEvent) => {
		if (!(event.target as Element).closest('.node-picker')) {
			this.closePicker(true);
			this.cd.markForCheck();
		}
	};
	private closePicker(focus: boolean) {
		if (!this.picker) return;
		document.removeEventListener('pointerdown', this.outsidePicker, true);
		if (focus) this.picker.opener?.focus({ preventScroll: true });
		this.picker = undefined;
		this.cancelLink();
	}
	@HostListener('window:blur')
	cancelPending() {
		this.shortcut = this.draggingVariable = undefined;
		this.endGesture?.();
		this.closePicker(false);
		this.cancelLink();
	}
	pickerKey(event: KeyboardEvent) {
		if (event.isComposing || event.keyCode === 229 || event.altKey || event.ctrlKey || event.metaKey) return;
		const menu = event.currentTarget as HTMLElement;
		const search = menu.querySelector('input');
		const entries = [...menu.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
		const index = entries.indexOf(event.target as HTMLButtonElement);
		if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
			event.preventDefault();
			const next = event.key === 'ArrowDown' ? index + 1 : index < 0 ? entries.length - 1 : index - 1;
			(entries[next] || search)?.focus();
		} else if (event.key === 'Enter' && event.target === search) {
			event.preventDefault();
			entries[0]?.click();
		}
	}
	save() {
		if (this.issue) return;
		saveAs(new Blob([JSON.stringify(this.binding, null, 2)], { type: 'application/json' }), 'logic.json');
	}
	async load(input: HTMLInputElement) {
		const file = input.files?.[0];
		if (!file) return;
		input.value = '';
		const before = this.graph;
		const read = ++this.read;
		try {
			if (file.size > 16 * 1024) throw new Error('Logic · File is too large.');
			const data = JSON.parse(await file.text());
			const binding: ObjectLogic = data?.graph ? data : { graph: data };
			if (read !== this.read || this.graph !== before) return;
			const issue = objectLogicError(binding, this.operations);
			if (issue) throw new Error([issue.node, issue.port].filter(Boolean).join('.') + ' · ' + issue.message);
			this.push(binding.graph, binding);
		} catch (e) {
			if (read === this.read && this.graph === before) {
				this.error = 'Cannot import this graph. ' + (e instanceof SyntaxError ? 'Invalid JSON.' : e.message) + ' Your draft is unchanged.';
			}
		} finally {
			if (!this.disposed) this.cd.markForCheck();
		}
	}
	@HostListener('keydown', ['$event'])
	key(event: KeyboardEvent) {
		event.stopPropagation();
		if (event.isComposing || event.keyCode === 229) return;
		if (event.key === 'Escape') {
			event.preventDefault();
			if (event.repeat) return;
			if (this.picker) this.closePicker(true);
			else if (this.endGesture) this.endGesture();
			else if (this.link) this.cancelLink();
			else this.back.emit();
			return;
		}
		const target = event.target as Element;
		if (event.altKey || this.picker || target.closest('input, select, textarea, [contenteditable]')) return;
		const key = event.key.toLowerCase();
		const graph = !!target.closest('.viewport');
		const command = event.ctrlKey || event.metaKey;
		if (command && (key === 'z' || key === 'y')) {
			event.preventDefault();
			this.go(this.index + (event.shiftKey || key === 'y' ? 1 : -1));
		} else if (command && graph && !event.shiftKey && !window.getSelection()?.toString()) {
			if (key === 'c' && this.selection.size) this.copy();
			else if (key === 'v' && this.clipboard) this.paste();
			else return;
			event.preventDefault();
		} else if (!command && graph && key === 'home') {
			event.preventDefault();
			this.fit(true);
		} else if (!command && graph && !event.shiftKey && !event.repeat) {
			this.shortcut = new Map([['b', 'flow.branch'], ['d', 'flow.delay'], ['s', 'flow.sequence'], ['f', 'flow.forEach']]).get(key);
		}
		if (!command && graph && ['Delete', 'Backspace'].includes(event.key) && this.selection.size && !event.defaultPrevented) {
			event.preventDefault();
			this.removeSelection();
		}
	}
	@HostListener('keyup', ['$event'])
	keyUp(event: KeyboardEvent) { this.shortcut = undefined; event.stopPropagation(); }
}
