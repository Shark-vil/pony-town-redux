import { createCamera } from '../common/camera';
import { mixColliders } from '../common/colliders';
import { canLand, isStaticCollision } from '../common/collision';
import { colorToCSS, withAlphaFloat } from '../common/color';
import { decompressPonyString } from '../common/compressPony';
import { OFFLINE_PONY, PONY_TYPE, REGION_SIZE, tileHeight, tileWidth } from '../common/constants';
import { createBaseEntity, getEntityType } from '../common/entities';
import { compareEntities, entityInRange } from '../common/entityUtils';
import { EntityFlags, EntityState, MapType, Point, Season, setAnimationToEntityState, TileType } from '../common/interfaces';
import { mixInteract, mixTrigger } from '../common/mixins';
import { rectToScreen, toScreenX, toScreenY, toScreenYWithZ, toWorldX, toWorldY, toWorldZ } from '../common/positionUtils';
import { HOUR_LENGTH, isNight } from '../common/timeUtils';
import { containsPoint, loopingFrame } from '../common/utils';
import { isInWaterAt, paintPlatforms } from '../common/worldMap';
import * as sprites from '../generated/sprites';
import { ContextSpriteBatch } from '../graphics/contextSpriteBatch';
import { mockPaletteManager } from '../graphics/paletteManager';
import { createCanvas } from './canvasUtils';
import { createAnEntity } from './entities';
import { createLightData, getLightColor, getShadowColor } from './environmentClock';
import type { Entity } from './interfaces';
import { createPreviewMap } from './mapPreview';
import { fakePaletteManager, mixAnimation } from './mixins';
import { releaseEntity } from './pony';
import { fly, lie, sit, stand, swim, trot } from './ponyAnimations';
import { drawPony } from './ponyDraw';
import { defaultDrawOptions, defaultDrawPonyOptions, defaultPonyState } from './ponyHelpers';
import { toPalette } from './ponyPalette';
import { spriteParts } from './spriteLayers';
import { layerOptions, paintedLayers, projectColliders, SpriteProject, SpriteProjectBox, spriteStyle } from './spriteProject';
import type { StudioAtlas } from './studioAtlas';
import { createTileSets, drawTiles } from './tileUtils';
import { addEntity, removeEntity, setTile, updateEntitiesCoverLifted, updateMap } from './worldMap';

const center = REGION_SIZE / 2;
export const stageX = center * tileWidth;
export const stageY = center * tileHeight;
export type StudioTest = 'edit' | 'walk' | 'fly' | 'pony' | 'bat';
const poses = { stand, trot, sit, lie, fly };
const solid = '#ff9b4b';
export const regions: Record<SpriteProjectBox['type'], [string, string, string]> = {
	colliderRect: [solid, 'Block', 'Преграда'], colliderRound: [solid, 'Rounded', 'Скругление'],
	interact: ['#fff16f', 'Use', 'Действие'], zone: ['#80f0d0', 'Trigger', 'Триггер'],
	cover: ['#63cbff', 'Cover', 'Перекрытие'], walkable: ['#ffa9f6', 'Platform', 'Настил'],
	bounds: ['#ba95ff', 'Bounds', 'Границы'],
	taperColliderSE: [solid, 'Taper SE', 'Скос ЮВ'], taperColliderSW: [solid, 'Taper SW', 'Скос ЮЗ'],
	taperColliderNW: [solid, 'Taper NW', 'Скос СЗ'], taperColliderNE: [solid, 'Taper NE', 'Скос СВ'],
	skewColliderNW: [solid, 'Skew NW', 'Сдвиг СЗ'], skewColliderNE: [solid, 'Skew NE', 'Сдвиг СВ'],
	triangleColliderNW: [solid, 'Triangle NW', 'Треугольник СЗ'], triangleColliderNE: [solid, 'Triangle NE', 'Треугольник СВ'],
};

