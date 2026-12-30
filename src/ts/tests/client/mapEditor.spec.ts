import '../lib';
import { expect } from 'chai';
import { stub } from 'sinon';
import type { MapEditor } from '../../components/shared/map-editor/map-editor';

describe('Map editor', () => {
	const globals = global as any;
	const { KeyboardEvent } = globals;
	let Editor: typeof MapEditor;
	try {
		// Angular emits the constructor of the keydown event in its decorator metadata.
		globals.KeyboardEvent = Event;
		Editor = require('../../components/shared/map-editor/map-editor').MapEditor;
	} finally {
		globals.KeyboardEvent = KeyboardEvent;
	}

	it('edits a copy of the Use arguments and resets them when the author changes the operation', () => {
		const access = { bind: true };
		const editor = new Editor({ mapEditorAccess: { value: access }, editor: {} } as any);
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
		} as any);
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
		const editor = new Editor(game as any);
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
