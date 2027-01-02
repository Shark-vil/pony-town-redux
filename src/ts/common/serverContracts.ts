import { Method, Socket, getMethods } from 'ag-sockets/dist/method';
import { Bin } from 'ag-sockets/dist/interfaces';
import { HOUR } from './constants';
import type { ModeReply } from './modeNetwork';
import type { EditorRequest, EditorResult } from './mapEditor';
import {
	ChatType, MessageType, SelectFlags, Action, SupporterInvite, PlayerAction, ModAction, AccountSettings, TileType,
	EditorAction, DebugRequest, DebugResult, MapSlotRequest, MapSlotResult, WallStroke, Rect, PartyRequest, AccountData,
	PonyObject, Dict, AccountCounters
} from './interfaces';
import {
	ItemCounts, OtherStats, ModelTypes, AdminState, Settings, GameServerSettings, ServerStats, Stats, StatsTable, LoginStats,
	LiveResponse, UpdateOrigin, OriginStats, ClearOrignsOptions, Character, PonyCreator, AccountDetails, FindPonyQuery, Auth,
	AuthDetails, AuthUpdate, Account, FindAccountQuery, FindAccountResult, AccountUpdate, MergeAccountData, AccountStatus,
	AroundEntry, HidingStats, AccountOrigins, OriginInfo, AccountState, DuplicatesInfo, DuplicateResult
} from './adminInterfaces';

const debugRate = DEVELOPMENT ? '1000/s' : '';

