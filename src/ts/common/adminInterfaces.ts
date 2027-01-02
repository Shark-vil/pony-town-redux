import { AccountSettings, AccountCounters, ServerFeatureFlags, Dict } from './interfaces';

/** Character-specific options and restrictions including respawning at the spawn point. */
export const enum CharacterFlags {
	None = 0,
	BadCM = 1,
	HideSupport = 4,
	RespawnAtSpawn = 8,
	ForbiddenName = 16,
}

// NOTE: also update createLoginServerStatus() (internal-login.ts)
export interface GeneralSettings {
	isPageOffline?: boolean;

	canCreateAccounts?: boolean;
	blockWebView?: boolean;
	reportPotentialDuplicates?: boolean;
	autoMergeDuplicates?: boolean;
	showTestingWarning?: boolean;

	suspiciousNames?: string;
	suspiciousPonies?: string;
	suspiciousMessages?: string;
	suspiciousSafeMessages?: string;
	suspiciousSafeWholeMessages?: string;
	suspiciousSafeInstantMessages?: string;
	suspiciousSafeInstantWholeMessages?: string;
	suspiciousAuths?: string;
	patreonToken?: string;
}

export interface GameServerSettings {
	isServerOffline?: boolean;
	filterSwears?: boolean;
	autoBanSwearing?: boolean;
	autoBanSpamming?: boolean;
	doubleTimeouts?: boolean;
	reportSpam?: boolean;
	reportSwears?: boolean;
	reportTeleporting?: boolean;
	logLagging?: boolean;
	logTeleporting?: boolean;
	logFixingPosition?: boolean;
	hideSwearing?: boolean;
	kickSwearing?: boolean;
	kickSwearingToSpawn?: boolean;
	blockJoining?: boolean;
	kickTeleporting?: boolean;
	fixTeleporting?: boolean;
	kickLagging?: boolean;
	reportSitting?: boolean;
}

export interface Settings extends GeneralSettings {
	servers: Dict<GameServerSettings>;
}

export interface GameServerState {
	id: string;
	stamp?: number;
	path: string;
	name: string;
	desc: string;
	flag: string;
	host?: string;
	alert?: string;
	require?: string;
	world?: {
		mapSize: number;
		regionSize: number;
	};
	flags: ServerFeatureFlags;

	dead: boolean;
	maps: number;
	online: number;
	onMain: number;
	queued: number;
	shutdown: boolean;
	settings: GameServerSettings;
}

export interface ServerStatus {
	diskSpace: string;
	memoryUsage: string;
	certificateExpiration: string;
	lastPatreonUpdate: string;
}

export interface LoginServerStatus extends GeneralSettings {
	updating: boolean;
	dead: boolean;
}

export interface AdminState {
	status: ServerStatus;
	loginServers: LoginServerStatus[];
	gameServers: GameServerState[];
}

export interface MemoryStatus {
	total: number;
	used: number;
	free: number;
}

export interface OriginInfoBase {
	ip: string;
	country: string;
	last?: Date;
}

export interface MergeItemData {
	id: string;
	name: string;
}

export interface MergeHideData {
	id: string;
	name: string;
	date: string;
}

export interface MergeAccountData {
	name: string;
	note: string;
	flags: AccountFlags;
	emails: string[];
	ignores: string[];
	counters: AccountCounters;
	auths: MergeItemData[];
	characters: MergeItemData[];
	state: AccountState;
	birthdate?: Date;
	settings?: AccountSettings;
	friends?: string[];
	hides?: MergeHideData[];
}

export interface MergeData {
	account: MergeAccountData;
	merge: MergeAccountData;
}

export interface MergeInfo {
	_id?: string;
	id: string;
	name: string;
	//code: number;
	date: Date;
	reason?: string;
	data?: MergeData;
	split?: boolean;
}

export interface LogEntry {
	message: string;
	date: Date;
}

export interface AccountDetails {
	merges: MergeInfo[];
	supporterLog: LogEntry[];
	banLog: LogEntry[];
	invitesReceived: SupporterInvite[];
	invitesSent: SupporterInvite[];
	state: AccountState;
}

export interface AuthDetails {
	id: string;
	lastUsed: string | undefined;
}

export interface BannedMuted {
	mute?: number;
	shadow?: number;
	ban?: number;
}

export interface Document extends Timestamps {
	_id: string;
	deleted?: boolean;
}

// bases

export interface TimestampsBase {
	createdAt?: Date;
	updatedAt: Date;
}

export interface ChatMessageBase {
	createdAt: Date;
	message: string;
}

/** Stored account settings and moderation state. */
export const enum AccountFlags {
	None = 0,
	BlockPartyInvites = 1,
	CreatingDuplicates = 2,
	DuplicatesNotification = 4,
	BlockMerging = 16,
	BlockFriendRequests = 256,
}

