export interface Dict<T> {
	[key: string]: T;
}

/** Seasonal artwork selection for the world and map overrides. */
export const enum Season {
	Summer = 1,
	Autumn = 2,
	Winter = 4,
	Spring = 8,
}

/** Special event theme applied alongside the current season. */
export const enum Holiday {
	None,
	Christmas,
	Halloween,
	StPatricks,
	Easter,
}

/** Weather choices used by the shared world model. */
export const enum Weather {
	None,
	Rain,
}

/** Map category used by terrain and map-specific rules. */
export const enum MapType {
	None,
	Island,
	House,
	Cave,
}

/** Map capabilities such as tile and object editing. The server checks access separately. */
export const enum MapFlags {
	None = 0,
	EditableWalls = 1,
	EditableEntities = 2,
	EditableTiles = 4,
	EdibleGrass = 8,
}

/** Bit flags that control notification appearance and available responses. */
export const enum NotificationFlags {
	None = 0,
	Ok = 1,
	Yes = 2,
	No = 4,
	Accept = 8,
	Reject = 16,
	Supporter = 32,
	Ignore = 64,
	NameBad = 128,
}

export interface JoinTarget {
	serverId: string;
	version: string;
	stamp: number;
}

export interface JoinRequest extends JoinTarget {
	ponyId: string;
	url: string;
	alert?: string;
}

export interface JoinResponse {
	token?: string;
	alert?: string;
}

export interface ChangelogRawEntry {
	version: string;
	changes: string[];
}

export interface ChangelogResponse {
	public: ChangelogRawEntry[];
	dev: ChangelogRawEntry[];
}

export interface ServerFeatureFlags {
	namedInteractions?: boolean;
	localDebug?: boolean;
	test?: boolean; // test server
	editor?: boolean; // legacy rendering preview
	// more flags here ...
}

/** Server-side entity flags for tree crowns, save exclusion and seasonal objects. */
export const enum ServerFlags {
	None = 0,
	TreeCrown = 1,
	DoNotSave = 2,
	Seasonal = 4,
}

/** Bit mask of entity capabilities and rendering properties. */
export const enum EntityFlags {
	None = 0,
	Movable = 1,
	Decal = 2,
	Critter = 4,
	Usable = 8,
	Debug = 16,
	StaticY = 32, // ignore ground Y
	CanCollide = 64, // can this object collide with other objects
	CanCollideWith = 128, // can other objects collide with this one
	Interactive = 256,
	Light = 512,
	OnOff = 1024,
	Bobbing = 2048,
	IgnoreTool = 4096,
}

/** Packed pose, movement, animation and facing bits for an entity. */
export const enum EntityState {
	None = 0,

	// general
	Flying = 1,
	FacingRight = 2,

	// lights
	On = 4,

	// other
	Editable = 8,

	// pony
	HeadTurned = 4,
	Magic = 8,
	// CanFly ?, // Or in flags ?

	// pony state
	PonyStanding = 0 << 4,
	PonyWalking = 1 << 4,
	PonyTrotting = 2 << 4,
	PonySitting = 3 << 4,
	PonyLying = 4 << 4,
	PonyFlying = 5 << 4,
	PonyFallen = 6 << 4,
	PonyStateMask = 0xf << 4,

	// animated entities
	AnimationMask = 0xf << 4,

	// max 0xff
}

/** Presence choices displayed to other players. */
export const enum PlayerStatus {
	Online,
	Chat,
	Roleplay,
	Away,
	Busy,
}

/** Narrow an unknown value to a supported integer presence code. */
export function isPlayerStatus(status: unknown): status is PlayerStatus {
	return typeof status === 'number' && Number.isInteger(status) && status >= PlayerStatus.Online && status <= PlayerStatus.Busy;
}

/** Decode visible presence. Missing or hidden state yields Online and the AFK bit overrides the selected status. */
export function playerStatus(state: EntityPlayerState | undefined) {
	if (!state || (state & EntityPlayerState.Hidden)) return PlayerStatus.Online;
	return state & EntityPlayerState.Afk ? PlayerStatus.Away : (state >> 4) & 7;
}

/** Viewer-specific relationship and presence bits. */
export const enum EntityPlayerState {
	None = 0,
	Ignored = 1,
	Hidden = 2,
	Friend = 4,
	Afk = 8,
	PrivateStatus = 128,

	// max 0xff
}

/** Extract the animation index from the packed state. */
export function getAnimationFromEntityState(state: EntityState) {
	return (state & EntityState.AnimationMask) >> 4;
}

/** Return a new state with the supplied animation index. Pass an index that fits the mask. */
export function setAnimationToEntityState(state: EntityState, animation: number) {
	return (state & ~EntityState.AnimationMask) | (animation << 4);
}

