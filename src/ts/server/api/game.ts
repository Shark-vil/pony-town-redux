import { STAMP } from '../../generated/hash';
import { SERVER_VERSION_ERROR, VERSION_ERROR } from '../../common/errors';
import { IAccount, IOriginInfo, ICharacter, FindCharacter, HasActiveSupporterInvites } from '../db';
import { UserError } from '../userError';
import { InternalGameServerState } from '../adminInterfaces';
import { JoinTarget, JoinRequest, JoinResponse } from '../../common/interfaces';
import { meetsRequirement } from '../../common/accountUtils';
import { supporterLevel } from '../../common/adminUtils';
import { isServerOffline } from '../serverUtils';
import { getAccountAlertMessage } from '../accountUtils';

export interface Config {
	version: string;
	host: string;
	debug: boolean;
	local: boolean;
}

export type FindServer = (id: string) => InternalGameServerState | undefined;
export type Join = (server: InternalGameServerState, account: IAccount, pony: ICharacter) => Promise<string>;
export type AddOrigin = (account: IAccount, origin: IOriginInfo) => Promise<void>;
export type JoinGame = (account: IAccount, request: JoinRequest, origin: IOriginInfo) => Promise<JoinResponse>;

// Play saves the selected character before requesting a token. Check the live game process at both boundaries.
export async function getJoinServer(target: JoinTarget, version: string, findServer: FindServer) {
	if (!target || target.version !== version || target.stamp !== STAMP)
		throw new UserError(VERSION_ERROR);

	const server = findServer(target.serverId);
	if (!server)
		throw new UserError('Invalid data');

	if (isServerOffline(server))
		throw new UserError('Server is offline');

	const state = await server.api.state();
	if (state.stamp !== target.stamp)
		throw new UserError(SERVER_VERSION_ERROR);

	return server;
}

export const createJoinGame =
	(
		findServer: FindServer, { version, host, debug, local }: Config, findCharacter: FindCharacter, join: Join,
		addOrigin: AddOrigin, hasInvites: HasActiveSupporterInvites
	): JoinGame => {
		const waiting = new Set<string>();

		return async (account, request, origin) => {
			const accountId = account._id.toString();
			const server = await getJoinServer(request, version, findServer);
			const { ponyId: characterId, url } = request;

			const parsed = typeof url === 'string' && URL.parse(url);
			if (!debug && !local && (!parsed || parsed.host !== new URL(host).host))
				throw new UserError('Invalid data', { message: 'Invalid host', desc: url });

			if (server.state.settings.blockJoining)
				throw new UserError('Cannot join to the server');

			const supporterInvited = await hasInvites(account._id);
			if (!meetsRequirement({ roles: account.roles, supporter: supporterLevel(account), supporterInvited }, server.state.require))
				throw new UserError('Server is restricted');

			if (!characterId || typeof characterId !== 'string')
				throw new UserError('Invalid data', { message: 'Invalid pony ID', desc: `"${characterId}"` });

			if (waiting.has(accountId)) {
				throw new UserError('Already waiting for join request');
			}

			const alert = getAccountAlertMessage(account);

			if (alert && !request.alert) {
				return { alert };
			}

			waiting.add(accountId);

			try {
				const character = await findCharacter(characterId, account._id);

				if (!character) {
					throw new UserError('Character does not exist', {
						desc: `(join) (account: ${accountId} pony: ${characterId})`
					});
				}

				await addOrigin(account, origin);
				const token = await join(server, account, character);
				return { token };
			} finally {
				waiting.delete(accountId);
			}
		};
	};
