import '../lib';
import { expect } from 'chai';
import { stub } from 'sinon';
import { Action } from '../../common/interfaces';
import { BuildBox } from '../../components/shared/build-box/build-box';

describe('Building shortcuts', () => {
	const globals = global as any;
	const { KeyboardEvent, PointerEvent, MouseEvent } = globals;
	let prototype: BuildBox;
	try {
		// Angular's emitted decorator metadata references DOM event constructors in Node.
		globals.KeyboardEvent = globals.PointerEvent = globals.MouseEvent = Event;
		prototype = require('../../components/shared/build-box/build-box').BuildBox.prototype;
	} finally {
		Object.assign(globals, { KeyboardEvent, PointerEvent, MouseEvent });
	}

	let originalDocument: Document;
	const body = { classList: { contains: stub() } };
	const canvas = {};
	const menu = stub();
	const actions: Action[] = [];
	let box: BuildBox;
	const toggle = (expanded: boolean) => ({
		tagName: 'BUTTON',
		getAttribute: (key: string) => key === 'aria-expanded' ? String(expanded) : null,
	});

	beforeEach(() => {
		originalDocument = globals.document;
		box = Object.create(prototype);
		body.classList.contains.returns(false);
		menu.returns(null);
		globals.document = { body, getElementById: () => canvas, querySelector: menu };
		actions.length = 0;
		box.game = {
			canBuild: true,
			send: (send: Function) => send({ action: (action: Action) => actions.push(action) }),
		} as any;
		box.open = false;
	});

	afterEach(() => {
		globals.document = originalDocument;
	});

	function press(target: object, code: string, options = {}) {
		const event = { target, code, key: code, preventDefault: stub(), stopPropagation: stub(), ...options };
		box.keydown(event as any);
		return event.preventDefault.called;
	}

	it('sends one undo and redo with a closed menu button focused, even with the catalog closed', () => {
		const button = toggle(false);
		expect(press(button, 'KeyZ')).true;
		press(button, 'KeyZ', { repeat: true });
		box.open = true;
		expect(press(button, 'KeyY')).true;
		press(button, 'KeyY', { repeat: true });
		expect(actions).eql([Action.UndoBuild, Action.RedoBuild]);
	});

	it('accepts normal game targets and blocks edits behind an open menu after a click on its heading', () => {
		expect(press(body, 'KeyZ')).true;
		expect(press(canvas, 'KeyY')).true;
		menu.returns({});
		expect(press(body, 'KeyZ')).false;
		expect(press(canvas, 'KeyY')).false;
		expect(press(toggle(false), 'KeyZ')).false;
		expect(actions).eql([Action.UndoBuild, Action.RedoBuild]);
	});

	it('returns shortcuts to the map after clicking it with search or another control focused', () => {
		for (const tagName of ['INPUT', 'SELECT', 'BUTTON']) {
			const control = { tagName, getAttribute: () => null, closest: () => null, blur: () => globals.document.activeElement = body };
			globals.document.activeElement = control;
			expect(press(control, 'KeyZ')).false;
			box.dismissPicker({ target: canvas } as PointerEvent);
			expect(press(globals.document.activeElement, 'KeyZ')).true;
			expect(press(globals.document.activeElement, 'KeyY')).true;
		}
	});

	it('leaves navigation, text input, open menus and dialogs alone', () => {
		const button = toggle(false);
		for (const key of ['Tab', 'Space', 'Enter', 'Escape']) expect(press(button, key)).false;
		for (const tagName of ['INPUT', 'TEXTAREA', 'SELECT']) expect(press({ tagName }, 'KeyZ')).false;
		expect(press(toggle(true), 'KeyZ')).false;
		for (const key of ['ctrlKey', 'shiftKey', 'metaKey', 'altKey', 'defaultPrevented', 'isComposing'])
			expect(press(button, 'KeyZ', { [key]: true })).false;
		body.classList.contains.returns(true);
		expect(press(button, 'KeyY')).false;
		body.classList.contains.returns(false);
		box.slotMap = {} as any;
		expect(press(button, 'KeyZ')).false;
		expect(actions).empty;
	});
});
