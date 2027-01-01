import { sample, random } from 'lodash';
import { Controller, ServerEntity, ServerMap, Interact } from '../serverInterfaces';
import { World } from '../world';
import { timingStart, timingEnd } from '../timing';
import { Point, Rect, CreateEntityMethod, ServerFlags, TileType } from '../../common/interfaces';
import { removeItem, randomPoint } from '../../common/utils';
import type { SceneryObject } from '../../common/mapEditor';
import { canUseObject } from '../entityUtils';
import { getTile } from '../../common/worldMap';

interface Plant extends ServerEntity {
	plantStage: number;
	plantStageNext: number;
}

export interface PlantConfig {
	site?: { id: string; name: string };
	area: Rect;
	count: number;
	stages: CreateEntityMethod[][];
	onPick?: Interact;
	growOnlyOn?: TileType;
	isActive?: () => boolean;
}

export class PlantController implements Controller {
	private plants: Plant[] = [];
	private interact: Interact = (entity, client) => {
		if (entity.plant && (!this.plants.some(p => p === entity) || !canUseObject(this.world, this.map, client, entity))) return;
		this.world.removeEntity(entity, this.map);
		removeItem(this.plants, entity);
		this.config.onPick && this.config.onPick(entity, client);
	}
	private nextSpawn = 0;
	private nextPlot = 0;
	private origin?: Point;
	private plots: (Point & { id: string })[] = [];
	constructor(private world: World, private map: ServerMap, private config: PlantConfig) {
		const { site } = config;
		if (site) {
			const group = map.editorScenery?.get(site.id);
			if (!group || group.crop) throw new Error('Invalid planting site: ' + site.id);
			group.crop = { name: site.name, soil: config.growOnlyOn };
			this.origin = group.parts[0];
			const { x, y } = this.origin;
			this.plots.push({ id: site.id, x, y });
		}
	}
	setPlots(scenery: ReadonlyMap<string, SceneryObject>) {
		if (this.config.site) this.plots = [...scenery.values()].filter(s => s.source === this.config.site!.id && !s.fallow);
	}
	initialize() {
	}
	update() {
	}
	sparseUpdate() {
		if (this.map.editorInterrupted || this.origin && !this.plots.length) return;
		timingStart('PlantController.sparseUpdate()');

		const now = Date.now();
		const maxStage = this.config.stages.length - 1;

		if (
			this.nextSpawn < now &&
			(this.config.isActive === undefined || this.config.isActive()) &&
			this.plants.length < this.config.count
		) {
			// Share the existing spawn clock and population cap across all active copies.
			const plot = this.plots.length ? this.plots[this.nextPlot % this.plots.length] : undefined;
			if (plot) this.nextPlot = (this.nextPlot + 1) % this.plots.length;
			let { x, y } = randomPoint(this.config.area);
			x += plot ? plot.x - this.origin!.x : this.map.editor?.layout.offsetX || 0;
			y += plot ? plot.y - this.origin!.y : this.map.editor?.layout.offsetY || 0;

			if (x >= 0 && x < this.map.width && y >= 0 && y < this.map.height &&
				(this.config.growOnlyOn === undefined || getTile(this.map, x, y) === this.config.growOnlyOn)) {
				const plant = this.addPlant(x, y, 0);
				if (plot) plant.plant = { id: plot.id, x: plant.x - plot.x, y: plant.y - plot.y };
				this.nextSpawn = now + random(10000, 20000);
			}
		}

		const plantsToRemove: Plant[] = [];

		for (const plant of this.plants) {
			if (plant.plantStage < maxStage && plant.plantStageNext < now) {
				plantsToRemove.push(plant);
				this.addPlant(plant.x, plant.y, plant.plantStage + 1).plant = plant.plant;
			}
		}

		for (const plant of plantsToRemove) {
			this.removePlant(plant);
		}

		timingEnd();
	}
	private removePlant(plant: Plant) {
		removeItem(this.plants, plant);
		this.world.removeEntity(plant, this.map);
	}
	private addPlant(x: number, y: number, stage: number) {
		const create = sample(this.config.stages[stage])!;
		const plant = create(x, y) as Plant;
		plant.plantStage = stage;
		plant.plantStageNext = Date.now() + random(15000, 40000);
		plant.serverFlags = ServerFlags.DoNotSave;

		if (stage === (this.config.stages.length - 1)) {
			plant.interact = this.interact;
		}

		if (this.origin) plant.onCrop = () => removeItem(this.plants, plant);
		this.plants.push(plant);
		this.world.addEntity(plant, this.map);
		return plant;
	}
}
