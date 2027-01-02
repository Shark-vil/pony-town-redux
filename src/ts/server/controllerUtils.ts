import { sample } from 'lodash';
import { ServerEntity, IClient, ServerMap, Interact } from './serverInterfaces';
import { unholdItem, holdItem } from './playerUtils';
import { sayTo } from './chat';
import { MessageType, CreateEntityMethod, EntityState, setAnimationToEntityState } from '../common/interfaces';
import { World } from './world';
import * as entities from '../common/entities';
import { setEntityName, updateEntityState } from './entityUtils';
import { hasFlag, repeat } from '../common/utils';

/** Create an interaction that toggles the held item and can send a message. */
export function give(type: number, message?: string) {
	return (e: ServerEntity, client: IClient) => {
		if (client.pony.options && client.pony.options.hold === type) {
			unholdItem(client.pony);
		} else {
			if (message) {
				sayTo(client, e, message, MessageType.Announcement);
			}

			holdItem(client.pony, type);
		}
	};
}

/** Create a dispenser that lets a visitor take or put away a lantern. */
export function createBoxOfLanterns(x: number, y: number) {
	const boxOfLanterns = entities.boxLanterns(x, y) as ServerEntity;
	boxOfLanterns.interact = give(entities.lanternOn.type);
	setEntityName(boxOfLanterns, 'Box of lanterns');
	return boxOfLanterns;
}

/** Construct a named sign using the supplied interaction. Add it to the world separately. */
export function createSign(x: number, y: number, name: string, interact: Interact, create = entities.sign) {
	const entity = create(x, y) as ServerEntity;
	setEntityName(entity, name);
	entity.interact = interact;
	return entity;
}

/** Return a handler that shows the text only to the interacting client. */
export function signReader(text: string): Interact {
	return (entity, client) => sayTo(client, entity, text, MessageType.System);
}

/**
 * Server SDK v1. Create a sign that shows a private bubble to the player who clicks it.
 * The default sign accepts any player closer than five tiles. Use free coordinates inside the map.
 * @param x - Horizontal position in tiles from the left.
 * @param y - Vertical position in tiles from the top.
 * @param name - Sign label.
 * @param text - Message shown above the sign.
 * @param create - Entity factory, defaults to the standard sign. A replacement supplies its own range.
 * @returns An unplaced entity. Add it once to a map for that map's lifetime.
 * @example
 * ```ts
 * const sign = createSignWithText(16, 15, 'Trailhead', 'Welcome to Expedition!');
 * world.addEntity(sign, map);
 * ```
 */
export function createSignWithText(x: number, y: number, name: string, text: string, create = entities.sign) {
	return createSign(x, y, name, signReader(text), create);
}

/** Toggle the bound light after a short delay in response to a boop. */
export function boopLight(this: ServerEntity) {
	setTimeout(() => {
		if (hasFlag(this.state, EntityState.On)) {
			turnOff(this);
			this.lightDelay = Date.now() + 3000;
		}
	}, 300);
}

/** Return a placement function that adds a boopable light to this map. */
export function createAddLight(world: World, map: ServerMap, createEntity: CreateEntityMethod) {
	return (x: number, y: number) => {
		const entity = world.addEntity(createEntity(x, y), map);
		entity.boop = boopLight;
		return entity;
	};
}

/** Clear the active state while preserving the editable bit. */
export function turnOff(entity: ServerEntity) {
	updateEntityState(entity, entity.state & EntityState.Editable);
}

/** Switch on the entity and queue its state change. */
export function turnOn(entity: ServerEntity) {
	updateEntityState(entity, setAnimationToEntityState(EntityState.On | (entity.state & EntityState.Editable), 1));
}

/** Apply the requested on or off state to a collection of lights. */
export function updateLights(entities: ServerEntity[], on: boolean) {
	for (const entity of entities) {
		if (hasFlag(entity.state, EntityState.On) !== on && Math.random() < 0.2) {
			if (entity.lightDelay === undefined || entity.lightDelay < Date.now()) {
				if (on) {
					turnOn(entity);
				} else {
					turnOff(entity);
				}
			}
		}
	}
}

/** Build fence placement helpers from the supplied entity factories. */
export function createFenceMaker(
	world: World, map: ServerMap,
	size: number, poles: CreateEntityMethod[], beamsH: CreateEntityMethod[], beamsV: CreateEntityMethod[],
	add = (entity: ServerEntity) => world.addEntity(entity, map)
) {
	return (x: number, y: number, length: number, horizontal = true, skipStart = false, skipEnd = false) => {
		const dx = horizontal ? size : 0;
		const dy = horizontal ? 0 : size;

		for (let i = 0; i < length; i++) {
			if (i || !skipStart) {
				add(sample(poles)!(x + dx * i, y + dy * i));
			}

			if (horizontal) {
				add(sample(beamsH)!(x + dx * i + (size / 2), y));
			} else {
				add(sample(beamsV)!(x, y + dy * i));
			}
		}

		if (!skipEnd) {
			add(sample(poles)!(x + dx * length, y + dy * length));
		}
	};
}

/** Create placement helpers for wooden fencing on this map. */
export function createWoodenFenceMaker(world: World, map: ServerMap, add?: (entity: ServerEntity) => ServerEntity) {
	return createFenceMaker(world, map, 1, [
		...repeat(2, entities.woodenFencePole1),
		...repeat(2, entities.woodenFencePole2),
		...repeat(2, entities.woodenFencePole3),
		...repeat(2, entities.woodenFencePole4),
		entities.woodenFencePole5,
	], [
			...repeat(5, entities.woodenFenceBeamH1),
			...repeat(5, entities.woodenFenceBeamH2),
			...repeat(5, entities.woodenFenceBeamH3),
			entities.woodenFenceBeamH4,
			entities.woodenFenceBeamH5,
			entities.woodenFenceBeamH6,
		], [
			entities.woodenFenceBeamV1,
			entities.woodenFenceBeamV2,
			entities.woodenFenceBeamV3,
		], add);
}

/** Create placement helpers for stone fencing on this map. */
export function createStoneWallFenceMaker(world: World, map: ServerMap, add?: (entity: ServerEntity) => ServerEntity) {
	return createFenceMaker(world, map, 2, [
		entities.stoneWallPole1,
	], [
			entities.stoneWallBeamH1,
		], [
			entities.stoneWallBeamV1,
		], add);
}
