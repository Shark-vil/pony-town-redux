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
/**
 * Game requests from the browser. ServerActions resolves the sender from the connection and validates each action.
 * Use the server proxy supplied by the connected socket.
 * @hideconstructor
 */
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

/**
 * Requests on the separate admin socket. The admin page uses its own session and access checks.
 * Use the server proxy supplied by the connected socket.
 * @hideconstructor
 */
@Socket({
	id: 'admin',
	path: '/ws-admin',
	connectionTokens: true,
	tokenLifetime: 12 * HOUR,
	perMessageDeflate: false,
})
export class AdminServer {
	/** Return the account attached to this admin session. */
	@Method({ promise: true })
	getSignedAccount!: () => Promise<AccountData>;
	/** Read collection counts including the estimated number of characters. */
	@Method({ promise: true })
	getCounts!: () => Promise<ItemCounts>;
	/** Read the supplemental statistics collected by the admin service. */
	@Method({ promise: true })
	getOtherStats!: () => Promise<OtherStats>;

	// Subscriptions
	/** Start receiving updates for the specified model and ID on this connection. */
	@Method()
	subscribe!: (model: ModelTypes, id: string) => void;
	/** Stop updates for a previously subscribed model and ID. */
	@Method()
	unsubscribe!: (model: ModelTypes, id: string) => void;
	/** Invalidate stored sessions for the given account. */
	@Method({ promise: true })
	clearSessions!: (accountId: string) => Promise<void>;
	/** Read the current administration service state. */
	@Method({ promise: true })
	getState!: () => Promise<AdminState>;
	/** Apply a partial change to the shared server settings. */
	@Method({ promise: true })
	updateSettings!: (update: Partial<Settings>) => Promise<void>;
	/** Apply a partial change to one game server selected by ID. */
	@Method({ promise: true })
	updateGameServerSettings!: (serverId: string, update: Partial<GameServerSettings>) => Promise<void>;
	/** Request a statistics snapshot from one game server. */
	@Method({ promise: true })
	fetchServerStats!: (serverId: string) => Promise<ServerStats>;
	/** Request a country, support or map breakdown from one server. */
	@Method({ promise: true })
	fetchServerStatsTable!: (serverId: string, stats: Stats) => Promise<StatsTable>;
	/** Record a report for the target account attributed to the signed-in administrator. */
	@Method({ promise: true })
	report!: (accountId: string) => Promise<void>;
	/** Announce an impending update to players on the selected server. */
	@Method({ promise: true })
	notifyUpdate!: (serverId: string) => Promise<void>;
	/** Request shutdown of the selected servers for an update. */
	@Method({ promise: true })
	shutdownServers!: (serverId: string) => Promise<void>;
	/** Clear the update state on the selected servers. */
	@Method({ promise: true })
	resetUpdating!: (serverId: string) => Promise<void>;
	/** Forward a named account action to all game servers. */
	@Method({ promise: true })
	action!: (action: string, accountId: string) => Promise<void>;
	/** Disconnect the target account from all game servers. */
	@Method({ promise: true })
	kick!: (accountId: string) => Promise<void>;
	/** Disconnect all players from one game server. */
	@Method({ promise: true })
	kickAll!: (serverId: string) => Promise<void>;
	/** Search chat logs for the specified date with optional case folding. */
	@Method({ promise: true })
	getChat!: (search: string, date: string, caseInsensitive: boolean) => Promise<string>;
	/** Read chat entries for selected accounts on the given date. */
	@Method({ promise: true })
	getChatForAccounts!: (accountIds: string[], date: string) => Promise<string>;
	/** Ask the login process for request statistics. */
	@Method({ promise: true })
	getRequestStats!: () => Promise<LoginStats>;

	// Live collections
	/** Read one record from a named admin endpoint. */
	@Method({ promise: true })
	get!: (endPoint: 'events', id: string) => Promise<any>;
	/** Read a collection from the selected endpoint with an optional timestamp. */
	@Method({ promise: true })
	getAll!: (endPoint: 'events', timestamp?: string) => Promise<LiveResponse>;
	/** Associate a record at the selected endpoint with an account. */
	@Method({ promise: true })
	assignAccount!: (endPoint: 'events', id: string, account: string) => Promise<void>;
	/** Delete an item through the selected endpoint. */
	@Method({ promise: true })
	removeItem!: (endPoint: 'events', id: string) => Promise<void>;
	/** Remove an event and notify the events endpoint of the deletion. */
	@Method({ promise: true })
	removeEvent!: (id: string) => Promise<void>;

