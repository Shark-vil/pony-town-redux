import '../lib';
import { expect } from 'chai';
import { cover, elevate, elevationPlan, validElevation } from '../../common/elevation';
import { getEntityKeys } from '../../common/entities';
import { EDITOR_COPY_LIMIT, EDITOR_PAINT_LIMIT, EditorLayout, ElevationStroke } from '../../common/mapEditor';

describe('Elevation mask', () => {
	const empty: EditorLayout = { width: 24, height: 24, offsetX: 0, offsetY: 0, objects: [], tiles: [] };
	function stroke(layout: EditorLayout, tool: ElevationStroke['tool'], x: number, y: number, w = 1, h = 1) {
		const next = elevate(layout, { action: 'elevate', version: 1, x, y, w, h, tool });
		if (typeof next === 'string') throw new Error(next);
		expect(validElevation(next)).true;
		return next;
	}
	function pieces(layout: EditorLayout) {
		const plan = elevationPlan(layout);
		expect(plan.error).empty;
		return plan.edges.map(e => [getEntityKeys()[e.type], e.x, e.y]);
	}

	it('merges strokes in either order and replaces internal walls with an unbroken top', () => {
		const left = stroke(empty, 'raise', 2, 4, 3, 5);
		const joined = stroke(left, 'raise', 5, 4, 3, 5);
		expect(joined).eql(stroke(stroke(empty, 'raise', 5, 4, 3, 5), 'raise', 2, 4, 3, 5));
		expect(joined).eql(stroke(empty, 'raise', 2, 4, 6, 5));
		expect(pieces(left)).deep.include(['cliff-top-e', 4.5, 5]);
		const edges = pieces(joined);
		expect(edges).not.deep.include(['cliff-top-e', 4.5, 5]);
		expect(edges).deep.include.members([['cliff-top-nw', 2.5, 4], ['cliff-top-ne', 7.5, 4],
			['cliff-sw', 2.5, 8], ['cliff-se', 7.5, 8], ['cliff-s2', 4.5, 9]]);
		expect(stroke(joined, 'lower', 5, 4, 3, 5)).eql(left);
		expect(stroke(left, 'lower', 2, 4, 3, 5)).eql(empty);
	});

	it('shortens south walls before holes, generates a concave edge and reopens the filled area', () => {
		const block = stroke(empty, 'raise', 4, 1, 10, 10);
		for (const h of [1, 2, 3, 5]) {
			const hole = stroke(block, 'lower', 6, 3, 6, h);
			const edges = pieces(hole);
			expect(edges).deep.include(['cliff-top-n', 8.5, 3 + h]);
			expect(edges).deep.include(['cliff-top-e', 5.5, 3]);
			expect(edges).deep.include(['cliff-top-w', 12.5, 3]);
			expect(edges).deep.include([h >= 3 ? 'cliff-s2' : 'cliff-top-sb', 8.5, 3]);
			if (h === 2) expect(edges).deep.include(['cliff-bot-sb', 8.5, 4]);
			expect(stroke(hole, 'raise', 6, 3, 6, h)).eql(block);
		}
	});

	it('does not wrap horizontal neighbours, place outside the map or close the step with a new wall', () => {
		const borders = stroke(stroke(empty, 'raise', 23, 0), 'raise', 0, 1);
		expect(pieces(borders)).deep.include.members([['cliff-top-e', 23.5, 0], ['cliff-top-w', .5, 1]]);
		for (const y of [20, 21, 22, 23]) {
			const plan = elevationPlan(stroke(empty, 'raise', 21, y, 3));
			expect(plan.edges.every(e => e.x < 24 && e.y < 24)).true;
			expect([...plan.occupied].every(n => n >= 0 && n < 24 * 24)).true;
		}
		const step = stroke(stroke(empty, 'raise', 2, 8, 5, 4), 'step', 4, 8);
		expect(pieces(step)).not.deep.include(['cliff-top-n', 4.5, 8]);
		expect(elevationPlan(stroke(step, 'raise', 4, 5)).error).contain('north');
		expect(stroke(step, 'raise', 4, 7).steps).undefined;
		expect(stroke(step, 'step', 4, 8).steps).undefined;
		expect(() => stroke(empty, 'step', 0, 0)).to.throw(/north/);
	});

	it('refuses an opening too narrow to walk through', () => {
		const column = stroke(empty, 'raise', 2, 4, 1, 3);
		const passage = stroke(column, 'step', 2, 4);
		expect(elevationPlan(passage).error).contain('wide');
	});

	it('uses the same occupied cell for a sub-pixel copy and its rounded position', () => {
		const covered: number[] = [];
		cover(empty, { x: 9.5, y: 2.99, w: 0, h: 0 }, n => covered.push(n));
		expect(covered).eql([9 + 2 * empty.width]);
	});

	it('validates sorted unique indices, quotas and request bounds before constructing a draft', () => {
		for (const raised of [[], [1, 1], [1, 0], [1.5], [-1], [576], [Infinity]])
			expect(validElevation({ ...empty, raised })).false;
		expect(validElevation({ ...empty, raised: [30], steps: [32] })).false;
		expect(validElevation({ ...empty, raised: [0, 24], steps: [24] })).false;
		expect(() => stroke(empty, 'raise', 0, 0, 13, 12)).to.throw(/144/);
		expect(() => stroke(empty, 'raise', 23, 23, 2)).to.throw(/inside/);
		expect(() => stroke({ ...empty, tiles: Array(EDITOR_PAINT_LIMIT).fill([0, 0, 1]) }, 'raise', 0, 0)).to.throw(/limit/);
		const raised = Array.from({ length: 60 }, (_, i) => i * 2);
		const plan = elevationPlan({ ...empty, raised: raised.map(n => n % 24 + Math.floor(n / 24) * 96) });
		expect(plan.error).contain('object limit');
		expect(plan.edges.length).at.most(EDITOR_COPY_LIMIT + 5);
	});
});
