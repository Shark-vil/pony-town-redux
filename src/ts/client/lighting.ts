import { Camera, MapType } from '../common/interfaces';
import { Entity, Pony, DrawOptions, WorldMap } from './interfaces';
import { Surface, PaletteSpriteBatch, SpriteBatch } from '../graphics/interfaces';
import { lightMask } from './lightMask';
import { drawPonyEntity } from './pony';
import { getHour } from '../common/timeUtils';
import { PONY_TYPE } from '../common/constants';
import { lanternOnWall, lanternOn, lanternOnTable, gardenLanternPost, torch, torchOn, house, window1 } from '../common/entities';
import { isBoundsVisible } from '../common/camera';
import { isHidden } from '../common/entityUtils';
import { toScreenX, toScreenY } from '../common/positionUtils';
import { multiplyColor, lerpColors } from '../common/color';
import { clamp } from '../common/utils';

export class SkyLight {
	x = 0;
	y = 0;
	strength = 0;
	length = 0;
	elevation = 0;
	daylight = 0;
	night = false;

	update(time: number) {
		const hour = getHour(time);
		this.night = hour < 4.75 || hour >= 20.25;
		const phase = this.night ? ((hour + 3.75) % 24) / 8.5 : (hour - 4.75) / 15.5;
		const angle = Math.PI * phase;
		const elevation = Math.sin(angle);
		// Ground projection in art pixels. The source travels left to right behind the scene.
		this.elevation = elevation;
		this.daylight = clamp(.5 + (this.night ? -2 : 2) * elevation, 0, 1);
		this.x = Math.cos(angle);
		this.y = .40 + .40 * elevation;
		this.strength = Math.min(1, elevation * 5) * (this.night ? .22 : 1);
		this.length = 1.57 - 1.25 * elevation;
	}

	projectionScale(height: number) {
		return Math.min(this.length, 146 / (Math.hypot(this.x, this.y) * height));
	}
}

interface Visibility {
	x: number;
	y: number;
	w: number;
	h: number;
	spans: Int32Array;
	frame: number;
}

export class Lighting {
	readonly sky = new SkyLight();
	readonly projected = new Set<Entity>();
	private walls = new Set<number>();
	private faces = new Map<number, Entity>();
	private previous = new Set<number>();
	private revision = -1;
	private lights: Entity[] = [];
	private casters: Entity[] = [];
	private windows: Entity[] = [];
	private stride = 0;
	private indoor = false;
	private cave = false;
	private lampStrength = 1;
	paneColor = 0xffffffff;
	private cache = new Map<Entity, Visibility>();
	private frame = 0;
	private limit = 0;
	source?: Entity;
	rebuilds = 0;
	hits = 0;
	emitters = 0;
	get masks() { return this.cache.size; }
	get spans() {
		let count = 0;
		this.cache.forEach(m => count += m.spans.length / 4);
		return count;
	}

	prepare(map: WorldMap, time: number, ambient: Float32Array, high = true) {
		this.limit = high ? 32 : 16;
		this.emitters = 0;
		this.frame++;
		this.cache.forEach((m, e) => { if (m.frame < this.frame - 1) this.cache.delete(e); });
		this.sky.update(time);
		this.projected.clear();
		this.indoor = map.type === MapType.House;
		this.cave = map.type === MapType.Cave;
		const { daylight, elevation, night } = this.sky;
		const lowSun = night ? 0 : (1 - elevation) * this.sky.strength;
		this.lampStrength = this.cave ? .64 : 1 - .93 * daylight;
		this.paneColor = lerpColors(0x9db5baff, 0xfffdf2ff, daylight);
		// Leave half the light buffer for beams, flames and emissive pixels.
		// Lift cool shadows from the shared clock without losing Brighter darkness.
		if (!this.cave) {
			const shade = 1 - daylight;
			if (this.indoor) {
				ambient[0] = ambient[0] * (1.04 - .19 * lowSun) + .36 * shade;
				ambient[1] = ambient[1] * (1.04 - .33 * lowSun) + .34 * shade;
				ambient[2] = ambient[2] * (1.06 - .20 * lowSun) + .46 * shade;
			} else {
				const evening = lowSun * Math.max(0, -this.sky.x);
				ambient[0] += .22 * shade + .085 * evening;
				ambient[1] += .26 * shade - .20 * evening;
				ambient[2] += .32 * shade - .045 * evening;
			}
		}
		for (let i = 0; i < 3; i++) ambient[i] *= .5;
		const revision = map.geometryRevision || 0;
		if (revision === this.revision) return;
		this.revision = revision;
		this.windows.length = 0;
		const spare = this.previous;
		this.previous = this.walls;
		this.walls = spare;
		this.walls.clear();
		this.faces.clear();
		this.stride = map.width + 1;
		for (const e of map.entitiesDrawable) {
			if (e.wallPart === 16 || e.wallPart === 17) {
				const cell = Math.floor(e.y) * this.stride + Math.floor(e.x);
				this.walls.add(cell * 2 + e.wallPart - 16);
				if (e.wallPart === 16) this.faces.set(cell, e);
			}
			if (this.indoor && e.type === window1.type && this.windows.length < 24) this.windows.push(e);
		}
		this.walls.forEach(wall => { if (!this.previous.has(wall)) this.invalidate(wall); });
		this.previous.forEach(wall => { if (!this.walls.has(wall)) this.invalidate(wall); });
	}

