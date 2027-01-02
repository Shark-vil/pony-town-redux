import { ClientExtensions, BinaryWriter } from 'ag-sockets';
import { GameClient } from '../common/clientContracts';
import type { CropInfo, DockInfo, EditorGrant, EditorLayout, SignInfo } from '../common/mapEditor';
import {
	Entity, AccountSettings, NotificationFlags, Expression, Camera, SayData, Region, TileUpdate,
	Point, Rect, IMap, MapType, TileType, MapState, UpdateFlags, Action, EntityOrPonyOptions, EntityPlayerState, MapFlags, Season
} from '../common/interfaces';
import { IAccount, ICharacter, UpdateAccount } from './db';
import { AccountUpdate, CharacterState, GameServerSettings } from '../common/adminInterfaces';
import { Suspicious } from './security';

export interface EntityUpdate {
	entity: ServerEntity;
	flags: UpdateFlags;

	// NOTE: need to use different position than current entity.x/y
	//       otherwise we get jump at the start of movement due to
	//       updated position after the frame
	x: number;
	y: number;
	vx: number;
	vy: number;

	action: Action;
	playerState: EntityPlayerState;
	options: EntityOrPonyOptions | undefined;
}

export type EntityUpdateBase = Partial<EntityUpdate> & { entity: ServerEntity; flags: UpdateFlags; };

/** Record events associated with a connected player. */
export interface Reporter {
	/** Report an informational event with optional detail. */
	info(message: string, desc?: string): void;
	/** Report a warning associated with this session. */
	warn(message: string, desc?: string): void;
	/** Write a warning to the log. */
	warnLog(message: string): void;
	/** Flag a high-severity event for review. */
	danger(message: string, desc?: string): void;
	/** Record an exception with optional context. */
	error(error: Error, desc?: string): void;
	/** Record a system message with optional event logging. */
	system(message: string, desc?: string, logEvent?: boolean): void;
	/** Write a system message to the log. */
	systemLog(message: string): void;
	/** Associate subsequent reports with this pony. */
	setPony(pony: any): void;
}

/** Server-side notification with optional response handlers. */
export interface ServerNotification {
	targetAccountId?: string;
	id: number;
	name: string;
	message: string;
	note?: string;
	flags?: NotificationFlags;
	entityId?: number;
	/** Handle a positive response to this notification. */
	accept?(): void;
	/** Handle a refusal or cancellation. */
	reject?(): void;
	sender?: IClient;
}

export interface ServerParty {
	/** Changes when an accepted member joins, leaves or replaces a session. */
	rosterRevision?: number;
	editorLayouts?: Map<string, string>;
	name?: string;
	invite?: { code: string; expires: number };
	lastNotification?: number;
	id: string;
	leader: IClient;
	leaderTimeout?: any;
	clients: IClient[];
	pending: { client: IClient; notificationId: number; sender?: string; }[];
	cleanup?: number;
}

export interface TokenData {
	accountId: string;
	account: IAccount;
	character: ICharacter;
}

/** Issue game connection tokens and invalidate pending tokens. */
export interface TokenService {
	/** Invalidate outstanding tokens for one account. */
	clearTokensForAccount(accountId: string): void;
	/** Invalidate outstanding tokens across accounts. */
	clearTokensAll(): void;
	/** Issue a token bound to the supplied connection data. */
	createToken(token: TokenData): string;
}

export interface LastSay {
	message: string;
	count: number;
	age: number;
}

export interface QueuedSay {
	id: number;
	type: number;
	message: string;
}

/** Region with connected subscribers and pending entity and terrain changes. */
export interface ServerRegion extends Region {
	tiles: Uint8Array;
	entities: ServerEntity[];
	movables: ServerEntity[];
	colliders: ServerEntity[];
	// entityAdds: any[];
	reusedUpdates: number;
	entityUpdates: EntityUpdate[];
	entityRemoves: number[];
	tileUpdates: TileUpdate[];
	clients: IClient[]; // subscribed clients
	bounds: Readonly<Rect>;
	boundsWithBorder: Readonly<Rect>;
	subscribeBounds: Readonly<Rect>; // screen space
	unsubscribeBounds: Readonly<Rect>; // screen space
	tilesSnapshot: Uint8Array | undefined;
	tilesTimeouts: Uint8Array | undefined;
	encodedTiles: Uint8Array | undefined;
}

/** Distinguish public maps from party or account instances. */
export const enum MapUsage {
	Public,
	Party,
}

export interface PlacementState {
	source: string;
	value?: object;
	returns: (number | undefined)[];
}

export type PlacementBinding = (entity: ServerEntity, state: PlacementState, range: number) => Controller;

export interface ServerDock extends DockInfo {
	/** Template cells where a fixed obstruction would intrude into a walking row. */
	bridgeObstacles?: ReadonlySet<number>;
	area: Rect;
	decks: Rect[];
	tiles: EditorLayout['tiles'];
	/** An empty key denotes the primary spawn. */
	arrival?: { key: string; area: Rect };
}

