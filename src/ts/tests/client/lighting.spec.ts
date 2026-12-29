import '../lib';
import { attachEntityView } from '../../client/entities';
import { SettingsModal } from '../../components/shared/settings-modal/settings-modal';
import { setEnhanced } from '../../client/webgl';
import { PonyTownGame } from '../../client/game';
import { expect } from 'chai';
import { lightMask } from '../../client/lightMask';
import { Lighting, SkyLight } from '../../client/lighting';
import { createWorldMap } from '../../client/worldMap';
import { plainWood } from '../../common/buildMaterials';
import { MapType, TileType } from '../../common/interfaces';
import { Surface } from '../../graphics/interfaces';
import { defaultDrawOptions } from '../../client/ponyHelpers';
import { DAY_LENGTH, HOUR_LENGTH } from '../../common/timeUtils';
import { entity } from '../mocks';
import { PONY_TYPE } from '../../common/constants';
import { PaletteSpriteBatch } from '../../graphics/paletteSpriteBatch';
import { spriteShader } from '../../generated/shaders';
import { crystalHeld, crystalLantern, gardenLanternPost, jackoLanternOn, lanternOn, lanternOnWall, window1, woodenWalls } from '../../common/entities';
import { createPony, drawPonyEntityLight, updatePonyHold } from '../../client/pony';
import { mockPaletteManager } from '../../graphics/paletteManager';

describe('graphics preferences', () => {
	it('dismisses a menu first and restores the original lighting preference on the next Escape', () => {
		const settings = { account: {}, browser: { enhancedLighting: true } };
		const menu = { isOpen: true, close() { this.isOpen = false; } };
		let closed = 0;
		const dialog = Object.assign(Object.create(SettingsModal.prototype), {
			settingsService: settings, browserBackup: { enhancedLighting: false }, accountBackup: {},
			game: { audio: { hooves: { stop() { } } } },
			dropdowns: [menu], close: { emit() { closed++; } }, applyBackgroundModeClass() { },
		});
		const press = { preventDefault() { } };
		dialog.dismiss(press);
		expect(menu.isOpen).false;
		dialog.dismiss({ ...press, repeat: true });
		expect(settings.browser.enhancedLighting).true;
		expect(closed).equal(0);
		dialog.dismiss(press);
		expect(settings.browser.enhancedLighting).false;
		expect(closed).equal(1);
	});
});

describe('carried lights', () => {
	it('doubles only carried radii, keeps the anchor and culls the full field until dropped', () => {
		const pony = createPony(1, 0, undefined, mockPaletteManager.addArray(new Uint32Array(1)), mockPaletteManager);
		const game = { map: { entitiesLight: [], entitiesLightSprite: [] } } as any;
		const output: number[][] = [];
		const batch = {
			save() { }, restore() { }, translate() { }, scale() { }, multiplyTransform() { },
			drawImage(...args: number[]) { output.push(args); },
		} as any;
		const original = pony.lightBounds;
		for (const item of [lanternOn, crystalHeld, crystalLantern, jackoLanternOn]) {
			pony.hold = item.type;
			updatePonyHold(pony, game);
			updatePonyHold(pony, game);
			const placed = attachEntityView(item(0, 0));
			placed.drawLight!(batch, defaultDrawOptions);
			drawPonyEntityLight(batch, pony, defaultDrawOptions);
			const [fixed, carried] = output.splice(0);
			expect(carried[0]).equal(fixed[0]);
			expect(carried.slice(7)).deep.equal([2 * fixed[7], 2 * fixed[8]]);
			expect(carried[5] + carried[7] / 2).closeTo(placed.pickableX!, .001);
			expect(carried[6] + carried[8] / 2).closeTo(placed.pickableY!, .001);
			expect(pony.lightBounds!.w).at.least(carried[7]);
			expect(pony.lightBounds!.h).at.least(carried[8]);
			expect(game.map.entitiesLight.length).equal(1);
		}
		pony.magicEffect.currentAnimation = {} as any;
		pony.magicEffect.frame = 1;
		drawPonyEntityLight(batch, pony, defaultDrawOptions);
		expect(output[1].slice(7)).deep.equal([204, 204]);
		pony.magicEffect.currentAnimation = undefined;
		pony.hold = 0;
		updatePonyHold(pony, game);
		expect(pony.lightBounds).equal(original);
		expect(game.map.entitiesLight).empty;
	});
});

