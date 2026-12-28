import '../lib';
import { expect } from 'chai';
import { isKeyEventInvalid } from '../../client/input/keyboard';
import { handleDrag } from '../../components/shared/directives/agDrag';

describe('Browser input events', () => {
	it('reserves keyboard input for focused form fields in the game and tools', () => {
		const reserved = (tagName: string) => isKeyEventInvalid({ target: { tagName } } as any);
		for (const field of ['INPUT', 'textarea', 'SELECT']) expect(reserved(field)).true;
		for (const target of ['CANVAS', 'button', 'div']) expect(reserved(target)).false;
		expect(isKeyEventInvalid({ target: null } as KeyboardEvent)).not.ok;
	});

	for (const source of ['mouse', 'pointer', 'touch']) {
		it(`tracks a ${source} drag and ends at its final position`, () => {
			const previous = (global as any).window;
			const events = new EventTarget();
			const element = new EventTarget();
			const positions: any[] = [];
			const touch = source === 'touch';
			const point = (type: string, pageX: number, pageY: number) => {
				const position = { pageX, pageY };
				return Object.assign(new Event(source + type), touch ? { touches: [position] } : { ...position, button: 1 });
			};
			(global as any).window = Object.assign(events, { navigator: { pointerEnabled: source === 'pointer' } });
			try {
				const stop = handleDrag(element as HTMLElement, e => positions.push([e.type, e.x, e.y, e.dx, e.dy]));
				element.dispatchEvent(point(touch ? 'start' : 'down', 12, 19));
				events.dispatchEvent(point('move', 17, 9));
				if (touch) {
					events.dispatchEvent(Object.assign(new Event('touchend'), { touches: [] }));
				} else {
					events.dispatchEvent(Object.assign(new Event(source + 'up'), { button: 0 }));
					events.dispatchEvent(point('up', 18, 10));
				}
				stop();
				events.dispatchEvent(point('move', 0, 0));
				element.dispatchEvent(point(touch ? 'start' : 'down', 0, 0));

				expect(positions).deep.equal([
					['start', 12, 19, 0, 0],
					['drag', 17, 9, 5, -10],
					touch ? ['end', 17, 9, 5, -10] : ['end', 18, 10, 6, -9],
				]);
			} finally {
				(global as any).window = previous;
			}
		});
	}
});