/** Delivered chat category. Dismiss shares the Whisper code and uses a dot payload. */
export const enum MessageType {
	Chat = 0,
	System = 1,
	Admin = 2,
	Mod = 3,
	Party = 4,
	Thinking = 5,
	PartyThinking = 6,
	Announcement = 7,
	PartyAnnouncement = 8,
	Supporter1 = 9,
	Supporter2 = 10,
	Supporter3 = 11,
	Supporter4 = 12,
	Dismiss = 13, // Dismiss uses the "." payload on the same wire value as Whisper.
	Whisper = 13,
	WhisperTo = 14,
	WhisperAnnouncement = 15,
	WhisperToAnnouncement = 16,
}

/** Choose the sender's copy of a whisper or whisper announcement. */
export function toMessageType(type: MessageType) {
	if (type === MessageType.WhisperAnnouncement) {
		return MessageType.WhisperToAnnouncement;
	} else {
		return MessageType.WhisperTo;
	}
}

/** Select the announcement category for a chat channel. */
export function toAnnouncementMessageType(type: ChatType) {
	switch (type) {
		case ChatType.Party: return MessageType.PartyAnnouncement;
		case ChatType.Whisper: return MessageType.WhisperAnnouncement;
		default: return MessageType.Announcement;
	}
}

/** Match incoming whispers including announcements. */
export function isWhisper(type: MessageType) {
	return type === MessageType.Whisper ||
		type === MessageType.WhisperAnnouncement;
}

/** Match the sender's copy of a whisper including announcements. */
export function isWhisperTo(type: MessageType) {
	return type === MessageType.WhisperTo ||
		type === MessageType.WhisperToAnnouncement;
}

/** Match a public or party thought. */
export function isThinking(type: MessageType) {
	return type === MessageType.Thinking ||
		type === MessageType.PartyThinking;
}

/** Match moderator and administrator chat. */
export function isModOrAdminMessage(type: MessageType) {
	return type === MessageType.Mod ||
		type === MessageType.Admin;
}

/** Include ordinary party messages, thoughts and announcements. */
export function isPartyMessage(type: MessageType) {
	return type === MessageType.Party ||
		type === MessageType.PartyThinking ||
		type === MessageType.PartyAnnouncement;
}

/** Match public chat, thoughts, staff messages, supporter messages and public announcements. */
export function isPublicMessage(type: MessageType) {
	return type === MessageType.Chat ||
		type === MessageType.Thinking ||
		type === MessageType.Announcement ||
		type === MessageType.Admin ||
		type === MessageType.Mod ||
		type === MessageType.Supporter1 ||
		type === MessageType.Supporter2 ||
		type === MessageType.Supporter3 ||
		type === MessageType.Supporter4;
}

/** Identify staff, party, system and announcement messages that bypass ordinary ignore filtering. */
export function isNonIgnorableMessage(type: MessageType) {
	return isModOrAdminMessage(type) ||
		isPartyMessage(type) ||
		type === MessageType.System ||
		type === MessageType.Announcement;
}

/** Outgoing chat choice. Received messages use MessageType. */
export const enum ChatType {
	Say = 0,
	Party = 1,
	Think = 2,
	PartyThink = 3,
	Supporter = 4,
	Supporter1 = 5,
	Supporter2 = 6,
	Supporter3 = 7,
	Supporter4 = 8,
	Dismiss = 9,
	Whisper = 10,
}

/** Match either party input channel. */
export function isPartyChat(type: ChatType | undefined) {
	return type === ChatType.Party || type === ChatType.PartyThink;
}

/** Exclude party chat, dismissals and whispers. */
export function isPublicChat(type: ChatType) {
	return type !== ChatType.Party &&
		type !== ChatType.PartyThink &&
		type !== ChatType.Dismiss &&
		type !== ChatType.Whisper;
}

/** Two coordinates. Check the caller for tile or pixel units. */
export interface Point {
	x: number;
	y: number;
}

export interface Size {
	width: number;
	height: number;
}

/** Top-left origin and dimensions in a single coordinate space. */
export interface Rect {
	x: number;
	y: number;
	w: number;
	h: number;
}

/** Pixel viewport with vertical shift for the visible play area. */
export interface Camera extends Rect {
	offset: number;
	shift: number;
	shiftTarget: number;
	shiftRatio: number;
	actualY: number;
}

export const typingIndicatorMessage = '...';

/** Recognize the reserved typing marker before displaying chat. */
export function isTypingIndicatorMessage(message: string) {
	return message === typingIndicatorMessage;
}

/** Local collision geometry attached to an entity. */
export interface Collider {
	x: number;
	y: number;
	w: number;
	h: number;
	tall: boolean;
	exact: boolean;
	/** Blocks ground and air movement by players, but lets scripted NPCs and traces through. */
	playersOnly?: boolean;
	/** The solid foreground also hides the actors below it from picking and name display. */
	conceals?: boolean;
}

/** Built-in interaction codes for the toolbox and item dispensers. */
export const enum InteractAction {
	None,
	Toolbox,
	GiveLantern,
	GiveFruits,
	GiveCookie1,
	GiveCookie2,
}

