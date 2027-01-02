import { createCamera } from '../common/camera';
import { isStaticCollision } from '../common/collision';
import { deserializeTiles } from '../common/compress';
import { REGION_SIZE, tileWidth } from '../common/constants';
import { elevationPlan, footprint, sceneryFootprint } from '../common/elevation';
import { getEntityKeys, getEntityType, holly } from '../common/entities';
import { MapFlags, Point, TileType, ToolsMapInfo } from '../common/interfaces';
import { EditorLayout, EditorScene, groupParts, plantPosition, projectScenery, Scenery, SceneryObject, sceneryPosition, sceneryRoot } from '../common/mapEditor';
import { roundPosition, toScreenYWithZ } from '../common/positionUtils';
import { createRegion } from '../common/region';
import { HOUR_LENGTH } from '../common/timeUtils';
import { getMapHeightAt, getTile } from '../common/worldMap';
import { paletteSpriteSheet } from '../generated/sprites';
import { drawBatch } from '../graphics/contextSpriteBatch';
import { mockPaletteManager } from '../graphics/paletteManager';
import { drawMap } from './draw';
import { createAnEntity } from './entities';
import { createLightData, getShadowColor } from './environmentClock';
import { Entity, Pony } from './interfaces';
import { fakePaletteManager } from './mixins';
import { releaseEntity } from './pony';
import { drawPony } from './ponyDraw';
import { defaultDrawOptions } from './ponyHelpers';
import { createTileSets } from './tileUtils';
import { addEntity, createWorldMap, removeEntity, setRegion, setTile, updateMap } from './worldMap';

/** Construct a local map from tool data and decoded tiles. */
export function createPreviewMap(source: Omit<ToolsMapInfo, 'info'>, tiles = deserializeTiles(source.tiles!)) {
	const { width, height, defaultTile, type } = source;
	const regionsX = width / REGION_SIZE;
	const regionsY = height / REGION_SIZE;
	const map = createWorldMap({ type, flags: MapFlags.None, defaultTile, regionsX, regionsY });
	for (let y = 0; y < regionsY; y++) {
		for (let x = 0; x < regionsX; x++) setRegion(map, x, y, createRegion(x, y));
	}
	for (let i = 0; i < tiles.length; i++) setTile(map, i % width, Math.floor(i / width), tiles[i]);
	return map;
}

// Keep the base scenery between edits. Only the draft layer changes during painting and placement.
/** Client-side map draft used for drawing and collision playtests. */
export class MapPreview {
	private readonly tiles = deserializeTiles(this.scene.tiles);
	readonly map = createPreviewMap(this.scene, this.tiles);
	private readonly tileSets = createTileSets(mockPaletteManager, this.scene.season, this.scene.type);
	private readonly options = {
		...defaultDrawOptions, season: this.scene.season,
		shadowColor: getShadowColor(createLightData(this.scene.season), HOUR_LENGTH * 12),
	};
	private painted: EditorLayout['tiles'] = [];
	private readonly fixed = new Uint8Array(deserializeTiles(this.scene.reserved));
	readonly reserved = this.fixed.slice();
	readonly cliffs: Entity[] = [];
	readonly objects = new Map<string, Entity>();
	readonly scriptEntities = new Map<string, Entity>();
	private readonly templates = new Map<string, Scenery[]>();
	private readonly originals = new Map<string, SceneryObject>();
	readonly baseScenery = new Map<string, Entity[]>();
	visibleScenery: SceneryObject[] = [];

