import '../lib';
import { expect } from 'chai';
import { createBuildingActions, deserializeActions, serializeActions, useAction } from '../../client/buttonActions';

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