/** Shared state for one object in a map region. Client and server extend this shape separately. */
export interface Entity {
	id: number;
	type: number;
	flags: EntityFlags;
	state: EntityState;
	playerState: EntityPlayerState;
	order: number;
	sortOffsetY?: number;
	placementBounds?: Rect;
	x: number;
	y: number;
	z: number;
	vx: number;
	vy: number;
	timestamp: number;
	name?: string;
	crc?: number;
	bounds?: Rect;
	serverFlags?: ServerFlags;
	inTheAirDelay?: number;
	options?: EntityOrPonyOptions;
	/** Optional entity simulation callback receiving the step and current game time. */
	update?(delta: number, gameTime: number): void | boolean;

	// interaction
	interactBounds?: Rect;
	interactRange?: number;

	// collisions
	colliders?: Collider[];
	collidersBounds?: Rect;

	// trigger
	triggerBounds?: Rect;
	triggerTall?: boolean;

	// minimap
	minimap?: { color: number; rect: Rect; order: number; };

	// interact
	interactAction?: InteractAction;
}

/** One chunk of terrain, entity membership and cached collisions. */
export interface Region {
	x: number; // region number in X axis
	y: number; // region number in Y axis
	tiles: Uint8Array;
	tileIndices: Int16Array;
	tilesDirty: boolean;
	randoms: Uint8Array;
	entities: Entity[];
	colliders: Entity[];
	collider: Uint8Array;
	colliderDirty: boolean;
	// elevation: Uint8Array;
}

export interface SocialSite {
	id: string;
	name: string;
	provider: string;
	url: string;
}

// NOTE: also modify fixAccountSettings
export interface AccountSettings {
	defaultServer?: string;
	filterSwearWords?: boolean;
	filterCyrillic?: boolean;
	filterWords?: string;
	status?: PlayerStatus;
	highlightChat?: boolean;
	highlightRoleplay?: boolean;
	ignorePartyInvites?: boolean;
	ignoreFriendInvites?: boolean;
	ignorePublicChat?: boolean;
	ignoreNonFriendWhispers?: boolean;
	chatlogOpacity?: number;
	seeThroughObjects?: boolean;
	disableUI?: boolean;
	chatlogRange?: number;
	actions?: string;
	hidden?: boolean;
	showTypingIndicator?: boolean;
	visibleTestingMessages?: boolean;
	powerSaveModeInBackground?: boolean;
	afkStatusMinutes?: number;
	afkSleepMinutes?: number;
	afkKickMinutes?: number; // 0 = unlimited
}

export interface EntityTypeName {
	type: number;
	name: string;
}

export interface EntityNameTypes {
	name: string;
	types: number[];
}

export interface EntitiesEditorInfo {
	names: string[];
	typeToName: EntityTypeName[];
	nameToTypes: EntityNameTypes[];
}

export interface HiddenPlayer {
	id: string;
	name: string;
	date: string;
}

export interface AccountDataExtra {
	sites?: SocialSite[];
	ponies?: PonyObject[];
	supporterInvited?: boolean;
	editor?: EntitiesEditorInfo;
	alert?: string;
}

/** Account metadata for duplicates and past supporter status. */
export const enum AccountDataFlags {
	None = 0,
	Duplicates = 1,
	PastSupporter = 4,
}

export interface FriendData {
	lastSeenAt?: number;
	lastServer?: string;
	accountId: string;
	accountName: string;
	name: string | undefined;
	pony: string | undefined;
	nameBad: boolean;
}

/** Relationship and presence bits for a friend entry. */
export const enum FriendStatusFlags {
	None = 0,
	Online = 1,
	Remove = 2,
}

export interface FriendStatusData {
	presence?: PlayerStatus;
	location?: string;
	lastSeenAt?: number;
	lastServer?: string;
	accountId: string;
	accountName?: string;
	status: FriendStatusFlags;
	entityId?: number;
	name?: string;
	info?: string;
	crc?: number;
	nameBad?: boolean;
}

export interface AccountData extends AccountDataExtra {
	id: string;
	name: string;
	birthdate: string;
	/** creation date formatted YYYY.MM.DD */
	creationDate?: string;
	/** playtime in seconds */
	playtimeSeconds?: number;
	birthyear?: number;
	settings: AccountSettings;
	characterCount: number;
	supporter?: number;
	roles?: string[] | undefined;
	check?: any;
	flags: AccountDataFlags;
	state?: any;
}

export interface UpdateAccountData {
	name: string;
	birthdate: string;
}

export interface AccountCounters {
	spam?: number;
	swears?: number;
	timeouts?: number;
	inviteLimit?: number;
	friendLimit?: number;
	/** Total playtime */
	playtime?: number;
}

export interface ModInfo {
	age?: number;
	note?: string;
	mute?: string;
	shadow?: string;
	account?: string;
	country?: string;
	counters?: AccountCounters;
}