describe('sprite shader', () => {
	it('only declares uniforms used by both the plain and tinted passes', () => {
		// WebKit can list a color-only uniform with no location in the plain pass.
		const uniforms = Array.from(spriteShader.matchAll(/\buniform\s+\w+\s+(\w+)/g), match => match[1]);
		expect(uniforms).to.have.members(['transform', 'textureSize', 'sampler1']);
	});
});

describe('enhanced lighting', () => {
	it('preserves the full underground light field at every hour and keeps outdoor shafts out', () => {
		const lighting = new Lighting();
		const map = createWorldMap({ type: MapType.Cave, flags: 0, regionsX: 2, regionsY: 2, defaultTile: TileType.Stone });
		const lamp = attachEntityView(lanternOn(2, 4));
		const output: number[][] = [];
		const batch = { depth: 0, drawImage(...args: number[]) { output.push(args); } };
		for (const hour of [0, 12.5]) {
			lighting.prepare(map, hour * HOUR_LENGTH, new Float32Array(4));
			lighting.source = lamp;
			lighting.filter(batch as any, lamp.lightColor!, 64, 96, lamp.lightBounds!.w, lamp.lightBounds!.h);
			lighting.drawWindows(batch as any);
		}
		expect(output.length).equal(2);
		expect(output[0]).deep.equal(output[1]);
		expect(output[0].slice(7)).deep.equal([lamp.lightBounds!.w, lamp.lightBounds!.h]);
	});

	it('allocates only on demand and rolls back a failed shader group once per context', () => {
		let created = 0, removed = 0, reject = false;
		const gl = new Proxy({
			createShader() { return {}; },
			createProgram() { return { id: ++created }; },
			getShaderParameter() { return true; },
			getProgramParameter(program: { id: number }, key: number) {
				return key === 1 ? !(reject && program.id % 3 === 0) : 0;
			},
			deleteProgram() { removed++; },
			LINK_STATUS: 1,
		}, { get: (target: any, key) => key in target ? target[key] : () => undefined });
		const webgl = { gl } as any;
		setEnhanced(webgl, false, false);
		expect(created).equal(0);
		const high = setEnhanced(webgl, true, true);
		expect(high).to.exist;
		expect(setEnhanced(webgl, true, true)).equal(high);
		expect(created).equal(3);
		setEnhanced(webgl, false, false);
		expect(removed).equal(3);
		reject = true;
		expect(setEnhanced(webgl, true, false)).undefined;
		expect(removed).equal(6);
		expect(webgl.failedEnhanced).true;
		expect(setEnhanced(webgl, true, true)).undefined;
		expect(created).equal(6);
	});

	it('keeps the no-depth fallback across frames and resizes', () => {
		let attempts = 0, allocations = 0;
		const gl = new Proxy({
			createRenderbuffer() { attempts++; return null; },
			createFramebuffer() { allocations++; return {}; },
			createTexture() { return {}; },
			getParameter() { return 4096; },
			getError() { return 0; },
			NO_ERROR: 0, FLOAT: 1, FRAMEBUFFER_COMPLETE: 2, MAX_ELEMENT_INDEX: 0,
			checkFramebufferStatus() { return 2; },
		}, { get: (target: any, key) => key in target ? target[key] : () => undefined });
		const webgl = { gl, frameBuffer: {}, frameBuffer2: {}, failedDepthBuffer: false };
		const resize = (PonyTownGame.prototype as any).initializeFrameBuffers;
		resize(webgl, 100, 100, false);
		for (const width of [100, 100, 120, 120]) resize(webgl, width, 100, true);
		expect(webgl.failedDepthBuffer).true;
		expect(attempts).equal(1);
		expect(allocations).equal(6);
	});

	it('coalesces wall edits, clips local light across region borders and retires invisible masks', () => {
		const map = createWorldMap({ type: MapType.House, flags: 0, regionsX: 4, regionsY: 2, defaultTile: TileType.Wood });
		const lighting = new Lighting();
		const wall = Object.assign(entity(1, 8, 4.5), { wallPart: 17 });
		const lamp = entity(2, 7.5, 4.5);
		const far = entity(3, 21, 4.5);
		const prepare = () => lighting.prepare(map, HOUR_LENGTH, new Float32Array(4));
		const sample = (source: typeof lamp, x: number) => {
			let right = 0, top = Infinity;
			lighting.source = source;
			lighting.filter({ drawImage(...args: number[]) {
				right = Math.max(right, args[5] + args[7]);
				top = Math.min(top, args[6]);
			} } as any, 0xffffffff, x, 108, 112, 72);
			return { right, top };
		};
		for (let y = 2; y < 7; y++) map.entitiesDrawable.push({ ...wall, y: y + .5 });
		prepare();
		expect(sample(lamp, 240).right).equal(256);
		expect(sample(far, 672).right).above(672);
		expect(lighting.rebuilds).equal(2);
		map.entitiesDrawable.length = 0;
		map.geometryRevision = 1;
		wall.x = 7;
		for (let i = 0; i < 32; i++) map.entitiesDrawable.push({ ...wall, y: i % 10 + .5 });
		prepare();
		expect(sample(lamp, 240).right).above(256);
		sample(far, 672);
		expect(lighting.rebuilds).equal(3);
		expect(lighting.hits).equal(1);
		expect(lighting.spans).within(2, 2 * 4096);
		expect(sample(lamp, 232).right).above(256);
		expect(lighting.rebuilds).equal(4);
		map.entitiesDrawable.length = 0;
		map.geometryRevision = 2;
		prepare();
		expect(sample(lamp, 240).top).equal(72);
		prepare();
		prepare();
		expect(lighting.masks).equal(0);
	});

	it('centers raised table lanterns at the flame and directs only supported lamps', () => {
		const map = createWorldMap({ type: MapType.House, flags: 0, regionsX: 2, regionsY: 2, defaultTile: TileType.Wood });
		const lighting = new Lighting();
		const output: number[][] = [];
		const batch = { depth: 7, drawImage(...args: number[]) { output.push([this.depth, ...args]); } };
		const light = (x: number, y: number, type = lanternOnWall.type) => {
			output.length = 0;
			lighting.prepare(map, 0, new Float32Array(4));
			lighting.source = entity(1, x / 32, y / 24, type);
			lighting.filter(batch as any, 0x916a32ff, x, y, 311, 233);
			expect(batch.depth).equal(7);
			return output[output.length - 1];
		};
		// The north-west table in houseMap uses a raised lamp at (2.69, 5.71).
		const table = light(86, 137);
		expect(table[0]).equal(0);
		expect(table[6] + table[8] / 2).equal(86);
		expect(table[7] + table[9] / 2).equal(111);
		const post = light(86, 137, gardenLanternPost.type);
		expect(post[7] + post[9] / 2).equal(106);
		map.entitiesDrawable.push(Object.assign(entity(2, 3.5, 4), { wallPart: 16 }));
		map.geometryRevision = 1;
		expect(light(110, 97)[0]).equal(3);
		expect(light(110, 95)[0]).equal(4);
		expect(light(86, 137)[0]).equal(0);
		map.entitiesDrawable.push(Object.assign(entity(3, 2.5, 4), { wallPart: 16 }));
		map.geometryRevision = 2;
		for (const y of [120, 125, 126]) {
			light(80, y);
			const centerline = output.filter(r => r[6] <= 80 && r[6] + r[8] > 80);
			expect(centerline.length).above(0);
			expect(Math.min(...centerline.map(r => r[7]))).equal(96);
		}
	});

	it('keeps fence faces short when tall walls are enabled', () => {
		for (const material of [0, 1, 4]) {
			const wall = attachEntityView(woodenWalls.wallHShort(4, 5, { wall: { ...plainWood, material } }));
			const batch = { globalAlpha: 1, drawRect() { } };
			wall.draw!(batch as any, { ...defaultDrawOptions, tallWalls: true });
			expect(wall.wallFaceHeight).equal(material === 4 ? 78 : 15);
		}
	});

	it('anchors wall lanterns at their wicks and confines the spill to the visible face and room', () => {
		const map = createWorldMap({ type: MapType.House, flags: 0, regionsX: 2, regionsY: 2, defaultTile: TileType.Wood });
		const lighting = new Lighting();
		const front = entity(1, 3.5, 3.125, 0, { wallPart: 16, wallFaceHeight: 78 });
		map.entitiesDrawable.push(front, { ...front, x: 2.5 });
		const light = (x: number, y: number) => {
			const parts: number[][] = [];
			const batch = { depth: 0, drawImage(...a: number[]) {
				parts.push([this.depth, a[5] - a[1] * a[7] / a[3], a[6] - a[2] * a[8] / a[4], a[5], a[6], a[5] + a[7], a[6] + a[8]]);
			} };
			lighting.prepare(map, 0, new Float32Array(4));
			lighting.source = entity(4, x / 32, y / 24, lanternOnWall.type);
			lighting.filter(batch as any, 0x916a32ff, x, y, 384, 288);
			return parts;
		};
		const [face, ...floor] = light(109, 76);
		expect(face.slice(0, 3)).deep.equal([0, 109, 50]);
		expect(face[3]).below(96);
		expect(face[4]).below(50);
		expect(face[6]).equal(72);
		expect(floor.length).above(0);
		for (const run of floor) {
			expect(run[0]).equal(3);
			expect(run[2]).closeTo(50, .001);
			expect(run[4]).at.least(72);
		}
		front.wallFaceHeight = 15;
		const short = light(109, 76)[0];
		expect(short[4]).equal(57);
		expect(short[3]).equal(96);
		map.entitiesDrawable.push(entity(3, 3, 4.5, 0, { wallPart: 17 }));
		map.geometryRevision = 1;
		for (const x of [97, 95]) {
			const side = light(x, 119);
			expect(side.length).above(0);
			for (const run of side) {
				expect(run[0]).equal(x === 97 ? 1 : 2);
				expect(run[2]).closeTo(93, .001);
				if (x === 97) expect(run[3]).at.least(96);
				else expect(run[5]).at.most(96);
			}
		}
	});

	it('clips only the obscured part of a row and merges adjacent visible rows', () => {
		const stride = 17;
		const vertical = (row: number) => (row * stride + 4) * 2 + 1;
		const masks = lightMask(new Set([vertical(3), vertical(4)]), stride, 112, 96, 128, 128);
		function visible(x: number, y: number) {
			for (let i = 0; i < masks.length; i += 4) {
				if (x >= masks[i] && x < masks[i] + masks[i + 2] && y >= masks[i + 1] && y < masks[i + 1] + masks[i + 3]) return true;
			}
			return false;
		}
		expect(visible(127, 95)).true;
		expect(visible(128, 95)).false;
		expect(visible(136, 141)).true;
		expect(visible(147, 141)).false;
		expect(masks.length / 4).below(100);
	});

	it('keeps a carried light on the same side of a wall as the pony until it reaches a gap', () => {
		const map = createWorldMap({ type: MapType.House, flags: 0, regionsX: 4, regionsY: 4, defaultTile: TileType.Wood });
		const lighting = new Lighting();
		const pony = entity(1, 12.5, 16.55, PONY_TYPE);
		lighting.source = pony;
		const sample = (x: number, y: number) => {
			lighting.prepare(map, 0, new Float32Array(4));
			let top = Infinity, right = 0;
			lighting.filter({ depth: 0, drawImage(...a: number[]) {
				top = Math.min(top, a[6]);
				right = Math.max(right, a[5] + a[7]);
			} } as any, 0xffffffff, x, y, 622, 466);
			return { top, right };
		};
		for (let i = 0; i < 32; i++) map.entitiesDrawable.push(entity(i + 2, i + .5, 16, 0, { wallPart: 16 }));
		expect(sample(398, 378).top).equal(384);
		expect(sample(398, 378).top).equal(384);
		expect(lighting.hits).equal(1);
		sample(406, 378);
		expect(lighting.rebuilds).equal(2);
		map.entitiesDrawable.splice(12, 1);
		map.geometryRevision = 1;
		expect(sample(398, 378).top).below(384);
		for (let i = 0; i < 32; i++) map.entitiesDrawable.push(entity(i + 34, 13, i + .5, 0, { wallPart: 17 }));
		map.geometryRevision = 2;
		expect(sample(419, 387).right).equal(416);
	});

	it('keeps a held light and a central light ahead of peripheral bulbs on Medium', () => {
		const lighting = new Lighting();
		lighting.prepare(createWorldMap(), 0, new Float32Array(4), false);
		const lights = Array.from({ length: 18 }, (_, i) => entity(i, 1, 1, 10,
			{ lightBounds: { x: -25, y: -25, w: 50, h: 50 } }));
		const center = { ...lights[0], id: 22, x: 5, y: 5 };
		const held = { ...lights[1], id: 23, type: PONY_TYPE };
		const visible = lighting.visibleLights([...lights, center, held], { x: 0, actualY: 0, w: 320, h: 240 } as any, false);
		expect(visible.slice(0, 2)).deep.equal([held, center]);
	});

	it('shades world corners after flipping without changing UV, alpha or depth', () => {
		const v = new Float32Array(36);
		const bytes = new Uint8Array(v.buffer);
		for (let i = 0; i < 4; i++) {
			v.set([i === 0 || i === 3 ? 32 : 0, i < 2 ? 0 : 24, .5, 15, 12, 7, 1], 9 * i);
			bytes.fill(224, 36 * i + 28, 36 * i + 32);
			bytes.set([0, 255, 0, 254], 36 * i + 32);
		}
		PaletteSpriteBatch.prototype.shadeSurface.call({ vertices: v, index: 36 } as any, 0, Surface.Crown);
		expect(bytes[32]).equal(Surface.Crown * 4 + 1);
		expect(bytes[33]).equal(255);
		expect(bytes[69]).equal(0);
		expect(bytes[35]).equal(254);
		expect(bytes[31]).equal(224);
		expect(Array.from(v.slice(2, 7))).deep.equal([.5, 15, 12, 7, 1]);
	});

	it('projects actual sprite coordinates around the feet without changing atlas coordinates', () => {
		const v = new Float32Array(36);
		const bytes = new Uint8Array(v.buffer);
		for (let i = 0; i < 4; i++) {
			v.set([i === 0 || i === 3 ? 16 : 32, i < 2 ? 0 : 24, .5, 15, 12, 7, 1], 9 * i);
			bytes[36 * i + 31] = 254;
		}
		PaletteSpriteBatch.prototype.projectShadow.call({ vertices: v, index: 36 } as any, 0, 24, 24, .5, .25, 1, .3);
		expect(Array.from(v.slice(0, 7))).deep.equal([28, 30, -2, 15, 12, 7, 1]);
		expect(Array.from(v.slice(27, 29))).deep.equal([16, 24]);
		expect(bytes[31]).equal(76);
	});

	it('projects the split trunk and crown about a common foot even at the horizon limit', () => {
		const lighting = new Lighting();
		const map = createWorldMap({ type: MapType.Island, flags: 0, regionsX: 2, regionsY: 2, defaultTile: TileType.Grass });
		const options = { shadowColor: 47 };
		const parts = [0, 24].map((offset, i) => entity(i + 1, 4, 4 + offset / 24, 10, {
			casterHeight: 128, trunk: !i, canopyOffset: i ? offset : undefined,
			bounds: { x: -43, y: -128 - offset, w: 86, h: 128 }, draw() { },
		}));
		map.entitiesDrawable.push(...parts);
		const args: number[][] = [];
		const draw = (hour: number) => {
			lighting.prepare(map, hour * HOUR_LENGTH, new Float32Array(4));
			lighting.shadows({ shadowStart: () => 0, projectShadow(...a: number[]) { args.push(a); } } as any,
				map, { x: 0, actualY: 0, w: 512, h: 384 } as any, options as any);
			expect(lighting.projected.size).equal(2);
			expect(options.shadowColor).equal(47);
		};
		draw(5.25);
		expect(args.length).equal(2);
		expect(args[0].slice(1, 3)).deep.equal([128, 96]);
		expect(args[0].slice(1, 5)).deep.equal(args[1].slice(1, 5));
		draw(4.75);
		expect(args.length).equal(2);
	});

	it('fades through both horizons and limits projected travel across a full cycle', () => {
		const sky = new SkyLight();
		let previous = 0;
		for (let t = 0; t <= DAY_LENGTH; t += 1000) {
			sky.update(t);
			const span = Math.hypot(sky.x, sky.y) * sky.projectionScale(186) * 186;
			expect(span).within(0, 146.001);
			const x = sky.x * sky.strength;
			if (t) expect(Math.abs(x - previous)).below(.03);
			previous = x;
		}
		sky.update(8 * HOUR_LENGTH);
		expect(sky.x).above(0);
		sky.update(17 * HOUR_LENGTH);
		expect(sky.x).below(0);
	});

	it('moves the sill and diffuse window colors continuously through both horizons', () => {
		const map = createWorldMap({ type: MapType.House, flags: 0, regionsX: 2, regionsY: 2, defaultTile: TileType.Wood });
		const lighting = new Lighting();
		map.entitiesDrawable.push(entity(1, 4.5, 3.16, window1.type), Object.assign(entity(2, 4.5, 3), { wallPart: 16 }));
		const sample = (hour: number) => {
			const channels: number[] = [];
			lighting.prepare(map, hour * HOUR_LENGTH, new Float32Array(4));
			lighting.drawWindows({ drawImage(color: number) {
				channels.push(color >>> 24, (color >>> 16) & 255, (color >>> 8) & 255);
			} } as any);
			return channels;
		};
		for (const hour of [4.75, 20.25]) {
			const before = sample(hour - .0001), after = sample(hour + .0001);
			expect(before.length).above(3);
			expect(after.length).equal(before.length);
			expect(Math.max(...before.map((v, i) => Math.abs(v - after[i])))).at.most(1);
		}
	});

	it('admits cool moonlight at midnight, clips it at a wall and fades it at dawn', () => {
		const lighting = new Lighting();
		const map = createWorldMap({ type: MapType.House, flags: 0, regionsX: 2, regionsY: 2, defaultTile: TileType.Wood });
		map.entitiesDrawable.push(entity(1, 4.5, 3.16, window1.type), entity(2, 4.5, 3, 0, { wallPart: 16 }));
		const sample = (hour: number) => {
			let edge = 0, shift = 0;
			lighting.prepare(map, hour * HOUR_LENGTH, new Float32Array(4));
			const batch = { depth: 0, drawImage(color: number, ...a: number[]) {
				if (this.depth !== 7) return;
				expect(color >>> 24).below(color >>> 16 & 255);
				expect(color >>> 16 & 255).below(color >>> 8 & 255);
				edge = Math.max(edge, a[5] + a[7]);
				shift = a[4] + a[6] / 2 - 144;
			} };
			lighting.drawWindows(batch as any);
			expect(batch.depth).equal(0);
			return { edge, shift };
		};
		expect(sample(0).edge).above(144);
		expect(sample(23).shift).above(0);
		expect(sample(2).shift).below(0);
		expect(sample(4.75).edge).equal(0);
		expect(sample(12).edge).equal(0);
		for (let x = 3; x < 7; x++) map.entitiesDrawable.push(entity(3 + x, x + .5, 5, 0, { wallPart: 16 }));
		map.geometryRevision = 1;
		expect(sample(0).edge).equal(120);
	});

	it('casts parallel light from perpendicular apertures in the same room', () => {
		const map = createWorldMap({ type: MapType.House, flags: 0, regionsX: 4, regionsY: 4, defaultTile: TileType.Wood });
		const lighting = new Lighting();
		map.entitiesDrawable.push(
			entity(1, 10.5, 3.16, window1.type), Object.assign(entity(2, 10.5, 3), { wallPart: 16 }),
			entity(3, 3.1, 10.5, window1.type), Object.assign(entity(4, 3, 10.5), { wallPart: 17 }));
		for (const hour of [6, 8, 10, 22, 23]) {
			lighting.prepare(map, hour * HOUR_LENGTH, new Float32Array(4));
			const { x, y } = lighting.sky;
			let north = 0, west = 0;
			const batch = { depth: 0, drawImage(...a: number[]) {
				// Ignore the 18-pixel diffuse wash and read the centers of the direct strips.
				if (this.depth === (lighting.sky.night ? 7 : 5) && a[6] >= 90) {
					const dx = a[5] + a[7] / 2 - 336, dy = a[6] - 72;
					expect(Math.abs(dx * y - dy * x)).at.most(.51);
					north++;
				} else if (this.depth === (lighting.sky.night ? 8 : 6) && a[5] >= 114) {
					const dx = a[5] - 96, dy = a[6] + a[8] / 2 - 252;
					expect(Math.abs(dx * y - dy * x)).at.most(.51);
					west++;
				}
			} };
			lighting.drawWindows(batch as any);
			expect(north).above(0);
			expect(west).above(0);
		}
	});

	it('stops beams at partitions and reverses direct incidence on a side wall', () => {
		const map = createWorldMap({ type: MapType.House, flags: 0, regionsX: 2, regionsY: 2, defaultTile: TileType.Wood });
		const lighting = new Lighting();
		const pane = entity(1, 4, 4.5, window1.type);
		const wall = Object.assign(entity(2, 4, 4.5), { wallPart: 17 });
		const barrier = Object.assign(entity(3, 5, 4.5), { wallPart: 17 });
		map.entitiesDrawable.push(pane, wall);
		for (let y = 2; y < 10; y++) map.entitiesDrawable.push({ ...barrier, y });
		let right = 0, bottom = 0;
		function sample(hour: number) {
			let peak = 0;
			right = bottom = 0;
			lighting.prepare(map, hour * HOUR_LENGTH, new Float32Array(4));
			lighting.drawWindows({ drawImage(color: number, ...args: number[]) {
				peak = Math.max(peak, color >>> 24);
				right = Math.max(right, args[4] + args[6]);
				bottom = Math.max(bottom, args[5] + args[7]);
			} } as any);
			return peak;
		}
		const direct = sample(8);
		expect(right).at.most(160);
		expect(direct).above(sample(17));
		sample(12.5);
		expect(bottom).at.most(120);
		expect(lighting.blocked(159, 110, 161, 110)).true;
		map.entitiesDrawable.splice(2);
		map.geometryRevision = 1;
		sample(8);
		expect(right).above(160);
		expect(lighting.blocked(159, 110, 161, 110)).false;
	});
});
