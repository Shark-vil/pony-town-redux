import '../lib';
import { expect } from 'chai';
import {
	exportSpriteProject, exportSpriteProjectSource, MAX_SPRITE_PROJECT_BYTES, parseSpriteProject, projectColliders, SpriteProjectAtlas,
} from '../../client/spriteProject';

const atlas: SpriteProjectAtlas = key => {
	switch (key) {
		case 'bench_1': return { paletteCount: 2, source: 'static' };
		case 'boat_wake': return { paletteCount: 1, frames: 4, source: 'animated' };
		case 'bare_sprite': return { paletteCount: 1 };
		default: return undefined;
	}
};

const reference = {
	version: 3,
	sprite: { name: 'bench_1', kind: 'shadowPalette', index: 7137, sheet: 1, paletteIds: [84], shadowIndex: 7138 },
	ox: 37, oy: 20, palette: 1, fps: 8,
	varName: 'studioBench', strName: 'studio-bench', regType: 'doodad', selectedBox: 'footprint',
	gameFunctions: [], extraCode: [],
	boxes: [
		{
			id: 'footprint', type: 'colliderRect', x: -8, y: -4, w: 16, h: 6,
			tall: false, exact: true, stepsCount: 2, interactRange: 3, itemType: '',
		},
		{ id: 'arm', type: 'colliderRound', x: 5, y: -4, w: 10, h: 6, stepsCount: 2, exact: false },
		{ id: 'seat', type: 'interact', x: -6, y: 0, w: 12, h: 6, interactRange: 3.5, tall: true },
	],
};

const parse = (fields: object = {}) => parseSpriteProject(JSON.stringify({ ...reference, ...fields }), atlas);

