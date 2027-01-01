import { AfterViewInit, ChangeDetectorRef, ChangeDetectionStrategy, Component, ElementRef, EventEmitter, HostListener, Input, OnDestroy, OnInit, Output, ViewChild } from '@angular/core';
import { saveAs } from 'file-saver';
import { Blueprint, graphError, initialValue, useGraph, usePorts, UseStep, useSteps, validArgument, validGraph } from '../../../common/blueprint';
import { faFlag, faCog, faHashtag } from '../../../client/icons';
import { operationExamples } from '../../../modes/client';
import type { Offer } from '../../../common/trader';
import type { GraphBinding, MapObject, MapOperation, UseValue } from '../../../common/mapEditor';

/** Node positions and viewport state are editor-only. They never enter the published binding. */
interface Point { x: number; y: number }
interface Pin { port: string; label: string; type: string }
interface GraphNode { id: UseStep; inputs: Pin[]; outputs: Pin[]; rows: number }
interface CatalogEntry {
	key: string;
	name: string;
	category: 'Event' | 'Flow' | 'Value' | 'Action' | 'Recipe';
	detail: string;
	node?: UseStep;
	operation?: MapOperation;
}
// Node geometry mirrors blueprint-editor.scss, so wires need no DOM measurement.
const NODE_WIDTH = 210, HEADER = 28, ROW = 26;