export interface PonyOptions {
	expr?: number; // TODO: move to dedicated field
	tag?: string; // TODO: move to flags ?
	extra?: boolean; // TODO: move to flags ?
	hold?: number;
	toy?: number;
	modal?: boolean;
	/** Allows temporarily modifying movement speed (1.0 = normal). */
	speedMultiplier?: number;
	// mod/extra info
	site?: SocialSite;
	modInfo?: ModInfo;
}

// id, options, name, info, playerState, badName
export type PonyData = [number, PonyOptions | undefined, Uint8Array | undefined, Uint8Array | undefined, number, boolean];

// NOTE: also update in serverActions.ts
/** Social requests concerning a selected player. The server validates the target. */
export const enum PlayerAction {
	None,
	Ignore,
	Unignore,
	InviteToParty,
	RemoveFromParty,
	PromotePartyLeader,
	HidePlayer,
	InviteToSupporterServers,
	AddFriend,
	RemoveFriend,
}

/** Moderation requests subject to server permission checks. */
export const enum ModAction {
	None,
	Report,
	Mute,
	Shadow,
	Kick,
	Ban,
}

/** Reason code sent when a player leaves or is removed. */
export const enum LeaveReason {
	None,
	Swearing,
}

export interface TileUpdate {
	x: number;
	y: number;
	type: TileType;
}

// [id, message, type]
export type SayData = [number, string, MessageType];

/** Operation carried in a region update. */
export const enum UpdateType {
	None = 0,
	AddEntity = 1,
	UpdateEntity = 2,
	RemoveEntity = 3,
	UpdateTile = 4,
}

/** Decoded entity changes. Optional fields can be absent from a partial update. */
export interface DecodedUpdate {
	id: number;
	type: number | undefined;
	state: EntityState | undefined;
	x: number | undefined;
	y: number | undefined;
	vx: number;
	vy: number;
	expression: number | undefined;
	options: EntityOrPonyOptions | undefined;
	crc: number | undefined;
	name: string | undefined;
	filterName: boolean;
	info: Uint8Array | undefined;
	action: Action | undefined;
	switchRegion: boolean;
	playerState: EntityPlayerState | undefined;
}

export interface DecodedRegionUpdate {
	x: number;
	y: number;
	updates: DecodedUpdate[];
	removes: number[];
	tiles: TileUpdate[];
	tileData: Uint8Array | null;
}

/** World properties packed alongside the current time and season. */
export const enum WorldStateFlags {
	None = 0,
	Safe = 1,
}

/** Environment snapshot sent to connected clients. */
export interface WorldState {
	time: number;
	season: Season;
	holiday: Holiday;
	flags: WorldStateFlags;
	featureFlags: ServerFeatureFlags;
	timeFrozen?: boolean;
	timeSpeed?: number;
	frozenHour?: number;
}

export const mapSeasons = [0, Season.Spring, Season.Summer, Season.Autumn, Season.Winter];
export const mapTimes = ['Auto', 'Day', 'Night', 'Sunrise', 'Sunset', 'Pause time'];

export interface MapEnvironment {
	season: number;
	time: number;
	pausedAt: number;
	tall: boolean;
}

export const autoEnvironment: MapEnvironment = { season: 0, time: 0, pausedAt: 0, tall: false };

export interface MapState {
	environment?: MapEnvironment;
	weather: Weather;
	building?: { objects: number; objectLimit: number; walls: number; wallLimit: number; };
}

export const defaultMapState: MapState = {
	weather: Weather.None,
};

/** Wall variants supported by the building tools. */
export const enum WallType {
	None = 0,
	Wood = 1,
}

/** Numeric terrain IDs stored in region tiles. Preserve values in saved maps. */
export const enum TileType {
	None = 0,
	Dirt = 1,
	Grass = 2,
	Water = 3,
	Wood = 4,
	Ice = 5,
	SnowOnIce = 6,
	WalkableWater = 7,
	Boat = 8,
	WalkableIce = 9,
	Stone = 10,
	Stone2 = 11,
	ElevatedDirt = 12,
	Sand = 13,
	TiledWood = 14,
	Tile = 17,
	BorderedBrick = 25,
	Carpet = 42,

	// special
	WallH = 100,
	WallV = 101,
}

export const MAX_FLOOR_AREA = 144;
export const houseTiles = [
	{ type: TileType.Dirt, name: 'Dirt' },
	{ type: TileType.Wood, name: 'Wood' },
	{ type: TileType.Grass, name: 'Grass' },
	{ type: TileType.Water, name: 'Water' },
	{ type: TileType.Ice, name: 'Ice' },
	{ type: TileType.Stone, name: 'Stone' },
	{ type: TileType.Stone2, name: 'Brick' },
	{ type: TileType.Sand, name: 'Sand' },
	{ type: TileType.TiledWood, name: 'Tiled wood' },
	{ type: TileType.Tile, name: 'Tile' },
	{ type: TileType.BorderedBrick, name: 'Brick dark border' },
	{ type: TileType.Carpet, name: 'Carpet' },
];