/** One private region. Uses the same collision generator, views and terrain as the map editor. */
export class StudioPreview {
	private readonly camera = { ...createCamera(), w: stageX * 2, h: stageY * 2 };
	private readonly batch = new ContextSpriteBatch(this.canvas);
	private readonly lightBatch = new ContextSpriteBatch(createCanvas(stageX * 2, stageY * 2));
	private readonly pony = toPalette(decompressPonyString(OFFLINE_PONY), mockPaletteManager);
	private readonly bat: Entity = createBaseEntity(0, 0, center, center);
	private readonly map = createPreviewMap({
		width: REGION_SIZE, height: REGION_SIZE, type: MapType.None, defaultTile: TileType.Grass,
	}, new Array<number>(REGION_SIZE * REGION_SIZE).fill(TileType.Grass));
	private readonly player: Entity = createBaseEntity(PONY_TYPE, 1, center - 2, center);
	private tiles = createTileSets(mockPaletteManager, Season.Summer, MapType.None);
	private light = createLightData(Season.Summer);
	private entity?: Entity;
	private options = { ...defaultDrawOptions };
	timing?: { fps: number; frames: number };
	blocked = false;
	pose: keyof typeof poses = 'stand';
	faceRight = false;
	headTurned = false;
	readonly areas: SpriteProjectBox[] = [];
	constructor(readonly canvas: HTMLCanvasElement, readonly atlas: StudioAtlas) {
		canvas.width = stageX * 2;
		canvas.height = stageY * 2;
		fakePaletteManager(() => mixAnimation(sprites.bat, 8, 10, 8, { useGameTime: true })(this.bat, {}, this.options));
	}

	set(project: SpriteProject, season: Season, tile: TileType, object?: string, active = false) {
		const layers = paintedLayers(project).map(layer => ({
			sprite: this.atlas.entries.get(layer.spriteKey)!.sprite, ...layerOptions(layer),
		}));
		const entity = fakePaletteManager(() => {
			if (object) return createAnEntity(getEntityType(object), 0, center, center, {}, mockPaletteManager, { season });
			const base: Entity = createBaseEntity(0, 0, center, center);
			base.order = project.order || 0;
			if (active) base.state = setAnimationToEntityState(base.state, 1);
			const segments = projectColliders(project.boxes);
			if (segments.length) mixColliders(...segments)(base, {}, { season });
			const use = project.boxes.find(box => box.type === 'interact');
			if (use) mixInteract(use.x, use.y, use.w, use.h, use.interactRange)(base, {}, { season });
			const zone = project.boxes.find(box => box.type === 'zone');
			if (zone) mixTrigger(zone.x, zone.y, zone.w, zone.h, !!zone.tall)(base, {}, { season });
			for (const part of spriteParts(layers, spriteStyle(project))) {
				if (part.bounds) base.bounds = part.bounds;
				part(base, {}, { season });
			}
			return base;
		});
		if (season !== this.options.season) {
			this.tiles = createTileSets(mockPaletteManager, season, MapType.None);
			this.light = createLightData(season);
			this.options.season = season;
		}
		if (this.entity) removeEntity(this.map, this.entity);
		this.entity = entity;
		this.areas.length = 0;
		if (object) {
			const add = (area: Omit<SpriteProjectBox, 'id'>) =>
				this.areas.push({ ...area, id: 'sample-' + this.areas.length, visible: true });
			for (const c of entity.colliders || []) add({ type: 'colliderRect', ...c });
			if (entity.triggerBounds) add({ type: 'zone', ...rectToScreen(entity.triggerBounds), tall: entity.triggerTall });
			if (entity.interactBounds) add({ type: 'interact', ...entity.interactBounds, interactRange: entity.interactRange });
			if (entity.coverBounds) add({ type: 'cover', ...entity.coverBounds });
			if (!entity.draw && entity.bounds && entity.bounds.w && entity.bounds.h)
				add({ type: 'bounds', ...entity.bounds });
		}
		const platforms = object ? [] : project.boxes.filter(b => b.type === 'walkable');
		for (let y = 0; y < REGION_SIZE; y++) {
			for (let x = 0; x < REGION_SIZE; x++) setTile(this.map, x, y, tile);
		}
		paintPlatforms(this.map, center, center, platforms, setTile);
		addEntity(this.map, entity);
		updateMap(this.map, 0);
	}

