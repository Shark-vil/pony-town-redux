import { sort } from 'timsort';
import { Entity, EntityState, Point, EntityFlags, EntityPlayerState } from './interfaces';
import { hasFlag, distance, setFlag } from './utils';
import { toScreenX, toScreenY } from './positionUtils';
import { rect } from './rect';

/** Compare draw depth by pixel Y and sort offset, breaking ties by order, ID and position. */
export function compareEntities(a: Entity, b: Entity) {
	return (toScreenY(a.y) + (a.sortOffsetY || 0) - toScreenY(b.y) - (b.sortOffsetY || 0))
		|| (a.order - b.order)
		|| (b.id - a.id)
		|| (toScreenX(a.x) - toScreenX(b.x))
		|| (toScreenY(a.z) - toScreenY(b.z)
		);
}

/** Sort the given array in place for rendering. */
export function sortEntities(entities: Entity[]) {
	sort(entities, compareEntities);
}

/** Return the nearest entry or undefined for an empty list. Ties keep the earlier entry. */
export function closestEntity(point: Point, entities: Entity[]): Entity | undefined {
	return entities.reduce((best, entity) => distance(point, entity) < distance(point, best) ? entity : best, entities[0]);
}

/** Return the boop contact area in tiles, adjusted for sitting and facing. */
export function getBoopRect(entity: Entity) {
	const right = hasFlag(entity.state, EntityState.FacingRight);
	const sitting = isPonySitting(entity);
	return rect(entity.x + (right ? 0.6 : -0.9) * (sitting ? 0.6 : 1), entity.y - 0.2, 0.3, 0.4);
}

/** Return the kiss contact area in tiles in front of the pony. */
export function getKissRect(entity: Entity) {
	const right = hasFlag(entity.state, EntityState.FacingRight);
	const sitting = isPonySitting(entity);
	return rect(entity.x + (right ? 0.4 : -0.8) * (sitting ? 0.6 : 1), entity.y - 0.225, 0.4, 0.45);
}

/** Return the sneeze contact area in tiles in front of the pony. */
export function getSneezeRect(entity: Entity) {
	const right = hasFlag(entity.state, EntityState.FacingRight);
	const sitting = isPonySitting(entity);
	return rect(entity.x + (right ? 0.45 : -0.95) * (sitting ? 0.6 : 1), entity.y - 0.25, 0.6, 0.5);
}

/** Check for nonzero velocity on either axis. */
export function isMoving(entity: Entity) {
	return entity.vx !== 0 || entity.vy !== 0;
}

/** Cap interaction distance in tiles at the original range or the default of four. A shorter range is exposed to clients. */
export function setNativeRange(entity: Entity, range: number) {
	const original = entity.interactRange || 4;
	entity.interactRange = Math.min(range, original);
	if (entity.interactRange < original) {
		entity.flags |= EntityFlags.Interactive;
		entity.options = { ...entity.options, nativeRange: entity.interactRange };
	}
}

/** Test strict distance in tiles. A missing or zero range passes this helper. The server still checks access. */
export function entityInRange(entity: Entity, player: Entity) {
	return (!entity.interactRange || distance(player, entity) < entity.interactRange);
}

/** Return the forward interaction rectangle in map pixels, adjusted for pose. */
export function getInteractBounds(pony: Entity) {
	const boundsWidth = 1;
	const boundsHeight = 1;
	const boundsOffset = 0.5 + (isPonySitting(pony) ? -0.3 : (isPonyLying(pony) ? -0.2 : 0));

	return rect(
		toScreenX(isFacingRight(pony) ? (pony.x + boundsOffset) : (pony.x - boundsOffset - boundsWidth)),
		toScreenY(pony.y - boundsHeight / 2),
		toScreenX(boundsWidth),
		toScreenY(boundsHeight));
}

export const SIT_ON_BOUNDS_WIDTH = 1.2;
export const SIT_ON_BOUNDS_HEIGHT = 0.5;
export const SIT_ON_BOUNDS_OFFSET = 0.4;

