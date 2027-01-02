import { EntityOptions, EntityWorldState, defaultWorldState } from '../common/interfaces';
import { Entity } from './interfaces';
import { PaletteManager } from '../graphics/interfaces';
import { createEntity, getEntityKeys, getEntityTypeName } from '../common/entities';
import { entityViews } from './entityViews';
import { setPaletteManager } from './mixins';

const views = getEntityKeys().map(key => entityViews.get(key));

function checkEntity(entity: Entity) {
	if (entity.draw && !entity.bounds) {
		console.error('missing bounds for', getEntityTypeName(entity.type), entity);
	}

	if (entity.drawLight && !entity.lightBounds) {
		console.error('missing lightBounds for', getEntityTypeName(entity.type), entity);
	}

	if (entity.drawLightSprite && !entity.lightSpriteBounds) {
		console.error('missing lightSpriteBounds for', getEntityTypeName(entity.type), entity);
	}
}

/** Apply registered client view functions to an existing entity. Development builds also check draw bounds. */
export function attachEntityView(entity: Entity, options: EntityOptions = entity.options || {}, world: EntityWorldState = defaultWorldState) {
	entity.depth = 0;
	if (entity.triggerBounds) entity.triggerOn = false;

	const parts = views[entity.type];
	if (parts) {
		for (const attach of parts) attach(entity, options, world);
	}

	if (DEVELOPMENT) checkEntity(entity);
	return entity;
}

/** Set the palette manager, construct the shared entity and attach its client view. */
export function createAnEntity(
	type: number, id: number, x: number, y: number, options: EntityOptions, paletteManager: PaletteManager,
	worldState: EntityWorldState
): Entity {
	setPaletteManager(paletteManager);
	return attachEntityView(createEntity(type, id, x, y, options, worldState), options, worldState);
}
