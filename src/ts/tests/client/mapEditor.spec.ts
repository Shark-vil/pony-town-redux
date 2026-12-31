import '../lib';
import { expect } from 'chai';
import { stub } from 'sinon';
import { lockedChest } from '../../modes/expedition/shared/reward';
import { useGraph } from '../../common/blueprint';
import { selectedPack } from '../../generated/pack';
import type { BlueprintEditor } from '../../components/shared/map-editor/blueprint-editor';
import type { MapEditor } from '../../components/shared/map-editor/map-editor';

describe('Map editor', () => {
	const globals = global as any;
	const { KeyboardEvent } = globals;
	const cd = { markForCheck: stub() } as any;
	const hostStub = () => ({ nativeElement: { querySelector: () => undefined } }) as any;
	let Editor: typeof MapEditor;
	let Blueprint: typeof BlueprintEditor;
	try {
		// Angular emits the constructor of the keydown event in its decorator metadata.
		globals.KeyboardEvent = Event;
		Blueprint = require('../../components/shared/map-editor/blueprint-editor').BlueprintEditor;
		Editor = require('../../components/shared/map-editor/map-editor').MapEditor;
	} finally {
		globals.KeyboardEvent = KeyboardEvent;
	}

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
		expect(board.problem).match(/actor/);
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

	it('steps a delayed graph by its edges and runs chest examples without a live connection', async () => {
		const board = new Blueprint(cd, hostStub());
		board.item = { id: 'copy', sprite: 'barrel', x: 1, y: 2, label: 'Chest', collision: 'sprite', range: 2 };
		board.operations = [lockedChest];
		board.ngOnInit();
		board.selectEntry(board.catalog.find(e => e.category === 'Recipe')!);
		board.input(3);
		board.toggle('values', board.ports.values[2]);
		board.delay(2);
		expect(board.problem).includes('action.wood');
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
		expect(board.nodes[2].inputs.map(p => p.label)).eql(['Run', 'actor', 'target', 'amount']);
		expect(board.position('use').x < board.position('action').x).true;
		const before = JSON.stringify(board.binding);
		board.nodeKey({ key: 'ArrowRight', shiftKey: false, preventDefault() {} } as any, 'use');
		expect(board.position('use').x).equal(8);
		expect(JSON.stringify(board.binding)).equal(before);

		board.pinActivate('use.next');
		expect(board.linkable('action.exec')).true;
		expect(board.linkable('action.actor')).false;
		board.pinActivate('action.exec');
		expect(board.problem).match(/use\.next/);
		board.pinActivate('action.exec');
		board.pinActivate('use.next');
		expect(board.problem).undefined;
		board.connect('use.actor', 'action.target');
		expect(board.error).match(/not part of Use v1/);
		expect(board.problem).undefined;
		board.disconnect(['input.value', 'action.amount']);
		expect(board.problem).match(/input\.value/);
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