// ag-sockets assigns IDs in declaration order. Append methods to the end of each class.
/** Game requests from the browser. ServerActions resolves the sender from the connection and validates each action. */
@Socket({
	id: 'game',
	debug: false,
	connectionTokens: true,
	pingInterval: 3000,
	connectionTimeout: 10000,
	reconnectTimeout: 500,
	transferLimit: 4000,
	perMessageDeflate: false,
	keepOriginalRequest: true,
})
export class GameServer {
	/** Submit chat through server filtering and channel rules. A whisper addresses a live entity ID. */
	@Method({ rateLimit: '2/s', binary: [Bin.U32, Bin.Str, Bin.U8] })
	say!: (entityId: number, text: string, type: ChatType) => void;
	/** Start or stop a typing indicator for the selected channel and target. */
	@Method({ rateLimit: '6/s', binary: [Bin.U32, Bin.U8, Bin.Bool] })
	typing!: (entityId: number, type: MessageType, active: boolean) => void;
	/** Select a live entity, or pass zero to clear selection. Flags request additional details for this viewer. */
	@Method({ rateLimit: '3/s', binary: [Bin.U32, Bin.U8] })
	select!: (entityId: number, flags: SelectFlags) => void;
	/** Try the target on the active map instance. The server resolves the actor from the session. SDK replies arrive in the next update. */
	@Method({ rateLimit: '10/s', serverRateLimit: '20/s', binary: [Bin.U32] })
	interact!: (entityId: number) => void;
	/** Use the item currently held by the player. For a placed object call interact instead. */
	@Method({ rateLimit: '2/s', binary: [] })
	use!: () => void;
	/** Request a built-in action such as switching a tool or undoing a build edit. */
	@Method({ rateLimit: '3/s', serverRateLimit: '8/s', binary: [Bin.U8] })
	action!: (action: Action) => void;
	/** Submit the payload for a built-in action such as changing character or placing furniture. The action determines the fields. */
	@Method({ rateLimit: '2/s', serverRateLimit: '4/s', binary: [Bin.U8, Bin.Obj] })
	actionParam!: (action: Action, param: any) => void;
	/** Report browser capabilities or request entity information. Only the Info and RequestEntityInfo actions are accepted. */
	@Method({ rateLimit: '10/s', serverRateLimit: '20/s', binary: [Bin.U8, Bin.Obj] })
	actionParam2!: (action: Action, param: any) => void;
	/** Return the current placeholder list of supporter invites. */
	@Method({ promise: true, rateLimit: '1/s', binary: [] })
	getInvites!: () => Promise<SupporterInvite[]>;
	/** Submit the packed facial expression for the current character. */
	@Method({ rateLimit: '2/s', serverRateLimit: '4/s', binary: [Bin.U32] })
	expression!: (expression: number) => void;
	/** Request a social action on a player, such as an invitation, hide or friend request. */
	@Method({ rateLimit: '3/s', binary: [Bin.U32, Bin.U8, Bin.Obj] })
	playerAction!: (entityId: number, action: PlayerAction, param: any) => void;
	/** Leave the current party. The server ignores this during map travel. */
	@Method({ rateLimit: '1/s', binary: [] })
	leaveParty!: () => void;
	/** Request a moderator action on a connected player. Positive mute and shadow durations use milliseconds. */
	@Method({ promise: true, rateLimit: '10/s', binary: [Bin.U32, Bin.U8, Bin.I32] })
	otherAction!: (entityId: number, action: ModAction, param: number) => Promise<void>;
	/** Moderator only. Set the account note for the selected player. */
	@Method({ promise: true, binary: [Bin.U32, Bin.Str] })
	setNote!: (entityId: number, text: string) => Promise<void>;
	/** Send account preferences. The server updates visibility for affected viewers. */
	@Method({ rateLimit: '5/s', binary: [Bin.Obj] })
	saveSettings!: (settings: AccountSettings) => void;
	/** Accept a pending notification by its ID on this connection. */
	@Method({ binary: [Bin.U16] })
	acceptNotification!: (id: number) => void;
	/** Decline a pending notification by its ID on this connection. */
	@Method({ binary: [Bin.U16] })
	rejectNotification!: (id: number) => void;
	/** Request missing party member appearances, subject to party size and visibility checks. See updatePonies. */
	@Method({ binary: [[Bin.U32]] })
	getPonies!: (ids: number[]) => void;
	/** Acknowledge the map load so the server can resume interactions and refresh building counts. */
	@Method({ binary: [] })
	loaded!: () => void;
	/** Acknowledge the last server position correction. */
	@Method({ binary: [] })
	fixedPosition!: () => void;
	/** Report the camera rectangle for region subscriptions. The server bounds it to the map. */
	@Method({ binary: [Bin.U32, Bin.U32, Bin.U16, Bin.U16] })
	updateCamera!: (x: number, y: number, w: number, h: number) => void;
	/** Send the packed movement sample. Keep the client packing and the server createMove decoder in sync. */
	@Method({ binary: [Bin.U32, Bin.U32, Bin.U32, Bin.U32, Bin.U16] })
	move!: (a: number, b: number, c: number, d: number, e: number) => void;
	/** Try a single tile change at tile coordinates. The server checks terrain, area and tool rules. */
	@Method({ rateLimit: debugRate || '12/s', serverRateLimit: debugRate || '16/s', binary: [Bin.U16, Bin.U16, Bin.U8] })
	changeTile!: (x: number, y: number, type: TileType) => void;
	/** Request a normal departure. The server answers with the left callback. */
	@Method({ rateLimit: '1/s', binary: [] })
	leave!: () => void;
	/** Retired method. Its ID is reserved for compatibility. Use mapEditor for drafts. */
	@Method({ binary: [Bin.Obj] })
	editorAction!: (action: EditorAction) => void;
	/** Run a local diagnostic command under the local debug flag and owner checks. */
	@Method({ promise: true, rateLimit: '10/s', serverRateLimit: '15/s', binary: [Bin.Obj] })
	localDebug!: (request: DebugRequest) => Promise<DebugResult>;
	/** Manage a saved house or island slot under the building permissions for this player. */
	@Method({ promise: true, rateLimit: '3/s', serverRateLimit: '5/s', binary: [Bin.Obj] })
	mapSlot!: (request: MapSlotRequest) => Promise<MapSlotResult>;
	/** Apply a wall stroke in an editable area with the saw. The server validates the full stroke before applying it. */
	@Method({ rateLimit: '10/s', serverRateLimit: '12/s', binary: [Bin.Obj] })
	buildWall!: (stroke: WallStroke) => void;
	/** Paint a tile rectangle with the shovel, subject to floor, area and access checks. */
	@Method({ rateLimit: '8/s', serverRateLimit: '10/s', binary: [Bin.Obj] })
	paintArea!: (area: Rect & { type: TileType; }) => void;
	/** Switch to an allowed building tool or put it away. */
	@Method({ rateLimit: '12/s', serverRateLimit: '16/s', binary: [Bin.U8] })
	equipBuildTool!: (action: Action) => void;
	/** Request a party change. The party service checks the current membership and permissions. */
	@Method({ rateLimit: '5/s', serverRateLimit: '8/s', binary: [Bin.Obj] })
	manageParty!: (request: PartyRequest) => void;
	/** Return up to 20 distinct account names matching a prefix for moderators. Other callers receive an empty list. */
	@Method({ promise: true, rateLimit: '5/s', serverRateLimit: '8/s', binary: [Bin.Str] })
	findTeleportTargets!: (prefix: string) => Promise<string[]>;
	/** Submit a command for the current instance and revision. Use the draft token after opening. Check the returned error before using the layout. */
	@Method({ promise: true, rateLimit: '6/s', serverRateLimit: '8/s', binary: [Bin.Obj] })
	mapEditor!: (request: EditorRequest) => Promise<EditorResult>;
	/** One-way, schema-checked mode command on this session. */
	@Method({ rateLimit: '8/s', serverRateLimit: '10/s', binary: [Bin.Str] })
	modeCommand!: (data: string) => void;
	/** A mode request uses Native correlation and a bounded result. */
	@Method({ promise: true, rateLimit: '8/s', serverRateLimit: '10/s', binary: [Bin.Str] })
	modeRequest!: (data: string) => Promise<ModeReply>;
}

