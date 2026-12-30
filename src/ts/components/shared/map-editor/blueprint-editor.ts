import { ChangeDetectorRef, ChangeDetectionStrategy, Component, EventEmitter, HostListener, Input, OnDestroy, OnInit, Output } from '@angular/core';
import { saveAs } from 'file-saver';
import { Blueprint, graphError, initialValue, useGraph, UseStep, useSteps, validArgument, validGraph } from '../../../common/blueprint';
import { operationExamples } from '../../../modes/client';
import type { Offer } from '../../../common/trader';
import type { GraphBinding, MapObject, MapOperation, UseValue } from '../../../common/mapEditor';

@Component({
	standalone: false,
	changeDetection: ChangeDetectionStrategy.Eager,
	selector: 'blueprint-editor',
	templateUrl: 'blueprint-editor.pug',
	styleUrls: ['blueprint-editor.scss'],
})
export class BlueprintEditor implements OnInit, OnDestroy {
	@Input() item!: MapObject;
	@Input() operations!: MapOperation[];
	@Output() bind = new EventEmitter<GraphBinding>();
	@Output() back = new EventEmitter<void>();
	private read = 0;
	private disposed = false;
	constructor(private cd: ChangeDetectorRef) {}
	search = '';
	error = '';
	history: GraphBinding[] = [];
	index = -1;
	step = -1;
	breakpoint: UseStep = 'action';
	examples: { label: string; outcome: string }[] = [];
	example = 0;
	zoom = 1;
	get binding() { return this.history[this.index]; }
	get op() { return this.operations.find(op => op.id === this.binding.graph.nodes.find(n => n.id === 'action')?.op)!; }
	get value() { return this.binding.args[this.op.field]; }
	get offer() { return this.op.type === 'offer' ? this.value as Offer : undefined; }
	get display() { return this.offer ? this.offer.dialogue + ' × ' + this.offer.stock : this.value; }
	get choices() {
		const query = this.search.toLowerCase().trim();
		return this.operations.filter(op => (op.id + ' ' + op.name + ' ' + op.type + ' ' + (op.help || '')).toLowerCase().includes(query));
	}
	ports!: Blueprint;
	trace: UseStep[] = [];
	get result() {
		if (this.step !== this.trace.length) return;
		return this.examples[this.example]?.outcome || 'Inputs checked. Use the published copy to run the action.';
	}
	get problem() {
		const { binding, op } = this;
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
		const b = this.item.binding;
		if (b?.graph) this.push(b);
		else this.choose(this.operations.find(o => o.id === b?.operation) || this.operations[0]);
	}
	ngOnDestroy() {
		this.disposed = true;
		this.read++;
	}
	private push(binding: GraphBinding) {
		this.history.length = this.index + 1;
		this.history.push(binding);
		if (this.history.length > 32) this.history.shift();
		this.go(this.history.length - 1);
	}
	go(index: number) {
		if (!this.history[index]) return;
		this.read++;
		this.index = index;
		const { id, delay } = this.binding.graph;
		this.ports = useGraph(id, this.op, delay);
		this.trace = useSteps(this.binding.graph);
		this.examples = operationExamples(this.op, this.value);
		if (!this.examples[this.example]) this.example = 0;
		if (!this.trace.includes(this.breakpoint)) this.breakpoint = 'action';
		this.step = -1;
		this.error = '';
	}
	choose(op: MapOperation) {
		const value = this.item.binding?.operation === op.id ? this.item.binding.args[op.field] : initialValue(op);
		this.push({ event: 'entity.interact', graph: useGraph(this.item.id, op), args: { [op.field]: value } });
	}
	inputOffer(field: keyof Offer, value: number | string) {
		this.input({ ...this.offer!, [field]: value });
	}
	input(value: UseValue) {
		this.push({ ...this.binding, args: { [this.op.field]: value } });
	}
	delay(value: number) {
		if (!Number.isInteger(value) || value < 0 || value > 10) return;
		const { id, values } = this.binding.graph;
		this.push({ ...this.binding, graph: { ...useGraph(id, this.op, value), values } });
	}
	portId(_index: number, edge: string[]) { return edge[0]; }
	portTitle(edge: string[]) { return edge.join(' → '); }
	connected(kind: 'execution' | 'values', edge: string[]) {
		return this.binding.graph[kind].some(([from, to]) => edge[0] === from && edge[1] === to);
	}
	toggle(kind: 'execution' | 'values', edge: [string, string]) {
		const graph = this.binding.graph;
		const edges = this.connected(kind, edge) ? graph[kind].filter(([from]) => from !== edge[0]) : [...graph[kind], edge];
		this.push({ ...this.binding, graph: { ...graph, [kind]: edges } });
	}
	advance(run: boolean) {
		if (this.problem || this.step >= this.trace.length) return;
		do { this.step++; } while (run && this.step < this.trace.length && this.trace[this.step] !== this.breakpoint);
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
	@HostListener('keydown', ['$event'])
	key(event: KeyboardEvent) {
		event.stopPropagation();
		if (event.key === 'Escape') this.back.emit();
		else if ((event.ctrlKey || event.metaKey) && !/INPUT|SELECT/.test((event.target as HTMLElement).tagName) &&
			['z', 'y'].includes(event.key.toLowerCase())) {
			event.preventDefault();
			this.go(this.index + (event.shiftKey || event.key.toLowerCase() === 'y' ? 1 : -1));
		}
	}
}
