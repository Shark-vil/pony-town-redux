import '../lib';
import { expect } from 'chai';
import { Key } from '../../client/input/input';
import { InputManager } from '../../client/input/inputManager';

describe('InputManager', () => {
	it('stops held movement and ignores gameplay while the map editor owns input', () => {
		const input = new InputManager();
		let uses = 0;
		input.onPressed(Key.KEY_E, () => uses++);
		input.setValue(Key.LEFT, 1);
		expect(input.axisX).equal(-1);
		input.suspended = true;
		input.setValue(Key.KEY_E, 1);
		input.setValue(Key.KEY_A, 1);
		input.setValue(Key.GAMEPAD_AXIS1_Y, 1);
		input.addValue(Key.MOUSE_WHEEL_Y, 1);
		expect([input.axisX, input.axisY, input.wheelY, uses]).eql([0, 0, 0, 0]);
		expect(input.wasPressed(Key.LEFT)).false;
		input.suspended = false;
		input.setValue(Key.KEY_E, 1);
		input.setValue(Key.RIGHT, 1);
		expect([input.axisX, uses]).eql([1, 1]);
	});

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
