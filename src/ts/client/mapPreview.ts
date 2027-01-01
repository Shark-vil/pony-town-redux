import { createCamera } from '../common/camera';
import { isStaticCollision } from '../common/collision';
import { deserializeTiles } from '../common/compress';
import { REGION_SIZE, tileWidth } from '../common/constants';
import { elevationPlan, footprint } from '../common/elevation';
import { getEntityKeys, getEntityType } from '../common/entities';
import { MapFlags, Point, TileType, ToolsMapInfo } from '../common/interfaces';
import { EditorLayout, EditorScene, MapObject, Scenery } from '../common/mapEditor';
import { roundPosition, toScreenYWithZ } from '../common/positionUtils';
import { createRegion } from '../common/region';
import { HOUR_LENGTH } from '../common/timeUtils';
import { getMapHeightAt } from '../common/worldMap';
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
	private readonly scenery = new Map<string, Scenery>();
	readonly baseScenery = new Map<string, Entity>();
	visibleScenery: MapObject[] = [];

	constructor(readonly scene: EditorScene) {
		fakePaletteManager(() => {
			for (const entry of scene.scenery) {
				const [type, x, y, finish, id] = entry;
				if (id) this.scenery.set(id, entry);
				else addEntity(this.map, createAnEntity(type, 0, x, y, finish || {}, mockPaletteManager, scene));
			}
		});
	}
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
			const hidden = new Set(layout.removedScenery);
			this.visibleScenery = [];
			for (const [id, [type, x, y, finish]] of this.scenery) {
				const current = this.baseScenery.get(id);
				if (hidden.has(id)) {
					if (current) removeEntity(this.map, current);
					this.baseScenery.delete(id);
				} else {
					if (!current) {
						const entity = createAnEntity(type, 0, x, y, finish || {}, mockPaletteManager, this.scene);
						this.baseScenery.set(id, entity);
						addEntity(this.map, entity);
					}
					footprint(layout, this.baseScenery.get(id)!, mark);
					this.visibleScenery.push({ id, sprite: getEntityKeys()[type], x, y, label: '', collision: 'sprite', range: 4 });
				}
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
	dispose() {
		this.map.entities.forEach(releaseEntity);
	}
}