	/** Prepare local rendering and collision data for the editor scene. */
	constructor(readonly scene: EditorScene) {
		fakePaletteManager(() => {
			for (const entry of scene.scenery) {
				const [type, x, y, finish, id] = entry;
				if (id && scene.scripts?.[id]) {
					const entity = createAnEntity(type, 0, x, y, finish || {}, mockPaletteManager, scene);
					this.scriptEntities.set(id, entity);
					addEntity(this.map, entity);
				} else if (id) {
					if (!this.templates.has(id)) {
						this.templates.set(id, []);
						this.originals.set(id, sceneryRoot(id, getEntityKeys()[type], x, y, scene.signs?.[id], !!scene.holly?.[id]));
					}
					this.templates.get(id)!.push(entry);
				} else addEntity(this.map, createAnEntity(type, 0, x, y, finish || {}, mockPaletteManager, scene));
			}
		});
	}
	/** Apply a draft layout to the preview. */
	update(layout: EditorLayout) {
		for (const [x, y] of this.painted) setTile(this.map, x, y, this.tiles[x + y * this.map.width]);
		for (const [x, y, tile] of layout.tiles) setTile(this.map, x, y, tile);
		this.painted = layout.tiles.slice();
		for (const n of layout.raised || []) {
			const x = n % layout.width, y = Math.floor(n / layout.width);
			setTile(this.map, x, y, TileType.ElevatedDirt);
			this.painted.push([x, y, TileType.ElevatedDirt]);
		}
		for (const entity of this.cliffs) removeEntity(this.map, entity);
		this.cliffs.length = 0;
		this.reserved.set(this.fixed);
		const mark = (n: number) => { this.reserved[n] = 1; };
		for (const entity of this.objects.values()) removeEntity(this.map, entity);
		this.objects.clear();
		fakePaletteManager(() => {
			const visible = projectScenery(this.originals, layout, this.scene.docks);
			for (const old of this.visibleScenery) {
				const next = visible.get(old.id);
				if (next && !this.scene.plants?.[old.id] && old.range === next.range && old.disabled === next.disabled && old.holly === next.holly &&
					old.x === next.x && old.y === next.y && old.source === next.source && old.collision === next.collision) continue;
				for (const part of this.baseScenery.get(old.id)!) removeEntity(this.map, part);
				this.baseScenery.delete(old.id);
			}
			this.visibleScenery = [...visible.values()];
			for (const item of this.visibleScenery) {
				if (!this.baseScenery.has(item.id)) {
					const anchor = this.originals.get(item.source)!;
					const attachment = this.scene.docks?.find(d => d.id === item.source)?.attachment;
					const members = groupParts(item, this.templates.get(item.source)!,
						attachment ? this.templates.get(attachment) : undefined, this.scene.holly?.[item.source]);
					const parts = members.map(([type, x, y, finish], index) => {
						const pos = sceneryPosition(item, anchor, { x, y });
						const decoration = item.holly && type === holly.type;
						const editor = item.collision === 'sprite' || decoration ? undefined : { collision: item.collision, range: item.range };
						const nativeRange = item.signKind && index === 0 || this.scene.sites?.[item.source] ? item.range : undefined;
						const entity = createAnEntity(type, 0, pos.x, pos.y, { ...finish, editor, nativeRange }, mockPaletteManager, this.scene);
						addEntity(this.map, entity);
						return entity;
					});
					const crop = this.scene.crops?.[item.source];
					if (crop) {
						const soil = (x: number, y: number) => getTile(this.map, x, y);
						for (const plant of this.scene.plants?.[item.id] || []) {
							const pos = plantPosition(item, plant.offset, plant, crop.soil, soil);
							if (!pos) continue;
							const entity = createAnEntity(plant.type, 0, pos.x, pos.y, {}, mockPaletteManager, this.scene);
							addEntity(this.map, entity);
							parts.push(entity);
						}
					}
					this.baseScenery.set(item.id, parts);
				}
				sceneryFootprint(layout, this.baseScenery.get(item.id)!, mark, !!this.scene.sites?.[item.source]);
			}
			for (const { id, x, y, sprite, collision, range } of layout.objects) {
				const e = createAnEntity(getEntityType(sprite), 0, x, y, { editor: { collision, range } }, mockPaletteManager, this.scene);
				roundPosition(e);
				footprint(layout, e, mark);
				this.objects.set(id, e);
				addEntity(this.map, e);
			}
			for (const { type, x, y } of elevationPlan(layout).edges) {
				const e = createAnEntity(type, 0, x, y, {}, mockPaletteManager, this.scene);
				this.cliffs.push(e);
				addEntity(this.map, e);
			}
		});
		updateMap(this.map, 0);
	}
	/** Render the preview at the requested origin with an optional player. */
	draw(canvas: HTMLCanvasElement, origin: Point, player?: Pony, position?: Point) {
		const camera = createCamera();
		camera.w = canvas.width;
		camera.h = canvas.height;
		camera.x = origin.x;
		camera.y = camera.actualY = origin.y;
		drawBatch(canvas, paletteSpriteSheet, 0x222222ff, batch => {
			batch.translate(-origin.x, -origin.y);
			drawMap(batch, this.map, camera, {} as Pony, this.options, this.tileSets, []);
			if (position && player?.palettePonyInfo) {
				const z = getMapHeightAt(this.map, position.x, position.y, HOUR_LENGTH * 12);
				drawPony(batch, player.palettePonyInfo, player.ponyState,
					Math.round(position.x * tileWidth), toScreenYWithZ(position.y, z),
					{ ...player.drawingOptions, selected: false });
			}
		});
	}
	/** Test a movement segment against the draft's collision geometry. */
	walk(player: Pony, start: Point, end: Point) {
		const dx = end.x - start.x;
		const dy = end.y - start.y;
		const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) * 16));
		let result = start;
		for (let i = 1; i <= Math.min(steps, 256); i++) {
			const location = { x: start.x + i * dx / steps, y: start.y + i * dy / steps };
			if (isStaticCollision({ ...player, ...location }, this.map, true)) break;
			result = location;
		}
		return result;
	}
	/** Release resources owned by the preview. */
	dispose() {
		this.map.entities.forEach(releaseEntity);
	}
}