	reset(flying = false) {
		this.blocked = false;
		this.player.state = flying ? EntityState.Flying : 0;
		this.player.z = flying ? 0.65 : 0;
		this.player.x = center - 2;
		this.player.y = center;
	}
	get location() {
		return { x: toScreenX(this.player.x) - stageX, y: toScreenY(this.player.y) - stageY };
	}
	get landing() { return canLand(this.player, this.map); }
	get water() { return isInWaterAt(this.map, this.player.x, this.player.y); }
	get inRange() {
		return !!this.entity?.interactRange && entityInRange(this.entity, this.player);
	}
	get triggered() {
		const e = this.entity;
		return !!e?.triggerBounds && (e.triggerTall || !this.player.z) &&
			containsPoint(e.x, e.y, e.triggerBounds, this.player.x, this.player.y);
	}
	move(point: Point) {
		const { x, y } = this.player;
		const dx = toWorldX(point.x) + center - x, dy = toWorldY(point.y) + center - y;
		const steps = Math.max(1, Math.ceil(Math.hypot(dx * tileWidth, dy * tileHeight)));
		this.blocked = false;
		for (let i = 1; i <= Math.min(steps, 384); i++) {
			const next = { x: x + dx * i / steps, y: y + dy * i / steps };
			if (isStaticCollision({ ...this.player, ...next }, this.map)) {
				this.blocked = true;
				break;
			}
			Object.assign(this.player, next);
		}
	}

	/** Suggest the lower quarter of the visible silhouette. Shadows and editor guides are excluded. */
	suggest() {
		const { canvas, batch } = this;
		batch.start(sprites.paletteSpriteSheet, 0);
		this.entity?.draw?.(batch, { ...this.options, shadowColor: 0 });
		batch.end();
		const { width, height } = canvas;
		const rgba = canvas.getContext('2d')!.getImageData(0, 0, width, height).data;
		let bottom = height - 1, top = 0;
		const opaque = (y: number, x: number) => rgba[4 * (y * width + x) + 3] > 32;
		const row = (y: number) => {
			for (let x = 0; x < width; x++) if (opaque(y, x)) return true;
			return false;
		};
		while (bottom >= 0 && !row(bottom)) bottom--;
		if (bottom < 0) throw new Error('No visible pixels. Check layers and origin.');
		while (top < bottom && !row(top)) top++;
		const h = Math.ceil((bottom - top + 1) / 4);
		let left = width, right = 0;
		for (let y = bottom; y > bottom - h; y--) {
			for (let x = 0; x < width; x++) {
				if (opaque(y, x)) {
					left = Math.min(left, x);
					right = Math.max(right, x);
				}
			}
		}
		return { x: left - stageX, y: bottom + 1 - h - stageY, w: right - left + 1, h };
	}

	// Match the default light and merge shaders. Enhanced map lighting also depends on nearby walls and windows.
	private drawLight(ctx: CanvasRenderingContext2D, entity: Entity) {
		const { lightBatch, options } = this;
		const { canvas } = lightBatch;
		const light = canvas.getContext('2d')!;
		light.save();
		if (entity.drawLightSprite) {
			lightBatch.start(sprites.normalSpriteSheet, 0);
			entity.drawLightSprite(lightBatch, options);
			lightBatch.end();
			light.globalCompositeOperation = 'lighter';
		}
		light.fillStyle = colorToCSS(options.lightColor);
		light.fillRect(0, 0, canvas.width, canvas.height);
		if (entity.lightOn && entity.lightBounds && entity.lightColor !== undefined) {
			const { x, y, w, h } = entity.lightBounds;
			light.globalCompositeOperation = 'lighter';
			light.translate(stageX + x + w / 2, toScreenYWithZ(entity.y, entity.z) + y + h / 2);
			light.scale(w / 2, h / 2);
			const gradient = light.createRadialGradient(0, 0, 0, 0, 0, 1);
			for (let i = 0; i <= 10; i++) {
				const strength = Math.min(1, 1.1 - i / 10);
				gradient.addColorStop(i / 10, colorToCSS(withAlphaFloat(entity.lightColor, strength * strength)));
			}
			light.fillStyle = gradient;
			light.fillRect(-1, -1, 2, 2);
		}
		light.restore();
		ctx.drawImage(canvas, 0, 0);
	}

