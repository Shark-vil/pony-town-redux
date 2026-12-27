import '../lib';
import { expect } from 'chai';
import { createBuildingActions, deserializeActions, serializeActions, useAction } from '../../client/buttonActions';
import { wallSection } from '../../client/playerActions';
import { TileType } from '../../common/interfaces';

describe('Saw selection', () => {
	it('snaps a click to the nearest side and a drag to the dominant axis in either direction', () => {
		const a = { x: 14.9, y: 13.3 };
		const b = { x: 10.1, y: 13.2 };
		expect(wallSection(a, a)).deep.equal({ x: 15, y: 13, type: TileType.WallV, length: 1 });
		expect(wallSection(a, b)).deep.equal({ x: 10, y: 13, type: TileType.WallH, length: 5 });
		expect(wallSection(b, a)).deep.equal(wallSection(a, b));
		expect(wallSection(a, { x: 15.1, y: 9.4 })).deep.equal({ x: 15, y: 9, type: TileType.WallV, length: 5 });
	});
});

describe('Building actions', () => {
	it('restores fence and season shortcuts and only equips them on editable maps', () => {
		const slots = createBuildingActions().map(action => ({ action }));
		const restored = deserializeActions(serializeActions(slots));
		expect(restored).deep.equal(slots);
		const modes: string[] = [];
		const game = { builder: { object: (mode: string) => modes.push(mode), removeWall: () => modes.push('remove-wall') } };
		for (const canBuild of [false, true]) {
			for (const id of ['rotate-fence', 'object-season', 'remove-walls']) {
				const slot = restored.find(s => s.action && s.action.type === 'action' && s.action.action === id)!;
				useAction({ ...game, canBuild } as any, slot.action);
			}
			expect(modes).deep.equal(canBuild ? ['rotate', 'season', 'remove-wall'] : []);
		}
	});
});