	private prioritize(list: Entity[], camera: Camera, lights: boolean) {
		const cx = camera.x + camera.w / 2, cy = camera.actualY + camera.h / 2;
		const score = (e: Entity) => {
			const dx = toScreenX(e.x) - cx, dy = toScreenY(e.y) - cy;
			const area = lights && e.lightBounds ? e.lightBounds.w * e.lightBounds.h : 1;
			return (e.type === PONY_TYPE ? 1e6 : 0) + area / (1 + dx * dx + dy * dy);
		};
		list.sort((a, b) => score(b) - score(a) || a.id - b.id);
	}

	visibleLights(entities: Entity[], camera: Camera, hidden: boolean) {
		this.lights.length = 0;
		for (const e of entities) {
			if ((e.lightOn !== false || e.lightOpacity) && (!isHidden(e) || hidden) &&
				isBoundsVisible(camera, e.lightBounds, e.x, e.y)) this.lights.push(e);
		}
		if (this.lights.length > this.limit) this.prioritize(this.lights, camera, true);
		return this.lights;
	}

	private invalidate(edge: number) {
		const x = ((edge >> 1) % this.stride) * 32, y = Math.floor((edge >> 1) / this.stride) * 24;
		this.cache.forEach((m, source) => {
			if (Math.abs(m.x - x) <= m.w / 2 + 32 && Math.abs(m.y - y) <= m.h / 2 + 24) this.cache.delete(source);
		});
	}