/** Patreon tier codes attached to an account. */
export const enum PatreonFlags {
	None = 0,
	Supporter1 = 1,
	Supporter2 = 2,
	Supporter3 = 3,
	Supporter4 = 4,
}

/** Supporter level codes used in account data. */
export const enum SupporterFlags {
	None = 0,
	Supporter1 = 1,
	Supporter2 = 2,
	Supporter3 = 3,
	Supporter4 = 4,
	SupporterMask = 0x0007,
	IgnorePatreon = 0x0080,
	PastSupporter = 0x0100,
	ForcePastSupporter = 0x0200,
	IgnorePastSupporter = 0x0400,
}

// NOTE: also update mergeStates (merge.ts)
export interface AccountState {
	gifts?: number;
	candies?: number;
	clovers?: number;
	toys?: number;
	eggs?: number;
}

export interface AccountAlert {
	expires: Date;
	message: string;
}

export interface AccountBase<ID> extends TimestampsBase, BannedMuted {
	name: string;
	birthdate?: Date;
	birthyear?: number;
	emails?: string[];
	roles: string[];
	origins: OriginInfoBase[];
	settings?: AccountSettings;
	note: string;
	noteUpdated?: Date;
	lastVisit: Date;
	lastUserAgent?: string;
	lastBrowserId?: string;
	lastOnline?: Date;
	lastVisibleServer?: string;
	lastCharacter?: ID;
	ignores?: string[];
	flags: AccountFlags;
	counters?: AccountCounters;
	characterCount: number;
	patreon?: PatreonFlags;
	supporter?: SupporterFlags;
	supporterLog?: LogEntry[];
	supporterTotal?: number;
	supporterDeclinedSince?: Date;
	merges?: MergeInfo[];
	banLog?: LogEntry[];
	state?: AccountState;
	alert?: AccountAlert;
	savedMap?: string;
	savedIsland?: string;
}

export interface AuthBase<ID> extends TimestampsBase {
	account?: ID;
	openId?: string;
	provider: string;
	name: string;
	url: string;
	emails?: string[];
	disabled?: boolean;
	banned?: boolean;
	pledged?: number;
	lastUsed?: Date;
}

export interface OriginBase extends TimestampsBase, OriginInfoBase, BannedMuted {
}

/** Saved facing, pose and additional character state bits. */
export const enum CharacterStateFlags {
	None = 0,
	Right = 1,
	Extra = 2,
	// Pony animation state (sitting, lying, flying, etc)
	AnimationMask = 0b11100,
	AnimationShift = 2,
}

export interface CharacterState {
	offsetX?: number;
	offsetY?: number;
	x: number;
	y: number;
	map?: string;
	toy?: number;
	flags?: CharacterStateFlags;
	hold?: string;
}

export interface CharacterBase<ID> extends TimestampsBase {
	account: ID;
	site?: ID | null;
	tag?: string;
	name: string;
	desc?: string;
	info?: string;
	flags: CharacterFlags;
	lastUsed?: Date;
	creator?: string;
	state?: { [key: string]: CharacterState | undefined; };
}

export interface EventBase<ID> extends TimestampsBase {
	account?: ID;
	pony?: ID;
	type: string;
	server: string;
	message: string;
	desc: string;
	origin?: OriginInfoBase;
	count: number;
}

export interface SupporterInviteBase<ID> extends TimestampsBase {
	source: ID;
	target: ID;
	name: string;
	info: string;
	active: boolean;
}

// models

export interface OriginInfo extends OriginInfoBase {
}

export interface Timestamps extends TimestampsBase {
}

export interface AccountStatus {
	online: boolean;
	server?: string;
	map?: string;
	incognito?: boolean;
	character?: string;
	x?: number;
	y?: number;
	userAgent?: string;
	duration?: string;
}

export interface DuplicatesInfo {
	count: number;
	name: boolean;
	emails: boolean;
	browserId: boolean;
	generatedAt: number;
	perma: boolean;
}

export interface PonyIdDateName {
	id: string;
	date: number;
	name: string;
}

export interface Account extends AccountBase<string>, Document {
	ignoresCount?: number;
	totalPledged?: number;

	invitesReceived?: SupporterInvite[];
	invitesSent?: SupporterInvite[];
}

export interface Auth extends AuthBase<string>, Document {
}

export interface Character extends CharacterBase<string>, Document {
}

export interface Origin extends OriginBase, Document {
	accountsCount?: number;
}

export interface Event extends EventBase<string>, Document {
}

export interface SupporterInvite extends SupporterInviteBase<string>, Document {
}

// other

export interface UpdateOrigin extends OriginInfo, BannedMuted {
}

export interface AccountUpdate extends BannedMuted {
	age?: number;
	name?: string;
	note?: string;
	flags?: number;
	supporter?: number;
}