/** Return the seat search rectangle in map pixels. */
export function getSitOnBounds(pony: Entity) {
	const width = SIT_ON_BOUNDS_WIDTH;
	const height = SIT_ON_BOUNDS_HEIGHT;
	const offset = isFacingRight(pony) ? -SIT_ON_BOUNDS_OFFSET : (SIT_ON_BOUNDS_OFFSET - SIT_ON_BOUNDS_WIDTH);
	return rect(toScreenX(pony.x + offset), toScreenY(pony.y - SIT_ON_BOUNDS_HEIGHT / 2), toScreenX(width), toScreenY(height));
}

// pony state

/** Require a stationary entity in a standing, sitting, lying or flying pose. */
export function canBoopOrKiss(entity: Entity) {
	return !isMoving(entity) && (isPonyStanding(entity) || isPonySitting(entity) || isPonyLying(entity) || isPonyFlying(entity));
}

// entity player state

/** Read the hidden bit for the current viewer. */
export function isHidden(entity: Entity) {
	return (entity.playerState & EntityPlayerState.Hidden) !== 0;
}

/** Read the ignored bit for the current viewer. */
export function isIgnored(entity: Entity) {
	return (entity.playerState & EntityPlayerState.Ignored) !== 0;
}

/** Read the friendship bit for the current viewer. */
export function isFriend(entity: Entity) {
	return (entity.playerState & EntityPlayerState.Friend) !== 0;
}

/** Require the flying flag and an expired or absent takeoff delay. */
export function isInTheAir(entity: Entity) {
	return isFlying(entity) && (entity.inTheAirDelay === undefined || entity.inTheAirDelay <= 0);
}

// entity state

/** Test the flight flag, including the takeoff delay. */
export function isFlying(entity: Entity) {
	return (entity.state & EntityState.Flying) !== 0;
}

/** Read the body's facing direction. */
export function isFacingRight(entity: Entity) {
	return (entity.state & EntityState.FacingRight) !== 0;
}

/** Check whether the head faces away from the body's direction. */
export function hasHeadTurned(entity: Entity) {
	return (entity.state & EntityState.HeadTurned) !== 0;
}

/** Combine body direction with the head turn flag. */
export function isHeadFacingRight(entity: Entity) {
	const headTurned = hasHeadTurned(entity);
	const facingRight = isFacingRight(entity);
	return facingRight ? !headTurned : headTurned;
}

/** Extract only the pose bits from a packed entity state. */
export function getPonyState(state: EntityState): EntityState {
	return state & EntityState.PonyStateMask;
}

/** Replace the pose bits and synchronize the flying flag. Returns the new state. */
export function setPonyState(state: EntityState, set: EntityState) {
	state = (state & ~EntityState.PonyStateMask) | set;
	state = setFlag(state, EntityState.Flying, set === EntityState.PonyFlying);
	return state;
}

/** Test the sitting pose in a packed state value. */
export function isSittingState(state: EntityState) {
	return getPonyState(state) === EntityState.PonySitting;
}

/** Test the lying pose in a packed state value. */
export function isLyingState(state: EntityState) {
	return getPonyState(state) === EntityState.PonyLying;
}

/** Match the walking pose only. Trotting uses a different value. */
export function isPonyWalking(entity: Entity) {
	return getPonyState(entity.state) === EntityState.PonyWalking;
}

/** Test the trotting pose. */
export function isPonyTrotting(entity: Entity) {
	return getPonyState(entity.state) === EntityState.PonyTrotting;
}

/** Test the sitting pose. */
export function isPonySitting(entity: Entity) {
	return getPonyState(entity.state) === EntityState.PonySitting;
}

/** Test the standing pose. */
export function isPonyStanding(entity: Entity) {
	return getPonyState(entity.state) === EntityState.PonyStanding;
}

/** Test the lying pose. */
export function isPonyLying(entity: Entity) {
	return getPonyState(entity.state) === EntityState.PonyLying;
}

/** Match the flying pose regardless of the takeoff delay. */
export function isPonyFlying(entity: Entity) {
	return getPonyState(entity.state) === EntityState.PonyFlying;
}

/** Test the fallen pose. */
export function isPonyFallen(entity: Entity) {
	return getPonyState(entity.state) === EntityState.PonyFallen;
}

// entity flags

/** Check the ground decal flag. */
export function isDecal(entity: Entity) {
	return (entity.flags & EntityFlags.Decal) !== 0;
}

/** Check the critter flag. */
export function isCritter(entity: Entity) {
	return (entity.flags & EntityFlags.Critter) !== 0;
}
