import { AfterViewInit, ChangeDetectorRef, ChangeDetectionStrategy, Component, ElementRef, EventEmitter, HostListener, Input, OnDestroy, OnInit, Output, ViewChild } from '@angular/core';
import { saveAs } from 'file-saver';
import {
	emptyGraph, getSpec, GraphIssue, LogicGraph, LogicNode, logicError, nodeSpecs, NodeSpec, objectLogicError, Port, valueTypes,
} from '../../../common/logicGraph';
import { isValue, Value, ValueType, Variable } from '../../../common/logic';
import type { ObjectLogic } from '../../../common/mapEditor';

interface Point { x: number; y: number }
interface Pin extends Omit<Port, 'type'> { port: string; type: string; label: string }
interface ViewNode { id: string; op: string; version: number; name?: string; values?: Record<string, Value>; spec: NodeSpec; inputs: Pin[]; outputs: Pin[]; rows: number; fields: number }
interface FieldRow { name: string; label: string; kind: 'number' | 'boolean' | 'text'; value: any }
interface CatalogEntry { key: string; spec: NodeSpec; detail: string }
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
	@Input() item!: { id: string; logic?: ObjectLogic };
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
	picker?: { x: number; y: number; width: number; height: number; at: Point; opener: HTMLElement | null };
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
	selected?: string;
	private adjusted = false;
	private endGesture?: () => void;
	private resize?: ResizeObserver;
	private dragged = false;
	get binding(): ObjectLogic { return this.history[this.index] || { graph: emptyGraph() }; }
	get graph() { return this.binding.graph; }
	get wires() { return [...this.graph.execution, ...this.graph.values]; }
	get issue(): GraphIssue | undefined { return objectLogicError(this.binding); }
	get selectedNode() { return this.graph.nodes.find(n => n.id === this.selected); }
	nodeSpec(node: LogicNode) { return getSpec(node.op); }
	get catalog(): CatalogEntry[] {
		return nodeSpecs.map(spec => ({
			key: spec.op, spec,
			detail: spec.inputs.map(p => p.name + ': ' + p.type).join(', ') || 'No inputs',
		}));
	}
	filterCatalog(query: string) {
		const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
		return this.catalog.filter(entry => {
			const text = `${entry.spec.category} ${entry.spec.title} ${entry.spec.op}`.toLowerCase();
			return words.every(word => text.includes(word));
		});
	}
	trackEntry(_i: number, entry: CatalogEntry) { return entry.key; }
	trackNode(_i: number, node: ViewNode) { return node.id; }
	trackPin(_i: number, pin: Pin) { return pin.port; }
	trackWire(_i: number, edge: string[]) { return edge.join(); }
	trackRow(_i: number, row: FieldRow) { return row.name; }
	trackVariable(_i: number, v: Variable) { return v.name; }
	ngOnInit() {
		const binding: ObjectLogic = this.item.logic ? JSON.parse(JSON.stringify(this.item.logic)) : { graph: emptyGraph() };
		this.push(binding.graph, binding);
	}
	ngAfterViewInit() {
		const viewport = this.viewport();
		viewport?.focus({ preventScroll: true });
		if (!viewport || typeof ResizeObserver === 'undefined') return;
		this.resize = new ResizeObserver(() => {
			if (this.adjusted) return;
			this.fit();
			this.cd.markForCheck();
		});
		this.resize.observe(viewport);
	}
	ngOnDestroy() {
		this.closePicker(false);
		this.endGesture?.();
		this.resize?.disconnect();
		this.disposed = true;
		this.read++;
	}
	private clone(): LogicGraph { return JSON.parse(JSON.stringify(this.graph)); }
	private push(graph: LogicGraph, binding: ObjectLogic = { ...this.binding, graph }) {
		this.history.length = this.index + 1;
		this.history.push(binding);
		if (this.history.length > 32) this.history.splice(1, 1);
		this.go(this.history.length - 1);
	}
	go(index: number) {
		if (!this.history[index]) return;
		this.read++;
		this.index = index;
		this.error = '';
		this.cancelLink();
		if (this.selected && !this.graph.nodes.some(n => n.id === this.selected)) this.selected = undefined;
		this.buildNodes();
	}
	private buildNodes() {
		const before = this.nodes.length;
		this.nodes = this.graph.nodes.map(node => {
			const spec = getSpec(node.op) || { op: node.op, category: 'Event' as const, title: 'Unknown', inputs: [], outputs: [], exec: [], execIn: false };
			const inputs: Pin[] = [
				...(spec.execIn ? [{ name: 'in', type: 'exec' as const, port: node.id + '.in', label: 'Run' }] : []),
				...spec.inputs.map(p => ({ ...p, port: node.id + '.' + p.name, label: p.name })),
			];
			const outputs: Pin[] = [
				...spec.outputs.map(p => ({ ...p, port: node.id + '.' + p.name, label: p.name })),
				...spec.exec.map(name => ({ name, type: 'exec' as const, port: node.id + '.' + name, label: name })),
			];
			return { ...node, spec, inputs, outputs, rows: Math.max(inputs.length, outputs.length), fields: this.fields(node as ViewNode).length };
		});
		if (before && before !== this.nodes.length && !this.adjusted) this.fit();
	}
	fields(node: ViewNode): FieldRow[] {
		const spec = getSpec(node.op);
		if (!spec || spec.category === 'Event') return [];
		const rows: FieldRow[] = [];
		for (const port of spec.inputs) {
			if (this.wires.some(([, to]) => to === node.id + '.' + port.name)) continue;
			const value = node.values?.[port.name] ?? null;
			const type = this.portType(node, port);
			if (port.name === 'player' && node.op.startsWith('var.')) continue;
			if (type === 'boolean') rows.push({ name: port.name, label: port.name, kind: 'boolean', value: !!value });
			else if (type === 'int' || type === 'number') rows.push({ name: port.name, label: port.name, kind: 'number', value });
			else if (type === 'string') rows.push({ name: port.name, label: port.name, kind: 'text', value: value ?? '' });
			else if (port.type === 'any') rows.push({ name: port.name, label: port.name, kind: 'text', value: this.valueText(value) });
		}
		return rows;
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
	addVariable(raw: string) {
		const name = raw.trim();
		if (!/^[a-zA-Z][a-zA-Z0-9_]{0,31}$/.test(name) || name in Object.prototype) {
			this.error = 'Variable names start with a letter and use letters, digits or _.';
			return;
		}
		if (this.graph.variables.some(v => v.name === name) || this.graph.variables.length >= 24) {
			this.error = 'That variable exists or the list is full.';
			return;
		}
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
		if (!isValue(variable.type, variable.initial)) variable.initial = null;
		this.push(graph);
	}
	removeVariable(name: string) {
		const graph = this.clone();
		graph.variables = graph.variables.filter(v => v.name !== name);
		for (const node of graph.nodes) if (node.name === name && node.op.startsWith('var.')) delete node.name;
		this.push(graph);
	}
	removeNode(id: string) {
		const graph = this.clone();
		graph.nodes = graph.nodes.filter(n => n.id !== id);
		const keep = (port: string) => !port.startsWith(id + '.');
		graph.execution = graph.execution.filter(([from, to]) => keep(from) && keep(to));
		graph.values = graph.values.filter(([from, to]) => keep(from) && keep(to));
		if (this.selected === id) this.selected = undefined;
		this.push(graph);
	}
	selectEntry(entry: CatalogEntry) {
		const at = this.picker?.at;
		this.closePicker(true);
		const graph = this.clone();
		const id = this.newId(graph, entry.spec.op.split('.').pop()!.replace(/[^a-zA-Z0-9]/g, ''));
		const node: LogicNode = { id, op: entry.spec.op, version: 1 };
		if (entry.spec.name === 'variable' && graph.variables[0]) node.name = graph.variables[0].name;
		if (entry.spec.name === 'element') node.name = 'button';
		if (entry.spec.name === 'name') node.name = 'main';
		if (entry.spec.op === 'flow.for') node.values = { count: 4 };
		if (entry.spec.op === 'flow.delay') node.values = { seconds: 1 };
		if (entry.spec.op === 'timer.start') node.values = { seconds: 1 };
		if (entry.spec.op === 'var.take') node.values = { amount: 1 };
		if (entry.spec.op === 'object.find') node.values = { key: '' };
		if (entry.spec.op === 'ui.show') node.values = { title: 'Panel', text: '', progress: 0, button: '' };
		graph.nodes.push(node);
		this.moved[id] = at || this.defaultPosition(graph.nodes.length - 1);
		this.selected = id;
		this.push(graph);
	}
	private newId(graph: LogicGraph, base: string) {
		for (let i = 1; ; i++) {
			const id = (base.charAt(0).toLowerCase() + base.slice(1)).slice(0, 24) + (i === 1 ? '' : i);
			if (/^[a-zA-Z]/.test(id) && !graph.nodes.some(n => n.id === id)) return id;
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
		const spec = getSpec(node.op);
		return (spec?.title || node.op) + (node.name ? ' · ' + node.name : '');
	}
	valueText(value: Value | undefined): string {
		if (value === null || value === undefined) return '';
		return typeof value === 'string' ? value : JSON.stringify(value);
	}
	parseValue(type: ValueType, raw: string): Value {
		const text = raw.trim();
		if (text === '' || text === 'null') return null;
		if (type === 'boolean') return text === 'true' ? true : text === 'false' ? false : text as any;
		if (type === 'int' || type === 'number') return Number.isFinite(+text) ? +text : text as any;
		if (type === 'string') return raw;
		try { return JSON.parse(text) as Value; } catch { return raw; }
	}
	isReference(type: ValueType) { return /object|player/.test(type); }
	portType(node: LogicNode, port: Port) {
		return port.type !== 'any' ? port.type : node.op.startsWith('var.') ? this.graph.variables.find(v => v.name === node.name)?.type || 'any' : port.type;
	}
	pinType(port: string): string {
		for (const node of this.nodes) {
			const pin = [...node.inputs, ...node.outputs].find(p => p.port === port);
			if (pin) return pin.type;
		}
		return 'any';
	}
	wireType(edge: string[]) { return this.pinType(edge[1]); }
	wireLabel(edge: string[]) {
		const a = this.pinPosition(edge[0]), b = this.pinPosition(edge[1]);
		return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - 6, text: edge[1].split('.')[1] };
	}
	pinPosition(port: string): Point {
		const [id] = port.split('.');
		const node = this.nodes.find(n => n.id === id)!;
		const at = this.position(node.id);
		const out = node.outputs.findIndex(p => p.port === port);
		const row = out >= 0 ? out : node.inputs.findIndex(p => p.port === port);
		return { x: at.x + (out >= 0 ? NODE_WIDTH : 0), y: at.y + HEADER + 4 + row * ROW + ROW / 2 };
	}
	private curve(a: Point, b: Point) {
		const bend = Math.max(40, Math.abs(b.x - a.x) / 2);
		return 'M ' + a.x + ' ' + a.y + ' C ' + (a.x + bend) + ' ' + a.y + ', ' + (b.x - bend) + ' ' + b.y + ', ' + b.x + ' ' + b.y;
	}
	wirePath(edge: string[]) { return this.curve(this.pinPosition(edge[0]), this.pinPosition(edge[1])); }
	linkPath() {
		if (!this.link || !this.cursor) return '';
		const pin = this.pinPosition(this.link);
		return this.isOutput(this.link) ?
			this.curve(pin, this.cursor) : this.curve(this.cursor, pin);
	}
	pinConnected(port: string) { return this.wires.some(e => e.includes(port)); }
	private isOutput(port: string) {
		const [id, name] = port.split('.');
		const node = this.graph.nodes.find(n => n.id === id);
		const spec = node && getSpec(node.op);
		return !!spec && (spec.exec.includes(name) || spec.outputs.some(p => p.name === name));
	}
	private isInput(port: string) {
		const [id, name] = port.split('.');
		const node = this.graph.nodes.find(n => n.id === id);
		const spec = node && getSpec(node.op);
		return !!spec && ((spec.execIn && name === 'in') || spec.inputs.some(p => p.name === name));
	}
	linkable(port: string) {
		if (!this.link || this.link === port) return false;
		return ((this.isOutput(this.link) && this.isInput(port)) || (this.isInput(this.link) && this.isOutput(port))) &&
			(this.pinType(this.link) === 'exec') === (this.pinType(port) === 'exec');
	}
	cancelLink() { this.link = undefined; this.cursor = undefined; }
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
		const [output, input] = this.isOutput(from) && this.isInput(to) ? [from, to] : this.isOutput(to) && this.isInput(from) ? [to, from] : [from, to];
		const graph = this.clone();
		const outExec = this.graph.nodes.flatMap(n => getSpec(n.op)!.exec.map(name => n.id + '.' + name)).includes(output);
		const outData = this.graph.nodes.flatMap(n => getSpec(n.op)!.outputs.map(p => n.id + '.' + p.name)).includes(output);
		const inData = this.graph.nodes.flatMap(n => getSpec(n.op)!.inputs.map(p => n.id + '.' + p.name)).includes(input);
		const inExec = input.endsWith('.in');
		this.cancelLink();
		if (outExec && inExec) {
			graph.execution = [...graph.execution.filter(([a]) => a !== output), [output, input]];
		} else if (outData && inData) {
			graph.values = [...graph.values.filter(([, b]) => b !== input), [output, input]];
		} else {
			this.error = 'Connect an execution output to an execution input, or a value output to a value input.';
			return;
		}
		// Type errors stay editable and show in the inspector; only wires the validator refuses outright are kept out.
		const issue = logicError(graph);
		if (issue && /Incompatible|cycle|already has a handler/.test(issue.message)) { this.error = (issue.node || '') + ' · ' + issue.message; return; }
		this.push(graph);
	}
	pinActivate(port: string) {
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
	headerDown(event: PointerEvent, id: string) {
		event.stopPropagation();
		if (event.button !== 0) return;
		const at = this.position(id);
		const previous = this.moved[id];
		(event.currentTarget as HTMLElement).focus({ preventScroll: true });
		this.dragged = false;
		this.gesture(event, e => {
			const dx = e.clientX - event.clientX, dy = e.clientY - event.clientY;
			if (!this.dragged && Math.hypot(dx, dy) < 5) return;
			this.dragged = this.adjusted = true;
			this.moved[id] = { x: at.x + dx / this.zoom, y: at.y + dy / this.zoom };
		}, undefined, () => {
			if (previous) this.moved[id] = previous;
			else delete this.moved[id];
		});
	}
	headerClick(event: MouseEvent, id: string) {
		if (!this.dragged || !event.detail) this.selected = id;
		this.dragged = false;
	}
	nodeKey(event: KeyboardEvent, id: string) {
		const move = this.arrow(event);
		if (!move) return;
		const at = this.position(id);
		this.adjusted = true;
		this.moved[id] = { x: at.x + move.x, y: at.y + move.y };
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
		const first = this.link;
		if (first && first !== port) return this.connect(first, port);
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
			const target = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-port]')?.getAttribute('data-port');
			if (target && target !== port) this.connect(port, target);
			else this.cancelLink();
		});
	}
	pinClick(event: MouseEvent, port: string) { if (!event.detail) this.pinActivate(port); }
	panDown(event: PointerEvent) {
		if (event.button !== 0 && event.button !== 1) return;
		if ((event.target as Element).closest('.node, .wire-hit, .node-picker')) return;
		event.preventDefault();
		this.viewport()?.focus({ preventScroll: true });
		this.cancelLink();
		const panX = this.panX, panY = this.panY;
		this.gesture(event, e => {
			this.adjusted = true;
			this.panX = panX + e.clientX - event.clientX;
			this.panY = panY + e.clientY - event.clientY;
		}, undefined, () => { this.panX = panX; this.panY = panY; });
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
	fit() {
		const viewport = this.viewport();
		if (!viewport?.clientWidth) return;
		if (!this.nodes.length) { this.zoom = 1; this.panX = 24; this.panY = 100; return; }
		const boxes = this.nodes.map(node => ({ ...this.position(node.id), height: this.height(node) }));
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
		if (!target.closest('.node, .wire-hit')) this.openPicker(event);
	}
	openPicker(event?: MouseEvent, opener?: HTMLElement) {
		const view = this.viewport()!;
		this.endGesture?.();
		this.cancelLink();
		this.closePicker(false);
		if (opener) view.scrollIntoView({ block: 'nearest' });
		const rect = view.getBoundingClientRect();
		const left = Math.max(rect.left, 0), top = Math.max(rect.top, 0);
		const right = Math.min(rect.right, document.documentElement.clientWidth);
		const bottom = Math.min(rect.bottom, document.documentElement.clientHeight);
		const width = Math.min(320, right - left), height = Math.min(320, bottom - top);
		if (width <= 0 || height <= 0) return;
		const clientX = event?.clientX ?? (left + right) / 2;
		const clientY = event?.clientY ?? (top + bottom) / 2;
		this.pickerQuery = '';
		this.picker = {
			x: Math.max(left, Math.min(clientX, right - width)) - rect.left,
			y: Math.max(top, Math.min(clientY, bottom - height)) - rect.top,
			width, height, at: this.toWorld({ clientX, clientY }), opener: opener || view,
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
			const issue = objectLogicError(binding);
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
		} else if ((event.ctrlKey || event.metaKey) && !event.altKey && !(event.target as Element).closest('input, select, textarea, [contenteditable]') &&
			['z', 'y'].includes(event.key.toLowerCase())) {
			event.preventDefault();
			this.go(this.index + (event.shiftKey || event.key.toLowerCase() === 'y' ? 1 : -1));
		} else if (['Delete', 'Backspace'].includes(event.key) && this.selected && !(event.target as Element).closest('input, select, textarea, [contenteditable]')) {
			event.preventDefault();
			this.removeNode(this.selected);
		}
	}
	@HostListener('keyup', ['$event'])
	keyUp(event: KeyboardEvent) { event.stopPropagation(); }
}

