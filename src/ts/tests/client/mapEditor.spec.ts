import '../lib';
import { expect } from 'chai';
import { stub } from 'sinon';
import type { MapEditor } from '../../components/shared/map-editor/map-editor';

describe('Map editor dismissal', () => {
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
