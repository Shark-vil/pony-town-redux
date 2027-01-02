import { Notification } from './interfaces';
import { PonyTownGame } from './game';
import { removeById } from '../common/utils';

export function addNotification({ notifications }: PonyTownGame, notification: Notification) {
	if (!notifications.some(n => n.id === notification.id)) notifications.push(notification);
}

export function removeNotification({ notifications }: PonyTownGame, id: number) {
	removeById(notifications, id);
}

export function resetGameFields(game: PonyTownGame) {
	game.minimap = undefined;
	game.scriptReport = undefined;
	game.loaded = false;
	game.placeInQueue = 0;
	game.playerId = undefined;
	game.playerName = undefined;
	game.playerInfo = undefined;
	game.playerCRC = undefined;
	game.party = undefined;
	game.chatCommands.next([]);
	game.mapEditorAccess.next(null);
	game.whisperTo = undefined;
	game.messageQueue = [];
	game.lastWhisperFrom = undefined;
	game.onPartyUpdate.next();
	game.fallbackPonies.clear();
}

export function markGameAsLoaded(game: PonyTownGame) {
	if (!game.loaded) {
		game.loaded = true;
		game.fullyLoaded = false;
		setTimeout(() => game.fullyLoaded = true, 300);
	}
}

export function isSelected(game: PonyTownGame, id: number) {
	return game.selected && game.selected.id === id;
}
