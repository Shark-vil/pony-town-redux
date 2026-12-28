import '../lib';
import { expect } from 'chai';
import { Key } from '../../client/input/input';
import { InputManager } from '../../client/input/inputManager';

describe('InputManager', () => {
	it('reports a short click for one frame and never repeats a held press', () => {
		const input = new InputManager();
		const button = Key.MOUSE_BUTTON1;
		input.setValue(button, 1);
		input.setValue(button, 0);
		expect(input.isPressed(button)).false;
		expect(input.wasPressed(button)).true;
		input.end();
		expect(input.wasPressed(button)).false;

		input.setValue(button, 1);
		expect(input.wasPressed(button)).true;
		input.end();
		expect(input.isPressed(button)).true;
		expect(input.wasPressed(button)).false;
	});
});