	// Keep geometry only. Color, time, flicker and animated poses remain live.
	filter = (batch: SpriteBatch, color: number, x: number, y: number, w: number, h: number) => {
		const e = this.source;
		if (!e || !(w > 0 && h > 0 && w <= 768 && h <= 768) || !Number.isFinite(x + y) || this.emitters >= this.limit) return;
		this.emitters++;
		let profile = 0, lift = 0, sill = 0;
		const mounted = e.type === lanternOnWall.type;
		const post = e.type === gardenLanternPost.type;
		const flame = mounted || post || e.type === lanternOn.type || e.type === lanternOnTable.type;
		const fire = e.type === torch.type || e.type === torchOn.type;
		x = Math.round(x);
		y = Math.round(y);
		const gain = (flame || fire) ? this.lampStrength * (fire ? .74 : .88) : .43;
		const tint = multiplyColor(color, gain * (e.lightScale || 1));
		const depth = batch.depth;
		if (flame || fire) {
			// Four tabletop lanterns in the original house reuse the raised wall sprite.
			// Position the pool at the wick. Only a nearby supporting edge makes a spot.
			const col = Math.round(x / 32), row = Math.round(y / 24);
			const dx = x - col * 32, dy = y - row * 24;
			// Keep the wick fixed at the center of the first luminous animation frame.
			const wick = y - (post ? 31 : mounted ? 26 : fire ? 25 : e.type === lanternOnTable.type ? 16 : 2);
			if (mounted && Math.abs(dx) <= 4 && this.wall(col, Math.floor(y / 24), true)) {
				profile = dx < 0 || col === this.stride - 1 ? 2 : 1;
				x = col * 32 + (profile === 1 ? 1 : -1);
			} else if (mounted && Math.abs(dy) <= 5 && this.wall(Math.floor(x / 32), row, false)) {
				profile = dy < 0 ? 4 : 3;
				sill = row * 24;
				if (profile === 3) {
					this.wallGlow(batch, tint, x, wick, row);
					y = sill + 1;
					lift = y - wick;
				}
			}
			if (profile !== 3) {
				// The raised sprite can span more than one row. Its light
				// must stay in the room occupied by the object's base.
				let center = wick;
				for (let edge = Math.floor(y / 24); edge * 24 >= center; edge--) {
					if (this.wall(Math.floor(x / 32), edge, false)) {
						center = edge * 24 + 1;
						break;
					}
				}
				y = center;
			}
			// Cave lamps are spaced for their full authored reach along the tracks.
			if (!this.cave) {
				w = fire ? 182 : profile ? 150 : 98;
				h = fire ? 148 : profile ? 126 : 86;
			}
		}
		batch.depth = profile;
		if (!this.walls.size) {
			batch.drawImage(tint, -1, -1, 2, 2, x - w / 2, y - h / 2, w, h);
			batch.depth = depth;
			return;
		}
		// A pony's head can overlap the room behind a wall. Trace from the feet
		// to the animated light and stop at the last pixel on the carrier's side.
		if (e.type === PONY_TYPE) {
			const fx = toScreenX(e.x), fy = toScreenY(e.y);
			const dx = x - fx, dy = y - fy;
			const steps = Math.max(Math.abs(dx), Math.abs(dy));
			if (steps > 128) { batch.depth = depth; return; }
			x = fx;
			y = fy;
			for (let i = 1; i <= steps; i++) {
				const nx = fx + Math.round(dx * i / steps), ny = fy + Math.round(dy * i / steps);
				if (this.blocked(x, y, nx, ny)) break;
				x = nx;
				y = ny;
			}
		}
		// A source exactly on a divider belongs to its containing tile.
		if (x % 32 === 0 && this.wall(x / 32, Math.floor(y / 24), true)) x += x / 32 === this.stride - 1 ? -1 : 1;
		if (y % 24 === 0 && this.wall(Math.floor(x / 32), y / 24, false)) y++;
		const m = this.cache.get(e);
		let runs: Int32Array | number[];
		if (!m || m.x !== x || m.y !== y || m.w !== w || m.h !== h) {
			runs = lightMask(this.walls, this.stride, x, y, w, h);
			// Up to 32 live fields plus the previous frame. Cap retained runs at 4 MiB.
			// A simultaneous magic flash must not displace the carrier's steady field.
			if ((!m || m.frame !== this.frame) && runs.length <= 16384) {
				this.cache.set(e, { x, y, w, h, spans: new Int32Array(runs), frame: this.frame });
			}
			this.rebuilds++;
		} else {
			runs = m.spans;
			m.frame = this.frame;
			this.hits++;
		}
		for (let i = 0; i < runs.length; i += 4) {
			const a = profile === 1 ? Math.max(x - 1, runs[i]) : runs[i];
			const end = runs[i] + runs[i + 2];
			const width = (profile === 2 ? Math.min(x + 1, end) : end) - a;
			const b = profile === 3 ? Math.max(sill, runs[i + 1]) : runs[i + 1];
			const bottom = runs[i + 1] + runs[i + 3];
			const height = (profile === 4 ? Math.min(sill, bottom) : bottom) - b;
			if (width <= 0 || height <= 0) continue;
			const radius = h / 2 + lift;
			batch.drawImage(tint, 2 * (a - x) / w, (b - y + lift) / radius, 2 * width / w, height / radius, a, b, width, height);
		}
		batch.depth = depth;
	}

	// Illuminate only the visible front face. The separate floor cone stays
	// inside the supporting edge, even when this wall is set to short.
	private wallGlow(batch: SpriteBatch, tint: number, x: number, wick: number, row: number) {
		const col = Math.floor(x / 32);
		const cell = row * this.stride + col;
		const height = (i: number) => {
			const face = this.faces.get(i);
			return face && (face.wallFaceHeight || (this.indoor && row === 3 ? 78 : 15));
		};
		const h = height(cell)!;
		const bottom = row * 24, top = Math.max(bottom - h, wick - 42);
		const left = height(cell - 1) === h && !this.wall(col, row, true) ? x - 32 : col * 32;
		const right = height(cell + 1) === h && !this.wall(col + 1, row, true) ? x + 32 : (col + 1) * 32;
		batch.depth = 0;
		batch.drawImage(tint, (left - x) / 32, (top - wick) / 42, (right - left) / 32, (bottom - top) / 42,
			left, top, right - left, bottom - top);
	}

