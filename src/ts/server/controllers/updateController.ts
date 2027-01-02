import { Controller, ServerEntity, ServerMap } from '../serverInterfaces';
import { timingStart, timingEnd } from '../timing';

export class UpdateController implements Controller {
	private updatables: ServerEntity[] = [];
	constructor(private map: ServerMap, private readonly bindScenery?: (entity: ServerEntity) => void) {
	}
	initialize() {
		this.updatables = [];

		for (const region of this.map.regions) {
			for (const entity of region.entities) {
				if (entity.editorSceneryId && !entity.serverUpdate) this.bindScenery?.(entity);
				if (entity.serverUpdate) {
					this.updatables.push(entity);
				}
			}
		}
	}
	update(delta: number, now: number) {
		// A failed activation can leave this list pointing at retired entities until restart.
		if (this.map.editorInterrupted) return;
		timingStart('UpdateController.update()');

		for (const entity of this.updatables) {
			entity.serverUpdate!(delta, now);
		}

		timingEnd();
	}
}