/** Requests on the separate admin socket. The admin page uses its own session and access checks. */
@Socket({
	id: 'admin',
	path: '/ws-admin',
	connectionTokens: true,
	tokenLifetime: 12 * HOUR,
	perMessageDeflate: false,
})
export class AdminServer {
	@Method({ promise: true })
	getSignedAccount!: () => Promise<AccountData>;
	@Method({ promise: true })
	getCounts!: () => Promise<ItemCounts>;
	@Method({ promise: true })
	getOtherStats!: () => Promise<OtherStats>;

	// Subscriptions
	@Method()
	subscribe!: (model: ModelTypes, id: string) => void;
	@Method()
	unsubscribe!: (model: ModelTypes, id: string) => void;
	@Method({ promise: true })
	clearSessions!: (accountId: string) => Promise<void>;
	@Method({ promise: true })
	getState!: () => Promise<AdminState>;
	@Method({ promise: true })
	updateSettings!: (update: Partial<Settings>) => Promise<void>;
	@Method({ promise: true })
	updateGameServerSettings!: (serverId: string, update: Partial<GameServerSettings>) => Promise<void>;
	@Method({ promise: true })
	fetchServerStats!: (serverId: string) => Promise<ServerStats>;
	@Method({ promise: true })
	fetchServerStatsTable!: (serverId: string, stats: Stats) => Promise<StatsTable>;
	@Method({ promise: true })
	report!: (accountId: string) => Promise<void>;
	@Method({ promise: true })
	notifyUpdate!: (serverId: string) => Promise<void>;
	@Method({ promise: true })
	shutdownServers!: (serverId: string) => Promise<void>;
	@Method({ promise: true })
	resetUpdating!: (serverId: string) => Promise<void>;
	@Method({ promise: true })
	action!: (action: string, accountId: string) => Promise<void>;
	@Method({ promise: true })
	kick!: (accountId: string) => Promise<void>;
	@Method({ promise: true })
	kickAll!: (serverId: string) => Promise<void>;
	@Method({ promise: true })
	getChat!: (search: string, date: string, caseInsensitive: boolean) => Promise<string>;
	@Method({ promise: true })
	getChatForAccounts!: (accountIds: string[], date: string) => Promise<string>;
	@Method({ promise: true })
	getRequestStats!: () => Promise<LoginStats>;