describe('Studio sprite project', () => {
	it('round-trips reference geometry, flight, origins, palette and provenance using local atlas metadata', () => {
		const draft = parse({ sprite: { ...reference.sprite, index: 1, paletteIds: [7] } });
		expect(draft).to.include({
			version: 1, provenance: 'sprite-editor-v3', spriteKey: 'bench_1',
			name: 'studio-bench', ox: 37, oy: 20, palette: 1, fps: 8,
		});
		expect(draft.boxes[0]).to.include({ id: 'footprint', tall: false, exact: true });
		expect(draft.boxes[1]).to.include({ type: 'colliderRound', stepsCount: 2, tall: true });
		expect(draft.boxes[2]).to.include({ type: 'interact', interactRange: 3.5 });
		const serialized = exportSpriteProject(draft, atlas);
		expect(serialized).not.to.include('shadowIndex');
		expect(parseSpriteProject(serialized, atlas)).to.deep.equal(draft);
	});

	it('keeps invisible regions independent of artwork without treating an unknown sprite as invisible', () => {
		const draft = parse({ sprite: null, palette: 0, strName: 'market:gate', boxes: [
			{ id: 'door', type: 'zone', x: -32, y: -6, w: 64, h: 12, tall: true },
		] });
		expect(draft.spriteKey).null;
		const none = () => undefined;
		expect(parseSpriteProject(exportSpriteProject(draft, none), none)).deep.equal(draft);
		const { view, catalog } = exportSpriteProjectSource(draft, none);
		expect(view).to.contain('spriteParts([]').and.not.contain('generated/sprites');
		expect(catalog).to.contain('mixTrigger(-32, -6, 64, 12, true)');
		expect(() => parse({ sprite: undefined })).to.throw('sprite');
		expect(() => exportSpriteProjectSource({ ...draft, spriteKey: 'missing', hidden: true }, none)).to.throw('spriteKey');
	});

	it('reads typed version 3 grips, order and lights independently of display preferences', () => {
		const preview = {
			mode: 'bat', playing: true, time: 1.25, season: 4, night: .75, floor: 'grass', showGrip: false, pose: 'trot',
			signWest: '0,1', signEast: '2', water: false, fly: true, itemScale: 2, animation: 1, spriteIndex: 0,
		};
		const light = { color: 0xffca73ff, dx: 14, dy: 26, w: 80, h: 60 };
		const pickable = { x: 4, y: -1, batGrip: { x: 5, y: -2 } };
		const behavior = { order: -3, pickable, light };
		const draft = parse({ behavior, engineSource: null, preview });
		expect(draft.grip).deep.equal({ x: 4, y: -1, batX: 5, batY: -2 });
		expect(draft.order).equal(-3);
		expect(draft.light).deep.equal({ x: -14, y: -26, radius: 40, color: '#ffca73', glow: false });
		expect(draft).deep.equal(parse({ behavior }));
		expect(parseSpriteProject(exportSpriteProject(draft, atlas), atlas)).deep.equal(draft);
		for (const bad of [
			{ mode: 'play()' }, { floor: '../stone' }, { night: 1.1 }, { time: {} }, { signNorth: 'x()' },
			{ showGrip: 'true' }, { debug: false }, { pose: 'unknown' }, { animation: 20 },
		]) expect(() => parse({ preview: bad })).to.throw('preview');
		for (const bad of [
			{ light: { ...light, h: 1 } }, { light: { ...light, color: 0xff00ff80 } }, { order: 128 }, { flags: 1 },
			{ pickable: { ...pickable, batGrip: { x: 0, y: '1' } } }, { script: '' },
		]) expect(() => parse({ behavior: bad })).to.throw('behavior');
	});

	it('exports only the automatic switch for a bounded light and rejects untyped flags', () => {
		const light = { color: 0xffca73ff, dx: 14, dy: 26, w: 80, h: 60 };
		const draft = parse({ behavior: { light, autoLight: true } });
		expect(parseSpriteProject(exportSpriteProject(draft, atlas), atlas)).to.deep.equal(draft);
		const source = exportSpriteProjectSource(draft, atlas);
		expect(source.catalog).to.contain('base.flags |= EntityFlags.OnOff');
		expect(source.view).not.to.contain('EntityFlags');
		const fixed = parse({ behavior: { light, autoLight: false } });
		expect(exportSpriteProjectSource(fixed, atlas).catalog).not.to.contain('OnOff');
		expect(() => parse({ behavior: { autoLight: true } })).to.throw('autoLight');
		for (const autoLight of ['EntityFlags.Light', 1, null, {}]) {
			expect(() => parse({ behavior: { light, autoLight } })).to.throw('autoLight');
			expect(() => parseSpriteProject(JSON.stringify({ ...draft, autoLight }), atlas)).to.throw('autoLight');
		}
	});

	it('keeps bounded vertical motion in the client view and refuses expressions in either project format', () => {
		const bobbing = { fps: 6, values: [0, -1, -2, -1] };
		const draft = parse({ behavior: { bobbing } });
		expect(draft.bobbing).to.deep.equal(bobbing);
		expect(parseSpriteProject(exportSpriteProject(draft, atlas), atlas)).to.deep.equal(draft);
		const { catalog, view } = exportSpriteProjectSource(draft, atlas);
		expect(view).to.include('bobbing: { fps: 6, values: [0, -1, -2, -1] }');
		expect(catalog).not.to.include('bobbing');
		for (const bad of [
			{ ...bobbing, fps: 0 }, { ...bobbing, fps: 61 }, { ...bobbing, run: 'bad' },
			...[[17], [-17], [1.1], ['0]; code()'], 'WATER_HEIGHT', [], Array(33).fill(0)].map(values => ({ fps: 6, values })),
		]) {
			expect(() => parse({ behavior: { bobbing: bad } })).to.throw('bobbing');
			expect(() => exportSpriteProjectSource({ ...draft, bobbing: bad } as any, atlas)).to.throw('bobbing');
		}
	});

	it('uses the same bounded slope masks in the preview, project and exported source', () => {
		const types = ['taperColliderSE', 'taperColliderSW', 'taperColliderNW', 'taperColliderNE',
			'skewColliderNW', 'skewColliderNE', 'triangleColliderNW', 'triangleColliderNE'];
		const shapes = types.map(type => ({ id: type, type, x: -8, y: -2, w: 16, h: 4, tall: false }));
		const area = { id: 'edge', type: 'bounds', x: -7, y: -5, w: 14, h: 10 };
		const draft = parse({ boxes: [...shapes, area] });
		const revived = parseSpriteProject(exportSpriteProject(draft, atlas), atlas);
		expect(revived).deep.equal(draft);
		const mask = projectColliders(revived.boxes);
		expect(mask.length).equal(32);
		expect(mask.filter((_, i) => i % 4 === 0).map(r => [r.x, r.w])).deep.equal([
			[6, 2], [-8, 2], [-8, 14], [-6, 14], [-10, 16], [-6, 16], [-10, 18], [-8, 18],
		]);
		expect(mask.every(r => r.h === 1 && !r.tall)).true;
		const { catalog, view } = exportSpriteProjectSource(draft, atlas);
		expect(catalog.match(/collider\(/g)?.length).equal(32);
		expect(view).to.include('bounds: { x: -7, y: -5, w: 14, h: 10 }');
		expect(() => parse({ boxes: [{ ...shapes[2], w: 3 }] })).to.throw('wider');
		expect(() => parse({ boxes: [shapes[0], { ...shapes[4], h: 253 }] })).to.throw('256 collision');
		expect(() => parse({ boxes: [{ ...shapes[0], type: 'constructor' }] })).to.throw('type');
	});

	it('bounds every painted collision pixel to the surrounding regions, including non-exact pony padding', () => {
		for (const exact of [true, false]) {
			const block = (x: number, y: number, w = 1, h = 1) =>
				parse({ boxes: [{ id: 'edge', type: 'colliderRect', x, y, w, h, exact }] });
			const [left, top, right, bottom] = exact ? [-256, -192, 256, 192] : [-244, -188, 243, 189];
			expect(block(left, top).boxes).length(1);
			expect(block(right, bottom).boxes).length(1);
			for (const bad of [() => block(left - 1, 0), () => block(0, top - 1), () => block(right, 0, 2),
				() => block(0, bottom, 1, 2), () => block(512, 0, 16, 16)]) expect(bad).to.throw('neighbor');
		}
	});

	it('rejects out-of-bounds or unsupported data without changing the prior draft', () => {
		const draft = parse();
		const saved = exportSpriteProject(draft, atlas);
		const bad = [
			[{ version: 2 }, 'version'],
			[{ sprite: { ...reference.sprite, name: '../bench_1' } }, 'sprite.name'],
			[{ sprite: { ...reference.sprite, name: 'unknown_sprite' } }, 'spriteKey'],
			[{ sprite: { ...reference.sprite, kind: 'composite' } }, 'sprite.kind'],
			[{ sprite: { ...reference.sprite, atlasPath: '../pony.png' } }, 'sprite'],
			[{ engineSource: { type: 32, spriteRef: 'sprites.bench_1' } }, 'engineSource'],
			[{ extraCode: ['alert(1)'] }, 'extraCode'],
			[{ gameFunctions: [{ values: { range: '1 + 2' } }] }, 'gameFunctions'],
			[{ behavior: { light: true } }, 'behavior'],
			[{ palette: 2 }, 'palette'],
			[{ ox: '2' }, 'ox'],
			[{ oy: -8193 }, 'oy'],
			[{ fps: 61 }, 'fps'],
			[{ strName: 'bench\n' }, 'strName'],
			[{ boxes: [{ ...reference.boxes[0], x: 8193 }] }, 'boxes[0].x'],
			[{ boxes: [{ ...reference.boxes[1], h: 4 }] }, 'boxes[0].stepsCount'],
			[{ boxes: [{ ...reference.boxes[0], tall: 'false' }] }, 'boxes[0].tall'],
			[{ boxes: [{ ...reference.boxes[0], interactRange: 4 }] }, 'boxes[0].interactRange'],
			[{ boxes: [{ ...reference.boxes[0], type: 'trigger' }] }, 'boxes[0].type'],
			[{ boxes: [reference.boxes[0], reference.boxes[0]] }, 'boxes[1].id'],
			[{ boxes: Array(65).fill(null) }, 'boxes'],
		] as const;
		for (const [fields, error] of bad) expect(() => parse(fields)).to.throw(error);
		expect(() => parseSpriteProject(' '.repeat(MAX_SPRITE_PROJECT_BYTES + 1), atlas)).to.throw('64 KiB');
		const unicode = JSON.stringify({ ...reference, padding: 'ø'.repeat(MAX_SPRITE_PROJECT_BYTES / 2) });
		expect(unicode.length).to.be.lessThan(MAX_SPRITE_PROJECT_BYTES);
		expect(() => parseSpriteProject(unicode, atlas)).to.throw('64 KiB');
		expect(exportSpriteProject(draft, atlas)).to.equal(saved);
	});

	it('emits separate Redux registrations using gameplay segments and trusted view metadata', () => {
		const draft = parse();
		const source = exportSpriteProjectSource(draft, atlas);
		expect(source.catalog).to.include("key: 'studio-bench'");
		expect(source.catalog).to.include('collider(-8, -4, 16, 6, false, true)');
		expect(source.catalog).to.include('collider(8, -4, 4, 1, true, false)');
		expect(source.catalog).to.include('mixInteract(-6, 0, 12, 6, 3.5)');
		expect(source.view).to.include('sprite: sprites.bench_1, ox: 37, oy: 20, palette: 1, fps: 8');
		expect(exportSpriteProjectSource({ ...draft, spriteKey: 'boat_wake', palette: 0, fps: 12.5 }, atlas).view)
			.to.include('sprite: sprites.boat_wake, ox: 37, oy: 20, palette: 0, fps: 12.5');
		expect(() => exportSpriteProjectSource({ ...draft, spriteKey: 'bare_sprite', palette: 0 }, atlas)).to.throw('spriteKey');
		expect(() => exportSpriteProjectSource({ ...draft, name: 'x");alert(1)//' }, atlas)).to.throw('name');
		expect(() => exportSpriteProjectSource({
			...draft, boxes: [...draft.boxes, { ...draft.boxes[2], id: 'another' }],
		}, atlas)).to.throw('one interaction region');
	});
	it('keeps ordered layers, frames, grips, terrain, light and pixel trigger coordinates through export', () => {
		const draft = parse();
		draft.layers = [{ spriteKey: 'boat_wake', ox: 4, oy: -4, palette: 0, fps: 12, first: 1, last: 3, active: { first: 0, last: 0 } }];
		draft.boxes.push({ id: 'zone', type: 'zone', x: -16, y: 12, w: 32, h: 24, tall: false });
		draft.boxes.push({ id: 'base', type: 'walkable', x: 0, y: 0, w: 32, h: 24 });
		draft.grip = { x: 1, y: 2, batX: 3, batY: 4 };
		draft.light = { x: 0, y: 2, radius: 64, color: '#fef000', glow: true };
		draft.winter = 0;
		draft.order = -1;
		const saved = parseSpriteProject(exportSpriteProject(draft, atlas), atlas);
		const { catalog, view } = exportSpriteProjectSource(saved, atlas);
		expect(catalog).to.include('mixTrigger(-16, 12, 32, 24, false)').and.include('base.order = -1');
		expect(catalog).to.include('platforms: [{ x: 0, y: 0, w: 32, h: 24 }]');
		expect(view.indexOf('sprites.boat_wake')).to.be.greaterThan(view.indexOf('sprites.bench_1'));
		expect(view).to.include('first: 1, last: 3').and.include('winter: 0').and.include('glow: true');
		expect(saved.grip).to.deep.equal(draft.grip);
		expect(saved.layers![0].active).to.deep.equal({ first: 0, last: 0 });
		expect(view).to.include('active: { first: 0, last: 0 }');
		for (const active of [{ first: 0, last: 4 }, { first: 1, last: 0 }, { first: 0, last: 0, code: 'run' }]) {
			expect(() => exportSpriteProject({ ...draft, layers: [{ ...draft.layers![0], active }] }, atlas)).to.throw('active');
		}
		expect(() => exportSpriteProject({ ...draft, active: { first: 0, last: 0 } }, atlas)).to.throw('animated');
		const layer = draft.layers[0];
		for (const change of [{ first: -1 }, { last: 4 }, { last: 0 }, { spriteKey: 'constructor' }, { code: 'run' }]) {
			expect(() => exportSpriteProject({ ...draft, layers: [{ ...layer, ...change }] }, atlas)).to.throw();
		}
		expect(() => exportSpriteProject({ ...draft, layers: Array(8).fill(layer) }, atlas)).to.throw('layers');
		expect(() => exportSpriteProject({ ...draft, winter: 2 }, atlas)).to.throw('winter');
		expect(() => exportSpriteProject({ ...draft, light: { ...draft.light!, color: 'url(x)' } }, atlas)).to.throw('color');
	});
});
