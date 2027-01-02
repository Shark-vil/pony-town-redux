import { isCommand, processCommand, hasFlag, includes } from '../common/utils';
import { canPonyLie, canPonyFlyUp, canPonyStand, canPonySit, doBoopPonyAction, doPonyAction } from './pony';
import { PonyTownGame } from './game';
import {
	setPonyState, isPonyLying, isPonyFlying, isPonyStanding, isPonySitting, getInteractBounds, isFacingRight, closestEntity,
	entityInRange
} from '../common/entityUtils';
import { canBoop } from './entityUtils';
import { EntityState, Action, ChatType, EntityFlags, Point, TileType } from '../common/interfaces';
import { Pony, DoAction } from './interfaces';
import { FLY_DELAY } from '../common/constants';
import { randomString } from '../common/stringUtils';
import { pickEntitiesByRect, pickAnyEntities } from './worldMap';
import { centerPoint } from '../common/rect';
import { pointToWorld } from '../common/positionUtils';
import { hammer, shovel } from '../common/entities';

/** Try a local action command. Returns whether the client handled the message. */
export function handleActionCommand(message: string, game: PonyTownGame): boolean {
	if (isCommand(message)) {
		const { command = '' } = processCommand(message);
		const player = game.player;

		if (DEVELOPMENT) {
			if (command === 'spammessages') {
				let i = 0;
				setInterval(() => game.send(server => server.say(0, randomString(5) + ` #${i++}`, ChatType.Say)), 100);
				return true;
			}
		}

		switch (command.toLowerCase()) {
			case 'testerrorreporting':
				throw new Error('test error');
			case 'disablepixelratio':
				game.togglePixelRatio();
				return true;
			case 'lie':
			case 'lay':
				if (player) {
					if (isPonyLying(player)) {
						sitAction(player, game);
					} else {
						lieAction(player, game);
					}
				}
				return true;
			case 'sit':
				if (player) {
					if (isPonyFlying(player)) {
						standAction(player, game);
					} else {
						sitAction(player, game);
					}
				}
				return true;
			case 'stand':
				if (player) {
					standAction(player, game);
				}
				return true;
			case 'fly':
				if (player) {
					if (isPonyFlying(player)) {
						standAction(player, game);
					} else {
						flyAction(player, game);
					}
				}
				return true;
		}
	}

	return false;
}

/** Choose the next upward posture or flight action for the current player. */
export function upAction(game: PonyTownGame) {
	const player = game.player;

	if (player) {
		if (isPonyLying(player)) {
			sitAction(player, game);
		} else if (isPonySitting(player)) {
			standAction(player, game);
		} else if (isPonyStanding(player)) {
			flyAction(player, game);
		}
	}
}

/** Choose a lower posture or landing action for the current player. */
export function downAction(game: PonyTownGame) {
	const player = game.player;

	if (player) {
		if (isPonySitting(player)) {
			lieAction(player, game);
		} else if (isPonyStanding(player)) {
			sitAction(player, game);
		} else if (isPonyFlying(player)) {
			standAction(player, game);
		}
	}
}

/** Request sitting and predict the pose locally on a successful send. */
export function sitAction(player: Pony, game: PonyTownGame) {
	if (canPonySit(player, game.map) && game.send(server => server.action(Action.Sit))) {
		player.state = setPonyState(player.state, EntityState.PonySitting);
		game.stateOverride = EntityState.PonySitting;
		game.onActionsUpdate.next();
	}
}

/** Request standing and update the local pose when allowed. */
export function standAction(player: Pony, game: PonyTownGame) {
	if (canPonyStand(player, game.map) && game.send(server => server.action(Action.Stand))) {
		player.state = setPonyState(player.state, EntityState.PonyStanding);
		game.stateOverride = EntityState.PonyStanding;
		game.onActionsUpdate.next();
	}
}

/** Request lying down when the current terrain permits it. */
export function lieAction(player: Pony, game: PonyTownGame) {
	if (canPonyLie(player, game.map) && game.send(server => server.action(Action.Lie))) {
		player.state = setPonyState(player.state, EntityState.PonyLying);
		game.stateOverride = EntityState.PonyLying;
		game.onActionsUpdate.next();
	}
}