	// Live collections
	@Method({ promise: true })
	get!: (endPoint: 'events', id: string) => Promise<any>;
	@Method({ promise: true })
	getAll!: (endPoint: 'events', timestamp?: string) => Promise<LiveResponse>;
	@Method({ promise: true })
	assignAccount!: (endPoint: 'events', id: string, account: string) => Promise<void>;
	@Method({ promise: true })
	removeItem!: (endPoint: 'events', id: string) => Promise<void>;
	@Method({ promise: true })
	removeEvent!: (id: string) => Promise<void>;

	// Origins
	@Method({ promise: true })
	updateOrigin!: (origin: UpdateOrigin) => Promise<void>;
	@Method({ promise: true })
	getOriginStats!: () => Promise<OriginStats>;
	@Method({ promise: true })
	clearOrigins!: (count: number, andHigher: boolean, options: ClearOrignsOptions) => Promise<void>;
	@Method({ promise: true })
	clearOriginsForAccounts!: (accounts: string[], options: ClearOrignsOptions) => Promise<void>;

	// Characters
	@Method({ promise: true })
	getPony!: (id: string) => Promise<Character | undefined>;
	@Method({ promise: true })
	getPonyInfo!: (id: string) => Promise<PonyObject | null>;
	@Method({ promise: true })
	getPoniesCreators!: (accountId: string) => Promise<PonyCreator[]>;
	@Method({ promise: true })
	getPoniesForAccount!: (accountId: string) => Promise<Character[]>;
	@Method({ promise: true })
	getDetailsForAccount!: (accountId: string) => Promise<AccountDetails>;
	@Method({ promise: true })
	findPonies!: (query: FindPonyQuery, page: number, skipTotalCount: boolean) => Promise<{ items: string[]; totalCount: number; }>;
	@Method({ promise: true })
	createPony!: (account: string, name: string, info: string) => Promise<void>;
	@Method({ promise: true })
	assignPony!: (ponyId: string, accountId: string) => Promise<void>;
	@Method({ promise: true })
	removePony!: (id: string) => Promise<void>;
	@Method({ promise: true })
	removePoniesAboveLimit!: (accountId: string) => Promise<void>;
	@Method({ promise: true })
	removeAllPonies!: (accountId: string) => Promise<void>;

	// Authentication
	@Method({ promise: true })
	getAuth!: (id: string) => Promise<Auth | undefined>;
	@Method({ promise: true })
	getAuthsForAccount!: (accountId: string) => Promise<Auth[]>;
	@Method({ promise: true })
	fetchAuthDetails!: (auths: string[]) => Promise<AuthDetails[]>;
	@Method({ promise: true })
	updateAuth!: (id: string, update: AuthUpdate) => Promise<void>;
	@Method({ promise: true })
	assignAuth!: (authId: string, accountId: string) => Promise<void>;
	@Method({ promise: true })
	removeAuth!: (id: string) => Promise<void>;

