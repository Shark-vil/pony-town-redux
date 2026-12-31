import { loadSprites } from '../lib';
import { createCanvas } from '../../client/canvasUtils';
import { loadTerrain } from '../../client/terrainData';
import { createHash } from 'node:crypto';
import { expect } from 'chai';
import type { Entity } from '../../client/interfaces';
import { defaultDrawOptions } from '../../client/ponyHelpers';
import { fakePaletteManager } from '../../client/mixins';
import { spriteParts } from '../../client/spriteLayers';
import { StudioAtlas } from '../../client/studioAtlas';
import { StudioDraft } from '../../client/studioDraft';
import { stageX, stageY, StudioPreview } from '../../client/studioPreview';
import { createBaseEntity } from '../../common/entities';
import { EntityFlags, Season, setAnimationToEntityState, TileType } from '../../common/interfaces';
import { apple_1, lantern } from '../../generated/sprites';

describe('Studio', () => {
	before(async () => {
		await loadSprites();
		loadTerrain();
	});
	const atlas = new StudioAtlas();
	const fingerprint = 'a'.repeat(64);

	it('indexes actual palette variants by key and keeps custom views browseable', () => {
		expect(atlas.objects.get('apple')).to.include({ spriteKey: 'apple_1', palette: 0 });
		expect(atlas.objects.get('apple-green')).to.include({ spriteKey: 'apple_1', palette: 1 });
		expect(atlas.objects.has('linden-large-sofa')).to.equal(true);
		expect(atlas.lookup('lantern')).to.include({ frames: 8, source: 'animated' });
		expect(atlas.lookup('constructor')).to.equal(undefined);
		expect(atlas.lookup('paletteSpriteSheet')).to.equal(undefined);
	});

	it('copies registered palette changes with the editable layer in all four seasons', () => {
		const tree = atlas.objects.get('tree3-2');
		expect(tree).to.include({ spriteKey: 'tree_3', ox: 21, oy: 59, palette: 0, autumn: 4, winter: 1 });
		const draft = new StudioDraft(atlas, fingerprint);
		draft.edit(() => Object.assign(draft.project, tree));
		const preview = new StudioPreview(createCanvas(256, 192), atlas);
		for (const season of [Season.Spring, Season.Summer, Season.Autumn, Season.Winter]) {
			const pixels = (object?: string) => {
				preview.set(draft.project, season, TileType.Grass, object);
				preview.draw(draft.project, 'edit', 12, 0, false, undefined, !!object);
				return createHash('sha256').update(preview.canvas.getContext('2d')!.getImageData(0, 0, 256, 192).data).digest('hex');
			};
			expect(pixels(), 'season ' + season).equal(pixels('tree3-2'));
		}
		preview.dispose();
	});

	it('uses the chosen season for distinct pictures, includes furniture fronts and skips procedural art', () => {
		expect(atlas.matchesSprite('sign', 'sign_winter')).true;
		expect(atlas.objectArt('sign', Season.Summer)?.spriteKey).equal('sign_1');
		expect(atlas.objectArt('sign', Season.Winter)?.spriteKey).equal('sign_winter');
		expect(atlas.objectArt('cushion-2', Season.Summer)).include({ spriteKey: 'cushion_1', palette: 1 });
		expect(atlas.objectArt('tree4-crown-0', Season.Summer)).equal(undefined);
		expect(atlas.objectArt('tree4-crown-0', Season.Spring)?.spriteKey).equal('tree_4Crown0_0');
		expect(atlas.palette(atlas.objects.get('tree3-2')!, Season.Autumn)).equal(4);
	});

	it('shows invisible catalog triggers and exact masks and copies their pixel coordinates', () => {
		const draft = new StudioDraft(atlas, fingerprint);
		const preview = new StudioPreview(createCanvas(256, 192), atlas);
		expect(atlas.objects.has('trigger-door')).true;
		expect(atlas.objects.has('collider-1x1')).true;
		preview.set(draft.project, Season.Summer, TileType.Grass, 'trigger-door');
		expect(preview.areas).length(1);
		expect(preview.areas[0]).include({ type: 'zone', x: -32, y: -6, w: 64, h: 12, tall: true });
		draft.edit(() => {
			draft.project.spriteKey = null;
			draft.project.boxes.push({ ...preview.areas[0], id: 'door' });
		});
		preview.set(draft.project, Season.Summer, TileType.Grass);
		preview.draw(draft.project, 'edit', 12, 0, true);
		expect(() => preview.suggest()).to.throw('No visible pixels');
		preview.reset(true);
		preview.move({ x: 0, y: 0 });
		expect(preview.triggered).true;
		preview.move({ x: 33, y: 0 });
		expect(preview.triggered).false;
		preview.set(draft.project, Season.Summer, TileType.Grass, 'collider-1x1');
		expect(preview.areas[0]).include({ type: 'colliderRect', x: 0, y: 0, w: 32, h: 24, tall: false, exact: true });
		preview.dispose();
	});

	it('restores the validated draft, keeps bounded history, and rejects pack changes and failed imports intact', () => {
		const draft = new StudioDraft(atlas, fingerprint);
		for (let i = 1; i <= 40; i++) draft.edit(() => draft.project.ox = i);
		expect(draft.undo.length).to.equal(32);
		draft.step(false);
		expect(draft.project.ox).to.equal(39);
		draft.step(true);
		draft.edit(() => draft.trader.offer.stock = 15);
		const saved = draft.saved;
		for (const wrong of [{ pack: 'b'.repeat(64) }, { sprite: 'no_such_sprite' },
			{ operation: 'other.trade' }, { operationVersion: 2 }, { moduleVersion: 2 }, { extraCode: 'run()' }]) {
			expect(() => draft.import(JSON.stringify({ ...draft.trader, ...wrong }), true)).to.throw();
		}
		expect(() => draft.edit(() => draft.project.oy = NaN)).to.throw('oy');
		expect(() => draft.import('{"version":3,"engineSource":"x"}', false)).to.throw();
		expect(draft.saved).to.equal(saved);
		const copy = new StudioDraft(atlas, fingerprint);
		copy.recover(saved);
		expect(copy.project.ox).to.equal(40);
		expect(copy.trader.offer.stock).to.equal(15);
		expect(() => new StudioDraft(atlas, 'b'.repeat(64)).recover(saved)).to.throw('pack');
		draft.step(false);
		expect(draft.trader.offer.stock).to.equal(2);
		draft.edit(() => draft.project.ox = 4);
		expect(draft.redo).to.have.length(0);
	});

	it('requires the selected pack on Redux files and recovery, including a converted reference draft', () => {
		const draft = new StudioDraft(atlas, fingerprint);
		draft.edit(() => draft.project.ox++);
		const prior = draft.saved;
		for (const pack of [undefined, 'b'.repeat(64)]) {
			const project = JSON.stringify({ ...draft.project, provenance: 'sprite-editor-v3', pack, oy: 7 });
			expect(() => draft.import(project, false)).to.throw('pack');
			expect(() => draft.recover(JSON.stringify({ ...JSON.parse(prior), project }))).to.throw('pack');
			expect(draft.saved).equal(prior);
			expect(draft.undo).length(1);
		}
		draft.import(JSON.stringify({
			version: 3, strName: 'market:sample', sprite: { name: 'bench_1', kind: 'shadowPalette', index: 1, sheet: 1 },
			ox: 37, oy: 20, fps: 8, palette: 0, boxes: [],
		}), false);
		expect(draft.project).include({ pack: fingerprint, provenance: 'sprite-editor-v3' });
	});

	it('composes real view bounds, changes seasons, and attaches light, grip and cover once', () => {
		const base = createBaseEntity(0, 0, 0, 0);
		const parts = spriteParts([
			{ sprite: apple_1, palette: 0, winter: 1, ox: 3, oy: 6, fps: 8 },
			{ sprite: lantern, first: 1, last: 3, palette: 0, ox: -20, oy: 12, fps: 8 },
		], {
			cover: { x: -8, y: -12, w: 16, h: 12 }, grip: { x: 3, y: 2, batX: 1, batY: 2 },
			light: { x: 4, y: -4, radius: 30, color: '#ffcc00', glow: true },
		});
		expect(parts[0].bounds!.w).to.be.greaterThan(20);
		fakePaletteManager(() => parts.forEach(part => part(base, {}, { season: Season.Summer })));
		expect(base).to.include({ pickableX: 3, lightOn: true, lightSpriteOn: true });
		expect(base).to.have.property('coverBounds');
		const view = base as import('../../client/interfaces').Entity;
		const before = view.palettes!.slice();
		view.prepareSeason!(Season.Winter);
		expect(view.palettes).to.have.length(before.length);
		expect(view.palettes).not.to.deep.equal(before);
	});

	it('samples the same vertical motion as Play without changing the anchor or gameplay boxes', () => {
		const preview = new StudioPreview(createCanvas(256, 192), atlas);
		const { project } = new StudioDraft(atlas, fingerprint);
		const bobbing = { fps: 6, values: [0, -1, -2, -1] };
		const base: Entity = createBaseEntity(0, 0, 0, 0);
		const parts = spriteParts([], { bobbing });
		fakePaletteManager(() => parts.forEach(part => part(base, {}, { season: Season.Summer })));
		expect(base.flags & EntityFlags.Bobbing).to.equal(EntityFlags.Bobbing);
		expect(base.bobsFps).to.equal(6);
		expect(base.bobs).to.deep.equal(bobbing.values);

		const snapshot = (time: number) => {
			preview.draw(project, 'edit', 12, time, false);
			return createHash('sha256').update(preview.canvas.getContext('2d')!.getImageData(0, 0, 256, 192).data).digest('hex');
		};
		preview.set(project, Season.Summer, TileType.Grass);
		const start = snapshot(0);
		preview.set({ ...project, oy: project.oy - 2 }, Season.Summer, TileType.Grass);
		const low = snapshot(0);
		expect(low).not.to.deep.equal(start);
		preview.set({ ...project, bobbing }, Season.Summer, TileType.Grass);
		expect(snapshot(0)).to.deep.equal(start);
		expect(snapshot(340)).to.deep.equal(low);
		expect(snapshot(680)).to.deep.equal(start);
		preview.dispose();
	});

	it('lights only the registered ellipse and adds the selected pack glow to the night view', () => {
		const preview = new StudioPreview(createCanvas(256, 192), atlas);
		const { project } = new StudioDraft(atlas, fingerprint);
		const light = { x: 42, y: 22, radius: 40, color: '#502000', glow: false };
		const sample = (hour: number) => {
			preview.set(project, Season.Summer, TileType.Grass);
			preview.draw(project, 'edit', hour, 0, false);
			const ctx = preview.canvas.getContext('2d')!;
			const red = (x: number, y: number) => ctx.getImageData(stageX + light.x + x, stageY + light.y + y, 1, 1).data[0];
			return [red(0, 0), red(25, 0), red(0, 25)];
		};
		const night = sample(0);
		const dawn = sample(5);
		const dusk = sample(20.25);
		const day = sample(12);
		project.light = light;
		const lit = sample(0);
		// The registered 80 × 60 volume scales to 64.8 × 48.6. Only the horizontal sample is inside.
		expect(lit[2]).to.equal(night[2]);
		expect(lit[1]).to.be.greaterThan(night[1]);
		expect(lit[0]).to.be.greaterThan(night[0]);
		expect(lit[0]).to.be.lessThan(day[0]);
		light.glow = true;
		expect(sample(0)[0]).to.be.greaterThan(lit[0]);
		expect(sample(12)).to.deep.equal(day);
		expect(sample(5)).not.to.deep.equal(dawn);
		project.autoLight = true;
		expect(sample(0)[0]).to.be.greaterThan(lit[0]);
		expect(sample(5)).to.deep.equal(dawn);
		expect(sample(20.25)).to.deep.equal(dusk);
		preview.dispose();
	});

	it('follows the torch controller animation through midnight, frame steps and dawn', () => {
		const preview = new StudioPreview(createCanvas(256, 192), atlas);
		const { project } = new StudioDraft(atlas, fingerprint);
		const light = { x: 0, y: -12, radius: 40, color: '#ffca73', glow: true };
		Object.assign(project, atlas.layer('lantern'), { first: 1, last: 2, active: { first: 4, last: 6 } });
		const frame = (hour: number, time: number) => {
			preview.draw(project, 'edit', hour, time, false);
			return createHash('sha256').update(preview.canvas.getContext('2d')!.getImageData(0, 0, 256, 192).data).digest('hex');
		};
		preview.set(project, Season.Summer, TileType.Grass);
		const dawn = [frame(5, 0), frame(5, 125)];
		project.light = light;
		preview.set(project, Season.Summer, TileType.Grass, undefined, true);
		const midnight = [frame(0, 0), frame(0, 125), frame(0, 250)];
		project.autoLight = true;
		preview.set(project, Season.Summer, TileType.Grass);
		expect([frame(0, 0), frame(0, 125), frame(0, 250), frame(0, 375)]).deep.equal([...midnight, midnight[0]]);
		expect([frame(5, 0), frame(5, 125), frame(5, 250)]).deep.equal([...dawn, dawn[0]]);
		preview.dispose();
	});

	it('switches layered animation clips at draw time and wraps a negative clock without changing the base layer', () => {
		const base: Entity = createBaseEntity(0, 0, 0, 0);
		const parts = spriteParts([
			{ sprite: apple_1, ox: 3, oy: 6, palette: 0, fps: 8 },
			{ sprite: lantern, ox: 10, oy: 20, palette: 0, fps: 8, first: 1, last: 2, active: { first: 4, last: 6 } },
		], {});
		fakePaletteManager(() => parts.forEach(part => part(base, {}, { season: Season.Summer })));
		for (const [animation, gameTime, frame] of [[0, 0, 1], [0, 125, 2], [1, 0, 4], [1, -125, 6], [1, 375, 4], [15, 125, 2]]) {
			base.state = setAnimationToEntityState(base.state, animation);
			const sprites: unknown[] = [];
			const batch = { drawSprite(sprite: unknown) { sprites.push(sprite); }, translate() {}, save() {}, restore() {} };
			base.draw!(batch as any, { ...defaultDrawOptions, gameTime });
			expect(sprites).to.include(apple_1.color);
			expect(sprites.at(-1)).equal(lantern.frames[frame]);
		}
	});

	it('seeks a catalog animation independently of the draft and follows the lit torch clip', () => {
		const preview = new StudioPreview(createCanvas(256, 192), atlas);
		const draft = new StudioDraft(atlas, fingerprint);
		const saved = draft.saved;
		const sample = (ms: number, hour = 12) => {
			preview.draw(draft.project, 'edit', hour, ms, false, undefined, true);
			const ctx = preview.canvas.getContext('2d')!;
			return createHash('sha256').update(ctx.getImageData(0, 0, 256, 192).data).digest('hex');
		};
		preview.set(draft.project, Season.Summer, TileType.Grass, 'bat');
		const start = sample(0);
		expect(sample(125)).not.equal(start);
		expect(preview.timing).deep.equal({ fps: 8, frames: 4 });
		expect(sample(500)).equal(start);
		expect(sample(0)).equal(start);
		preview.set(draft.project, Season.Summer, TileType.Grass, 'torch');
		expect(sample(125)).equal(sample(0));
		expect(preview.timing).deep.equal({ fps: 8, frames: 1 });
		expect(sample(125, 0)).not.equal(sample(0, 0));
		expect(preview.timing).deep.equal({ fps: 8, frames: 6 });
		expect(draft.saved).equal(saved);
		preview.dispose();
	});

	it('previews both grips, turns and body frames at game scale without editing the draft', () => {
		const draft = new StudioDraft(atlas, fingerprint);
		draft.edit(() => {
			Object.assign(draft.project, atlas.layer('apple_1'));
			draft.project.grip = { x: 29, y: 47, batX: 0, batY: 14 };
		});
		const saved = draft.saved;
		const preview = new StudioPreview(createCanvas(256, 192), atlas);
		preview.set(draft.project, Season.Summer, TileType.Grass);
		const pixels = (test: 'pony' | 'bat', time = 0) => {
			preview.draw(draft.project, test, 12, time, true);
			const ctx = preview.canvas.getContext('2d')!;
			return createHash('sha256').update(ctx.getImageData(0, 0, 256, 192).data).digest('hex');
		};
		const stand = pixels('pony');
		for (const pose of ['trot', 'sit', 'lie', 'fly'] as const) {
			preview.pose = pose;
			expect(pixels('pony'), pose).not.equal(stand);
		}
		preview.pose = 'trot';
		expect(pixels('pony', 250)).not.equal(pixels('pony'));
		preview.pose = 'stand';
		preview.headTurned = true;
		expect(pixels('pony')).not.equal(stand);
		preview.headTurned = false;
		const bat = pixels('bat');
		preview.faceRight = true;
		expect(pixels('pony')).not.equal(stand);
		preview.faceRight = false;
		expect(pixels('pony')).equal(stand);
		expect(pixels('bat', 125)).not.equal(bat);
		expect(draft.saved).equal(saved);
		preview.dispose();
	});

	it('previews every listed object and supported atlas key with the active sheets', function () {
		this.timeout(15000);
		const draft = new StudioDraft(atlas, fingerprint);
		const preview = new StudioPreview(createCanvas(256, 192), atlas);
		const errors: string[] = [];
		for (const key of atlas.objects.keys()) {
			try {
				preview.set(draft.project, Season.Summer, TileType.Grass, key);
				preview.draw(draft.project, 'edit', 12, 0, true, undefined, true);
			} catch (e) {
				errors.push(key + ' ' + e.message);
			}
		}
		for (const key of atlas.entries.keys()) {
			try {
				Object.assign(draft.project, atlas.layer(key));
				preview.set(draft.project, Season.Autumn, TileType.Grass);
				preview.draw(draft.project, 'edit', 18, 750, true);
			} catch (e) {
				errors.push(key + ' ' + e.message);
			}
		}
		preview.dispose();
		expect(errors).to.deep.equal([]);
	});

	it('walks the real mask, flies over low walls and checks landing, trigger pixels and platform tile centers', () => {
		const draft = new StudioDraft(atlas, fingerprint);
		draft.project.boxes = [
			{ id: 'a', type: 'colliderRect', x: -5, y: -8, w: 10, h: 16, tall: false },
			{ id: 'b', type: 'zone', x: -16, y: -12, w: 32, h: 24, tall: true },
			{ id: 'c', type: 'walkable', x: 32, y: 0, w: 32, h: 24 },
		];
		const preview = new StudioPreview(createCanvas(256, 192), atlas);
		preview.set(draft.project, Season.Summer, TileType.Water);
		preview.draw(draft.project, 'walk', 12, 0, true);
		expect(preview.suggest().w).to.be.greaterThan(20);
		preview.move({ x: 0, y: 0 });
		expect(preview.blocked).to.equal(true);
		preview.reset(true);
		preview.move({ x: 0, y: 0 });
		expect(preview.blocked).to.equal(false);
		expect(preview.triggered).to.equal(true);
		expect(preview.landing).to.equal(false);
		preview.move({ x: 48, y: 12 });
		expect(preview.triggered).to.equal(false);
		expect(preview.landing).to.equal(true);
		expect(preview.water).to.equal(false);
		preview.move({ x: 80, y: 12 });
		expect(preview.water).to.equal(true);
		preview.dispose();
	});
});