/** Request takeoff and begin the local flight delay. */
export function flyAction(player: Pony, game: PonyTownGame) {
	if (canPonyFlyUp(player) && game.send(server => server.action(Action.Fly))) {
		player.state = setPonyState(player.state, EntityState.PonyFlying);
		player.inTheAirDelay = FLY_DELAY;
		game.stateOverride = EntityState.PonyFlying;
		game.onActionsUpdate.next();
	}
}

/** Send a permitted boop and play the local animation. */
export function boopAction(game: PonyTownGame) {
	if (game.player && canBoop(game.player) && game.send(server => server.action(Action.Boop))) {
		doBoopPonyAction(game, game.player);
	}
}

/** Send the first dance action and animate it locally. */
export function dance1Action(game: PonyTownGame) {
	if (game.player && canBoop(game.player) && game.send(server => server.action(Action.Dance1))) {
		doPonyAction(game.player, DoAction.Dance1);
	}
}

/** Handle a head turn for the current player if present. */
export function turnHeadAction(game: PonyTownGame) {
	if (!game.player) {
		return;
	}

	if (game.player.animator.state) {
		const disabledFrames = game.player.animator.state.animation.disableHeadTurnFrames;
		if (disabledFrames > 0) {
			const disabledTime = disabledFrames / game.player.animator.state.animation.fps;
			if (disabledTime >= game.player.animator.time) {
				return;
			}
		}
	}

	if (game.send(server => server.action(Action.TurnHead))) {
		game.player.state = game.player.state ^ EntityState.HeadTurned;
		game.headTurnedOverride = hasFlag(game.player.state, EntityState.HeadTurned);
		game.onActionsUpdate.next();
	}
}

/** Try the nearest reachable object in front of the pony, then the held tool or usable item. */
export function interact(game: PonyTownGame, shift: boolean) {
	const player = game.player;

	if (player) {
		const bounds = getInteractBounds(player);
		const entities = pickEntitiesByRect(game.map, bounds, true, false);
		const center = centerPoint(bounds);
		center.x += (bounds.w / 4) * (isFacingRight(player) ? -1 : 1);
		const entity = closestEntity(pointToWorld(center), entities);

		if (entity && entityInRange(entity, player)) {
			game.send(server => server.interact(entity.id));
		} else if (player.hold === hammer.type) {
			game.changePlaceEntity(shift);
		} else if (player.hold === shovel.type) {
			game.changePlaceTile(shift);
		} else if (player.ponyState.holding && hasFlag(player.ponyState.holding.flags, EntityFlags.Usable)) {
			game.send(server => server.use());
		}
	}
}

/** Snap the drag endpoints to a horizontal or vertical wall segment. */
export function wallSection(start: Point, end: Point) {
	const dx = Math.abs(end.x - start.x);
	const dy = Math.abs(end.y - start.y);
	const vertical = Math.max(dx, dy) > .5 ? dy > dx :
		Math.abs(start.x - Math.round(start.x)) < Math.abs(start.y - Math.round(start.y));
	const from = Math.floor(vertical ? start.y : start.x);
	const to = Math.floor(vertical ? end.y : end.x);
	return {
		x: vertical ? Math.round(start.x) : Math.min(from, to),
		y: vertical ? Math.min(from, to) : Math.round(start.y),
		type: (vertical ? TileType.WallV : TileType.WallH) as TileType.WallH | TileType.WallV,
		length: Math.abs(to - from) + 1,
	};
}

/** Pick entities at the cursor. Shift extends the selection. */
export function editorSelectEntities(game: PonyTownGame, hover: Point, shift: boolean) {
	game.apply(() => {
		const entities = pickAnyEntities(game.map, hover);

		if (shift) {
			const entity = entities.filter(e => !includes(game.editor.selectedEntities, e))[0];
			entity && game.editor.selectedEntities.push(entity);
		} else {
			const index = entities.findIndex(e => includes(game.editor.selectedEntities, e));
			const entity = entities[(index + 1) % entities.length];
			game.editor.selectedEntities = entity ? [entity] : [];
		}
	});
}