	// Origins
	/** Apply an administrative change to an origin record. */
	@Method({ promise: true })
	updateOrigin!: (origin: UpdateOrigin) => Promise<void>;
	/** Aggregate origin statistics across loaded accounts. */
	@Method({ promise: true })
	getOriginStats!: () => Promise<OriginStats>;
	/** Clear origins matching the count threshold and filter options. Requires the account cache to be loaded. */
	@Method({ promise: true })
	clearOrigins!: (count: number, andHigher: boolean, options: ClearOrignsOptions) => Promise<void>;
	/** Clear matching origins for the selected accounts after the cache loads. */
	@Method({ promise: true })
	clearOriginsForAccounts!: (accounts: string[], options: ClearOrignsOptions) => Promise<void>;

	// Characters
	/** Read a stored character by ID. Missing records return undefined. */
	@Method({ promise: true })
	getPony!: (id: string) => Promise<Character | undefined>;
	/** Convert a character to the admin pony representation. */
	@Method({ promise: true })
	getPonyInfo!: (id: string) => Promise<PonyObject | null>;
	/** List character IDs, names and creator labels for an account. */
	@Method({ promise: true })
	getPoniesCreators!: (accountId: string) => Promise<PonyCreator[]>;
	/** List the account's characters for the admin view. */
	@Method({ promise: true })
	getPoniesForAccount!: (accountId: string) => Promise<Character[]>;
	/** Fetch details for the selected account. */
	@Method({ promise: true })
	getDetailsForAccount!: (accountId: string) => Promise<AccountDetails>;
	/** Search characters by query and page. The current handler ignores the skip-count argument. */
	@Method({ promise: true })
	findPonies!: (query: FindPonyQuery, page: number, skipTotalCount: boolean) => Promise<{ items: string[]; totalCount: number; }>;
	/** Create a character from a name and encoded appearance under the specified account. */
	@Method({ promise: true })
	createPony!: (account: string, name: string, info: string) => Promise<void>;
	/** Transfer a character to another account. */
	@Method({ promise: true })
	assignPony!: (ponyId: string, accountId: string) => Promise<void>;
	/** Remove one character by ID. */
	@Method({ promise: true })
	removePony!: (id: string) => Promise<void>;
	/** Remove characters exceeding the account's allowed count. */
	@Method({ promise: true })
	removePoniesAboveLimit!: (accountId: string) => Promise<void>;
	/** Remove every character belonging to the account. */
	@Method({ promise: true })
	removeAllPonies!: (accountId: string) => Promise<void>;

	// Authentication
	/** Look up a single linked authentication record. */
	@Method({ promise: true })
	getAuth!: (id: string) => Promise<Auth | undefined>;
	/** List authentication records linked to an account. */
	@Method({ promise: true })
	getAuthsForAccount!: (accountId: string) => Promise<Auth[]>;
	/** Fetch last-use information for selected authentication records. */
	@Method({ promise: true })
	fetchAuthDetails!: (auths: string[]) => Promise<AuthDetails[]>;
	/** Edit an authentication record after checking the linked account's admin status. */
	@Method({ promise: true })
	updateAuth!: (id: string, update: AuthUpdate) => Promise<void>;
	/** Move an authentication record to another account. */
	@Method({ promise: true })
	assignAuth!: (authId: string, accountId: string) => Promise<void>;
	/** Remove the specified sign-in link. */
	@Method({ promise: true })
	removeAuth!: (id: string) => Promise<void>;

