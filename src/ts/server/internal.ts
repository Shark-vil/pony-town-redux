import { noop, flatMap, uniq } from 'lodash';
import { ServerStatus, HidingStats } from '../common/adminInterfaces';
import { InternalGameServerState, InternalLoginApi, InternalLoginServerState, InternalApi } from './adminInterfaces';
import { isMod } from '../common/accountUtils';
import { findById, flatten, delay } from '../common/utils';
import { config, args, gameServers } from './config';
import { logger } from './logger';
import { IAccount, ICharacter, findAccountSafe, findHideIds, findHideIdsRev } from './db';
import { createAccountChanged } from './api/internal';
import { TokenService } from './serverInterfaces';
import { World } from './world';
import { InternalAdminApi } from './api/internal-admin';
import { EndPoints } from './api/admin';
import { SERVER_VERSION_ERROR, VERSION_ERROR } from '../common/errors';
import { STAMP } from '../generated/hash';
import { isUserError, UserError } from './userError';
import { AdminService } from './services/adminService';
// import { taskQueue } from './utils/taskQueue';

export const serverStatus: ServerStatus = {
	diskSpace: '',
	memoryUsage: '',
	certificateExpiration: '',
	lastPatreonUpdate: '',
};

export const loginServers: InternalLoginServerState[] = [
	{
		id: 'login',
		state: {
			updating: false,
			dead: true,
		},
		api: createApi<InternalLoginApi>(config.local, 'api-internal-login', config.token),
	},
];

export const adminServer = config.adminLocal && !args.admin ? {
	id: 'admin',
	api: createApi<InternalAdminApi>(config.adminLocal, 'api-internal-admin', config.token),
} : undefined;

export const servers: InternalGameServerState[] = [];

if (args.login || args.admin) {
	servers.push(...gameServers.map(s => ({
		id: s.id,
		state: {
			...s,
			offline: true,
			dead: true,
			maps: 0,
			online: 0,
			onMain: 0,
			queued: 0,
			shutdown: false,
			filter: false,
			settings: {},
		},
		api: createApi<InternalApi>(s.local, 'api-internal', config.token),
	})));
}

export function findServer(id: string) {
	return findById(servers, id);
}

export function getLoginServer(_id: string) {
	return loginServers[0];
}

export function getServer(id: string) {
	const server = findServer(id);

	if (!server) {
		throw new Error(`Invalid server ID (${id})`);
	}

	return server;
}

export function createApi<T extends {}>(host: string, url: string, apiToken: string): T {
	return new Proxy({} as T, {
		get: (_, method) => async (...args: any[]) => {
			// The poller retries state reads. Replaying a timed-out mutation could apply it twice.
			const response = await fetch(`http://${host}/${url}/api`, {
				method: 'POST', redirect: 'error', signal: AbortSignal.timeout(method === 'state' ? 5000 : 30000),
				headers: { 'api-token': apiToken, 'Content-Type': 'application/json', Accept: 'application/json' },
				body: JSON.stringify({ method, args }),
			});
			const body = await response.text();
			let data;
			try {
				data = body ? JSON.parse(body) : undefined;
			} catch {
				throw new Error(`Invalid internal API response (HTTP ${response.status})`);
			}
			if (response.ok) {
				if ((method === 'state' && (!data || typeof data.dead !== 'boolean'))
					|| (method === 'join' && (typeof data !== 'string' || !data.trim()))) {
					throw new Error(`Invalid internal API response for ${method}`);
				}
				return data;
			}
			if (response.status === 422 && data && data.userError === true && typeof data.error === 'string') {
				throw new UserError(data.error);
			}
			throw new Error(`Internal API request failed (HTTP ${response.status})`);
		},
	});
}

function mapGameServers<T>(action: (server: InternalGameServerState) => Promise<T> | T) {
	return Promise.all(servers.filter(s => !s.state.dead).map(action));
}

export function createJoin(): typeof join {
	return join;
}

async function join(joinServer: InternalGameServerState, account: IAccount, character: ICharacter): Promise<string> {
	try {
		const kicked = await mapGameServers(s => {
			if (isMod(account) && s !== joinServer) {
				return false;
			} else {
				return s.api.kick(account._id.toString(), undefined).catch(e => (logger.error(e), false));
			}
		});

		if (kicked.some(x => x)) {
			await delay(2000);
		}

		return await joinServer.api.join(account._id.toString(), character._id.toString(), STAMP);
	} catch (error) {
		if (isUserError(error)) {
			// A game process can restart between the live state check and token creation.
			if (error.message === VERSION_ERROR) throw new UserError(SERVER_VERSION_ERROR);
			throw error;
		} else {
			logger.error(error);
			throw new Error('Internal error');
		}
	}
}

let accountChangedHandler = (_accountId: string) => Promise.resolve();

export function init(world: World, tokens: TokenService) {
	accountChangedHandler = createAccountChanged(world, tokens, findAccountSafe);
}

export async function accountChanged(accountId: string) {
	if (args.login || args.admin) {
		await mapGameServers(s => {
			s.api.accountChanged(accountId).catch(noop);
		});
	} else {
		await accountChangedHandler(accountId);
	}
}

export async function accountMerged(accountId: string, mergedId: string) {
	await mapGameServers(s => { s.api.accountMerged(accountId, mergedId).catch(noop); });
}

export async function accountStatus(accountId: string) {
	const statuses = await mapGameServers(s => s.api.accountStatus(accountId).catch(() => ({ online: false })));
	return statuses.filter(s => !!s.online);
}

export async function accountAround(accountId: string) {
	const users = await mapGameServers(s => s.api.accountAround(accountId).catch(() => []));
	return flatten(users).sort((a, b) => a.distance - b.distance).slice(0, 10);
}

export async function accountHidden(accountId: string): Promise<HidingStats> {
	const [users, permaHidden, permaHiddenBy] = await Promise.all([
		mapGameServers(s => s.api.accountHidden(accountId).catch(() => ({ account: '', hidden: [], hiddenBy: [] }))),
		findHideIds(accountId),
		findHideIdsRev(accountId),
	]);

	return {
		account: accountId,
		hidden: uniq(flatMap(users, u => u.hidden)),
		hiddenBy: uniq(flatMap(users, u => u.hiddenBy)),
		permaHidden,
		permaHiddenBy,
	};
}

export type RemovedDocument = ReturnType<typeof createRemovedDocument>;

export const createRemovedDocument =
	(endPoints: EndPoints | undefined, adminService: AdminService | undefined) =>
		(model: 'events' | 'ponies' | 'accounts' | 'auths' | 'origins', id: string) => {
			endPoints && model in endPoints && (endPoints as any)[model].removedItem(id);
			adminService && adminService.removedItem(model, id);
			return adminServer ? adminServer.api.removedDocument(model, id).catch(noop) : Promise.resolve();
		};
