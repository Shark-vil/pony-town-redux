import '../lib';
import { expect } from 'chai';
import { stub } from 'sinon';
import { lockedChest } from '../../modes/expedition/shared/reward';
import { signOperation, useGraph } from '../../common/blueprint';
import { createLogicNode } from '../../common/logicCatalog';
import { cat, fence3, holly, lanternOnWall, stoneWallPole1 } from '../../common/entities';
import { sceneryRoot } from '../../common/mapEditor';
import { emptyGraph } from '../../common/logicGraph';
import { selectedPack } from '../../generated/pack';
import type { LogicValue } from '../../components/shared/map-editor/logic-value';
import type { LogicEditor } from '../../components/shared/map-editor/logic-editor';
import type { BlueprintEditor } from '../../components/shared/map-editor/blueprint-editor';
import type { MapEditor } from '../../components/shared/map-editor/map-editor';

describe('Map editor', () => {
	const globals = global as any;
	const { KeyboardEvent } = globals;
	const cd = { markForCheck: stub() } as any;
	const hostStub = () => ({ nativeElement: { querySelector: () => undefined } }) as any;
	let Editor: typeof MapEditor;
	let Blueprint: typeof BlueprintEditor;
	let Logic: typeof LogicEditor;
	try {
		// Angular emits the constructor of the keydown event in its decorator metadata.
		globals.KeyboardEvent = Event;
		Logic = require('../../components/shared/map-editor/logic-editor').LogicEditor;
		Blueprint = require('../../components/shared/map-editor/blueprint-editor').BlueprintEditor;
		Editor = require('../../components/shared/map-editor/map-editor').MapEditor;
	} finally {
		globals.KeyboardEvent = KeyboardEvent;
	}

	it('uses the public SDK draft defaults and shows the registered version and context method', () => {
		const board = new Logic(cd, hostStub());
		board.item = { id: 'copy' } as any;
		board.operations = [{ ...lockedChest, version: 3, moduleVersion: 7 }];
		board.ngOnInit();
		const [entry] = board.filterCatalog('LogicContext.run chest');
		expect(entry.detail).contain('v3').and.contain('Module v7');
		board.selectEntry(entry);
		const [node] = board.graph.nodes;
		expect(node).eql(createLogicNode(node.id, 'use:' + lockedChest.id, board.operations));
		expect(board.filterCatalog('compareAndSet')[0].spec.op).equal('var.compareAndSet');
	});

	it('warns about a legacy panel name and updates its rules only when renamed', () => {
		const board = new Logic(cd, hostStub());
		board.item = { id: 'a', logic: { graph: {
			...emptyGraph(), nodes: [createLogicNode('use', 'event.use'),
				{ ...createLogicNode('panel', 'ui.show'), version: 2, name: 'Counter' }],
			execution: [['use.next', 'panel.in']], values: [['use.actor', 'panel.player']],
		} } };
		board.ngOnInit();
		expect(board.issue).undefined;
		expect(board.graph.nodes[1].version).equal(2);
		expect(board.legacyPanel).equal('panel');
		board.headerClick({} as MouseEvent, 'panel');
		board.setName('panel', 'Counter2');
		expect(board.issue?.message).contain('lowercase');
		board.setName('panel', 'counter-2');
		expect(board.graph.nodes[1].version).equal(3);
		expect(board.issue).undefined;
		expect(board.legacyPanel).undefined;
		board.go(0);
		expect(board.graph.nodes[1]).include({ version: 2, name: 'Counter' });
		expect(board.selectedNode?.id).equal('panel');
		board.go(1);
		expect(board.selectedNode?.name).equal('Counter2');
	});

	it('builds a logic graph on the canvas: nodes, typed wires, variables, undo and errors', async () => {
		const { LogicEditor } = require('../../components/shared/map-editor/logic-editor');
		const board: any = new LogicEditor(cd, hostStub());
		board.item = { id: 'copy' };
		board.ngOnInit();
		expect(board.nodes).empty;
		expect(board.issue).undefined;
		// A Use event and a Branch start an unfinished graph; it stays editable and shows the missing input.
		const use = board.catalog.find((e: any) => e.spec.op === 'event.use')!;
		board.selectEntry(use);
		expect(board.nodes).length(1);
		// A lone event has no wires and is already valid; the Branch without a condition is not.
		expect(board.issue).undefined;
		board.selectEntry(board.catalog.find((e: any) => e.spec.op === 'flow.branch')!);
		expect(board.nodes).length(2);
		expect(board.issue?.message).equal('Connect or enter condition.');
		expect(board.issue?.port).equal('condition');
		// Two Branch nodes cannot share the same event; the graph refuses the wire and keeps the draft.
		board.selectEntry(board.catalog.find((e: any) => e.spec.op === 'event.init')!);
		const useId = board.graph.nodes.find((n: any) => n.op === 'event.use')!.id;
		const initId = board.graph.nodes.find((n: any) => n.op === 'event.init')!.id;
		const branch = board.graph.nodes.find((n: any) => n.op === 'flow.branch')!;
		board.connect(useId + '.next', branch.id + '.in');
		expect(board.issue?.message).match(/already|Connect or enter/);
		board.connect(initId + '.next', branch.id + '.in');
		// Two events may share a handler input; one output still runs only once.
		expect(board.graph.execution).eql([[useId + '.next', branch.id + '.in'], [initId + '.next', branch.id + '.in']]);
		// A constant feeds the condition; a wrong type is refused on the wire.
		board.selectEntry(board.catalog.find((e: any) => e.spec.op === 'const.boolean')!);
		const constant = board.graph.nodes.find((n: any) => n.op === 'const.boolean')!;
		board.connect(constant.id + '.value', branch.id + '.condition');
		// The constant has an unwired literal input; the inspector names it until it is filled.
		expect(board.issue?.node).equal(constant.id);
		expect(board.issue?.port).equal('value');
		board.setValue(constant.id, 'value', true);
		expect(board.issue).undefined;
		const text = board.catalog.find((e: any) => e.spec.op === 'const.string')!;
		board.selectEntry(text);
		const stringNode = board.graph.nodes.find((n: any) => n.op === 'const.string')!;
		board.setValue(stringNode.id, 'value', 'text');
		const before = board.graph;
		board.connect(stringNode.id + '.value', branch.id + '.condition');
		expect(board.graph).equal(before);
		expect(board.error).match(/Incompatible/);
		// Variables: add, rename type, reset on incompatible initial, remove.
		board.addVariable('open');
		expect(board.graph.variables).eql([{ name: 'open', type: 'boolean', scope: 'object', initial: false }]);
		board.setVariable('open', { type: 'int', initial: false as any });
		expect(board.graph.variables[0].initial).null;
		board.setVariable('open', { persist: true, scope: 'player', public: true });
		expect(board.graph.variables[0]).include({ persist: true, scope: 'player' });
		expect(board.graph.variables[0].public).undefined;
		board.selectEntry(board.catalog.find((e: any) => e.spec.op === 'var.get')!);
		const get = board.graph.nodes.find((n: any) => n.op === 'var.get')!;
		board.setName(get.id, 'open');
		expect(board.issue?.node).equal('get');
		board.removeVariable('open');
		expect(board.graph.variables).empty;
		expect(board.issue?.node).equal(get.id);
		// Undo restores the variable and the node name.
		board.go(board.index - 1);
		expect(board.graph.variables.length).equal(1);
		// The get node reads a player variable, so it needs the player input.
		expect(board.issue?.node).equal('get');
		expect(board.issue?.port).equal('player');
		// Remove a node drops its wires.
		const count = board.graph.nodes.length;
		board.removeNode(branch.id);
		expect(board.graph.nodes.length).equal(count - 1);
		expect(board.graph.execution.some((e: any) => e[0].startsWith(branch.id))).false;
		expect(board.graph.values.some(([, to]: string[]) => to.startsWith(branch.id))).false;
		// Loading a file validates it and keeps the draft on error.
		const file = (data: string, size = 100) => ({ files: [{ text: async () => data, size }] } as any);
		const current = board.graph;
		await board.load(file('{"graph":{}}'));
		expect(board.graph).equal(current);
		expect(board.error).match(/Cannot import/);
		const built: any = {
			...emptyGraph(),
			nodes: [{ id: 'use', op: 'event.use', version: 1 }, { id: 'send', op: 'object.send', version: 1, name: 'toggle', values: {} },
				{ id: 'door', op: 'object.find', version: 1, values: { key: 'door' } }],
			execution: [['use.next', 'send.in']] as [string, string][],
			values: [['door.result', 'send.target']] as [string, string][],
		};
		await board.load(file(JSON.stringify({ graph: built })));
		expect(board.error).empty;
		// A message without a payload is valid; with a literal payload it stays valid too.
		expect(board.issue).undefined;
		built.nodes[1] = { ...built.nodes[1], values: { value: 1 } };
		await board.load(file(JSON.stringify({ graph: built })));
		expect(board.issue).undefined;
		expect(new TextEncoder().encode(JSON.stringify({ graph: board.graph })).length).below(3000);
	});

	it('keeps graph edits, errors and steps away from the original copy and rejects unsafe files', async () => {
		const board = new Blueprint(cd, hostStub());
		const op = { id: 'test.take', name: 'Take', type: 'integer', field: 'amount', min: 1, max: 3 } as const;
		board.operations = [op];
		board.item = {
			id: 'copy', sprite: 'barrel', x: 1, y: 2, label: '', collision: 'sprite', range: 2,
			binding: { event: 'entity.interact', operation: op.id, args: { amount: 2 } },
		};
		board.ngOnInit();
		expect(board.nodes).empty;
		board.convert();
		expect(board.value).equal(2);
		expect(board.problem).undefined;
		board.input(5);
		expect(board.problem).match(/amount/);
		board.go(1);
		board.delay(2);
		board.toggle('values', board.ports.values[0]);
		expect(board.problem).include('Use · Actor');
		board.advance(true);
		expect(board.step).equal(-1);
		board.go(2);
		board.advance(false);
		expect(board.trace[board.step]).equal('use');
		board.advance(true);
		expect(board.trace[board.step]).equal('action');
		const before = board.binding;
		const file = (data: unknown, size = 100) => ({ files: [{ text: async () => JSON.stringify(data), size }] } as any);
		await board.load(file(before, 4097));
		expect(board.error).match(/Cannot import/);
		for (const bad of [{ args: { amount: 0 } }, { run: 1 }, { graph: { ...before.graph, values: [] } }]) {
			await board.load(file({ ...before, ...bad }));
			expect(board.binding).equal(before);
		}
		await board.load(file({ ...before, graph: { ...before.graph, id: 'other' } }));
		expect(board.binding.graph.id).equal('copy');
		expect(board.error).equal('');
		expect(board.item.binding!.operation).equal(op.id);
		expect(board.item.binding!.args).eql({ amount: 2 });
	});

	it('keeps logic keys and areas through editing and file import and refuses oversized bindings', async () => {
		const { LogicEditor } = require('../../components/shared/map-editor/logic-editor');
		const logic = { key: 'door', area: { w: 2, h: 3 }, graph: emptyGraph() };
		const board = new LogicEditor(cd, hostStub());
		board.item = { id: 'copy', logic };
		board.ngOnInit();
		expect(board.binding).eql(logic);
		const file = (data: unknown) => ({ files: [{ size: 100, text: async () => JSON.stringify(data) }] } as any);
		await board.load(file({ ...logic, key: 'other' }));
		expect(board.binding.key).equal('other');
		expect(board.binding.area).eql(logic.area);
		expect(logic.key).equal('door');
		board.go(0);
		expect(board.binding).eql(logic);
		const before = board.binding;
		await board.load(file({ graph: emptyGraph(), key: 'bad key' }));
		expect(board.binding).equal(before);
		expect(board.error).match(/Cannot import/);
		await board.load(file({ graph: { ...emptyGraph(), nodes: Array.from({ length: 80 }, (_, i) => ({ id: 'use' + i, op: 'object.self', version: 1 })) } }));
		expect(board.binding).equal(before);
		expect(board.error).match(/bytes/);
	});

	it('puts Run first on every event in the catalog', () => {
		const board = new Logic(cd, hostStub());
		board.item = { id: 'copy' };
		board.ngOnInit();
		board.addVariable('gate');
		const events = board.catalog.filter(e => e.spec.category === 'Event');
		for (const event of events) board.selectEntry(event);
		expect(board.nodes.map(n => n.op)).eql(events.map(e => e.spec.op));
		for (const node of board.nodes) {
			expect(node.outputs[0]).include({ port: node.id + '.next', type: 'exec', label: 'Run' });
		}
	});

	it('labels registered pins without changing graph endpoints or overwriting wired literals', () => {
		const board = new Logic(cd, hostStub());
		board.item = { id: 'copy' };
		board.operations = [signOperation, lockedChest];
		board.ngOnInit();
		const add = (op: string) => board.selectEntry(board.catalog.find(e => e.key === op)!);
		add('event.use');
		add('use:core.readSign');
		const sign = board.nodes[1];
		expect(sign.inputs.map(p => p.label)).eql(['Run', 'Text']);
		expect(sign.outputs.map(p => p.label)).eql(['Done', 'Refused']);
		board.pinActivate('use.next');
		expect(board.linkable('readSign.in')).true;
		expect(board.linkable('readSign.value')).false;
		board.pinActivate('readSign.in');
		expect(board.graph.execution).eql([['use.next', 'readSign.in']]);
		board.setValue('readSign', 'value', 'North');
		board.pinActivate('use.actor');
		expect(board.linkable('readSign.value')).false;
		board.pinActivate('readSign.value');
		expect(board.error).to.contain('player').and.contain('string');
		expect(board.graph.values).empty;
		add('const.string');
		board.connect('string.value', 'readSign.value');
		expect(board.nodes[1].inputs[1].field).undefined;
		board.moved.readSign = { x: 0, y: 0 };
		board.moved.string = { x: 320, y: 0 };
		const wire = board.wire(board.graph.values[0]);
		expect(wire).include({ type: 'string', text: 'Text' });
		expect(wire.y).greaterThan(board.height(sign));
		board.moved.string.y = 200;
		expect(board.wire(board.graph.values[0]).y).within(board.height(sign), 200);
		board.breakPin('readSign.value');
		expect(board.nodes[1].inputs[1].field?.value).equal('North');
		add('use:expedition.tryOpenChest');
		expect(board.nodes.at(-1)!.inputs[1].label).equal('Wood');
	});

	it('highlights new Logic connections and keeps constant fields while their output is wired', () => {
		const { LogicEditor } = require('../../components/shared/map-editor/logic-editor');
		const board: any = new LogicEditor(cd, hostStub());
		board.item = { id: 'copy' };
		board.ngOnInit();
		for (const op of ['event.use', 'flow.branch', 'const.boolean']) board.selectEntry(board.catalog.find((e: any) => e.spec.op === op));
		board.pinActivate('use.next');
		expect(board.linkable('branch.in')).true;
		board.pinActivate('branch.in');
		board.setValue('boolean', 'value', true);
		board.connect('boolean.value', 'branch.condition');
		expect(board.nodes.find((n: any) => n.id === 'boolean').inputs[0].field).eql({ kind: 'boolean', value: true });
		expect(board.issue).undefined;
		expect(board.graph.execution).eql([['use.next', 'branch.in']]);
	});

	it('opens one Blueprint without converting the inspector or writing a map draft', () => {
		const access = { bind: true };
		const editor = new Editor({ mapEditorAccess: { value: access }, editor: {} } as any, cd);
		stub(editor, 'draw');
		const item = { id: 'a', sprite: 'barrel', label: '', range: 2, collision: 'pass', x: 1, y: 1 } as const;
		for (const extra of [{}, { logic: { graph: emptyGraph(), key: 'post', area: { w: 1, h: 2 } } },
			{ binding: { event: 'entity.interact', operation: lockedChest.id, args: { wood: 3 } } } as const,
			{ binding: { event: 'entity.interact', graph: useGraph('a', lockedChest), args: { wood: 3 } } } as const]) {
			editor.select({ ...item, ...extra });
			const selected = editor.selected!;
			selected.label = 'Draft';
			editor.openBlueprint();
			expect(editor.blueprint).equal('binding' in extra ? 'use' : 'logic');
			editor.cancel();
			expect(editor.blueprint).undefined;
			expect(editor.selected).equal(selected).and.eql({ ...item, ...extra, label: 'Draft' });
			editor.resetFields();
		}
		access.bind = false;
		editor.openBlueprint();
		expect(editor.blueprint).undefined;
	});

	it('creates and connects in either direction as one edit and preserves wires on rejection and cancellation', () => {
		const board = new Logic(cd, hostStub());
		board.item = { id: 'a' };
		board.operations = [{ ...lockedChest, version: 3, moduleVersion: 4 }];
		board.ngOnInit();
		const add = (op: string) => board.selectEntry(board.filterCatalog('').find(e => e.key === op)!);
		add('flow.branch');
		board.pinActivate('branch.in');
		add('event.use');
		expect(board.graph.execution).eql([['use.next', 'branch.in']]);
		board.pinActivate('branch.condition');
		expect(board.filterCatalog('constant string')).empty;
		add('const.boolean');
		expect(board.graph.values).eql([['boolean.value', 'branch.condition']]);
		expect(board.pinConnected('boolean.value')).true;
		expect(board.pinConnected('<boolean.value')).false;
		board.pinActivate('<boolean.value');
		add('logic.not');
		expect(board.graph.values[1]).eql(['not.result', 'boolean.value']);
		board.pinActivate('use.actor');
		expect(board.filterCatalog('object.exists')).empty;
		add('player.say');
		expect(board.graph.values[2]).eql(['use.actor', 'say.player']);
		board.pinActivate('say.in');
		expect(board.filterCatalog('event.use')).empty;
		board.cancelPending();
		expect(board.link).undefined;
		const before = board.graph;
		board.connect('use.next', 'branch.condition');
		expect(board.error).match(/wire/i);
		board.connect('boolean.value', 'not.a');
		expect(board.error).match(/cycle/i);
		expect(board.graph).equal(before);
		board.pinActivate('use.next');
		const key = 'use:' + lockedChest.id;
		add(key);
		expect(board.graph.nodes.at(-1)).include({ op: key, version: 3, moduleVersion: 4 });
		expect(board.graph.execution).eql([['use.next', board.selected + '.in']]);
		board.pinActivate('branch.condition');
		board.go(board.index - 1);
		expect(board.link).undefined;
		expect(board.graph).equal(before);
		board.go(board.index + 1);
		board.breakPin('use.next');
		expect(board.graph.execution).empty;
		board.pinActivate('use.actor');
		board.ngOnDestroy();
		expect(board.link).undefined;
	});

	it('filters typed variable and collection connections and excludes Delay in a loop body', () => {
		const board = new Logic(cd, hostStub());
		board.item = { id: 'a' };
		board.ngOnInit();
		board.addVariable('flags');
		board.setVariable('flags', { type: 'list:boolean', initial: [] });
		board.addVariable('other');
		board.setVariable('other', { type: 'int', initial: 1 });
		const add = (key: string) => board.selectEntry(board.filterCatalog('').find(e => e.key === key)!);
		add('var.get:flags');
		board.pinActivate('get.value');
		expect(board.filterCatalog('var.set:other')).empty;
		expect(board.filterCatalog('var.set:flags')).length(1);
		add('flow.forEach');
		board.pinActivate('forEach.item');
		expect(board.filterCatalog('math.add')).empty;
		add('flow.branch');
		board.pinActivate('forEach.body');
		expect(board.filterCatalog('flow.delay')).empty;
		board.pinActivate('branch.in');
		expect(board.issue).undefined;
	});

	it('uses the Use v1 port table for contextual creation, including insertion of Wait', () => {
		const board = new Blueprint(cd, hostStub());
		board.item = { id: 'a', sprite: 'barrel', label: '', range: 2, collision: 'pass', x: 1, y: 1 };
		board.operations = [lockedChest];
		board.ngOnInit();
		board.selectEntry(board.filterCatalog('event use')[0]);
		board.pinActivate('use.next');
		expect(board.filterCatalog('recipe')).empty;
		board.selectEntry(board.filterCatalog('action').find(e => e.category === 'Action')!);
		const before = board.binding;
		expect(before.graph.execution).eql([['use.next', 'action.exec']]);
		board.pinActivate('action.exec');
		board.selectEntry(board.filterCatalog('wait')[0]);
		expect(board.binding.graph.execution).eql(useGraph('a', lockedChest, 1).execution);
		board.go(board.index - 1);
		expect(board.binding).equal(before);
		board.pinActivate('action.' + lockedChest.field);
		board.selectEntry(board.filterCatalog('')[0]);
		expect(board.binding.graph.values).eql([['input.value', 'action.' + lockedChest.field]]);
		board.pinActivate('use.actor');
		expect(board.filterCatalog('')).empty;
		board.cancelPending();
		expect(board.link).undefined;
	});

	it('cancels the second tap before changing either graph and excludes non-Use calls', () => {
		const item = { id: 'a', sprite: 'barrel', label: '', range: 2, collision: 'pass', x: 1, y: 1 } as const;
		const logic = new Logic(cd, hostStub());
		logic.item = item;
		logic.operations = [lockedChest];
		logic.ngOnInit();
		for (const op of ['event.init', 'event.use', 'flow.branch', 'flow.return'])
			logic.selectEntry(logic.catalog.find(e => e.key === op)!);
		logic.pinActivate('init.next');
		expect(logic.filterCatalog(lockedChest.id)).empty;
		logic.cancelPending();
		logic.connect('use.next', 'branch.in');
		const use = new Blueprint(cd, hostStub());
		use.item = item;
		use.operations = [lockedChest];
		use.ngOnInit();
		use.selectEntry(use.catalog.find(e => e.category === 'Recipe')!);
		const original = globals.window;
		globals.window = new EventTarget();
		try {
			const down = { button: 0, pointerId: 7, stopPropagation() {}, preventDefault() {}, currentTarget: { focus() {} } } as any;
			for (const board of [use, logic]) for (const reason of ['pointercancel', 'blur']) {
				const before = board.binding;
				board.pinActivate('use.next');
				board.pinDown(down, board === use ? 'action.exec' : 'return.in');
				globals.window.dispatchEvent(Object.assign(new Event(reason), { pointerId: 7 }));
				expect(board.link).undefined;
				expect(board.binding).equal(before);
			}
		} finally {
			if (original === undefined) delete globals.window;
			else globals.window = original;
		}
	});

	it('keeps a pending wire and its search when a keyboard resizes either canvas', () => {
		const { document, ResizeObserver } = globals;
		const view = { focus() {}, getBoundingClientRect: () => ({ top: 50, left: 20, width: 380, height: 190 }) };
		const host = { nativeElement: { querySelector: () => view } } as any;
		let resize!: () => void;
		globals.ResizeObserver = class {
			constructor(callback: () => void) { resize = callback; }
			observe() {}
			disconnect() {}
		};
		globals.document = new EventTarget();
		try {
			for (const board of [new Logic(cd, host), new Blueprint(cd, host)]) {
				board.item = { id: 'copy', sprite: 'box', x: 2, y: 3, label: '', range: 2, collision: 'pass' };
				board.operations = [lockedChest];
				board.ngOnInit();
				board.ngAfterViewInit();
				if (board instanceof Logic) board.selectEntry(board.catalog.find(e => e.key === 'event.use')!);
				else board.selectEntry(board.catalog.find(e => e.node === 'use')!);
				board.pinActivate('use.next');
				board.openPicker({ clientX: 390, clientY: 210 } as MouseEvent);
				const point = board.picker!.at;
				board.pickerQuery = 'wait';
				resize();
				expect(board.link).equal('use.next');
				expect(board.picker?.at).equal(point);
				expect(board.pickerQuery).equal('wait');
				board.ngOnDestroy();
				expect(board.picker).undefined;
				expect(board.link).undefined;
			}
		} finally {
			if (document === undefined) delete globals.document;
			else globals.document = document;
			if (ResizeObserver === undefined) delete globals.ResizeObserver;
			else globals.ResizeObserver = ResizeObserver;
		}
	});

	it('preserves browser zoom, composition and a held Escape when returning to the map', () => {
		const editor = new Editor({ mapEditorAccess: { value: {} }, editor: {} } as any, cd);
		const zoom = stub(editor, 'changeZoom'), cancel = stub(editor, 'cancel'), preventDefault = stub();
		const wheel = { deltaY: 10, preventDefault };
		for (const modifier of [{ ctrlKey: true }, { metaKey: true }]) editor.wheel({ ...wheel, ...modifier } as any);
		for (const modifier of [{ repeat: true }, { isComposing: true }, { keyCode: 229 }])
			editor.key({ key: 'Escape', preventDefault, stopPropagation() {}, ...modifier } as any);
		expect(preventDefault.called || zoom.called || cancel.called).false;
		editor.wheel(wheel as any);
		expect(zoom.calledOnceWithExactly(-10)).true;
		expect(preventDefault.calledOnce).true;
	});

	it('copies only internal wires, remaps their ends, and undoes movement and deletion together', () => {
		const board = new Logic(cd, hostStub());
		board.item = { id: 'a' };
		board.ngOnInit();
		for (const op of ['event.use', 'const.boolean', 'flow.branch', 'flow.sequence'])
			board.selectEntry(board.catalog.find(e => e.key === op)!);
		board.setValue('boolean', 'value', true);
		board.connect('use.next', 'branch.in');
		board.connect('boolean.value', 'branch.condition');
		board.connect('branch.true', 'sequence.in');
		const before = board.graph;
		board.selected = 'boolean';
		board.multi = true;
		for (const id of ['branch', 'sequence']) board.headerClick({} as MouseEvent, id);
		const index = board.index;
		board.setValue('boolean', 'value', false);
		board.go(index);
		expect([...board.selection]).eql(['boolean', 'branch', 'sequence']);
		board.copy();
		board.paste();
		expect(board.issue).undefined;
		expect(board.selection.size).equal(3);
		expect(board.graph.execution).eql([...before.execution, ['branch2.true', 'sequence2.in']]);
		expect(board.graph.values).eql([...before.values, ['boolean2.value', 'branch2.condition']]);
		board.setValue('boolean2', 'value', false);
		expect(board.graph.nodes[1].values).eql({ value: true });
		const old = board.position('branch2').x;
		board.nodeKey({ key: 'ArrowRight', preventDefault() {} } as KeyboardEvent, 'sequence2');
		expect(board.position('branch2').x).equal(old + 8);
		board.go(board.index - 1);
		expect(board.position('branch2').x).equal(old);
		board.removeSelection();
		expect(board.graph).eql(before);
		board.go(board.index - 1);
		expect(board.graph.nodes).length(7);
		expect(board.selection.size).equal(3);
		board.selected = 'use';
		board.duplicate();
		expect(board.error).match(/already has a handler/);
		expect(board.graph.nodes).length(7);
	});

	it('renames scoped Get, Set and Changed together without changing named messages', () => {
		const board = new Logic(cd, hostStub());
		board.item = { id: 'a' };
		board.ngOnInit();
		board.addVariable('gate');
		board.addVariableNode('gate', true);
		board.addVariableNode('gate', false);
		board.selectEntry(board.catalog.find(e => e.key === 'event.changed:gate')!);
		board.selectEntry(board.catalog.find(e => e.key === 'event.message')!);
		board.setName('message', 'gate');
		board.renameVariable('gate', 'isOpen');
		expect(board.graph.nodes.map(n => n.name)).eql(['isOpen', 'isOpen', 'isOpen', 'gate']);
		board.go(board.index - 1);
		expect(board.graph.nodes.map(n => n.name)).eql(['gate', 'gate', 'gate', 'gate']);
	});

	it('keeps an incomplete Blueprint local on Back and resumes without applying or binding it', () => {
		const editor = new Editor({ mapEditorAccess: { value: { bind: true } }, editor: {} } as any, cd);
		stub(editor, 'draw');
		editor.select({ id: 'a', sprite: 'barrel', label: '', range: 2, collision: 'pass', x: 1, y: 1 });
		editor.openBlueprint();
		const board = new Logic(cd, hostStub());
		board.item = editor.selected!;
		board.ngOnInit();
		board.selectEntry(board.catalog.find(e => e.key === 'flow.branch')!);
		Object.assign(editor, { board });
		editor.cancel();
		expect(editor.selected!.logic).undefined;
		expect(editor.paused).true;
		expect(editor.pendingObject).true;
		editor.openBlueprint();
		const reopened = new Logic(cd, hostStub());
		reopened.item = editor.selected!;
		reopened.resume = editor.pausedLogic;
		reopened.ngOnInit();
		expect(reopened.issue?.port).equal('condition');
		reopened.setValue('branch', 'condition', true);
		editor.finishLogic(reopened.binding);
		expect(editor.paused).false;
		expect(editor.selected!.logic).eql(reopened.binding);
		editor.resetFields();
		expect(editor.pendingObject).false;
	});

	it('edits vectors and typed lists as values, preserving false, empty strings and missing values', () => {
		const value: LogicValue = new (require('../../components/shared/map-editor/logic-value').LogicValue)();
		value.type = 'list:vector';
		value.ngOnChanges();
		value.edit.subscribe(v => value.value = v);
		value.start('list:vector');
		value.add();
		const before = value.value;
		value.component(1.5, 0, 0);
		value.component(-3, 1, 0);
		expect(before).eql([[0, 0]]);
		expect(value.value).eql([[1.5, -3]]);
		value.remove(0);
		expect(value.value).eql([]);
		value.start('list:int');
		for (let i = 0; i < 40; i++) value.add();
		expect(value.items).length(32);
		value.put(1.5, 0);
		expect(value.items[0]).equal(1.5);
		const board = new Logic(cd, hostStub());
		board.item = { id: 'list' };
		board.ngOnInit();
		board.addVariable('items');
		board.setVariable('items', { type: 'list:int', initial: [] });
		board.setVariable('items', { initial: value.value });
		expect(board.issue?.message).match(/initial values/);
		value.put(1, 0);
		board.setVariable('items', { initial: value.value });
		expect(board.issue).undefined;
		value.start('string');
		expect(value.value).equal('');
		value.put('null');
		expect(value.value).equal('null');
		value.start('boolean');
		expect(value.value).false;
		value.edit.emit(null);
		expect(value.value).null;
	});

	it('edits keys and trigger areas, selects existing targets and exposes vector list literals', () => {
		const board = new Logic(cd, hostStub());
		board.item = { id: 'a' };
		board.objects = [{ id: 'b', x: 2, y: 1, label: 'Gate', range: 1, collision: 'pass', sprite: 'barrel',
			logic: { graph: emptyGraph(), key: 'door' } }];
		board.ngOnInit();
		expect(board.targetsByKey).eql([{ key: 'door', label: 'Gate · door' }]);
		board.setKey('door');
		expect(board.issue?.message).match(/already uses/);
		board.setKey('lever');
		board.setArea({ w: 17, h: 2 });
		expect(board.issue?.message).match(/Area/);
		board.setArea({ w: 2, h: 3 });
		board.selectEntry(board.catalog.find(e => e.key === 'const.list:vector')!);
		expect(board.literalInputs(board.selectedNode!)).eql([{ name: 'value', type: 'list:vector', value: [] }]);
		board.setValue(board.selected!, 'value', [[2, 1]]);
		expect(board.issue).undefined;
		board.setArea();
		expect(board.binding.area).undefined;
		board.go(board.index - 1);
		expect(board.binding.area).eql({ w: 2, h: 3 });
		expect(board.binding.key).equal('lever');
	});

	it('replaces logic with a trader without retaining a conflicting graph', () => {
		const editor = new Editor({ mapEditorAccess: { value: { bind: true } }, editor: {} } as any, cd);
		stub(editor, 'draw');
		const operation = { id: 'market.trade', type: 'offer', field: 'offer', name: 'Trade' } as const;
		editor.operations = [operation];
		editor.select({ id: 'copy', sprite: 'barrel', x: 1, y: 2, label: '', range: 2, collision: 'pass', logic: { graph: emptyGraph() } });
		editor.trader = {
			version: 1, kind: 'trader', pack: selectedPack.fingerprint, id: 'post', sprite: 'barrel', label: 'Merchant', range: 3,
			operation: operation.id, operationVersion: 1, moduleVersion: 1, offer: { stock: 1, dialogue: 'Trade' },
		};
		editor.applyTrader();
		expect(editor.selected!.binding?.operation).equal(operation.id);
		expect(editor.selected!.logic).undefined;
	});

	it('drops a preview when the graph changes, on undo and on disposal', () => {
		const board = new Logic(cd, hostStub());
		board.item = { id: 'copy' };
		board.ngOnInit();
		board.selectEntry(board.catalog.find(e => e.key === 'event.use')!);
		board.togglePreview();
		const test = board.preview!;
		test.advance(true);
		expect(test.finished).true;
		board.selectEntry(board.catalog.find(e => e.key === 'flow.return')!);
		expect(board.preview).undefined;
		board.togglePreview();
		board.go(board.index - 1);
		expect(board.preview).undefined;
		board.togglePreview();
		board.ngOnDestroy();
		expect(board.preview).undefined;
	});

	it('steps a delayed graph by its edges and runs chest examples without a live connection', async () => {
		const board = new Blueprint(cd, hostStub());
		board.item = { id: 'copy', sprite: 'barrel', x: 1, y: 2, label: 'Chest', collision: 'sprite', range: 2 };
		board.operations = [lockedChest];
		board.ngOnInit();
		board.selectEntry(board.catalog.find(e => e.category === 'Recipe')!);
		board.input(3);
		board.toggle('values', board.ports.values[2]);
		board.delay(2);
		expect(board.problem).includes('Open locked chest · Wood');
		board.toggle('values', board.ports.values[2]);
		const json = JSON.parse(JSON.stringify(board.binding));
		json.graph.execution.reverse();
		json.graph.nodes.reverse();
		json.graph.values.reverse();
		const file = () => ({ files: [{ size: 500, text: async () => JSON.stringify(json) }] } as any);
		await board.load(file());
		expect(board.error).empty;
		expect(board.trace).eql(['use', 'wait', 'input', 'action']);
		board.breakpoint = 'wait';
		for (const [index, line] of ['Open · no key · 4 wood', 'You need a key.', 'Make room', 'already open'].entries()) {
			board.step = -1;
			board.example = index;
			board.advance(true);
			expect(board.trace[board.step]).equal('wait');
			board.advance(false);
			expect(board.trace[board.step]).equal('input');
			board.advance(false);
			expect(board.result).undefined;
			board.advance(false);
			expect(board.result).includes(line);
		}
		expect(board.item.binding).undefined;
		json.graph.requires.version++;
		await board.load(file());
		expect(board.error).contains('Action · Incompatible');
		const before = board.binding;
		json.graph.requires.version--;
		json.args.wood = 7;
		const load = board.load(file());
		board.ngOnDestroy();
		await load;
		expect(board.binding).equal(before);
	});

	it('keeps node layout out of the binding and connects only allowed pins', () => {
		const board = new Blueprint(cd, hostStub());
		board.item = { id: 'copy', sprite: 'barrel', x: 1, y: 2, label: '', collision: 'sprite', range: 2 };
		board.operations = [{ id: 'test.take', name: 'Take', type: 'integer', field: 'amount', min: 1, max: 3 }];
		board.ngOnInit();
		board.selectEntry(board.catalog.find(e => e.category === 'Recipe')!);
		expect(board.nodes.map(n => n.id)).eql(['use', 'input', 'action']);
		expect(board.nodes[0].outputs.map(p => p.port)).eql(['use.next', 'use.actor', 'use.target']);
		expect(board.nodes[2].inputs.map(p => p.label)).eql(['Run', 'Actor', 'Target', 'Amount']);
		expect(board.nodes[2].inputs.map(p => p.type)).eql(['exec', 'player', 'object', 'int']);
		expect(board.position('use').x < board.position('action').x).true;
		const before = JSON.stringify(board.binding);
		board.nodeKey({ key: 'ArrowRight', shiftKey: false, preventDefault() {} } as any, 'use');
		expect(board.position('use').x).equal(8);
		expect(JSON.stringify(board.binding)).equal(before);

		board.pinActivate('use.next');
		expect(board.linkable('action.exec')).true;
		expect(board.linkable('action.actor')).false;
		board.pinActivate('action.exec');
		expect(board.problem).equal('Connect Use · Run → Take · Run.');
		board.pinActivate('action.exec');
		board.pinActivate('use.next');
		expect(board.problem).undefined;
		board.connect('use.actor', 'action.target');
		expect(board.error).match(/not part of Use v1/);
		expect(board.problem).undefined;
		board.disconnect(['input.value', 'action.amount']);
		expect(board.problem).equal('Connect Integer input · Amount → Take · Amount.');
		board.go(board.index - 1);
		expect(board.problem).undefined;

		// Edits keep the author's layout and a delay adds the Wait node between the ends.
		board.delay(2);
		expect(board.position('use').x).equal(8);
		expect(board.position('wait').x < board.position('action').x).true;
		expect(board.pinPosition('wait.next').x < board.pinPosition('action.exec').x).true;
	});

	it('authors a partial graph from an empty canvas and restores it through history', () => {
		const board = new Blueprint(cd, hostStub());
		const sign = { id: 'core.readSign', name: 'Read sign', type: 'text', field: 'text', maxLength: 96 } as const;
		board.item = { id: 'copy', sprite: 'barrel', x: 1, y: 2, label: '', collision: 'sprite', range: 2 };
		board.operations = [sign, lockedChest];
		board.ngOnInit();
		expect(board.nodes).empty;
		expect(board.problem).match(/Add a Use event/);
		board.selectEntry(board.filterCatalog('event use')[0]);
		expect(board.nodes.map(n => n.id)).eql(['use']);
		expect(board.problem).match(/Add a registered action/);
		board.selectEntry(board.filterCatalog('action read sign').find(e => e.category === 'Action')!);
		expect(board.problem).match(/Add the text input/);
		board.selectEntry(board.filterCatalog('value text')[0]);
		board.input('Trail ahead.');
		const expected = useGraph('copy', sign);
		for (const [from, to] of [...expected.execution, ...expected.values]) board.connect(from, to);
		expect(board.problem).undefined;
		expect(board.binding.graph.nodes).deep.members(expected.nodes);
		expect(board.binding.graph.execution).eql(expected.execution);
		expect(board.binding.graph.values).eql(expected.values);
		const valid = board.binding;
		const replace = board.catalog.find(e => e.node === 'action' && e.operation === lockedChest)!;
		board.selectEntry(replace);
		expect(board.binding).equal(valid);
		expect(board.entryState(replace)).equal('Replace action');
		board.selectEntry(replace, true);
		expect(board.problem).match(/Add the integer input/);
		board.go(board.index - 1);
		expect(board.binding).equal(valid);
		board.go(0);
		expect(board.nodes).empty;
		board.advance(true);
		expect(board.step).equal(-1);
		expect(board.item.binding).undefined;
		board.item.binding = valid;
		const reopened = new Blueprint(cd, hostStub());
		reopened.item = board.item;
		reopened.operations = board.operations;
		reopened.ngOnInit();
		expect(reopened.binding).equal(valid);
	});

	it('keeps the empty opening state when older graph edits expire', () => {
		const board = new Blueprint(cd, hostStub());
		board.item = { id: 'copy', sprite: 'barrel', x: 1, y: 2, label: '', collision: 'sprite', range: 2 };
		board.operations = [lockedChest];
		board.ngOnInit();
		board.selectEntry(board.catalog.find(entry => entry.category === 'Recipe')!);
		for (let i = 0; i < 40; i++) board.input(1 + i % 10);
		expect(board.history).length(32);
		board.go(0);
		expect(board.nodes).empty;
		expect(board.problem).match(/Add a Use event/);
	});

	it('binds a trader to the named operation and module versions when several trades are registered', async () => {
		const editor = new Editor({ mapEditorAccess: { value: { bind: true } }, editor: {} } as any, cd);
		stub(editor, 'draw');
		const market = { type: 'offer', field: 'offer', name: 'Local', id: 'market.trade', version: 2, moduleVersion: 3 } as const;
		editor.operations = [{ ...market, id: 'other.trade' }, market];
		const item = { id: 'copy', sprite: 'barrel', x: 1, y: 2, label: '', range: 2, collision: 'pass' } as const;
		const data = {
			version: 1, kind: 'trader', pack: selectedPack.fingerprint, id: 'post', sprite: 'barrel', label: 'Merchant', range: 3,
			operation: market.id, operationVersion: 2, moduleVersion: 3, offer: { stock: 1, dialogue: 'At the market.' },
		};
		const file = (patch = {}) => ({ files: [{ size: 500, text: async () => JSON.stringify({ ...data, ...patch }) }] } as any);
		editor.select(item);
		for (const wrong of [{ operation: 'other.sale' }, { operation: undefined }, { operationVersion: 1 }, { moduleVersion: 2 }]) {
			await editor.loadTrader(file(wrong));
			expect(editor.selected).eql(item);
			expect(editor.trader).undefined;
		}
		await editor.loadTrader(file());
		expect(editor.selected!.binding).include({ operation: market.id, operationVersion: 2, moduleVersion: 3 });
		editor.resetFields();
		editor.select({ ...item, id: 'copy-2' });
		editor.operations = [editor.operations[0]];
		editor.applyTrader();
		expect(editor.selected!.binding).undefined;
	});

	it('ignores a trader that finishes loading while Logic has an uncommitted edit', async () => {
		const editor = new Editor({ mapEditorAccess: { value: { bind: true } }, editor: {} } as any, cd);
		stub(editor, 'draw');
		editor.operations = [{ type: 'offer', field: 'offer', name: 'Trade', id: 'test.trade' }];
		editor.select({ id: 'copy', sprite: 'barrel', x: 1, y: 2, label: '', range: 2, collision: 'pass' });
		const data = JSON.stringify({
			version: 1, kind: 'trader', pack: selectedPack.fingerprint, id: 'post', sprite: 'barrel', label: 'Merchant', range: 3,
			operation: 'test.trade', operationVersion: 1, moduleVersion: 1, offer: { stock: 1, dialogue: 'Hello' },
		});
		const reading = editor.loadTrader({ files: [{ size: data.length, text: async () => data }] } as any);
		editor.openBlueprint();
		const board = new Logic(cd, hostStub());
		board.item = editor.selected!;
		board.ngOnInit();
		board.selectEntry(board.catalog.find(e => e.key === 'flow.branch')!);
		Object.assign(editor, { board });
		await reading;
		editor.backToMap();
		editor.openBlueprint();
		expect(editor.blueprint).equal('logic');
		expect(editor.pausedLogic).eql(board.binding);
		expect(editor.trader).undefined;
		expect(editor.selected!.binding).undefined;
	});

	it('applies a validated trader twice and keeps overrides separate from the local file', async () => {
		const access = { bind: true };
		const editor = new Editor({ mapEditorAccess: { value: access }, editor: {} } as any, cd);
		stub(editor, 'draw');
		editor.operations = [{ type: 'offer', field: 'offer', name: 'Trade', id: 'test.trade' }];
		const copy = { id: 'copy', sprite: 'barrel', x: 1, y: 2, label: '', range: 2, collision: 'pass' } as const;
		const trader = {
			version: 1, kind: 'trader', pack: selectedPack.fingerprint, id: 'post', sprite: 'barrel', label: 'Merchant', range: 3,
			operation: 'test.trade', operationVersion: 1, moduleVersion: 1,
			offer: { stock: 2, dialogue: 'Here you are.' },
		};
		const file = (data: unknown, size = 500) => ({ files: [{ size, text: async () => JSON.stringify(data) }] } as any);
		editor.select(copy);
		for (const bad of [{ pack: 'stale' }, { sprite: '../other' }, { id: 'bad id' }, { version: 2 },
			{ offer: { ...trader.offer, stock: 0 } }, { extraCode: 'bad' }, { label: 'x'.repeat(49) }]) {
			await editor.loadTrader(file({ ...trader, ...bad }));
			expect(editor.error).not.empty;
			expect(editor.selected).eql(copy);
		}
		await editor.loadTrader(file(trader, 4097));
		expect(editor.trader).undefined;
		await editor.loadTrader(file(trader));
		expect(editor.offer).eql(trader.offer);
		editor.offer!.stock = 1;
		expect(editor.trader!.offer.stock).equal(2);
		editor.resetFields();
		editor.select({ ...copy, id: 'second' });
		editor.applyTrader();
		expect(editor.offer!.stock).equal(2);
		expect(editor.selected).include({ label: 'Merchant', range: 3, id: 'second' });
		editor.resetFields();
		access.bind = false;
		editor.applyTrader();
		expect(editor.pendingObject).false;
	});

	it('edits a copy of the Use arguments and resets them when the author changes the operation', () => {
		const access = { bind: true };
		const editor = new Editor({ mapEditorAccess: { value: access }, editor: {} } as any, cd);
		stub(editor, 'draw');
		editor.operations = [
			{ id: 'core.readSign', type: 'text', name: 'Read sign', field: 'text', maxLength: 96 },
			{ id: 'test.amount', type: 'integer', name: 'Take', field: 'amount', min: 1, max: 5 },
		];
		const original = {
			id: 'copy', sprite: 'barrel', x: 1, y: 2, label: '', collision: 'sprite', range: 2,
			binding: { event: 'entity.interact', operation: 'core.readSign', args: { text: 'Trail' } },
		} as const;
		editor.select(original);
		expect(editor.pendingObject).false;
		editor.selected!.binding!.args.text = 'New text';
		expect(original.binding.args.text).equal('Trail');
		expect(editor.pendingObject).true;
		editor.setOperation('test.amount');
		expect(editor.selected!.binding!.args).eql({ amount: 1 });
		editor.setTool('Terrain');
		expect(editor.pendingObject).true;
		editor.cancel();
		expect(editor.confirmClose).true;
		editor.cancel();
		editor.setOperation('');
		expect(editor.selected!.binding).undefined;
		editor.resetFields();
		access.bind = false;
		expect(editor.locked).true;
		editor.setOperation('');
		expect(editor.selected).eql(original);
		expect(editor.pendingObject).false;
	});

	it('scrolls the editor panel without stepping its focused number or stealing zoom', () => {
		const editor = new Editor({ mapEditorAccess: { value: {} }, editor: {} } as any, cd);
		const panel = { scrollTop: 0, clientHeight: 200 };
		const doc = { activeElement: null as unknown };
		const target = { type: 'number', offsetHeight: 30, closest: () => panel, ownerDocument: doc };
		const preventDefault = stub();
		const event = { target, preventDefault, deltaY: 33, deltaMode: 0, DOM_DELTA_LINE: 1, DOM_DELTA_PAGE: 2 };
		editor.scrollField(event as any);
		doc.activeElement = target;
		editor.scrollField({ ...event, ctrlKey: true } as any);
		editor.scrollField({ ...event, defaultPrevented: true } as any);
		expect(preventDefault.called).false;
		editor.scrollField(event as any);
		expect(preventDefault.calledOnce).true;
		expect(panel.scrollTop).equal(33);
		editor.scrollField({ ...event, deltaMode: 1, deltaY: 2 } as any);
		expect(panel.scrollTop).equal(93);
	});

	it('focuses the grid before the Playtest request and when End playtest disappears', async () => {
		const focus = stub();
		const send = stub().resolves({});
		const editor = new Editor({ mapEditorAccess: { value: {} }, editor: {}, send } as any, cd);
		editor.view = { nativeElement: { focus } } as any;
		stub(editor, 'draw');
		await editor.send({ action: 'playtest' });
		expect(focus.calledOnce && focus.calledBefore(send)).true;
		editor.playing = { x: 4, y: 3 };
		editor.cancel();
		expect(editor.playing).undefined;
		expect(focus.calledTwice).true;
	});

	it('centers a duplicate and protects unapplied fields from a second request', async () => {
		const original = { id: 'source', sprite: 'barrel', x: 2, y: 3, label: '', collision: 'sprite', range: 2 } as const;
		const copy = { ...original, id: 'copy', x: 4 };
		const layout = { width: 16, height: 16, offsetX: 0, offsetY: 0, tiles: [], objects: [original, copy] };
		const send = stub().resolves({ layout, selected: copy.id });
		const editor = new Editor({ mapEditorAccess: { value: { bind: false } }, editor: {}, send } as any, cd);
		stub(editor, 'draw');
		editor.select(original);
		await editor.send({ action: 'duplicate', id: original.id });
		expect(editor.selected).eql(copy);
		expect(editor.center).eql({ x: 4, y: 3 });
		expect(editor.cursor).eql({ x: 4, y: 3 });
		editor.selected!.label = 'Changed';
		await editor.send({ action: 'duplicate', id: copy.id });
		expect(send.calledOnce).true;
		expect(editor.selected!.label).equal('Changed');
		expect(copy.label).equal('');
		editor.selected!.x = 12.5;
		send.resolves({ layout: { ...layout, objects: [original, editor.selected] }, selected: copy.id });
		await editor.send({ action: 'change', object: editor.selected! });
		expect(editor.center).eql({ x: 12.5, y: 3 });
		expect(editor.cursor).eql({ x: 12, y: 3 });
	});

	it('keeps unapplied Use fields until Apply, Reset fields or a confirmed close', async () => {
		const original = { id: 'copy', sprite: 'barrel', x: 2, y: 3, label: '', collision: 'sprite', range: 2 } as const;
		const other = { ...original, id: 'other' };
		const layout = { width: 16, height: 16, offsetX: 0, offsetY: 0, tiles: [], objects: [original, other] };
		const mapEditor = stub().resolves({ layout });
		const editor = new Editor({
			mapEditorAccess: { value: { bind: true } }, editor: {}, send: (fn: Function) => fn({ mapEditor }),
		} as any, cd);
		stub(editor, 'draw');
		editor.layout = layout;
		editor.operations = [{ id: 'core.readSign', type: 'text', name: 'Read sign', field: 'text', maxLength: 96 }];
		editor.select(original);
		editor.setOperation('core.readSign');
		editor.selected!.binding!.args.text = 'Keep this sign';
		editor.setTool('Resize');
		await editor.send({ action: 'previewResize', edge: 'north', regions: 1 });
		editor.cancelResize();
		editor.setTool('Inspect');
		expect(editor.selected!.binding?.args.text).equal('Keep this sign');
		editor.selectById(other.id);
		editor.select(other);
		for (const action of ['undo', 'redo', 'playtest'] as const) await editor.send({ action });
		await editor.send({ action: 'rollback', confirm: true });
		await editor.send({ action: 'remove', id: original.id });
		expect(mapEditor.called).false;
		expect(editor.selected!.id).equal(original.id);
		expect(editor.pendingObject).true;
		mapEditor.resolves({ layout: { ...layout, objects: [editor.selected, other] } });
		await editor.send({ action: 'change', object: editor.selected! });
		expect(mapEditor.calledOnce).true;
		expect(editor.pendingObject).false;
		editor.setOperation('');
		editor.setTool('Terrain');
		expect(editor.tool).equal('Inspect');
		await editor.send({ action: 'undo' });
		expect(editor.pendingObject).true;
		expect(editor.selected!.binding).undefined;
		editor.resetFields();
		expect(editor.selected!.binding!.args).eql({ text: 'Keep this sign' });
		expect(editor.pendingObject).false;
	});

	it('drags the front crown in a pair of overlapping pines by the pointer delta', () => {
		const editor = new Editor({ mapEditorAccess: { value: { bind: true } }, editor: {} } as any, cd);
		stub(editor, 'draw');
		const send = stub(editor, 'send');
		const first = sceneryRoot('base:west', 'pine-stump-tall-0', 10, 12);
		const second = sceneryRoot('base:north', 'pine-stump-tall-0', 12, 10);
		editor.inspectable = [first, second];
		editor.find = 'WEST';
		editor.findObjects();
		expect(editor.matches).eql([first]);
		editor.tool = 'Inspect';
		editor.preview = { objects: new Map(), scriptEntities: new Map(), baseScenery: new Map(editor.inspectable.map(item => [item.id, [
			{ ...item, y: item.y + .7, z: 0, order: 0, bounds: { x: -68, y: -160, w: 136, h: 180 } },
		]])) } as any;
		editor.view = { nativeElement: {
			focus() {}, width: 640, height: 480, getBoundingClientRect: () => ({ left: 0, top: 0, width: 640, height: 480 }),
		} } as any;
		const down = { pointerId: 1, button: 0, clientX: 320, clientY: 210 } as PointerEvent;
		editor.down(down);
		editor.up({ ...down, clientX: 416, clientY: 258 });
		expect(editor.selected).eql(first);
		expect(send.firstCall.args[0]).eql({ action: 'change', object: { ...first, x: 13, y: 14 } });
		editor.openBlueprint();
		expect(editor.blueprint).undefined;
	});

	it('selects a built-in Blueprint on the map without binding or moving its local copy', () => {
		const editor = new Editor({ mapEditorAccess: { value: { bind: true } }, editor: {} } as any, cd);
		stub(editor, 'draw');
		const send = stub(editor, 'send');
		const sign = { id: 'script:west', sprite: 'sign', x: 13.5, y: 15.5, label: 'Blueprint practice',
			collision: 'pass', range: 5, logic: { graph: emptyGraph() } } as const;
		editor.tool = 'Inspect';
		editor.inspectable = [sign];
		editor.preview = { objects: new Map(), baseScenery: new Map(),
			scriptEntities: new Map([[sign.id, { ...sign, z: 0, order: 0 }]]) } as any;
		editor.view = { nativeElement: {
			focus() {}, width: 640, height: 480, getBoundingClientRect: () => ({ left: 0, top: 0, width: 640, height: 480 }),
		} } as any;
		const down = { pointerId: 1, button: 0, clientX: 432, clientY: 372 } as PointerEvent;
		editor.down(down);
		editor.up({ ...down, clientX: 456 });
		expect(editor.selected).eql(sign);
		expect(editor.locked).true;
		expect(send.called).false;
		editor.openBlueprint();
		expect(editor.blueprint).equal('logic');
		editor.finishLogic({ graph: { ...emptyGraph(), nodes: [createLogicNode('use', 'event.use')] } });
		expect(editor.selected).eql(sign);
		expect(editor.pendingObject).false;
	});

	it('keeps planting on the selected field behind Bind and can reset the draft', () => {
		const access = { bind: false };
		const editor = new Editor({ mapEditorAccess: { value: access }, editor: {} } as any, cd);
		stub(editor, 'draw');
		const field = sceneryRoot('base:carrot-field', 'wooden-fence-pole-1', 116, 13);
		const parts = Array(87).fill(fence3(116, 13));
		editor.preview = { scriptEntities: new Map(), scene: { crops: { [field.id]: { name: 'carrots', parts: 83 } } },
			baseScenery: new Map([[field.id, parts]]) } as any;
		editor.select(field);
		expect(editor.crop?.name).equal('carrots');
		expect(editor.partNames).equal('83 parts · Wooden fence · 4 growing');
		expect(editor.locked).true;
		editor.grow(false);
		expect(editor.pendingObject).false;
		access.bind = true;
		editor.grow(false);
		expect(editor.scenery?.fallow).true;
		expect(field.fallow).undefined;
		editor.resetFields();
		expect(editor.pendingObject).false;
		editor.grow(false);
		editor.grow(true);
		expect(editor.pendingObject).false;
	});

	it('locks a moving cat with the whole fence and identifies the attachment', () => {
		const access = { bind: false };
		const editor = new Editor({ mapEditorAccess: { value: access }, editor: {} } as any, cd);
		stub(editor, 'draw');
		const wall = sceneryRoot('base:wall-graveyard', 'stone-wall-beam-v-1', 142, 98);
		const parts = [...Array(8).fill(stoneWallPole1(142, 98)), cat(149, 108)];
		editor.preview = { scriptEntities: new Map(), scene: { holly: { [wall.id]: [] } }, baseScenery: new Map([[wall.id, parts]]) } as any;
		editor.select(wall);
		expect(editor.locked).true;
		expect(editor.partNames).contain('Cat');
		expect(editor.allowSolidTile).false;
		editor.decorate(true);
		expect(editor.scenery?.holly).undefined;
		access.bind = true;
		expect(editor.locked).false;
		editor.decorate(true);
		expect(editor.scenery?.holly).true;
		editor.decorate(false);
		expect(editor.pendingObject).false;
	});

	it('offers Solid tile for the fence alone even when its seasonal trim is visible', () => {
		const editor = new Editor({ mapEditorAccess: { value: { bind: false } }, editor: {} } as any, cd);
		stub(editor, 'draw');
		const fence = sceneryRoot('base:fence-center-west', 'fence-3', 61, 25, undefined, true);
		const parts = [fence3(61, 25), holly(60, 25), holly(62, 25)];
		editor.preview = { scene: {}, baseScenery: new Map([[fence.id, parts]]) } as any;
		editor.select(fence);
		expect(editor.allowSolidTile).true;
	});

	it('summarizes a long wall with lights and keeps duplicates searchable by the original site', () => {
		const editor = new Editor({ mapEditorAccess: { value: { bind: false } }, editor: {} } as any, cd);
		stub(editor, 'draw');
		const wall = sceneryRoot('base:wall-west', 'stone-wall-pole-1', 6, 32);
		const copy = { ...wall, id: 'my-copy' };
		const parts = [...Array(8).fill(stoneWallPole1(6, 32)), lanternOnWall(6, 32)];
		editor.preview = { scriptEntities: new Map(), scene: {}, baseScenery: new Map([[copy.id, parts]]) } as any;
		editor.inspectable = [wall, copy];
		editor.find = 'wall-west';
		editor.findObjects();
		expect(editor.matches).eql([wall, copy]);
		editor.select(copy);
		expect(editor.partNames).equal('9 parts · Stone wall · 1 lantern');
		expect(editor.locked).false;
	});

	it('searches the template name and resets only the registered sign override', () => {
		const access = { bind: false };
		const editor = new Editor({ mapEditorAccess: { value: access }, editor: {} } as any, cd);
		stub(editor, 'draw');
		const sign = { name: 'Welcome', kind: 'text' as const };
		const item = sceneryRoot('base:trail', 'sign', 6, 2, sign);
		editor.preview = { scriptEntities: new Map(), scene: { signs: { [item.id]: sign } } } as any;
		editor.inspectable = [item];
		editor.find = 'welcome';
		editor.findObjects();
		expect(editor.matches).eql([item]);
		editor.select(item);
		expect(editor.locked).true;
		editor.signText('Private');
		expect(editor.scenery?.signText).undefined;
		access.bind = true;
		editor.signText('Visitor');
		expect(editor.pendingObject).true;
		expect(editor.scenery?.signText).equal('Visitor');
		expect(item.signText).undefined;
		editor.signText('');
		expect(editor.pendingObject).false;
		expect(editor.scenery?.range).equal(5);
	});

	it('names the template and losses before changing a draft and cancels without sending', () => {
		const access = { map: 'main', instance: 'private', revision: 3 };
		const editor = new Editor({ mapEditorAccess: { value: access }, editor: {} } as any, cd);
		const send = stub(editor, 'send');
		editor.preview = { scene: { baseWidth: 16, baseHeight: 8 } } as any;
		editor.layout = { width: 24, height: 8, offsetX: 8, offsetY: 0, tiles: [], objects: [], removedScenery: ['base:east'] };
		editor.ask('defaults');
		expect(editor.confirmation!.question).contain('main · private').and.contain('16 × 8').and.contain('hidden scenery (1)');
		editor.cancel();
		expect(editor.confirmation).undefined;
		editor.ask('restore', 'base:east');
		expect(editor.confirmation!.command).eql({ action: 'restore', id: 'base:east', confirm: true });
		editor.cancel();
		expect(send.called).false;
	});

	it('sends one elevation rectangle on release and drops interrupted gestures and blocked footprints', () => {
		const editor = new Editor({ mapEditorAccess: { value: { bind: true } }, editor: {} } as any, cd);
		stub(editor, 'draw');
		const send = stub(editor, 'send');
		const releasePointerCapture = stub();
		const down = { pointerId: 5, button: 0, clientX: 2 * 64 + 2, clientY: 2 * 48 + 2, isTrusted: true } as PointerEvent;
		const end = { ...down, clientX: 6 * 64 + 2, clientY: 4 * 48 + 2 };
		editor.view = { nativeElement: {
			focus() {}, width: 512, height: 384, setPointerCapture() {}, hasPointerCapture: () => true, releasePointerCapture,
			getBoundingClientRect: () => ({ left: 0, top: 0, width: 1024, height: 768 }),
		} } as any;
		const reserved = new Uint8Array(256);
		editor.preview = { reserved } as any;
		editor.layout = { width: 16, height: 16, offsetX: 0, offsetY: 0, objects: [], tiles: [] };
		for (const stop of [() => editor.lost(down), () => editor.lost(), () => editor.cancel(), () => editor.changeZoom(1),
			() => editor.setTerrain('lower'), () => editor.setTool('Inspect')]) {
			editor.setTool('Terrain');
			editor.setTerrain('raise');
			editor.down(down);
			editor.move(end);
			expect(editor.stroke?.label).contain('5 × 3');
			stop();
			expect(editor.stroke).undefined;
			editor.up(end);
			expect(send.called).false;
		}
		expect(releasePointerCapture.callCount).equal(6);
		editor.setTool('Terrain');
		reserved[4 + 16 * 7] = 1;
		editor.down(down);
		editor.move(end);
		expect(editor.stroke?.error).contain('clear');
		editor.up(end);
		expect(send.called).false;
		reserved.fill(0);
		editor.down(end);
		editor.move(down);
		editor.lost({ pointerId: 6 });
		expect(send.called).false;
		editor.up(down);
		editor.up(end);
		expect(send.calledOnce).true;
		expect(send.firstCall.args[0]).eql({ action: 'elevate', version: 1, tool: 'raise', x: 2, y: 2, w: 5, h: 3 });
		editor.setTerrain('paint');
		editor.tile = undefined;
		editor.down(down);
		editor.move(end);
		editor.up(end);
		expect(send.calledTwice).true;
		expect(send.secondCall.args[0]).eql({ action: 'unpaint', x: 2, y: 2, w: 5, h: 3 });
	});

	it('keeps the draft open on rate limit and waits for the acknowledged close before hiding', async () => {
		const mapEditor = stub();
		mapEditor.onFirstCall().resolves({ token: 'fresh' });
		mapEditor.onSecondCall().rejects(new Error('rate limit exceeded'));
		mapEditor.onThirdCall().resolves({});
		const game = {
			mapEditorAccess: { value: { key: 'town', revision: 3 } }, editor: {},
			send: (action: Function) => action({ mapEditor }),
		};
		const editor = new Editor(game as any, cd);
		const closed = stub();
		editor.close.subscribe(closed);
		await editor.send({ action: 'open' });
		await editor.discard();
		expect(closed.called).false;
		expect(editor.error).to.match(/still open/);
		const pending = editor.discard();
		expect(closed.called).false;
		await pending;
		expect(closed.calledOnce).true;
		expect(mapEditor.lastCall.args[0]).eql({ key: 'town', revision: 3, token: 'fresh', action: 'close' });
	});
});