/** Reject only empty terrain. This check alone does not test object collision. */
export function canWalk(tile: TileType): boolean {
	return tile !== TileType.None;
}

/** Accept only Dirt and Grass, a subset of the full terrain catalog. */
export function isValidTile(tile: TileType): boolean {
	return tile === TileType.Dirt || tile === TileType.Grass;
}

export interface ToolsMapOtherInfo {
	season: Season;
	entities: { type: number; x: number; y: number; order: number; id: number; }[];
}

export interface ToolsMapInfo {
	width: number;
	height: number;
	defaultTile: number;
	tiles?: string;
	type: MapType;
	info: ToolsMapOtherInfo;
}

export interface MapInfo {
	lockedTiles?: number[];
	woodenDecks?: Rect[];
	floorBounds?: Rect;
	protectedFloors?: number[];
	useOwnMap?: boolean;
	type: MapType;
	flags: MapFlags;
	regionsX: number;
	regionsY: number;
	defaultTile: TileType;
	editableArea?: Rect;
}

/** Combine these bits to grant individual party management and building rights. */
export const enum PartyPermission {
	Invite = 1,
	Remove = 2,
	EditLocked = 4,
	Lock = 8,
	Save = 16,
	Load = 32,
	Rename = 64,
	Permissions = 128,
	ManageInvite = 256,
	Notify = 512,
	All = 1023,
}

export interface PartyDetails {
	id: string;
	name: string;
	permissions: { [entityId: number]: number };
	invite?: string;
}

export type PartyRequest =
	| { action: 'permissions'; id: string; target: number; previous: number; value: number }
	| { action: 'rename'; id: string; name: string }
	| { action: 'notify' | 'invite' | 'revoke'; id: string }
	| { action: 'join'; code: string };

/** Party member state including leadership, pending invitations and offline status. */
export const enum PartyFlags {
	None = 0,
	Leader = 1,
	Pending = 2,
	Offline = 4,
}

/** Sound cue for a placement, undo or rotation. */
export const enum BuildSound {
	Place,
	Undo,
	Rotate,
}

/** Action IDs shared by controls and game handlers. */
export const enum Action {
	None = 0,
	Boop,
	TurnHead,
	Yawn,
	Laugh,
	Sneeze,
	Sit,
	Lie,
	Fly,
	UnhideAllHiddenPlayers,
	Stand,
	SwapCharacter,
	HoldPoof,
	Sleep,
	Drop,
	DropToy,
	Blush,
	Cry,
	Love,
	CancelSupporterInvite,
	Info,
	KeepAlive,
	RemoveFriend,
	FriendsCRC,
	RequestEntityInfo,
	ACL,
	Magic,
	Kiss,
	RemoveEntity,
	PlaceEntity,
	SwitchTool,
	SwitchToolRev,
	SwitchToPlaceTool,
	SwitchToTileTool,
	Excite,
	ModalState,
	Dance1,
	SwitchToBroom,
	SwitchToSaw,
	UndoBuild,
	RedoBuild,
	PaintFloor,
	PutAwayTool,
	MapEnvironment,
	BuildWall,
	UseOwnMap,
	BlockFriend,
}

/** Browser capabilities and incognito status reported by the client. */
export const enum InfoFlags {
	None = 0,
	Incognito = 1,
	SupportsWASM = 2,
	SupportsLetAndConst = 4,
}

/** Match yawn, laugh, sneeze or excitement. */
export function isExpressionAction(action: Action) {
	return action === Action.Yawn || action === Action.Laugh || action === Action.Sneeze || action === Action.Excite;
}

export interface EditorPlaceAction {
	type: 'place';
	entity: string;
	x: number;
	y: number;
}

export interface EditorMoveAction {
	type: 'move';
	entities: { id: number; x: number; y: number; }[];
}

export interface EditorRemoveAction {
	type: 'remove';
	entities: number[];
}

export interface EditorOtherAction {
	type: 'undo' | 'clear' | 'list';
}

export interface EditorTileAction {
	type: 'tile';
	x: number;
	y: number;
	tile: TileType;
	size: number;
}

export interface EditorPartyAction {
	type: 'party';
}

export type EditorAction =
	EditorPlaceAction |
	EditorMoveAction |
	EditorRemoveAction |
	EditorOtherAction |
	EditorTileAction |
	EditorPartyAction;

/** Options controlling entity selection. */
export const enum SelectFlags {
	None = 0,
	FetchEx = 1,
	FetchInfo = 2,
}

export type DebugRequest =
	| { action: 'state' | 'back' }
	| { action: 'mode'; mode: 'player' | 'admin' }
	| { action: 'go'; destination: 'spawn' | 'harbor' | 'island' | 'house' }
	| { action: 'tp'; x: number; y: number }
	| { action: 'speed'; value: number };

