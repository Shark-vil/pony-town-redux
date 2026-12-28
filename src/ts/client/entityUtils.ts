import { isTypingIndicatorMessage } from '../common/interfaces';
import { BodyAnimation, Entity, Pony, Says, WorldMap } from './interfaces';
import { pushUniq, removeItemFast } from '../common/utils';
import { PONY_TYPE } from '../common/constants';
import { CHAT_BUBBLES_LIMIT } from './constants';
import { isMoving } from '../common/entityUtils';
import { stand, sit, lie, fly, flyBug, swim } from './ponyAnimations';

export function addOrRemoveFromEntityList(list: Entity[], entity: Entity, had: boolean, has: boolean) {
	if (had !== has) {
		if (has) {
			pushUniq(list, entity);
		} else {
			removeItemFast(list, entity);
		}
	}
}

export function getChatBubbles(entity: Entity): Says[] {
	if (entity.chatBubbles !== undefined) {
		return entity.chatBubbles;
	} else if (entity.says !== undefined) {
		return [entity.says];
	} else {
		return [];
	}
}

function syncChatBubbles(entity: Entity, bubbles: Says[]) {
	if (bubbles.length) {
		entity.chatBubbles = bubbles;
		entity.says = bubbles[0];
	} else {
		entity.chatBubbles = undefined;
		entity.says = undefined;
	}
}

export function addChatBubble(map: WorldMap, entity: Entity, says: Says) {
	const bubbles = getChatBubbles(entity).filter(bubble => !isTypingIndicatorMessage(bubble.message));
	bubbles.unshift(says);
	syncChatBubbles(entity, bubbles.slice(0, CHAT_BUBBLES_LIMIT));
	pushUniq(map.entitiesWithChat, entity);
}

export function updateEntityVelocity(map: WorldMap, entity: Entity, vx: number, vy: number) {
	const wasMoving = isMoving(entity);
	entity.vx = vx;
	entity.vy = vy;
	const isMovingNow = isMoving(entity);
	addOrRemoveFromEntityList(map.entitiesMoving, entity, wasMoving, isMovingNow);
}

export function isDrawable(entity: Entity) {
	return entity.type === PONY_TYPE || entity.draw !== undefined;
}

export function isIdleAnimation(animation: BodyAnimation) {
	return animation === stand || animation === sit || animation === lie || animation === fly ||
		animation === flyBug || animation === swim;
}

export function isIdle(pony: Pony) {
	return !isMoving(pony) && isIdleAnimation(pony.ponyState.animation);
}

export function canBoop(pony: Pony) {
	return isIdle(pony);
}
