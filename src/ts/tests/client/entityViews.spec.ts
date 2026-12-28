import '../lib';
import { expect } from 'chai';
import { entityViews } from '../../client/entityViews';
import { createAnEntity } from '../../client/entities';
import { createEntity, getEntityKeys } from '../../common/entities';
import { defaultWorldState, Rect } from '../../common/interfaces';
import { mockPaletteManager } from '../../graphics/paletteManager';
import { entityBounds } from '../../generated/gameplay';

describe('entity views', () => {
	it('pairs each visual type with one view and keeps generated bounds in sync', () => {
		// Ponies have a separate renderer. Direction markers, triggers and colliders are logical entities.
		const logical = /^(null$|pony$|trigger-|collider-|direction-sign-.*-\d+$)/;
		const names = getEntityKeys().filter(key => !logical.test(key));
		expect(Array.from(entityViews.keys()).sort()).deep.equal(names.sort());
		const expected: { [name: string]: Rect } = {};
		entityViews.forEach((parts, name) => {
			for (const part of parts) {
				if (part.bounds) expected[name] = part.bounds;
			}
		});
		expect(entityBounds).deep.equal(expected);
	});

	it('keeps drawing, light and animation state out of gameplay factories', () => {
		getEntityKeys().forEach((name, type) => {
			if (!type) return;
			const entity = createEntity(type, 1, 2, 3, {}, defaultWorldState);
			expect(entity, name).not.to.have.any.keys(
				'draw', 'drawLight', 'drawLightSprite', 'palettes', 'update', 'coverBounds', 'prepareSeason', 'casterHeight',
				'depth', 'triggerOn'
			);
			const visible = createAnEntity(type, 1, 2, 3, {}, mockPaletteManager, defaultWorldState);
			expect(visible.depth, name).equal(0);
			expect(visible.triggerOn, name).equal(entity.triggerBounds ? false : undefined);
			if (!entityViews.has(name)) return;
			const render = name === 'xmas-lights' ? visible.drawLightSprite : name === 'xmas-light' ? visible.drawLight : visible.draw;
			expect(render, name).to.be.a('function');
			expect(visible.bounds, name).deep.equal(entity.bounds);
			expect(visible.colliders, name).deep.equal(entity.colliders);
			expect(visible.options, name).deep.equal(entity.options);
		});
	});
});