	// Accounts
	/** Look up an account by ID. */
	@Method({ promise: true })
	getAccount!: (id: string) => Promise<Account | undefined>;
	/** Search accounts using the current connection's query cache. */
	@Method({ promise: true })
	findAccounts!: (query: FindAccountQuery) => Promise<FindAccountResult>;
	/** Create a named account and return its ID. */
	@Method({ promise: true })
	createAccount!: (name: string) => Promise<string>;
	/** Find accounts matching any supplied email address. */
	@Method({ promise: true })
	getAccountsByEmails!: (emails: string[]) => Promise<Dict<string[]>>;
	/** Look up accounts associated with an IP address. */
	@Method({ promise: true })
	getAccountsByOrigin!: (ip: string) => Promise<string[]>;
	/** Set the account display name and record the change. */
	@Method({ promise: true })
	setName!: (accountId: string, name: string) => Promise<void>;
	/** Update the stored birth year from the age. Pass -1 to clear it. */
	@Method({ promise: true })
	setAge!: (accountId: string, age: number) => Promise<void>;
	/** Grant or revoke a role. The server checks whether the acting account is an owner. */
	@Method({ promise: true })
	setRole!: (accountId: string, role: string, set: boolean) => Promise<void>;
	/** Apply an account patch with an optional log message. */
	@Method({ promise: true })
	updateAccount!: (accountId: string, update: AccountUpdate, message?: string) => Promise<void>;
	/** Set a timed mute in milliseconds. Zero removes the mute. */
	@Method({ promise: true })
	timeoutAccount!: (accountId: string, timeout: number) => Promise<void>;
	/** Change a named account counter. */
	@Method({ promise: true })
	updateAccountCounter!: (accountId: string, name: keyof AccountCounters, value: number) => Promise<void>;
	/** Ask the login process to merge two accounts under the current administrator's authority. */
	@Method({ promise: true })
	mergeAccounts!: (accountId: string, withId: string) => Promise<void>;
	/** Split a merged account using explicit sets of data to move and retain. */
	@Method({ promise: true })
	unmergeAccounts!: (
		accountId: string, mergeId: string | undefined, split: MergeAccountData, keep: MergeAccountData
	) => Promise<void>;
	/** Query the target account's current server status. */
	@Method({ promise: true })
	getAccountStatus!: (accountId: string) => Promise<AccountStatus[]>;
	/** Find players near the target account. */
	@Method({ promise: true })
	getAccountAround!: (accountId: string) => Promise<AroundEntry[]>;
	/** Query hide information for the target account. */
	@Method({ promise: true })
	getAccountHidden!: (accountId: string) => Promise<HidingStats>;
	/** List friend account IDs for the selected account. */
	@Method({ promise: true })
	getAccountFriends!: (accountId: string) => Promise<string[]>;
	/** Delete the selected account through the admin service. */
	@Method({ promise: true })
	removeAccount!: (accountId: string) => Promise<void>;
	/** Set an account alert for a duration in milliseconds. Zero clears it. */
	@Method({ promise: true })
	setAlert!: (accountId: string, message: string, expiresIn: number) => Promise<void>;
	/** Remove the account's complete origin history. */
	@Method({ promise: true })
	removeAllOrigins!: (accountId: string) => Promise<void>;
	/** Remove selected IP addresses from one account's origins. */
	@Method({ promise: true })
	removeOriginsForAccount!: (accountId: string, ips: string[]) => Promise<void>;
	/** Remove selected origins in one batch across accounts. */
	@Method({ promise: true })
	removeOriginsForAccounts!: (origins: AccountOrigins[]) => Promise<void>;
	/** Attach an origin record to the account. */
	@Method({ promise: true })
	addOriginToAccount!: (accountId: string, origin: OriginInfo) => Promise<void>;
	/** Associate an additional email address with an account. */
	@Method({ promise: true })
	addEmail!: (accountId: string, email: string) => Promise<void>;
	/** Remove an email address from the account. */
	@Method({ promise: true })
	removeEmail!: (accountId: string, email: string) => Promise<void>;
	/** Remove one account from the target's ignore list. */
	@Method({ promise: true })
	removeIgnore!: (accountId: string, ignore: string) => Promise<void>;
	/** Add multiple account IDs to the target's ignore list. */
	@Method({ promise: true })
	addIgnores!: (accountId: string, ignores: string[]) => Promise<void>;
	/** Write the supplied account state. */
	@Method({ promise: true })
	setAccountState!: (accountId: string, state: AccountState) => Promise<void>;
	/** Return both outgoing and incoming ignore relationships. */
	@Method({ promise: true })
	getIgnoresAndIgnoredBy!: (accountId: string) => Promise<{ ignores: string[]; ignoredBy: string[]; }>;
	/** Remove a friendship between two accounts. */
	@Method({ promise: true })
	removeFriend!: (accountId: string, friendId: string) => Promise<void>;
	/** Create a friendship between two accounts. */
	@Method({ promise: true })
	addFriend!: (accountId: string, friendId: string) => Promise<void>;

	// Duplicate records
	/** Read a summary of potential duplicate accounts. */
	@Method({ promise: true })
	getAllDuplicatesQuickInfo!: (accountId: string) => Promise<DuplicatesInfo>;
	/** Load potential duplicate accounts with supporting details. */
	@Method({ promise: true })
	getAllDuplicates!: (accountId: string) => Promise<DuplicateResult[]>;
	/** Return duplicate entries with an optional forced refresh. */
	@Method({ promise: true })
	getDuplicateEntries!: (force: boolean) => Promise<string[]>;

	// Diagnostics
	/** Fetch collected timing samples from the specified server. */
	@Method({ promise: true })
	getTimings!: (serverId: string) => Promise<any[]>;
	/** Start or stop timing collection on the specified server. */
	@Method({ promise: true })
	setTimingEnabled!: (serverId: string, isEnabled: boolean) => Promise<void>;
	/** Read the current world's performance counters from a game server. */
	@Method({ promise: true })
	getWorldPerfStats!: (serverId: string) => Promise<any>;
	/** Ask game servers to move the signed-in administrator to the target account. */
	@Method({ promise: true })
	teleportTo!: (accountId: string) => Promise<void>;
}

if (DEVELOPMENT) {
	/* istanbul ignore next */
	getMethods(GameServer)
		.forEach(m => m.options.binary || console.error(`Missing binary encoding for GameServer.${m.name}()`));
}
