import moment from 'moment';
import { SocketServer, ClientExtensions } from 'ag-sockets';
import { AccountCounters, Subscription } from '../common/interfaces';
import { fromNow, removeItem, formatDuration } from '../common/utils';
import { hasRole } from '../common/accountUtils';
import {
	Settings, UpdateOrigin, AccountUpdate, OriginInfo, AccountOrigins, FindPonyQuery, AuthUpdate, PonyCreator,
	GameServerSettings, AccountState, AuthDetails, MergeAccountData, FindAccountQuery, ClearOrignsOptions, ModelTypes,
	Stats
} from '../common/adminInterfaces';
import { ServerConfig, AdminCache } from './adminInterfaces';
import { AdminServer } from '../common/serverContracts';
import { AdminClient, ClientUpdate } from '../common/clientContracts';
import { TokenData } from './serverInterfaces';
import { toAccountData, toPonyObjectAdmin } from './serverUtils';
import {
	IAccount, Account, ICharacter, Character, Auth, checkIfAdmin, ID, findCharacterById, updateAuth, queryAuths,
	nullToUndefined, findAccount, findFriendIds
} from './db';
import {
	updateAccountSafe, setRole, addEmail, removeEmail, removeIgnore, updateAccountCounter, timeoutAccount,
	addIgnores, setAccountState, findAccounts, getAccountsByEmails, getAccountsByOrigin,
	removeAccount, setAccountAlert
} from './api/admin-accounts';
import {
	getAdminState, getChat, kickFromAllServers, notifyUpdate, clearSessions, actionForAllServers, updateOrigin,
	getChatForAccounts, shutdownServers, resetUpdating, getUserCounts, getAccountDetails,
	EndPoints, getOtherStats, updateGameServerSettings, updateServerSettings, forAllGameServers,
} from './api/admin';
import {
	findPonies, removeCharactersAboveLimit, createCharacter, removeCharacter, assignCharacter, removeAllCharacters
} from './api/ponies';
import { accountStatus, accountAround, getServer, getLoginServer, RemovedDocument, accountHidden } from './internal';
import { create } from './reporter';
import { system } from './logger';
import { AdminService } from './services/adminService';
import { getOriginStats, clearOrigins, removeAllOrigins, removeOrigins, addOrigin, clearOriginsForAccounts } from './api/origins';
import { getDuplicateEntries, getAllDuplicatesQuickInfo, getAllDuplicatesWithInfo } from './api/duplicates';
import { splitAccounts } from './api/merge';
import { removeAuth, assignAuth } from './api/admin-auths';
import { removeFriend, addFriend } from './accountUtils';