	shade(batch: PaletteSpriteBatch, start: number, e: Entity) {
		if (!batch.shadeSurface) return;
		const surface = e.canopyOffset !== undefined ? Surface.Crown : e.trunk ? Surface.Trunk :
			e.type === house.type ? Surface.Roof : e.wallPart ? Surface.Wall : e.type === PONY_TYPE ? Surface.Pony :
			e.cushion ? Surface.Fabric : e.casterHeight ? Surface.Wood : undefined;
		if (surface) batch.shadeSurface(start, surface);
	}

	// The cached pose and its projected copy must use the exact same color.
	shadowColor(e: Entity, original: number) {
		return e.type === PONY_TYPE ? (original & 0xffffff00) | (original & 255) >> 1 : 0;
	}

	shadows(batch: PaletteSpriteBatch, map: WorldMap, camera: Camera, options: DrawOptions) {
		const sky = this.sky;
		const outside = !this.indoor && !this.cave;
		this.casters.length = 0;
		for (const e of map.entitiesDrawable) {
			const pony = e.type === PONY_TYPE;
			const wall = e.wallPart === 16 || e.wallPart === 17;
			if (!(pony || wall || e.trunk || e.casterHeight) || isHidden(e) || pony && (!outside || (e as Pony).swimming)) continue;
			const x = toScreenX(e.x), y = toScreenY(e.y) - (e.canopyOffset || 0);
			if (x < camera.x - 235 || x > camera.x + camera.w + 235 ||
				y < camera.actualY - 170 || y > camera.actualY + camera.h + 80) continue;
			this.casters.push(e);
		}
		const cap = this.limit * 6;
		if (this.casters.length > cap) this.prioritize(this.casters, camera, false);
		const count = Math.min(cap, this.casters.length);
		if (outside && batch.shadowStart && batch.projectShadow) {
			const oldShadow = options.shadowColor;
			if (options.useDepthBuffer && batch.shadowPass) batch.shadowPass(true);
			for (let i = 0; i < count; i++) {
				const e = this.casters[i];
				const pony = e.type === PONY_TYPE;
				if (!pony && !e.draw || e.cushion) continue;
				const start = batch.shadowStart();
				const x = toScreenX(e.x), y = toScreenY(e.y) - (e.canopyOffset || 0);
				const height = e.casterHeight || 42;
				const rise = e.bounds ? -e.bounds.y - (e.canopyOffset || 0) : 0;
				const scale = sky.projectionScale(Math.max(height, rise));
				const crown = e.canopyOffset !== undefined;
				const strength = (pony && !options.useDepthBuffer ? .085 : .29) * sky.strength;
				this.projected.add(e);
				if (strength < 1 / 255) continue;
				options.shadowColor = this.shadowColor(e, oldShadow);
				if (pony) drawPonyEntity(batch, e as Pony, options);
				else e.draw!(batch, options);
				batch.projectShadow(start, x, y, sky.x * scale, sky.y * scale, crown ? .86 : 1, strength);
			}
			options.shadowColor = oldShadow;
			if (options.useDepthBuffer && batch.shadowPass) batch.shadowPass(false);
		}
		for (let i = 0; i < count; i++) this.contact(batch, this.casters[i]);
	}

	private contact(batch: PaletteSpriteBatch, e: Entity) {
		if (e.type === PONY_TYPE || e.trunk || !batch.shadeSurface) return;
		const x = toScreenX(e.x), y = toScreenY(e.y) - (e.canopyOffset || 0);
		const start = batch.index || 0;
		if (e.wallPart) {
			if (e.wallPart === 17) batch.drawRect(0x20112744, x - 8, y - 24, 16, 48);
			else batch.drawRect(0x20112750, x - 32, y - 6, 64, 14);
		} else if (e.canopyOffset !== undefined) {
			const width = Math.round(e.casterHeight! * .43);
			batch.drawRect(0x151c3280, x - (width >> 1), y - 12, width, 26);
		} else if (e.type === house.type) {
			batch.drawRect(0x1a102760, x - 101, y - 22, 202, 37);
		} else if (e.bounds) {
			const { w, h, x: left, y: top } = e.bounds;
			const cushion = e.cushion;
			const bottom = y + top + h;
			const half = Math.ceil(w * .66);
			const depth = cushion ? 9 : Math.min(17, Math.ceil(h * .42), Math.ceil(w * .58));
			batch.drawRect(0x20112760, x + left + (w >> 1) - half, bottom - depth - (cushion ? 2 : 5), half * 2, depth * 2);
		}
		batch.shadeSurface(start, Surface.Contact);
	}