@Component({
	standalone: false,
	changeDetection: ChangeDetectionStrategy.Eager,
	selector: 'blueprint-editor',
	templateUrl: 'blueprint-editor.pug',
	styleUrls: ['blueprint-editor.scss'],
})
export class BlueprintEditor implements OnInit, AfterViewInit, OnDestroy {
	@Input() resume?: GraphBinding;
	@Input() item!: MapObject;
	@Input() operations!: MapOperation[];
	@Output() bind = new EventEmitter<GraphBinding>();
	@Output() back = new EventEmitter<void>();
	@ViewChild('pickerSearch') set pickerSearch(input: ElementRef<HTMLInputElement> | undefined) {
		this.pickerInput = input?.nativeElement;
		this.pickerInput?.focus({ preventScroll: true });
	}
	private pickerInput?: HTMLInputElement;
	private read = 0;
	private disposed = false;
	constructor(private cd: ChangeDetectorRef, private host: ElementRef) {}
	search = '';
	pickerQuery = '';
	picker?: { x: number; y: number; width: number; height: number; at?: Point; opener: HTMLElement | null };
	replacement?: CatalogEntry;
	error = '';
	history: GraphBinding[] = [];
	index = -1;
	step = -1;
	breakpoint: UseStep = 'action';
	examples: { label: string; outcome: string }[] = [];
	example = 0;
	zoom = 1;
	panX = 24;
	panY = 100;
	panelOpen = true;
	inspectorOpen = true;
	nodes: GraphNode[] = [];
	/** Only nodes the author moved. The others follow the default layout. */
	moved: Record<string, Point> = {};
	/** The pin waiting for its partner, and the pointer while a wire is dragged from it. */
	link: string | undefined;
	cursor: Point | undefined;
	private adjusted = false;
	private endGesture?: () => void;
	private resize?: ResizeObserver;
	get binding() { return this.history[this.index]; }
	get op() { return this.operations.find(op => op.id === this.binding.graph.nodes.find(n => n.id === 'action')?.op); }
	get value() { return this.op && this.binding.args[this.op.field]; }
	get offer() { return this.op?.type === 'offer' ? this.value as Offer : undefined; }
	get display() { return this.offer ? this.offer.dialogue + ' × ' + this.offer.stock : this.value; }
	get direct() {
		const binding = this.item.binding;
		if (!binding?.operation) return;
		return this.operations.find(op => op.id === binding.operation && (op.version ?? 1) === (binding.operationVersion ?? 1) &&
			(op.moduleVersion ?? 1) === (binding.moduleVersion ?? 1));
	}
	get catalog(): CatalogEntry[] {
		const entries: CatalogEntry[] = [
			{ key: 'entity.interact', name: 'Use', category: 'Event', detail: 'Supplies the connected actor and this copy.', node: 'use' },
			{ key: 'core.delay', name: 'Wait', category: 'Flow', detail: 'Pause for 1–10 seconds before the action.', node: 'wait' },
		];
		const { op } = this;
		if (op) entries.push({ key: op.type, name: this.nodeTitle('input'), category: 'Value', detail: 'Supplies ' + op.field + '.', node: 'input' });
		for (const operation of this.operations) {
			const { id, name, type, field, version = 1, help, once } = operation;
			const examples = operationExamples(operation, initialValue(operation)).length;
			const detail = `${id} v${version} · ${field}: ${type}${once ? ' · Once per map load' : ''} · ${examples ? 'Local examples' : 'Input preview'}${help ? ' · ' + help : ''}`;
			entries.push(
				{ key: id, name, category: 'Action', detail, node: 'action', operation },
				{ key: 'recipe:' + id, name, category: 'Recipe', detail: 'Connects Use, input and action. ' + detail, operation },
			);
		}
		return entries;
	}
	filterCatalog(query: string) {
		const words = query.toLowerCase().trim().split(/\s+/);
		return this.catalog.filter(entry => {
			if (this.link && !this.newEdge(entry)) return false;
			const text = `${entry.category} ${entry.name} ${entry.key} ${entry.detail}`.toLowerCase();
			return words.every(word => text.includes(word));
		});
	}
	icon(entry: CatalogEntry) { return entry.category === 'Event' ? faFlag : entry.category === 'Value' ? faHashtag : faCog; }
	private newEdge({ node, operation }: CatalogEntry) {
		if (!node || this.hasNode(node)) return;
		const ports = usePorts(operation || this.op, node === 'wait' ? 1 : this.binding.graph.delay);
		return [...ports.execution, ...ports.values].find(([a, b]) =>
			a === this.link && b.startsWith(node + '.') || b === this.link && a.startsWith(node + '.'));
	}
	entryState(entry: CatalogEntry) {
		if (!entry.node) return this.nodes.length ? 'Replace graph' : '';
		if (!this.hasNode(entry.node)) return '';
		return entry.node === 'action' && this.op?.id !== entry.operation?.id ? 'Replace action' : 'Already added';
	}
	trackEntry(_index: number, entry: CatalogEntry) { return entry.key; }
	ports: Pick<Blueprint, 'execution' | 'values'> = { execution: [], values: [] };
	trace: UseStep[] = [];
	get result() {
		if (this.step !== this.trace.length) return;
		return this.examples[this.example]?.outcome || 'Inputs checked. Use the published copy to run the action.';
	}
	get problem() {
		const { binding, op } = this;
		if (!this.hasNode('use')) return 'Add a Use event or start with a recipe.';
		if (!op) return 'Add a registered action.';
		if (!this.hasNode('input')) return 'Add the ' + op.type + ' input for ' + op.field + '.';
		if (!validArgument(op, binding.args)) {
			if (op.type === 'integer') return 'Input · Enter ' + op.field + ' as a whole number (' + op.min + '–' + op.max + ').';
			if (op.type === 'offer') return 'Input · Check stock (1–99) and dialogue (1–64 characters).';
			return 'Input · Enter ' + op.field + ' (1–' + op.maxLength + ' characters).';
		}
		for (const kind of ['execution', 'values'] as const) {
			const missing = this.ports[kind].find(edge => !this.connected(kind, edge));
			if (missing) return 'Connect ' + missing.join(' → ') + '.';
		}
		return graphError(binding, op);
	}
	ngOnInit() {
		const existing = this.item.binding;
		this.push(existing?.graph ? existing : {
			event: 'entity.interact', args: {},
			graph: { schema: 1, id: this.item.id, requires: { module: '', version: 1 }, nodes: [], execution: [], values: [], delay: 0 },
		});
		if (this.resume) this.push(this.resume);
	}
	ngAfterViewInit() {
		const viewport = this.viewport();
		viewport?.focus({ preventScroll: true });
		if (!viewport || typeof ResizeObserver === 'undefined') return;
		// Keeps the graph framed until the author pans, zooms or moves a node.
		this.resize = new ResizeObserver(() => {
			if (this.picker) this.closePicker(false);
			if (this.adjusted) return;
			this.fit();
			this.cd.markForCheck();
		});
		this.resize.observe(viewport);
	}
	ngOnDestroy() {
		this.cancelPending();
		this.resize?.disconnect();
		this.disposed = true;
		this.read++;
	}
	private push(binding: GraphBinding) {
		this.history.length = this.index + 1;
		this.history.push(binding);
		// Keep the opening state reachable even after a long editing session.
		if (this.history.length > 32) this.history.splice(1, 1);
		this.go(this.history.length - 1);
	}
	go(index: number) {
		if (!this.history[index]) return;
		this.read++;
		this.cancelPending();
		this.replacement = undefined;
		this.index = index;
		const { op, value } = this;
		this.ports = usePorts(op, this.binding.graph.delay);
		this.trace = useSteps(this.binding.graph);
		this.examples = op && value !== undefined ? operationExamples(op, value) : [];
		if (!this.examples[this.example]) this.example = 0;
		if (!this.trace.includes(this.breakpoint)) this.breakpoint = 'action';
		this.step = -1;
		this.error = '';
		this.cancelLink();
		this.buildNodes();
	}
	private hasNode(id: UseStep) {
		return this.binding.graph.nodes.some(node => node.id === id);
	}
	private recipe(op: MapOperation, value = initialValue(op)) {
		this.push({ event: 'entity.interact', graph: useGraph(this.item.id, op), args: { [op.field]: value } });
	}
	convert() {
		const { direct } = this;
		if (direct && !this.nodes.length) this.recipe(direct, this.item.binding!.args[direct.field]);
	}
	selectEntry(entry: CatalogEntry, confirm = false) {
		const edge = this.link ? this.newEdge(entry) : undefined;
		if (this.link && !edge) { this.error = 'No compatible pin. Your draft is unchanged.'; return; }
		const state = this.entryState(entry);
		if (state === 'Already added') return;
		if (state && !confirm) {
			this.replacement = entry;
			this.pickerInput?.focus({ preventScroll: true });
			return;
		}
		const at = this.picker?.at;
		this.closePicker(true);
		this.replacement = undefined;
		const { node, operation } = entry;
		if (!node) {
			this.moved = {};
			this.recipe(operation!);
			if (at) {
				for (const n of this.nodes) {
					const position = this.defaultPosition(n.id);
					this.moved[n.id] = { x: at.x + position.x, y: at.y + position.y };
				}
			}
			if (!this.adjusted) this.fit();
			return;
		}
		const { graph, args } = this.binding;
		if (at) this.moved[node] = at;
		else delete this.moved[node];
		if (node === 'wait') return this.delay(1, edge);
		const keep = (port: string) => !operation || !port.startsWith('action.') && !port.startsWith('input.');
		const next: Blueprint = {
			...graph, nodes: graph.nodes.filter(n => n.id !== node && (!operation || n.id !== 'input')),
			execution: graph.execution.filter(([from, to]) => keep(from) && keep(to)),
			values: graph.values.filter(([from, to]) => keep(from) && keep(to)),
		};
		if (edge) (edge[1].endsWith('.exec') ? next.execution : next.values).push(edge);
		next.nodes.push({ id: node, op: entry.key, version: operation?.version ?? 1 });
		if (operation) next.requires = { module: operation.id.split('.')[0], version: operation.moduleVersion ?? 1 };
		this.push({ ...this.binding, graph: next, args: operation ? { [operation.field]: initialValue(operation) } : args });
	}
	cancelReplacement() {
		this.replacement = undefined;
		(this.pickerInput || this.viewport())?.focus({ preventScroll: true });
	}
	inputOffer(field: keyof Offer, value: number | string) {
		this.input({ ...this.offer!, [field]: value });
	}
	input(value: UseValue) {
		const { op } = this;
		if (op) this.push({ ...this.binding, args: { [op.field]: value } });
	}
	delay(value: number, edge?: [string, string]) {
		if (!Number.isInteger(value) || value < 0 || value > 10) return;
		const { graph } = this.binding;
		if (value === graph.delay) return;
		const nodes = graph.nodes.filter(n => n.id !== 'wait');
		if (value) nodes.push({ id: 'wait', op: 'core.delay', version: 1 });
		const fromUse = edge?.[0] === 'use.next' || graph.execution.some(([from]) => from === 'use.next');
		const toAction = edge?.[1] === 'action.exec' || graph.execution.some(([, to]) => to === 'action.exec');
		const execution: Blueprint['execution'] = [];
		if (value) {
			if (fromUse) execution.push(['use.next', 'wait.exec']);
			if (toAction) execution.push(['wait.next', 'action.exec']);
		} else if (fromUse && toAction) execution.push(['use.next', 'action.exec']);
		this.push({ ...this.binding, graph: { ...graph, nodes, delay: value, execution } });
	}
	trackNode(_index: number, node: GraphNode) { return node.id; }
	trackPin(_index: number, pin: Pin) { return pin.port; }
	trackWire(_index: number, edge: string[]) { return edge.join(); }
	setBreakpoint(step: string) {
		if (this.trace.includes(step as UseStep)) this.breakpoint = step as UseStep;
	}
	get edges() { return [...this.ports.execution, ...this.ports.values]; }
	get wires() { return [...this.binding.graph.execution, ...this.binding.graph.values]; }
	connected(kind: 'execution' | 'values', edge: string[]) {
		return this.binding.graph[kind].some(([from, to]) => edge[0] === from && edge[1] === to);
	}
	toggle(kind: 'execution' | 'values', edge: [string, string]) {
		const graph = this.binding.graph;
		const edges = this.connected(kind, edge)
			? graph[kind].filter(([from, to]) => from !== edge[0] || to !== edge[1])
			: [...graph[kind], edge];
		this.push({ ...this.binding, graph: { ...graph, [kind]: edges } });
	}
	advance(run: boolean) {
		if (this.problem || this.step >= this.trace.length) return;
		do { this.step++; } while (run && this.step < this.trace.length && this.trace[this.step] !== this.breakpoint);
	}
	saveOriginal() {
		if (this.item.binding) saveAs(new Blob([JSON.stringify(this.item.binding, null, 2)], { type: 'application/json' }), 'original-use.json');
	}
	save() {
		if (!this.problem) saveAs(new Blob([JSON.stringify(this.binding, null, 2)], { type: 'application/json' }), 'use.json');
	}
	async load(input: HTMLInputElement) {
		const file = input.files?.[0];
		if (!file) return;
		input.value = '';
		const before = this.binding;
		const read = ++this.read;
		try {
			if (file.size > 4096) throw new Error('Use · Maximum file size is 4 KiB.');
			const b: GraphBinding = JSON.parse(await file.text());
			if (read !== this.read || this.binding !== before) return;
			if (!b || b.event !== 'entity.interact' || Object.keys(b).length !== 3 || !validGraph(b.graph))
				throw new Error('Use · Check the schema, nodes and edges.');
			const op = this.operations.find(o => o.id === b.graph.nodes.find(n => n.id === 'action')?.op);
			if (!op) throw new Error('Action · Unavailable operation.');
			const error = graphError(b, op);
			if (error) throw new Error(error);
			if (!validArgument(op, b.args)) throw new Error('Input · Check ' + op.field + '.');
			this.push({ ...b, graph: { ...b.graph, id: this.item.id } });
		} catch (e) {
			if (read === this.read && this.binding === before) {
				const reason = e instanceof SyntaxError ? 'Use · Invalid JSON.' : e.message;
				this.error = 'Cannot import this graph. ' + reason + ' Your draft is unchanged.';
			}
		} finally {
			if (!this.disposed) this.cd.markForCheck();
		}
	}