export interface DebugResult {
	ok: boolean;
	code: string;
	message: string;
	mode?: 'player' | 'admin';
	map?: string;
	x?: number;
	y?: number;
	speed?: number;
}

export const mapSlotCounts = [3, 4, 6, 12, 21];

export interface MapSlotRequest {
	action: 'list' | 'save' | 'load' | 'rename' | 'clone' | 'delete' | 'new';
	type: MapType;
	index: number;
	revision: number;
	name?: string;
}

export interface MapSlotResult {
	message: string;
	names?: string[];
	revision?: number;
	index?: number;
}

// Pony

export interface PonyObject {
	id: string;
	name: string;
	info: string;
	tag?: string;
	site?: string;
	desc?: string;
	lastUsed?: string;
	creator?: string;
	hideSupport?: boolean;
	respawnAtSpawn?: boolean;
}

export interface SpriteSetBase {
	type?: number;
	pattern?: number;
}

export interface SpriteSet<T> extends SpriteSetBase {
	fills?: (T | undefined)[];
	outlines?: (T | undefined)[];
	lockFills?: boolean[];
	lockOutlines?: boolean[];
}

export interface PonyInfoBase<T, SET> {
	body: SET | undefined;
	bodyRight: SET | undefined;
	bodyExtra: SET | undefined;
	frontLegs: SET | undefined;
	frontLegsRight: SET | undefined;
	backLegs: SET | undefined;
	backLegsRight: SET | undefined;
	head: SET | undefined;
	nose: SET | undefined;
	ears: SET | undefined;
	earsRight: SET | undefined;
	horn: SET | undefined;
	wings: SET | undefined;
	wingsRight: SET | undefined;
	frontHooves: SET | undefined;
	frontHoovesRight: SET | undefined;
	backHooves: SET | undefined;
	backHoovesRight: SET | undefined;

	mane: SET | undefined;
	backMane: SET | undefined;
	tail: SET | undefined;
	facialHair: SET | undefined;

	headAccessory: SET | undefined;
	earAccessory: SET | undefined;
	earAccessoryExtra: SET | undefined;
	faceAccessory: SET | undefined;
	faceAccessoryExtra: SET | undefined;
	neckAccessory: SET | undefined;
	frontLegAccessory: SET | undefined;
	backLegAccessory: SET | undefined;
	frontLegAccessoryRight: SET | undefined;
	backLegAccessoryRight: SET | undefined;
	lockBackLegAccessory: boolean | undefined;
	unlockFrontLegAccessory: boolean | undefined;
	unlockBackLegAccessory: boolean | undefined;
	lockBackHooves: boolean | undefined;
	unlockFrontHooves: boolean | undefined;
	unlockBackHooves: boolean | undefined;
	lockBackLegs: boolean | undefined;
	unlockBody: boolean | undefined;
	useExtraBody: boolean | undefined;
	unlockFrontLegs: boolean | undefined;
	unlockBackLegs: boolean | undefined;
	unlockEars: boolean | undefined;
	unlockWings: boolean | undefined;
	backAccessory: SET | undefined;
	waistAccessory: SET | undefined;
	waistAccessoryRight: SET | undefined;
	waistAccessoryExtra: SET | undefined;
	chestAccessory: SET | undefined;
	sleeveAccessory: SET | undefined;
	sleeveAccessoryRight: SET | undefined;
	neckAccessoryExtra: SET | undefined;
	facePatternExtra: SET | undefined;
	extraAccessory: SET | undefined;
	unlockWaistAccessory: boolean | undefined;
	unlockSleeveAccessory: boolean | undefined;
	useExtraWaistAccessory: boolean | undefined;
	useExtraNeckAccessory: boolean | undefined;
	useExtraFacePattern: boolean | undefined;

	coatFill: T | undefined;
	coatOutline: T | undefined;
	lockCoatOutline: boolean | undefined;

	eyelashes: number | undefined;
	eyeColorLeft: T | undefined;
	eyeColorRight: T | undefined;
	eyeWhitesLeft: T | undefined;
	eyeWhites: T | undefined;
	eyeOpennessLeft: number | undefined;
	eyeOpennessRight: number | undefined;
	eyeshadow: boolean | undefined;
	eyeshadowLeft: boolean | undefined;
	eyeshadowColor: T | undefined;
	eyeshadowColorLeft: T | undefined;
	lockEyes: boolean | undefined;
	lockEyeColor: boolean | undefined;
	unlockEyeWhites: boolean | undefined;
	unlockEyeshadowColor: boolean | undefined;
	unlockEyelashColor: boolean | undefined;
	eyelashColor: T | undefined;
	eyelashColorLeft: T | undefined;

	fangs: number | undefined;
	muzzle: number | undefined;
	freckles: number | undefined; // TODO: remove
	frecklesColor: T | undefined; // TODO: remove
	magicColor: T | undefined;