	wall(x: number, y: number, vertical: boolean) {
		return this.walls.has((y * this.stride + x) * 2 + Number(vertical));
	}

	// Test crossed grid edges, including both axes on a corner.
	blocked(x: number, y: number, nx: number, ny: number) {
		const a = Math.floor(x / 32), b = Math.floor(y / 24);
		const c = Math.floor(nx / 32), d = Math.floor(ny / 24);
		return a !== c && (this.wall(Math.max(a, c), b, true) || this.wall(Math.max(a, c), d, true)) ||
			b !== d && (this.wall(a, Math.max(b, d), false) || this.wall(c, Math.max(b, d), false));
	}

	private windowRays = new Uint8Array(32);

	drawWindows(batch: SpriteBatch) {
		const sky = this.sky;
		const depth = batch.depth;
		const spill = lerpColors(0x4d78faff, 0xffc266ff, sky.daylight);
		const diffuse = lerpColors(0x94b9ffff, 0xffdfaaff, sky.daylight);
		for (const e of this.windows) {
			const col = Math.round(e.x), row = Math.round(e.y);
			const vertical = this.wall(col, Math.floor(e.y), true) && !this.wall(Math.floor(e.x), row, false);
			if (!vertical && !this.wall(Math.floor(e.x), row, false)) continue;
			const side = vertical ? (e.x < col || col === this.stride - 1 ? -1 : 1) : (e.y < row ? -1 : 1);
			const incidence = side * (vertical ? sky.x : sky.y);
			const sill = vertical ? col * 32 : row * 24;
			const center = vertical ? toScreenY(e.y) : toScreenX(e.x);
			// Fade grazing light before one pixel of depth could cross a whole tile.
			const power = clamp((incidence - .05) * 2.6, 0, 1) * sky.strength;
			// The strip of wood directly below the glass is on the face of the wall.
			if (!vertical && side > 0 && row === 3) {
				batch.depth = 0;
				batch.drawImage(multiplyColor(spill, .12 + .18 * power),
					-1, -1, 2, 1.2, center - 24, sill - 34, 48, 34);
			}
			this.beam(batch, vertical, side, sill, center, 0, 18,
				multiplyColor(diffuse, .045 + .036 * sky.daylight));
			if (power < .01) continue;
			// Advance exactly one pixel along the inward normal. The tangent
			// must come from the same sky vector as the ground projections.
			const slope = (vertical ? sky.y : sky.x) / incidence;
			const low = 1 - sky.elevation;
			// Keep a soft shaft at moonrise and overhead, even in short rooms.
			const reach = sky.night ? 108 + 108 * low : 24 + 328 * low;
			const length = Math.min(158, Math.round(reach * incidence));
			if (length < 2) continue;
			const tint = sky.night ? 0x629dffff : lerpColors(0xffac56ff, 0xffe296ff, sky.elevation);
			this.beam(batch, vertical, side, sill, center, slope, length,
				multiplyColor(tint, power * (sky.night ? .68 : .10 + .36 * low)), sky.night);
		}
		batch.depth = depth;
	}

	private beam(batch: SpriteBatch, vertical: boolean, side: number, sill: number, center: number,
		slope: number, length: number, color: number, moon = false) {
		const width = (vertical ? 22 : 30) + (moon ? 2 : 0);
		const rays = this.windowRays;
		rays.fill(1);
		batch.depth = (vertical ? 6 : 5) + (moon ? 2 : 0);
		let last = center - width / 2;
		for (let j = 0; j < length; j++) {
			const a = center - width / 2 + Math.round(j * slope);
			const b = sill + side * j + (side < 0 ? -1 : 0);
			const crossing = j && (a !== last || (side > 0 ? b : b + 1) % (vertical ? 32 : 24) === 0);
			let start = -1;
			for (let i = 0; i <= width; i++) {
				if (crossing && rays[i] && (vertical ?
					this.blocked(b - side, last + i, b, a + i) :
					this.blocked(last + i, b - side, a + i, b))) rays[i] = 0;
				if (i < width && rays[i]) {
					if (start < 0) start = i;
				} else if (start >= 0) {
					const u = 2 * start / width - 1, v = j / length, du = 2 * (i - start) / width;
					if (vertical) batch.drawImage(color, v, u, 1 / length, du, b, a + start, 1, i - start);
					else batch.drawImage(color, u, v, du, 1 / length, a + start, b, i - start, 1);
					start = -1;
				}
			}
			last = a;
		}
	}
}