	// Graph workspace. Coordinates are world units scaled by zoom. Only ports of the closed
	// Use v1 program exist, so every wire is one of the allowed edges.

	private pin(port: string): Pin {
		const name = port.split('.')[1];
		if (name === 'next' || name === 'exec') return { port, label: 'Run', type: 'exec' };
		if (name === 'actor' || name === 'target') return { port, label: name, type: name };
		return { port, label: this.op?.field || name, type: 'value' };
	}
	private buildNodes() {
		const before = this.nodes.length;
		this.nodes = this.binding.graph.nodes.map(node => {
			const id = node.id as UseStep;
			const inputs = this.edges.filter(e => e[1].startsWith(id + '.')).map(e => this.pin(e[1]));
			const outputs = this.edges.filter(e => e[0].startsWith(id + '.')).map(e => this.pin(e[0]));
			const fields = id === 'input' ? this.offer ? 2 : 1 : 0;
			return { id, inputs, outputs, rows: Math.max(inputs.length, outputs.length) + fields };
		});
		if (before && before !== this.nodes.length && !this.adjusted) this.fit();
	}
	position(id: string): Point {
		return this.moved[id] || this.defaultPosition(id);
	}
	private defaultPosition(id: string): Point {
		const wait = !!this.binding.graph.delay;
		if (id === 'wait') return { x: 280, y: -80 };
		if (id === 'input') return { x: 0, y: 160 };
		return { x: id === 'action' ? wait ? 560 : 340 : 0, y: 0 };
	}
	height(node: GraphNode) { return HEADER + node.rows * ROW + 8; }
	pinPosition(port: string): Point {
		const node = this.nodes.find(n => n.id === port.split('.')[0])!;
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
	wireType(edge: string[]) { return this.pin(edge[1]).type; }
	wireLabel(edge: string[]) {
		const a = this.pinPosition(edge[0]), b = this.pinPosition(edge[1]);
		return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - 6, text: this.pin(edge[1]).label };
	}
	linkPath() {
		if (!this.link || !this.cursor) return '';
		const pin = this.pinPosition(this.link);
		const output = this.edges.some(e => e[0] === this.link);
		return output ? this.curve(pin, this.cursor) : this.curve(this.cursor, pin);
	}
	nodeTitle(id: string) {
		if (id === 'use') return 'Use';
		if (id === 'wait') return 'Wait ' + this.binding.graph.delay + ' s';
		if (id === 'input') {
			const type = this.op?.type;
			return type ? type.charAt(0).toUpperCase() + type.slice(1) + ' input' : 'Input';
		}
		return this.op?.name || 'Unavailable action';
	}
	pinConnected(port: string) { return this.wires.some(e => e.includes(port)); }
	private allowed(from: string, to: string) {
		return this.edges.find(e => (e[0] === from && e[1] === to || e[0] === to && e[1] === from) &&
			this.nodes.some(n => n.outputs.some(p => p.port === e[0])) && this.nodes.some(n => n.inputs.some(p => p.port === e[1])));
	}
	linkable(port: string) { return !!this.link && !!this.allowed(this.link, port); }
	cancelLink() {
		this.link = undefined;
		this.cursor = undefined;
	}
	breakPin(port: string) {
		const edge = this.wires.find(e => e.includes(port));
		if (edge) this.disconnect(edge);
		else this.cancelLink();
	}
	/** Toggle the allowed edge between two pins. Anything else leaves the draft alone. */
	connect(from: string, to: string) {
		const edge = this.allowed(from, to);
		this.cancelLink();
		if (edge) this.toggle(this.ports.execution.includes(edge) ? 'execution' : 'values', edge);
		else this.error = 'That connection is not part of Use v1. Your draft is unchanged.';
	}
	/** Choose a pin, then its partner. This is the keyboard and tap path. */
	pinActivate(port: string) {
		if (!this.link) this.link = port;
		else if (this.link === port) this.cancelLink();
		else this.connect(this.link, port);
	}
	disconnect(edge: string[]) {
		this.toggle(this.binding.graph.execution.some(e => e[0] === edge[0] && e[1] === edge[1]) ? 'execution' : 'values',
			edge as [string, string]);
	}
	wireKey(event: KeyboardEvent, edge: string[]) {
		if (['Enter', ' ', 'Delete', 'Backspace'].includes(event.key)) {
			event.preventDefault();
			this.disconnect(edge);
		}
	}
	/** One pointer gesture at a time, released on up, cancel, window blur or destroy. */
	private gesture(start: PointerEvent, move: (e: PointerEvent) => void, end?: (e: PointerEvent) => void, cancel?: () => void) {
		this.endGesture?.();
		const onMove = (e: PointerEvent) => {
			if (e.pointerId !== start.pointerId) return;
			move(e);
			this.cd.markForCheck();
		};
		const stop = () => {
			window.removeEventListener('pointermove', onMove);
			window.removeEventListener('pointerup', onUp);
			window.removeEventListener('pointercancel', onCancel);
			window.removeEventListener('blur', abort);
			this.endGesture = undefined;
		};
		const onUp = (e: PointerEvent) => {
			if (e.pointerId !== start.pointerId) return;
			stop();
			end?.(e);
			this.cd.markForCheck();
		};
		const onCancel = (e: PointerEvent) => {
			if (e.pointerId !== start.pointerId) return;
			abort();
		};
		const abort = () => {
			stop();
			this.cancelLink();
			cancel?.();
			this.cd.markForCheck();
		};
		window.addEventListener('pointermove', onMove);
		window.addEventListener('pointerup', onUp);
		window.addEventListener('pointercancel', onCancel);
		window.addEventListener('blur', abort);
		this.endGesture = abort;
	}
	private dragged = false;
	headerDown(event: PointerEvent, id: string) {
		event.stopPropagation();
		if (event.button !== 0) return;
		const at = this.position(id);
		const previous = this.moved[id];
		(event.currentTarget as HTMLElement).focus({ preventScroll: true });
		this.dragged = false;
		this.gesture(event, e => {
			const dx = e.clientX - event.clientX, dy = e.clientY - event.clientY;
			// A small jitter is still a click that sets the breakpoint.
			if (!this.dragged && Math.hypot(dx, dy) < 5) return;
			this.dragged = this.adjusted = true;
			this.moved[id] = { x: at.x + dx / this.zoom, y: at.y + dy / this.zoom };
		}, undefined, () => {
			if (previous) this.moved[id] = previous;
			else delete this.moved[id];
		});
	}
	headerClick(event: MouseEvent, id: string) {
		if (!this.dragged || !event.detail) this.setBreakpoint(id);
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
		const panX = this.panX, panY = this.panY;
		let moved = false;
		this.gesture(event, e => {
			if (!moved && Math.hypot(e.clientX - event.clientX, e.clientY - event.clientY) < 5) return;
			moved = this.adjusted = true;
			this.panX = panX + e.clientX - event.clientX;
			this.panY = panY + e.clientY - event.clientY;
		}, e => {
			if (event.button === 2 && !moved) this.openPicker(e);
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
	/** Focusing an off-screen node scrolls the clipped viewport. Turn that into a pan. */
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
		if (!this.nodes.length) {
			this.zoom = 1;
			this.panX = 24;
			this.panY = 100;
			return;
		}
		const boxes = this.nodes.map(node => ({ ...this.position(node.id), height: this.height(node) }));
		const minX = Math.min(...boxes.map(b => b.x)), minY = Math.min(...boxes.map(b => b.y));
		const width = Math.max(...boxes.map(b => b.x)) + NODE_WIDTH - minX;
		const height = Math.max(...boxes.map(b => b.y + b.height)) - minY;
		this.zoom = Math.min(1.4, Math.max(.4, Math.min((viewport.clientWidth - 40) / width, (viewport.clientHeight - 40) / height)));
		this.panX = (viewport.clientWidth - width * this.zoom) / 2 - minX * this.zoom;
		this.panY = (viewport.clientHeight - height * this.zoom) / 2 - minY * this.zoom;
	}
	private viewport(): HTMLElement | null {
		return (this.host.nativeElement as HTMLElement).querySelector('.viewport');
	}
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
		this.replacement = undefined;
		this.cancelLink();
	}
	@HostListener('window:blur')
	cancelPending() {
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
	@HostListener('keydown', ['$event'])
	key(event: KeyboardEvent) {
		event.stopPropagation();
		if (event.isComposing || event.keyCode === 229) return;
		if (event.key === 'Escape') {
			event.preventDefault();
			if (event.repeat) return;
			if (this.picker) this.closePicker(true);
			else if (this.replacement) this.cancelReplacement();
			else if (this.endGesture) this.endGesture();
			else if (this.link) this.cancelLink();
			else this.back.emit();
		} else if ((event.ctrlKey || event.metaKey) && !event.altKey && !(event.target as Element).closest('input, select, textarea, [contenteditable]') &&
			['z', 'y'].includes(event.key.toLowerCase())) {
			event.preventDefault();
			this.go(this.index + (event.shiftKey || event.key.toLowerCase() === 'y' ? 1 : -1));
		}
	}
	@HostListener('keyup', ['$event'])
	keyUp(event: KeyboardEvent) {
		event.stopPropagation();
	}
}