	cm: T[] | undefined;
	cmFlip: boolean | undefined;
	flip: boolean | undefined;
	headTurned: boolean | undefined;
	headTurn: number | undefined;

	// effect flags (from Actions / expressions)
	blush: boolean | undefined;
	blushColor: T | undefined;
	sleeping: boolean | undefined;
	tears: boolean | undefined;
	crying: boolean | undefined;
	hearts: boolean | undefined;

	// preview background color for character editor (hex without '#', e.g. '90ee90')
	previewBackground: T | undefined;

	customOutlines: boolean | undefined;
	freeOutlines: boolean | undefined;
	darkenLockedOutlines: boolean | undefined;
}

export interface PonyInfo extends PonyInfoBase<string, SpriteSet<string>> {
}

export interface PonyInfoNumber extends PonyInfoBase<number, SpriteSet<number>> {
}

// other

export interface OAuthProvider {
	id: string;
	name: string;
	color: string;
	url?: string;
	disabled?: boolean;
	connectOnly?: boolean;
}

export interface GameStatus {
	version: string;
	update?: boolean;
	servers: (ServerInfo | ServerInfoShort)[];
}

export interface ServerInfoShort {
	id: string;
	incompatible?: boolean;
	offline: boolean;
	online: number;
}

export interface ServerInfo extends ServerInfoShort {
	name: string;
	path: string;
	desc: string;
	host?: string;
	flag?: string;
	alert?: string;
	dead: boolean;
	filter: boolean;
	require?: string;
	flags?: ServerFeatureFlags;
	countryFlags?: string[];
}

// expression

/** Mouth sprite states used in expressions. */
export const enum Muzzle {
	Smile = 0,
	Frown = 1,
	Neutral = 2,
	Scrunch = 3,
	Blep = 4,
	SmileOpen = 5,
	Flat = 6,
	Concerned = 7,
	ConcernedOpen = 8,
	SmileOpen2 = 9,
	FrownOpen = 10,
	NeutralOpen2 = 11,
	ConcernedOpen2 = 12,
	Kiss = 13,
	SmileOpen3 = 14,
	NeutralOpen3 = 15,
	ConcernedOpen3 = 16,
	Kiss2 = 17,
	SmileTeeth = 18,
	FrownTeeth = 19,
	NeutralTeeth = 20,
	ConcernedTeeth = 21,
	SmilePant = 22,
	NeutralPant = 23,
	Oh = 24,
	FlatBlep = 25,
	// max: 31
}

/** Group muzzle sprites by how far the mouth opens. */
export function getMuzzleOpenness(muzzle: Muzzle) {
	switch (muzzle) {
		case Muzzle.Smile:
		case Muzzle.Frown:
		case Muzzle.Neutral:
		case Muzzle.Scrunch:
		case Muzzle.Blep:
		case Muzzle.Flat:
		case Muzzle.Concerned:
		case Muzzle.Kiss:
		case Muzzle.Kiss2:
		case Muzzle.FlatBlep:
			return 0;
		case Muzzle.SmileOpen:
		case Muzzle.ConcernedOpen:
		case Muzzle.FrownOpen:
		case Muzzle.NeutralOpen2:
		case Muzzle.SmileTeeth:
		case Muzzle.FrownTeeth:
		case Muzzle.NeutralTeeth:
		case Muzzle.ConcernedTeeth:
		case Muzzle.Oh:
			return 1;
		case Muzzle.SmileOpen2:
			return 2;
		case Muzzle.ConcernedOpen2:
		case Muzzle.SmileOpen3:
		case Muzzle.NeutralOpen3:
		case Muzzle.SmilePant:
		case Muzzle.NeutralPant:
			return 3;
		case Muzzle.ConcernedOpen3:
			return 4;
		default:
			console.error('unregistered muzzle in getMuzzleOpenness');
			return 0;
	}
}

/** Eyelid shapes used in expressions. */
export const enum Eye {
	None = 0,
	Neutral = 1,
	Neutral2 = 2,
	Neutral3 = 3,
	Neutral4 = 4,
	Neutral5 = 5,
	Closed = 6,
	Frown = 7,
	Frown2 = 8,
	Frown3 = 9,
	Frown4 = 10,
	Lines = 11,
	ClosedHappy3 = 12,
	ClosedHappy2 = 13,
	ClosedHappy = 14,
	Sad = 15,
	Sad2 = 16,
	Sad3 = 17,
	Sad4 = 18,
	Angry = 19,
	Angry2 = 20,
	Peaceful = 21,
	Peaceful2 = 22,
	X = 23,
	X2 = 24,
	// max: 31
}

