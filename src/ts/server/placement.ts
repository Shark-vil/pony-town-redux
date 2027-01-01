import type { Rect } from '../common/interfaces';
import type { UseResult } from '../common/logic';
import { saySystem } from './chat';
import { logger } from './consoleLogger';
import { findEntitiesInBounds } from './serverMap';
import type { IClient, ServerEntity, ServerMap } from './serverInterfaces';
import type { World } from './world';

/** Commit the placement change before replying. A failed reply cannot lose a scheduled return. */
export function completeUse(world: World, map: ServerMap, entity: ServerEntity, client: IClient, { message, respawnSeconds }: UseResult) {
	let due: number | undefined;
	if (respawnSeconds !== undefined && Number.isFinite(respawnSeconds) && respawnSeconds > 0) {
		world.removeEntity(entity, map);
		// Use the same millisecond deadline as a Logic delay on this click.
		due = (world.now + respawnSeconds * 1000) / 1000;
	}
	try {
		saySystem(client, message);
	} catch (error) {
		logger.error('Placement reply failed', error);
	}
	return due;
}

/** The next check in seconds, or undefined when the entire return spot is clear. */
export function waitForReturn(world: World, map: ServerMap, now: number, due: number, footprint: Rect) {
	if (now < due || map.editorInterrupted || !world.maps.includes(map)) return due;
	return findEntitiesInBounds(map, footprint).some(e => e.client) ? now + 1 : undefined;
}
