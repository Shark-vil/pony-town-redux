import '../lib';
import { expect } from 'chai';
import { Subject } from 'rxjs';
import { entity, mock } from '../mocks';
import { createCanvas } from '../../client/canvasUtils';
import { PonyTownGame } from '../../client/game';
import { createCamera } from '../../common/camera';
import { PONY_TYPE } from '../../common/constants';
import { EntityPlayerState } from '../../common/interfaces';
import { StorageService } from '../../components/services/storageService';
import { edgeMarker, mapView } from '../../client/minimap';

describe('Minimap projection', () => {
	const map = { width: 160, height: 160 };
	it('draws only visible nearby ponies and keeps the local marker when disabled', () => {
		const bounds = { x: 0, y: 0, w: 12, h: 12 };
		const player = entity(1, 4, 4, PONY_TYPE, { bounds });
		const entitiesDrawable = [
			player, entity(2, 1, 1, PONY_TYPE, { bounds }),
			entity(3, 2, 2, PONY_TYPE, { bounds, playerState: EntityPlayerState.Hidden }),
			entity(4, 8, 8, PONY_TYPE, { bounds }),
		];
		const onFrame = new Subject<void>();
		const game = mock(PonyTownGame, { player, onFrame, camera: createCamera(), map: { entitiesDrawable } });
		const globals = global as any;
		const previous = { document: globals.document, KeyboardEvent: globals.KeyboardEvent };
		try {
			globals.KeyboardEvent = Event;
			const { MinimapBox } = require('../../components/shared/minimap-box/minimap-box') as
				typeof import('../../components/shared/minimap-box/minimap-box');
			globals.document = { createElement: () => createCanvas(1, 1) };
			for (const nearby of [true, false]) {
				const box = new MinimapBox(game, new StorageService());
				box.map = { width: 160, height: 160, visible: true, data: new Uint32Array(160 * 160) };
				box.prefs.nearby = nearby;
				box.compactZoom = 1;
				const canvas = Object.assign(createCanvas(1600, 1600), { clientWidth: 1600, clientHeight: 1600 });
				box.view = { nativeElement: canvas };
				box.ngAfterViewInit();
				onFrame.next();
				box.ngOnDestroy();
				const alpha = (x: number) => canvas.getContext('2d')!.getImageData(x, x, 1, 1).data[3];
				expect(alpha(10)).equal(nearby ? 255 : 0);
				expect(alpha(20)).equal(0);
				expect(alpha(40)).equal(255);
				expect(alpha(80)).equal(0);
			}
		} finally {
			Object.assign(globals, previous);
		}
	});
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
		expect(edgeMarker(9, 50, 200, 100).edge).false;
	});
});