export interface BaseValues {
	updatedAt?: string;
	createdAt?: string;
	lastVisit?: string;
}

export interface LiveResponse {
	updates: any[][];
	deletes: string[];
	base: BaseValues;
	more: boolean;
}

export interface RequestStats {
	path: string;
	count: number;
	average: string;
	total: string;
	order: string;
	totalCount: number;
}

export interface UserCountStats {
	count: number;
	date: string;
}

export interface LoginStats {
	requests: RequestStats[];
	userCounts: UserCountStats[];
}

export interface ItemCounts {
	accounts: number;
	characters: number;
	auths: number;
	origins: number;
}

export interface FindPonyQuery {
	search?: string;
	orderBy?: string;
}

export interface AuthUpdate {
	disabled?: boolean;
	banned?: boolean;
	pledged?: number;
}

export interface AccountPonies {
	account: string;
	count: number;
	ponies: any[][];
}

export interface AccountPoniesResponse {
	base: BaseValues;
	accounts: AccountPonies[];
}

export interface PoniesResponse {
	base: BaseValues;
	ponies: any[][];
}

export interface PonyCreator {
	_id: string;
	name: string;
	creator: string;
}

export interface AccountOrigins {
	accountId: string;
	ips: string[];
}

export interface ServerStats {
	actions: {
		id: number;
		name: string;
		type: string;
		countBin: number;
		countStr: number;
		average: string;
		total: string;
	}[];
}

export interface AroundEntry {
	account: string;
	distance: number;
	party: boolean;
}

/** Administrative statistics grouped by country, support or map. */
export const enum Stats {
	Country,
	Support,
	Maps,
}

export type StatsTable = string[][];

export interface OriginStats {
	uniqueOrigins: number;
	duplicateOrigins: number;
	singleOrigins: number;
	totalOrigins: number;
	totalOriginsIP4: number;
	totalOriginsIP6: number;
	distribution: number[];
}

export interface OtherStats {
	totalIgnores: number;
	authsWithEmptyAccount: number;
	authsWithMissingAccount: number;
}

export interface Around {
	account: Account;
	distance: number;
	party: boolean;
}

export interface DuplicateBase {
	indenticalEmail: boolean;
	emails: number;
	origins: number;
	ponies?: string[];
	userAgent?: string;
	browserId?: boolean;
	birthdate: boolean;
	perma: boolean;
	name: number;
	note: number;
	lastVisit: Date;
}

export interface DuplicateResult extends DuplicateBase {
	account: string;
}

export interface FindAccountQuery {
	search: string;
	showOnly: string;
	not: boolean;
	page: number;
	itemsPerPage: number;
	force?: boolean;
}

export interface FindAccountResult {
	accounts: string[];
	page: number;
	totalItems: number;
}

export interface ClearOrignsOptions {
	old?: boolean;
	singles?: boolean;
	trim?: boolean;
	veryOld?: boolean;
	country?: string;
}

export interface PatreonReward {
	id: string;
	title: string;
	description: string;
}

export interface PatreonPledge {
	user: string;
	reward: string;
	total: number;
	declinedSince?: string;
	account?: string;
}

export interface PatreonData {
	rewards: PatreonReward[];
	pledges: PatreonPledge[];
}

export interface HidingStats {
	account: string;
	hidden: string[];
	hiddenBy: string[];
	permaHidden: string[];
	permaHiddenBy: string[];
}

/** Mark the beginning or end of a measured interval. */
export const enum TimingEntryType {
	Start,
	End,
}

export interface TimingEntry {
	type: TimingEntryType;
	time: number;
	name?: string;
}

export interface WorldPerfStats {
	lastUpdateTime: number;
	maxUpdateTime: number;
	minUpdateTime: number;
	avgUpdateTime: number;
	isSamplingEnabled: boolean;
	clients: number;
	movingEntities: number;
	regionsCount: number;
	mapsCount: number;
	clientQueue: number;
	controllersCount: number;
	clientsWithAdds: number;
	clientsWithUpdates: number;
	clientsWithSays: number;
	totalSays: number;
	sent: number;
	received: number;
	sentPackets: number;
	receivedPackets: number;
}

/** Create the initial counters for world performance reporting. */
export function defaultWorldPerfStats() {
	return { lastUpdateTime: 0, maxUpdateTime: 0, minUpdateTime: 0, avgUpdateTime: 0, isSamplingEnabled: false,
		clients: 0, movingEntities: 0, regionsCount: 0, mapsCount: 0, clientQueue: 0, controllersCount: 0,
		clientsWithAdds: 0, clientsWithUpdates: 0, clientsWithSays: 0, totalSays: 0, sent: 0, received: 0,
		sentPackets: 0, receivedPackets: 0 };
}

export type ModelTypes =
	'accounts' | 'auths' | 'origins' | 'ponies' | 'accountAuths' | 'accountOrigins' | 'accountPonies';