/** Live terrain, occupants and controllers for one server map instance. */
export interface ServerMap extends IMap<ServerRegion> {
	id: string;
	usage: MapUsage;
	flags: MapFlags;
	readonly type: MapType;
	readonly width: number;
	readonly height: number;
	readonly regionsX: number;
	readonly regionsY: number;
	instance: string | undefined;
	/** A temporary instance with a fixed admission policy. Never editable or retained while empty. */
	admit?: (client: IClient) => boolean;
	editor?: {
		revision: number;
		layout: EditorLayout;
		previous?: EditorLayout;
		baseWidth: number;
		baseHeight: number;
		baseTiles: Uint8Array;
		paint: Set<number>;
		dockTiles?: Map<number, TileType>;
		decks?: Rect[];
		/** Copy ID to the operation that committed the claim. */
		claimed: Map<string, string>;
		exchanges: Map<string, number>;
	};
	editorIssue?: string;
	// Invalid files leave the base scene usable. A partially activated layout cannot safely serve new interactions.
	editorInterrupted?: boolean;
	editorStamp?: string;
	partyLayouts?: Map<string, string>;
	editorGrants?: EditorGrant[];
	/** Template cells used by default furnishings or seasonal objects and their locks. */
	templateGround?: Set<number>;
	/** Original templates. The first member anchors all attachments. */
	docks?: Map<string, ServerDock>;
	/** Fixed shore and water before island owners load or paint their floors. */
	dockGround?: Uint8Array;
	editorSigns?: Map<string, SignInfo>;
	editorScenery?: Map<string, {
		parts: ServerEntity[];
		dormant: ServerEntity[];
		bindings?: PlacementBinding[];
		holly?: { active: boolean; parts: ServerEntity[] };
		crop?: CropInfo;
	}>;
	/** Session state of registered native sites, including a removed copy still eligible for rollback. */
	placementStates?: Map<string, PlacementState>;
	/** What the mode places before loading the editor record. Only projected coordinates change on resize. */
	logicTemplate?: {
		placements: { id: string; key?: string; body: ServerEntity; use: boolean }[];
		owners: Map<string, string>;
	};
	/** Dormant code placements without a visible entity to reserve their return spot. */
	logicReturns?: Set<ServerEntity>;
	editorGrantRevision?: number;
	defaultTile: TileType;
	state: MapState;
	regions: ServerRegion[];
	spawnArea: Rect;
	spawns: Map<string, Rect>;
	lockedTiles: Set<number>;
	/** Wooden platforms in base-map tile coordinates, independent of water and ice depth. */
	woodenDecks?: Rect[];
	lastUsed: number;
	controllers: Controller[];
	dontUpdateTilesAndColliders: boolean;
	tilesLocked: boolean;
	editableEntityLimit: number;
	editableArea?: Rect;
	editingLocked: boolean;
	islandScenery?: {
		groups: Map<string, { entities: ServerEntity[]; season?: Season; }>;
		removed: Set<string>;
	};
	buildHistory?: { owner: string; edits: ((forward: boolean) => void)[]; cursor: number; };
}

/** Authenticated connection state and callbacks for one player on the server. */
export interface IClient extends GameClient, ClientExtensions {
	editorDraft?: {
		map: ServerMap;
		token: string;
		cursor: number;
		initial: EditorLayout;
		history: EditorLayout[];
		grantRevision?: number;
		preview?: { edge: string; regions: number };
	};
	editorPending?: boolean;
	interactionRevision?: number;
	nextMapAction?: number;
	pendingMapAction?: { due: number; run(): void };
	// origin info
	ip: string;
	country: string;
	userAgent?: string;

	// browser info
	incognito?: boolean;
	supportsWasm?: boolean;
	supportsLetAndConst?: boolean;

	// quick access account fields
	accountId: string;
	accountName: string;
	accountSettings: AccountSettings;
	account: IAccount;
	friends: Set<string>;
	friendsCRC: number | undefined;

	// quick access character fields
	characterId: string;
	characterName: string;
	character: ICharacter;

	isMobile: boolean;
	isMod: boolean;
	playerView?: boolean;
	shadowed: boolean;
	supporterLevel: number;
	pony: ServerEntity;
	regions: ServerRegion[];
	map: ServerMap;
	isSwitchingMap: boolean;
	camera: Camera;
	characterState: CharacterState;
	offline?: boolean;
	offlineAt?: Date;
	selected?: ServerEntity;
	reporter: Reporter;
	notifications: ServerNotification[];
	lastNotificationId?: number;
	party?: ServerParty;
	partyPermissions?: number;
	useOwnMap?: boolean;
	ignores: Set<string>;
	hides: Set<string>;
	permaHides: Set<string>;
	lastSwap: number;
	lastMapLoadOrSave: number;

	// last state
	safeX: number;
	safeY: number;
	lastPacket: number;
	afk?: boolean;
	autoAfkSleeping?: boolean;
	lastBoopOrKissAction: number;
	lastExpressionAction: number;
	lastSays: LastSay[];
	lastX: number;
	lastY: number;
	lastTime: number;
	lastVX: number;
	lastVY: number;
	speedMultiplier?: number;

