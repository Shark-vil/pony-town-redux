import { Component, EventEmitter, Input, OnChanges, Output } from '@angular/core';
import { isValue, LIST_LIMIT, ScalarType, Value, ValueType } from '../../../common/logic';
import { PortType, valueTypes } from '../../../common/logicGraph';

const literals = valueTypes.filter(t => !/object|player/.test(t));

/** One editor for unwired data and variable initial values. References come from server-resolved wires. */
@Component({
	standalone: false,
	selector: 'logic-value',
	templateUrl: 'logic-value.pug',
	styleUrls: ['logic-value.scss'],
})
export class LogicValue implements OnChanges {
	@Input() type!: PortType | 'list';
	@Input() value?: Value;
	@Input() label!: string;
	@Output() edit = new EventEmitter<Value>();
	readonly limit = LIST_LIMIT;
	kind: ValueType = 'string';
	choices?: ValueType[];
	get list() { return this.kind.startsWith('list:'); }
	get scalar() { return (this.list ? this.kind.slice(5) : this.kind) as ScalarType; }
	get reference() { return this.scalar === 'player' || this.scalar === 'object'; }
	get items(): readonly Value[] { return Array.isArray(this.value) ? this.value : []; }
	ngOnChanges() {
		if (this.type === 'any' || this.type === 'list') {
			this.choices = this.type === 'list' ? literals.filter(t => t.startsWith('list:')) : literals;
			if (!this.choices.includes(this.kind) || !isValue(this.kind, this.value))
				this.kind = this.choices.find(t => isValue(t, this.value)) || (this.choices.includes(this.kind) ? this.kind : this.choices[0]);
		} else {
			this.choices = undefined;
			this.kind = this.type;
		}
	}
	trackItem(index: number) { return index; }
	private initial(): Value {
		switch (this.scalar) {
			case 'boolean': return false;
			case 'int': case 'number': return 0;
			case 'string': return '';
			case 'vector': return [0, 0];
			default: return null;
		}
	}
	start(kind: ValueType) {
		this.kind = kind;
		this.edit.emit(this.list ? [] : this.initial());
	}
	add() {
		if (!this.reference && this.items.length < LIST_LIMIT) this.edit.emit([...this.items, this.initial()]);
	}
	remove(index: number) { this.edit.emit(this.items.filter((_, i) => i !== index)); }
	put(value: Value, index?: number) {
		// Keep invalid partial numbers visible to the graph validator until the field is corrected.
		if (index === undefined) this.edit.emit(value);
		else this.edit.emit(this.items.map((v, i) => i === index ? value : v));
	}
	component(value: number | null, axis: number, index?: number) {
		const vector = index === undefined ? this.value : this.items[index];
		if (Array.isArray(vector)) this.put(axis ? [vector[0], value] : [value, vector[1]], index);
	}
}