/** Handle administrative requests for a single authenticated socket. */
export class AdminServerActions implements AdminServer, SocketServer {
	private account: IAccount;
	private cache: AdminCache = {};
	private subscriptions = new Map<string, Subscription>();
	/** Bind an administrator and subscribe to account removals for cache cleanup. */
	constructor(
		private client: AdminClient & ClientExtensions,
		private server: ServerConfig,
		private settings: Settings,
		private adminService: AdminService,
		private endPoints: EndPoints,
		private removedDocument: RemovedDocument,
	) {
		this.account = (client.tokenData as TokenData).account;
		this.subscriptions.set('account:deleted', this.adminService.accountDeleted.subscribe(account => {
			if (this.cache.findAccounts) {
				removeItem(this.cache.findAccounts.result, account);
			}
		}));
	}
	/** Unsubscribe from model updates and cancel the pending notification timer. */
	disconnected() {
		this.subscriptions.forEach(subscription => subscription.unsubscribe());
		clearTimeout(this.updatesTimeout);
	}
	// other
	async getSignedAccount() {
		return toAccountData(this.account);
	}
	async getCounts() {
		const characters = await Promise.resolve(Character.estimatedDocumentCount() as any);

		return {
			characters,
			accounts: this.adminService.accounts.items.length,
			auths: this.adminService.auths.items.length,
			origins: this.adminService.origins.items.length,
		};
	}
	async getOtherStats() {
		return await getOtherStats(this.adminService);
	}
	// subscribing
	private updates: ClientUpdate[] = [];
	private updatesTimeout: any;
	private pushUpdate(type: ModelTypes, id: string, update: any) {
		const index = this.updates.findIndex(u => u.type === type && u.id === id);

		if (index !== -1) {
			this.updates[index].update = update;
		} else {
			this.updates.push({ type, id, update });
		}

		if (!this.updatesTimeout) {
			this.updatesTimeout = setTimeout(() => {
				this.client.updates(this.updates);
				this.updates = [];
				this.updatesTimeout = 0;
			}, 50);
		}
	}
	subscribe(type: ModelTypes, id: string) {
		const key = `${type}:${id}`;

		if (this.subscriptions.has(key))
			return;

		if (type === 'ponies') {
			if (!this.adminService.ponies.get(id)) {
				this.adminService.ponies.fetch({ _id: id });
			}
		}

		let subscription: Subscription | undefined;

		if (type === 'accountAuths') {
			subscription = this.adminService.subscribeToAccountAuths(id, update => this.pushUpdate(type, id, update));
		} else if (type === 'accountOrigins') {
			subscription = this.adminService.subscribeToAccountOrigins(id, update => this.pushUpdate(type, id, update));
		} else if (type === 'accountPonies') {
			subscription = this.adminService.subscribeToAccountPonies(id, update => this.pushUpdate(type, id, update));
		} else if (type in this.adminService) {
			subscription = this.adminService[type].subscribe(id, (id, update) => this.pushUpdate(type, id, update));
		} else {
			throw new Error(`Invalid model type (${type})`);
		}

		if (subscription) {
			this.subscriptions.set(key, subscription);
		}
	}
	unsubscribe(type: ModelTypes, id: string) {
		const key = `${type}:${id}`;
		const subscription = this.subscriptions.get(key);

		if (subscription) {
			subscription.unsubscribe();
			this.subscriptions.delete(key);

			if (type === 'ponies') {
				this.adminService.cleanupPony(id);
			} else if (type === 'accountPonies') {
				this.adminService.cleanupPoniesList(id);
			}
		}
	}
	// state
	async clearSessions(accountId: string) {
		await clearSessions(accountId);
	}
	async getState() {
		return getAdminState();
	}
	async updateSettings(update: Partial<Settings>) {
		await updateServerSettings(this.settings, update);
	}
	async updateGameServerSettings(serverId: string, update: Partial<GameServerSettings>) {
		await updateGameServerSettings(this.settings, serverId, update);
	}
	async fetchServerStats(serverId: string) {
		const server = getServer(serverId);
		return await server.api.stats();
	}
	async fetchServerStatsTable(serverId: string, stats: Stats) {
		const server = getServer(serverId);
		return await server.api.statsTable(stats);
	}
	async report(accountId: string) {
		create(this.server, accountId).info(`Reported by ${this.account.name}`);
	}
	async notifyUpdate(server: string) {
		await notifyUpdate(server);
	}
	async shutdownServers(server: string) {
		await shutdownServers(server, true);
	}
	async resetUpdating(server: string) {
		await resetUpdating(server);
	}
	async action(action: string, accountId: string) {
		await actionForAllServers(action, accountId);
	}
	async kick(accountId: string) {
		await kickFromAllServers(accountId);
	}
	async kickAll(serverId: string) {
		const server = getServer(serverId);
		await server.api.kickAll();
	}
	async getChat(search: string, date: string, caseInsensitive: boolean) {
		return await getChat(search, date, caseInsensitive);
	}
	async getChatForAccounts(accountIds: string[], date: string) {
		return await getChatForAccounts(accountIds, date);
	}
	async getRequestStats() {
		const loginServer = getLoginServer('login');
		const requests = await loginServer.api.loginServerStats();
		const userCounts = await getUserCounts();
		return { requests, userCounts };
	}
	// live (remove)
	async get(endPoint: keyof EndPoints, id: string) {
		// console.log('get', endPoint);
		// return this.adminService[endPoint].get(id);
		return await this.endPoints[endPoint].get(id) as any;
	}
	async getAll(endPoint: keyof EndPoints, timestamp?: string) {
		return await this.endPoints[endPoint].getAll(timestamp) as any;
	}
	async assignAccount(endPoint: keyof EndPoints, id: string, account: string) {
		return await this.endPoints[endPoint].assignAccount(id, account) as any;
	}
	async removeItem(endPoint: keyof EndPoints, id: string) {
		return await this.endPoints[endPoint].removeItem(id) as any;
	}
	// events
	async removeEvent(id: string) {
		await this.adminService.events.remove(id);
		await this.endPoints.events.removedItem(id);
	}
	// origins
	async updateOrigin(origin: UpdateOrigin) {
		await updateOrigin(origin);
	}
	async getOriginStats() {
		return await getOriginStats(this.adminService.accounts.items);
	}
	async clearOrigins(count: number, andHigher: boolean, options: ClearOrignsOptions) {
		if (!this.adminService.loaded) {
			throw new Error('Not loaded yet');
		} else {
			await clearOrigins(this.adminService, count, andHigher, options);
		}
	}
	async clearOriginsForAccounts(accounts: string[], options: ClearOrignsOptions) {
		if (!this.adminService.loaded) {
			throw new Error('Not loaded yet');
		} else {
			await clearOriginsForAccounts(this.adminService, accounts, options);
		}
	}
	// ponies
	async getPony(id: string) {
		return await Character.findById(id).exec().then(nullToUndefined) as any;
	}
	async getPonyInfo(id: string) {
		const character = await findCharacterById(id);
		return toPonyObjectAdmin(character);
	}
	async getPoniesCreators(account: string): Promise<PonyCreator[]> {
		const items: ICharacter[] = await Character.find({ account }, '_id name creator').lean().exec();
		return items.map(({ _id, name, creator }) => ({ _id: _id.toString(), name, creator: creator || '' }));
	}
	async getPoniesForAccount(account: string) {
		const items = await Character.find({ account }).lean().exec();
		return items.map(c => ({
			...c, _id: c._id.toString(), account: c.account.toString(), site: c.site && c.site.toString(),
		}));
	}
	async getDetailsForAccount(accountId: string) {
		return await getAccountDetails(accountId);
	}
	async findPonies(query: FindPonyQuery, page: number, _skipTotalCount: boolean) {
		return await findPonies(query, page);
	}
	async createPony(account: string, name: string, info: string) {
		await createCharacter(account, name, info);
		system(account, `Created character (${name}) ${this.by()}`);
	}
	async assignPony(ponyId: string, accountId: string) {
		await assignCharacter(ponyId, accountId);
	}
	async removePony(id: string) {
		await removeCharacter(this.adminService, id);
	}
	async removePoniesAboveLimit(account: string) {
		await removeCharactersAboveLimit(this.removedDocument, account);
		system(account, `Removed ponies above limit ${this.by()}`);
	}
	async removeAllPonies(account: string) {
		await removeAllCharacters(this.removedDocument, account);
		system(account, `Removed all ponies ${this.by()}`);
	}
	// auths
	async	getAuth(id: string) {
		return await Auth.findById(id).exec().then(nullToUndefined) as any;
	}
	async getAuthsForAccount(accountId: string) {
		return await Auth.find({ account: accountId }).exec() as any;
	}
	async fetchAuthDetails(auths: string[]): Promise<AuthDetails[]> {
		const items = await queryAuths({ _id: { $in: auths } }, '_id lastUsed');

		return items.map(a => ({
			id: a._id.toString(),
			lastUsed: a.lastUsed && a.lastUsed.toISOString(),
		}));
	}
	async updateAuth(id: string, update: AuthUpdate) {
		const auth = await Auth.findById(id).exec();
		await throwOnAdmin(auth && auth.account);
		await updateAuth(id, update);
	}
	async assignAuth(authId: string, accountId: string) {
		await assignAuth(authId, accountId);
	}
	async removeAuth(id: string) {
		await removeAuth(this.adminService, id);
	}
	// accounts
	async getAccount(id: string) {
		return await findAccount(id) as any;
	}
	async findAccounts(query: FindAccountQuery) {
		return await findAccounts(this.cache, this.adminService, query);
	}
	async createAccount(name: string): Promise<string> {
		const account = await Account.create({ name });
		system(account._id.toString(), `Created account ${this.by()}`);
		return account._id.toString();
	}
	async getAccountsByEmails(emails: string[]) {
		return getAccountsByEmails(this.adminService, emails);
	}
	async getAccountsByOrigin(ip: string) {
		return getAccountsByOrigin(this.adminService, ip);
	}
	async setName(accountId: string, name: string) {
		await updateAccountSafe(accountId, { name });
		system(accountId, `Updated name (${name}) ${this.by()}`);
	}
	async setAge(accountId: string, age: number) {
		if (age === -1) {
			await Account.updateOne({ _id: accountId }, { $unset: { birthyear: 1 } }).exec();
		} else {
			const birthyear = (new Date()).getFullYear() - age;
			await Account.updateOne({ _id: accountId }, { birthyear }).exec();
		}

		system(accountId, `Updated birth year (${age}) ${this.by()}`);
	}
	async setRole(accountId: string, role: string, set: boolean) {
		await setRole(accountId, role, set, hasRole(this.account, 'owner'));
		system(accountId, `${set ? 'Added' : 'Removed'} role (${role}) ${this.by()}`);
	}
	async updateAccount(accountId: string, update: AccountUpdate, message?: string) {
		await updateAccountSafe(accountId, update);

		if (message) {
			system(accountId, `${message} ${this.by()}`);
		}
	}
	async timeoutAccount(accountId: string, timeout: number) {
		const message = timeout ? `Timed out ${moment.duration(timeout).humanize()}` : 'Unmuted';
		system(accountId, `${message} ${this.by()}`);
		await timeoutAccount(accountId, fromNow(timeout | 0));
	}
	async updateAccountCounter(accountId: string, name: keyof AccountCounters, value: number) {
		await updateAccountCounter(accountId, name, value);
	}
	async mergeAccounts(accountId: string, withId: string) {
		const server = getLoginServer('login');
		await server.api.mergeAccounts(accountId, withId, this.by(), hasRole(this.account, 'owner'), true);
	}
	async unmergeAccounts(accountId: string, mergeId: string | undefined, split: MergeAccountData, keep: MergeAccountData) {
		await splitAccounts(accountId, mergeId, split, keep, this.by());
	}
	async getAccountStatus(accountId: string) {
		return await accountStatus(accountId);
	}
	async getAccountAround(accountId: string) {
		return await accountAround(accountId);
	}
	async getAccountHidden(accountId: string) {
		return await accountHidden(accountId);
	}
	async getAccountFriends(accountId: string) {
		return findFriendIds(accountId);
	}
	async removeAccount(accountId: string) {
		await removeAccount(this.adminService, accountId);
	}
	async setAlert(accountId: string, message: string, expiresIn: number) {
		await setAccountAlert(accountId, message, fromNow(expiresIn));
		system(accountId, `${expiresIn ? 'Set' : 'Unset'} alert for ${formatDuration(expiresIn)} "${message}" ${this.by()}`);
	}
	// accounts - origins
	async removeAllOrigins(accountId: string) {
		await removeAllOrigins(this.adminService, accountId);
	}
	async removeOriginsForAccount(accountId: string, ips: string[]) {
		await removeOrigins(this.adminService, accountId, ips);
	}
	async removeOriginsForAccounts(origins: AccountOrigins[]) {
		await Promise.all(origins.map(o => removeOrigins(this.adminService, o.accountId, o.ips)));
	}
	async addOriginToAccount(accountId: string, origin: OriginInfo) {
		if (origin && origin.ip && origin.country) {
			await addOrigin(accountId, origin);
			system(accountId, `Added origin (${JSON.stringify(origin)}) ${this.by()}`);
		} else {
			throw new Error('Invalid origin');
		}
	}
	// accounts - emails
	async addEmail(accountId: string, email: string) {
		await addEmail(accountId, email);
		system(accountId, `Added email (${email}) ${this.by()}`);
	}
	async removeEmail(accountId: string, email: string) {
		await removeEmail(accountId, email);
		system(accountId, `Removed email (${email}) ${this.by()}`);
	}
	// accounts - ignores
	async removeIgnore(accountId: string, ignore: string) {
		await removeIgnore(accountId, ignore);
	}
	async addIgnores(accountId: string, ignores: string[]) {
		await addIgnores(accountId, ignores);
	}
	async setAccountState(accountId: string, state: AccountState) {
		await setAccountState(accountId, state);
	}
	async getIgnoresAndIgnoredBy(accountId: string): Promise<{ ignores: string[]; ignoredBy: string[]; }> {
		const [ignores, ignoredBy] = await Promise.all([
			Account
				.find({ ignores: { $in: [accountId] } }, '_id')
				.lean()
				.exec()
				.then((accounts: IAccount[]) => accounts.map(a => a._id.toString())),
			Account
				.findOne({ _id: accountId }, 'ignores')
				.lean()
				.exec()
				.then((account: IAccount | null) => account && account.ignores || []),
		]);

		return { ignores, ignoredBy };
	}
	// accounts - friends
	async removeFriend(accountId: string, friendId: string) {
		await removeFriend(accountId, friendId);
	}
	async addFriend(accountId: string, friendId: string) {
		await addFriend(accountId, friendId);
	}
	// accounts - duplicates
	async getAllDuplicatesQuickInfo(accountId: string) {
		return await getAllDuplicatesQuickInfo(this.adminService, accountId);
	}
	async getAllDuplicates(accountId: string) {
		return await getAllDuplicatesWithInfo(this.adminService, accountId);
	}
	async getDuplicateEntries(force: boolean) {
		return await getDuplicateEntries(this.adminService.accounts.items, force);
	}
	// other
	async getTimings(serverId: string) {
		const server = getServer(serverId);
		return server.api.getTimings();
	}
	async setTimingEnabled(serverId: string, isEnabled: boolean) {
		const server = getServer(serverId);
		return server.api.setTimingEnabled(isEnabled);
	}
	async getWorldPerfStats(serverId: string) {
		const server = getServer(serverId);
		return server.api.getWorldPerfStats();
	}
	async teleportTo(accountId: string) {
		const adminAccountId = this.account._id.toString();
		await forAllGameServers(server => server.api.teleportTo(adminAccountId, accountId));
	}
	// utils
	private by() {
		return `by ${this.account.name} [${this.account._id}]`;
	}
}

async function throwOnAdmin(account: ID | null | undefined) {
	if (account) {
		const isAdmin = await checkIfAdmin(account);

		if (isAdmin) {
			throw new Error('Cannot change for admin user');
		}
	}
}