	draw(project: SpriteProject, test: StudioTest, hour: number, time: number, guides: boolean, selected?: string, library = false) {
		const { batch, player, options, map, entity: e, canvas } = this;
		if (!e) return;
		options.gameTime = time;
		const automatic = library ? e.flags & EntityFlags.OnOff : project.autoLight;
		const night = isNight(HOUR_LENGTH * hour);
		// TorchController sets the animation and the light together when it switches a placement.
		if (automatic) e.state = night ? setAnimationToEntityState(EntityState.On, 1) : EntityState.None;
		options.shadowColor = getShadowColor(this.light, HOUR_LENGTH * hour);
		options.lightColor = getLightColor(this.light, HOUR_LENGTH * hour);
		const walking = test === 'walk' || test === 'fly';
		updateEntitiesCoverLifted(map, player, false, 1);
		if (!walking) e.coverLifting = 0;
		batch.start(sprites.paletteSpriteSheet, 0);
		drawTiles(batch, map.regions[0]!, this.camera, map, this.tiles, options);
		const state = defaultPonyState();
		const ponyOptions = defaultDrawPonyOptions();
		ponyOptions.gameTime = time;
		ponyOptions.shadowColor = options.shadowColor;
		const holding = test === 'pony' || test === 'bat';
		if (e.bobs?.length) e.z = holding ? 0 : toWorldZ(e.bobs[loopingFrame(time, e.bobsFps!, e.bobs.length)]);
		if (holding && this.faceRight) {
			ponyOptions.flipped = true;
			batch.save();
			batch.translate(stageX * 2, 0);
			batch.scale(-1, 1);
		}
		state.animation = test === 'pony' ? poses[this.pose] : test === 'fly' ? fly : test === 'walk' && this.water ? swim : stand;
		state.animationFrame = loopingFrame(time, state.animation.fps, state.animation.frames.length);
		this.timing = library ? e.seekAnimation?.(time) : undefined;
		if (test === 'pony') {
			if (state.animation.frames.length > 1) {
				this.timing = { fps: state.animation.fps, frames: state.animation.frames.length };
			}
			state.headTurned = this.headTurned;
			// The standard apple seat gives a useful starting point even before a grip is added.
			state.holding = { ...e, pickableX: e.pickableX ?? 29, pickableY: e.pickableY ?? 47 };
			drawPony(batch, this.pony, state, stageX, stageY, ponyOptions);
		} else if (test === 'bat') {
			this.timing = this.bat.seekAnimation?.(time);
			this.bat.draw!(batch, options);
			const { batX, batY } = project.grip || { batX: 0, batY: 14 };
			e.draw?.call({ ...e, x: center + toWorldX(batX), y: center + toWorldY(batY) }, batch, options);
		} else {
			const drawPlayer = () => {
				ponyOptions.swimming = test === 'walk' && this.water;
				drawPony(batch, this.pony, state, toScreenX(player.x), toScreenY(player.y - player.z), ponyOptions);
			};
			const behind = walking && compareEntities(e, player) > 0;
			if (behind) drawPlayer();
			e.draw?.(batch, options);
			if (walking && !behind) drawPlayer();
		}
		if (holding && this.faceRight) batch.restore();
		batch.end();
		const ctx = canvas.getContext('2d')!;
		ctx.save();
		ctx.globalCompositeOperation = 'multiply';
		if (!holding && (e.lightOn || e.lightSpriteOn) && (!automatic || night)) this.drawLight(ctx, e);
		else {
			ctx.fillStyle = colorToCSS(options.lightColor);
			ctx.fillRect(0, 0, canvas.width, canvas.height);
		}
		ctx.translate(stageX, stageY);
		ctx.globalCompositeOperation = 'source-over';
		if (guides && !holding) {
			const boxes = library ? this.areas : project.boxes;
			for (const box of boxes) {
				if (!box.visible) continue;
				const [color] = regions[box.type];
				ctx.strokeStyle = box.id === selected ? '#fff' : color;
				ctx.strokeRect(box.x + .5, box.y + .5, box.w - 1, box.h - 1);
				ctx.fillStyle = color + '55';
				const segments = projectColliders([box]);
				if (!segments.length) ctx.fillRect(box.x, box.y, box.w, box.h);
				else for (const r of segments) ctx.fillRect(r.x, r.y, r.w, r.h);
				if (!library && test === 'edit' && box.id === selected && !box.locked) {
					ctx.fillStyle = '#222';
					ctx.fillRect(box.x + box.w - 3, box.y + box.h - 3, 7, 7);
					ctx.fillStyle = '#fff';
					ctx.fillRect(box.x + box.w - 2, box.y + box.h - 2, 5, 5);
				}
			}
			ctx.fillStyle = '#fff';
			ctx.fillRect(-3, 0, 7, 1);
			ctx.fillRect(0, -3, 1, 7);
		}
		ctx.restore();
	}
	dispose() {
		if (this.entity) removeEntity(this.map, this.entity);
		this.entity = undefined;
		releaseEntity(this.bat);
	}
}