	// sitting reporting
	lastSitX: number;
	lastSitY: number;
	lastSitTime: number;
	sitCount: number;

	// subscription checking
	lastCameraX: number;
	lastCameraY: number;
	lastCameraW: number;
	lastCameraH: number;

	// flags
	lastMapSwitch: number;
	// queuedMapSwitch?: { map: ServerMap; x: number; y: number; };
	logDisconnect?: boolean;
	loading?: boolean;
	fixingPosition?: boolean;
	connectedTime: number;
	leaveReason?: string;

	// toys command tracking
	lastToysCommandTime?: number;
	// toy notification tracking (timestamp of last long notification shown to avoid repeating long messages)
	lastToyLongShownTime?: number;

	// pending data
	updateQueue: BinaryWriter;
	regionUpdates: Uint8Array[];
	saysQueue: SayData[];
	houseLoadWarning?: string;
	unsubscribes: number[];
	subscribes: Uint8Array[];

	// error reporting
	rateLimitMessage?: string;
	rateLimitCount?: number;

	// debug
	positions: { frame: number; x: number; y: number; moved: boolean; }[];
}

export type Interact = (target: ServerEntity, client: IClient) => void;

/** Live object with server-side interaction hooks and region membership. */
export interface ServerEntity extends Entity {
	editorId?: string;
	editorSceneryId?: string;
	/** A live crop's offset from its own plot. A duplicate starts empty. */
	plant?: Point & { id: string };
	onCrop?: () => void;
	waypoints?: Point[];
	/** Server-controlled motion with a specific stopping point. Velocity still drives client prediction. */
	advance?: (seconds: number) => void;
	islandSceneryKey?: string;
	// flags
	canFly?: boolean;
	canMagic?: boolean;

	// state
	region?: ServerRegion;
	client?: IClient;
	extraOptions?: Record<string, unknown>;

	// interaction
	interact?: Interact;

	// trigger
	trigger?: Interact;

	// boop
	/** Run the object's response to a nearby boop. */
	boop?(client: IClient): void;
	boopX?: number;
	boopY?: number;

	// expression
	exprTimeout?: number;
	exprCancellable?: boolean;
	exprPermanent?: Expression;

	// speed control
	speedMultiplier?: number; // multiplier for movement speed (1.0 = normal, 0-4)

	// other
	lightDelay?: number;

	// cached info & name
	nameBad?: boolean;
	encodedName?: Uint8Array;
	info?: string;
	infoSafe?: string;
	encryptedInfoSafe?: Uint8Array;

	// update
	serverUpdate?: (delte: number, now: number) => void;
}

export interface ServerEntityWithClient extends ServerEntity {
	client: IClient;
}

/** Server lifecycle hooks for world or map simulation. */
export interface Controller {
	placement?: Point & { footprint: Rect; site?: string; readonly pending?: ServerEntity };
	/** Initialize the controller with current time in seconds. */
	initialize(now: number): void;
	/** Run one server step. Both delta and current time are in seconds. */
	update(delta: number, now: number): void;
	/** Release controller resources when the owner is removed. */
	dispose?(): void;
	/** Perform work scheduled less frequently than the main simulation. */
	sparseUpdate?(): void;
	/** Apply a wall change at tile coordinates. */
	toggleWall?(x: number, y: number, type: TileType): void;
	/** Clear walls owned by this controller. */
	removeWalls?(): void;
}

export interface AccountService {
	/** Apply account changes to the record identified by ID. */
	update(accountId: string, update: AccountUpdate): Promise<void>;
	/** Save revised settings for the account. */
	updateSettings(account: IAccount, settings: AccountSettings): Promise<void>;
	/** Refresh settings for the selected account. */
	refreshSettings(account: IAccount): Promise<void>;
	updateAccount: UpdateAccount;
	/** Store a character's position and pose. */
	updateCharacterState(characterId: string, state: CharacterState): Promise<void>;
}

export interface SocketStats {
	/** Return sent and received byte and packet counters. */
	stats(): { sent: number; sentPackets: number; received: number; receivedPackets: number; };
}

export type OnMessage = (client: IClient, message: string) => void;
export type OnMessageSettings = (client: IClient, message: string, settings: GameServerSettings) => void;
export type OnSuspiciousMessage = (client: IClient, message: string, suspicious: Suspicious) => void;
export type IgnorePlayer = (client: IClient, target: IClient, ignored: boolean) => void;
export type FindClientByEntityId = (client: IClient, entityId: number) => IClient | undefined;
export type ReportAccount = (accountId: string) => Promise<void>;
export type TimeoutAccount = (accountId: string, timeout: Date, message?: string) => Promise<void>;
export type ReportInviteLimit = (client: IClient) => void;
export type ReportError = (message: string, data: any) => void;

export type LogAccountMessage = (accountId: string, message: string) => void;
export type LogMessage = (message: string) => void;

export type GetSettings = () => GameServerSettings;
