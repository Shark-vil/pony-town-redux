import '../lib';
import { expect } from 'chai';
import { entityViews } from '../../client/entityViews';
import { createAnEntity } from '../../client/entities';
import { defaultDrawOptions } from '../../client/ponyHelpers';
import { createEntity, getEntityKeys, modeEntities } from '../../common/entities';
import { defaultWorldState, Rect, Season } from '../../common/interfaces';
import { Palette, PaletteSpriteBatch, Sprite } from '../../graphics/interfaces';
import { mockPaletteManager } from '../../graphics/paletteManager';
import { entityBounds } from '../../generated/gameplay';
import { pine_1, pine_2 } from '../../generated/sprites';
import { checkEntityViews } from '../../tools/game-data';
import { checkPine } from '../../modes/expedition/client/entities';

describe('entity views', () => {
	it('keeps the editor wall solid even in flight without drawing it in play', () => {
		const wall = createAnEntity(modeEntities.invisibleWall.type, 1, 7.5, 3.5, {}, mockPaletteManager, defaultWorldState);
		expect(wall.colliders).eql([{ x: -16, y: -12, w: 32, h: 24, tall: true, exact: true }]);
		expect(wall.draw).undefined;
		expect(wall.minimap).undefined;
	});

	it('pairs each visual type with one view and keeps generated bounds in sync', () => {
		const keys = getEntityKeys();
		checkEntityViews(keys);
		expect(() => checkEntityViews([...keys, 'expedition:missing'])).to.throw('Missing entity view: expedition:missing');
		expect(() => checkEntityViews(keys.filter(k => k !== 'pine2'))).to.throw('Unexpected entity view: pine2');
		const expected: { [name: string]: Rect } = {};
		entityViews.forEach((parts, name) => {
			for (const part of parts) {
				if (part.bounds) expected[name] = part.bounds;
			}
		});
		expect(entityBounds).deep.equal(expected);
	});

	it('rejects missing pine layers, mismatched art, palettes and moved origins during generation', () => {
		checkPine(entityBounds);
		expect(() => checkPine(entityBounds, { ...pine_2, shadow: undefined })).to.throw('pine_2');
		expect(() => checkPine(entityBounds, pine_1)).to.throw('pine_2');
		expect(() => checkPine(entityBounds, { ...pine_2, palettes: pine_2.palettes!.slice(0, 2) })).to.throw('winter');
		const key = 'expedition:branch_pine';
		const moved = { ...entityBounds[key]!, x: -9 };
		expect(() => checkPine({ ...entityBounds, [key]: moved })).to.throw(key);
	});

	it('draws the branch pine with the same origin and collision on two seasonal clients', () => {
		const create = () => createAnEntity(modeEntities.branchPine.type, 5, 18, 20, {}, mockPaletteManager, { season: Season.Summer });
		const first = create();
		const second = create();
		const draw = (pine: typeof first) => {
			const calls: unknown[] = [];
			pine.draw!({
				drawSprite(sprite: Sprite, _color: number, palette: Palette, x: number, y: number) {
					calls.push([sprite, palette.colors, x, y]);
				},
			} as PaletteSpriteBatch, defaultDrawOptions);
			return calls;
		};
		expect(first.bounds).deep.equal({ x: -10, y: -35, w: 21, h: 38 });
		expect(first.collidersBounds).deep.equal({ x: -3, y: -2, w: 6, h: 4 });
		expect(second.colliders).deep.equal(first.colliders);
		for (const [season, index] of [[Season.Summer, 0], [Season.Autumn, 1], [Season.Winter, 2], [Season.Spring, 0]]) {
			first.prepareSeason!(season);
			second.prepareSeason!(season);
			const calls = draw(first);
			expect(draw(second)).deep.equal(calls);
			expect(calls).length(2);
			expect(calls[1]).deep.equal([pine_2.color, pine_2.palettes![index], 566, 445]);
		}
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
