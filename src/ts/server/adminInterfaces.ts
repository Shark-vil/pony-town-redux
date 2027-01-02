import type { ModeId } from '../modes/server';
import { ServerFeatureFlags } from '../common/interfaces';
import {
	Account, AccountStatus, AroundEntry, Auth, Character, DuplicateBase, Event, GameServerState, HidingStats, LoginServerStatus,
	Origin, OriginInfoBase, PonyIdDateName, RequestStats, ServerStats, Stats, StatsTable
} from '../common/adminInterfaces';
import { ObservableList } from './services/observableList';

export interface ServerLiveSettings {
	updating: boolean;
	shutdown: boolean;
}

export interface InternalCommonApi {
	reloadSettings(): Promise<void>;
}

export interface InternalApi extends InternalCommonApi {
	state(): Promise<GameServerState>;
	stats(): Promise<ServerStats>;
	statsTable(stats: Stats): Promise<StatsTable>;
	action(action: string, accountId: string): Promise<void>;
	join(accountId: string, ponyId: string, stamp: number): Promise<string>;
	kick(accountId: string | undefined, characterId: string | undefined): Promise<boolean>;
	kickAll(): Promise<void>;
	accountChanged(accountId: string): Promise<void>;
	accountMerged(accountId: string, mergeId: string): Promise<void>;
	accountStatus(accountId: string): Promise<AccountStatus>;
	accountAround(accountId: string): Promise<AroundEntry[]>;
	accountHidden(accountId: string): Promise<HidingStats>;
	notifyUpdate(): Promise<void>;
	cancelUpdate(): Promise<void>;
	shutdownServer(value: boolean): Promise<void>;
	getTimings(): Promise<any[]>;
	setTimingEnabled(isEnabled: boolean): Promise<void>;
	getWorldPerfStats(): Promise<any>;
	teleportTo(adminAccountId: string, targetAccountId: string): Promise<void>;
}

export interface InternalLoginApi extends InternalCommonApi {
	state(): Promise<LoginServerStatus>;
	loginServerStats(): Promise<RequestStats[]>;
	updateLiveSettings(update: Partial<ServerLiveSettings>): Promise<void>;
	mergeAccounts(id: string, withId: string, reason: string, allowAdmin: boolean, creatingDuplicates: boolean): Promise<void>;
}

export interface ServerConfig {
	mode?: ModeId;
	id: string;
	port: number;
	path: string;
	local: string;
	name: string;
	desc: string;
	flag: string;
	season?: string;
	holiday?: string;
	host?: string;
	alert?: string;
	require?: string;
	flags: ServerFeatureFlags;
	hidden?: boolean;
}

export interface InternalServerState {
	id: string;
	api: InternalCommonApi;
}

export interface InternalLoginServerState extends InternalServerState {
	api: InternalLoginApi;
	state: LoginServerStatus;
}

export interface InternalGameServerState extends InternalServerState {
	api: InternalApi;
	state: GameServerState;
}

export const eventFields: (keyof Event)[] = [
	'_id', 'updatedAt', 'createdAt', 'type', 'server', 'message', 'desc', 'count', 'origin', 'account', 'pony'
];

export interface LiveAccount extends Account {
	nameLower?: string;
	auths?: Auth[];
	originsRefs?: OriginRef[];
	ponies?: Character[];
	authsList?: ObservableList<Auth, string>;
	poniesList?: ObservableList<Character, PonyIdDateName>;
	originsList?: ObservableList<OriginRef, OriginInfoBase>;
}

export interface LiveOrigin extends Origin {
	accounts?: LiveAccount[];
}

export interface OriginRef {
	origin: LiveOrigin;
	last: Date;
}

export interface Duplicate extends DuplicateBase {
	account: LiveAccount;
}

export interface AdminCacheEntry<T> {
	query: string;
	result: T;
	timestamp: Date;
}

export interface AdminCache {
	findAccounts?: AdminCacheEntry<LiveAccount[]>;
}
