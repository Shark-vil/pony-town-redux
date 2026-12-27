import { expect } from 'chai';
import { edgeMarker, mapView } from '../../client/minimap';

describe('Minimap projection', () => {
	const map = { width: 160, height: 160 };
	it('fits the whole map without stretching in a wide view', () => {
		expect(mapView(600, 320, map, { x: 10, y: 10 }, 1)).deep.equal({ scale: 2, left: 140, top: 0 });
	});
	it('follows the player and stops at terrain edges', () => {
		expect(mapView(200, 200, map, { x: 80, y: 80 }, 2)).deep.equal({ scale: 2.5, left: -100, top: -100 });
		expect(mapView(200, 200, map, { x: 0, y: 160 }, 2)).deep.equal({ scale: 2.5, left: 0, top: -200 });
	});
	it('preserves direction while keeping arrows inside the viewport', () => {
		const pin = edgeMarker(300, 150, 200, 100);
		expect(pin.edge).true;
		expect(pin.x).equal(180);
		expect(pin.y).equal(90);
		expect(edgeMarker(100, 50, 200, 100).edge).false;
	});
});