/** Group eye sprites by eyelid opening. */
export function getEyeOpenness(eye: Eye) {
	switch (eye) {
		case Eye.None:
		case Eye.Closed:
		case Eye.ClosedHappy:
		case Eye.ClosedHappy2:
		case Eye.ClosedHappy3:
		case Eye.Lines:
		case Eye.Peaceful:
		case Eye.Peaceful2:
		case Eye.X:
		case Eye.X2:
			return 0;
		case Eye.Neutral5:
		case Eye.Frown4:
			return 1;
		case Eye.Neutral4:
		case Eye.Frown3:
		case Eye.Sad4:
			return 2;
		case Eye.Neutral3:
		case Eye.Frown2:
		case Eye.Sad3:
		case Eye.Angry2:
			return 3;
		case Eye.Neutral2:
		case Eye.Sad2:
		case Eye.Angry:
		case Eye.Frown:
			return 4;
		case Eye.Neutral:
		case Eye.Sad:
			return 5;
		default:
			console.error('unregistered eye in getEyeOpenness');
			return 5;
	}
}

/** Pupil and iris appearance choices. */
export const enum Iris {
	Forward = 0,
	Up = 1,
	Left = 2,
	Right = 3,
	UpLeft = 4,
	UpRight = 5,
	Shocked = 6,
	Down = 7,
	DownRight = 8,
	DownLeft = 9,
	Down2 = 10,
	DownRight2 = 11,
	DownLeft2 = 12,
	ShockedRight = 13,
	ShockedLeft = 14,
	ShockedDownRight = 15,
	ShockedDownLeft = 16,
	ShockedUpRight = 17,
	ShockedUpLeft = 18,
	ShockedDownRight2 = 19,
	ShockedDownLeft2 = 20,
	ShockedDown2 = 21,
	ShockedDown = 22,
	ShockedUp = 23,
	// max: 31
	COUNT,
}
/** Additional face details combined with eye and mouth choices. */
export const enum ExpressionExtra {
	None = 0,
	Blush = 1,
	Zzz = 2,
	Cry = 4, // overrides tears
	Tears = 8,
	Hearts = 16,
	// max: 31
}

export interface Expression {
	left: Eye;
	leftIris: Iris;
	right: Eye;
	rightIris: Iris;
	muzzle: Muzzle;
	extra: ExpressionExtra;
}

export interface SupporterInvite {
	id: string;
	active: boolean;
	name: string;
	info: string;
}

export interface Subscription {
	/** Stop receiving notifications from this subscription. */
	unsubscribe(): void;
}

export interface PonyEntityOptions {
	hold?: number;
	extra?: boolean;
	/** sent with entity updates to inform clients about server-side speed changes */
	speedMultiplier?: number;
}

export interface SpiderEntityOptions {
	height: number;
	time: number;
	/** optional speed multiplier, currently only used for ponies but added to keep union assignments happy */
	speedMultiplier?: number;
}

export interface SignEntityOptions {
	sign: {
		r?: number;
		n?: number[];
		w?: number[];
		s?: number[];
		e?: number[];
	};
	/** optional speed multiplier for compatibility with EntityOrPonyOptions union */
	speedMultiplier?: number;
}

export interface EntityDescriptor {
	type: number;
	typeName: string;
	create: CreateEntity;
}

export interface WallStroke {
	x: number;
	y: number;
	type: TileType.WallH | TileType.WallV;
	length?: number;
	style: WallStyle | null;
}

export interface WallStyle {
	material: number;
	color: number;
	height: number;
	season: number;
}

export type EntityOptions = (PonyEntityOptions | SpiderEntityOptions | SignEntityOptions | {}) & {
	editor?: { collision: 'sprite' | 'block' | 'pass'; range: number; use?: boolean };
	/** A shorter reach for a native interaction. Keep its original pick bounds. */
	nativeRange?: number;
	buildSeason?: Season;
	buildColor?: number;
	buildDirection?: number;
	wall?: WallStyle;
};
export type EntityOrPonyOptions = Partial<PonyOptions> & EntityOptions;

export interface EntityWorldState {
	surfaceSeason?: Season;
	season: Season;
}

export const defaultWorldState = {
	season: Season.Summer,
};

export type CreateEntity = (base: Entity, options: EntityOptions, worldState: EntityWorldState) => Entity;
export type MixinEntity = (base: Entity, options: EntityOptions, worldState: EntityWorldState) => void;

/** Factory carrying the catalog type ID and permanent name for an entity. */
export interface CreateEntityMethod {
	type: number;
	typeName: string;
	/** Construct the entity at a tile position without placing it on a map. */
	(x: number, y: number, options?: EntityOptions): Entity;
}

/** Grid of regions with map dimensions in tiles. */
export interface IMap<TRegion> {
	width: number;
	height: number;
	regionsX: number;
	regionsY: number;
	regions: TRegion[];
}

/** Bit mask identifying fields present in an entity update. */
export const enum UpdateFlags {
	None = 0,
	Position = 1,
	Velocity = 2,
	State = 4,
	Expression = 8,
	Type = 16,
	Options = 32,
	Info = 64,
	Action = 128,
	Name = 256,
	NameBad = 512,
	PlayerState = 1024,
	SwitchRegion = 2048,
	// max 32768
}
