import { EntityPlayerState } from '../common/interfaces';
import { IClient, ServerEntity, ServerEntityWithClient } from './serverInterfaces';

export function isEntityShadowed(entity: ServerEntity): entity is ServerEntityWithClient {
	return entity.client !== undefined && entity.client.shadowed;
}

export function isIgnored(ignoring: IClient, target: IClient): boolean {
	return target.ignores.has(ignoring.accountId);
}

function isOnlineFriend(client: IClient, friend: IClient) {
	return client.friends.has(friend.accountId) && !friend.accountSettings.hidden && !friend.shadowed;
}

export function isHiddenBy(a: IClient, b: IClient) {
	return a.hides.has(b.accountId) || b.hides.has(a.accountId) ||
		a.permaHides.has(b.accountId) || b.permaHides.has(a.accountId);
}

export function getPlayerState(client: IClient, entity: ServerEntity): EntityPlayerState {
	let state = EntityPlayerState.None;

	if (entity.client !== undefined) {
		if (isIgnored(client, entity.client)) {
			state |= EntityPlayerState.Ignored;
		}

		if (isHiddenBy(client, entity.client)) {
			state |= EntityPlayerState.Hidden;
		}

		if (isOnlineFriend(client, entity.client)) {
			state |= EntityPlayerState.Friend;
		}

		// Bits 4–6 carry manual presence in the existing player state byte.
		if (!entity.client.accountSettings.hidden && !entity.client.shadowed && !(state & EntityPlayerState.Hidden)) {
			state |= (entity.client.accountSettings.status || 0) << 4;
			if (entity.client.afk) state |= EntityPlayerState.Afk;
		} else if (!(state & EntityPlayerState.Hidden)) {
			state |= EntityPlayerState.PrivateStatus;
		}
	}

	return state;
}