	// Accounts
	@Method({ promise: true })
	getAccount!: (id: string) => Promise<Account | undefined>;
	@Method({ promise: true })
	findAccounts!: (query: FindAccountQuery) => Promise<FindAccountResult>;
	@Method({ promise: true })
	createAccount!: (name: string) => Promise<string>;
	@Method({ promise: true })
	getAccountsByEmails!: (emails: string[]) => Promise<Dict<string[]>>;
	@Method({ promise: true })
	getAccountsByOrigin!: (ip: string) => Promise<string[]>;
	@Method({ promise: true })
	setName!: (accountId: string, name: string) => Promise<void>;
	@Method({ promise: true })
	setAge!: (accountId: string, age: number) => Promise<void>;
	@Method({ promise: true })
	setRole!: (accountId: string, role: string, set: boolean) => Promise<void>;
	@Method({ promise: true })
	updateAccount!: (accountId: string, update: AccountUpdate, message?: string) => Promise<void>;
	@Method({ promise: true })
	timeoutAccount!: (accountId: string, timeout: number) => Promise<void>;
	@Method({ promise: true })
	updateAccountCounter!: (accountId: string, name: keyof AccountCounters, value: number) => Promise<void>;
	@Method({ promise: true })
	mergeAccounts!: (accountId: string, withId: string) => Promise<void>;
	@Method({ promise: true })
	unmergeAccounts!: (
		accountId: string, mergeId: string | undefined, split: MergeAccountData, keep: MergeAccountData
	) => Promise<void>;
	@Method({ promise: true })
	getAccountStatus!: (accountId: string) => Promise<AccountStatus[]>;
	@Method({ promise: true })
	getAccountAround!: (accountId: string) => Promise<AroundEntry[]>;
	@Method({ promise: true })
	getAccountHidden!: (accountId: string) => Promise<HidingStats>;
	@Method({ promise: true })
	getAccountFriends!: (accountId: string) => Promise<string[]>;
	@Method({ promise: true })
	removeAccount!: (accountId: string) => Promise<void>;
	@Method({ promise: true })
	setAlert!: (accountId: string, message: string, expiresIn: number) => Promise<void>;
	@Method({ promise: true })
	removeAllOrigins!: (accountId: string) => Promise<void>;
	@Method({ promise: true })
	removeOriginsForAccount!: (accountId: string, ips: string[]) => Promise<void>;
	@Method({ promise: true })
	removeOriginsForAccounts!: (origins: AccountOrigins[]) => Promise<void>;
	@Method({ promise: true })
	addOriginToAccount!: (accountId: string, origin: OriginInfo) => Promise<void>;
	@Method({ promise: true })
	addEmail!: (accountId: string, email: string) => Promise<void>;
	@Method({ promise: true })
	removeEmail!: (accountId: string, email: string) => Promise<void>;
	@Method({ promise: true })
	removeIgnore!: (accountId: string, ignore: string) => Promise<void>;
	@Method({ promise: true })
	addIgnores!: (accountId: string, ignores: string[]) => Promise<void>;
	@Method({ promise: true })
	setAccountState!: (accountId: string, state: AccountState) => Promise<void>;
	@Method({ promise: true })
	getIgnoresAndIgnoredBy!: (accountId: string) => Promise<{ ignores: string[]; ignoredBy: string[]; }>;
	@Method({ promise: true })
	removeFriend!: (accountId: string, friendId: string) => Promise<void>;
	@Method({ promise: true })
	addFriend!: (accountId: string, friendId: string) => Promise<void>;

	// Duplicate records
	@Method({ promise: true })
	getAllDuplicatesQuickInfo!: (accountId: string) => Promise<DuplicatesInfo>;
	@Method({ promise: true })
	getAllDuplicates!: (accountId: string) => Promise<DuplicateResult[]>;
	@Method({ promise: true })
	getDuplicateEntries!: (force: boolean) => Promise<string[]>;

	// Diagnostics
	@Method({ promise: true })
	getTimings!: (serverId: string) => Promise<any[]>;
	@Method({ promise: true })
	setTimingEnabled!: (serverId: string, isEnabled: boolean) => Promise<void>;
	@Method({ promise: true })
	getWorldPerfStats!: (serverId: string) => Promise<any>;
	@Method({ promise: true })
	teleportTo!: (accountId: string) => Promise<void>;
}

if (DEVELOPMENT) {
	/* istanbul ignore next */
	getMethods(GameServer)
		.forEach(m => m.options.binary || console.error(`Missing binary encoding for GameServer.${m.name}()`));
}
