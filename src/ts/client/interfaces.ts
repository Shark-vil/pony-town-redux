import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { Animator } from './animator';
import {
	Action, Entity as SharedEntity, Expression, Eye, IMap, Iris, MapFlags, MapState, MapType, MessageType, ModInfo,
	Muzzle, NotificationFlags, PartyDetails, PonyInfoBase, Rect, Region as SharedRegion, Season, SocialSite, SpriteSetBase,
	TileType
} from '../common/interfaces';
import { Batch, ColorExtra, Palette, PaletteManager, PaletteSpriteBatch, Sprite, SpriteBatch } from '../graphics/interfaces';

export type Apply = (func: () => void) => void;

export interface Notification {
	id: number;
	message: string;
	note?: string;
	flags: NotificationFlags;
	pony: Pony;
	entityId: number;
}

/** Stage of an animation from entry to playback and exit. */
export const enum AnimationPhase {
	Starting,
	Playing,
	Ending,
}

export interface SpriteAnimation {
	loop: boolean;
	start: number;
	middle: number;
	end: number;
	fps: number;
	palette: Uint32Array;
	frames: Sprite[];
	flipFrames?: Sprite[];
}

/** Playback state for a sprite sequence. */
export interface AnimationPlayer {
	nextAnimation: SpriteAnimation | undefined;
	currentAnimation: SpriteAnimation | undefined;
	time: number;
	frame: number;
	phase: AnimationPhase;
	dirty: boolean;
	palette: Palette;
}

export interface Says {
	created: number;
	message: string;
	type?: MessageType;
	timer?: number;
	total?: number;
}

// Rendering attaches optional state to the same object created by the shared catalog.
/** Client drawing and animation state layered on the shared entity. */
export interface Entity extends SharedEntity {
	triggerOn?: boolean;
	tag?: string;
	fake?: boolean;
	selected?: boolean;

	// chat
	says?: Says;
	chatBubbles?: Says[];
	chatX?: number;
	chatY?: number;
	chatBounds?: Rect;

	// cover
	coverBounds?: Rect;
	coverLifted?: boolean;
	coverLifting?: number;
	wallFadeX?: number;
	wallPart?: number;
	wallFaceHeight?: number;
	aperture?: boolean;
	prepareSeason?: (season: Season) => void;
	casterHeight?: number;
	cushion?: boolean;
	canopyOffset?: number;
	trunk?: boolean;
	lightOpacity?: number;

	// pickable
	pickableX?: number;
	pickableY?: number;

	// draw
	depth?: number;
	groundLayer?: boolean;
	ox?: number;
	oy?: number;
	oz?: number;
	/** Render the entity into the current sprite batch. */
	draw?(batch: PaletteSpriteBatch, options: DrawOptions): void;
	/** Seek the sprite timeline in milliseconds and report frame rate and frame count. */
	seekAnimation?(ms: number): { fps: number; frames: number };

	// light
	lightOn?: boolean;
	lightScale?: number;
	lightTarget?: number;
	lightColor?: number;
	lightScaleAdjust?: number;
	lightBounds?: Rect;
	/** Draw the entity's light contribution. */
	drawLight?(batch: SpriteBatch, options: DrawOptions): void;

	// light sprite
	lightSpriteOn?: boolean;
	lightSpriteX?: number;
	lightSpriteY?: number;
	lightSpriteColor?: number;
	lightSpriteBounds?: Rect;
	/** Draw the visible sprite associated with a light. */
	drawLightSprite?(batch: SpriteBatch, options: DrawOptions): void;

	// bobbing
	bobsFps?: number;
	bobs?: number[];

	// resources to release
	palettes?: (Palette | undefined)[];

	// editor / debug
	movedOnFrame?: number;
}

export interface FakeEntity {
	fake: true;
	id: number;
	type: number;
	name?: string;
	crc?: number;
}

/** Client animation requests such as booping or swinging. */
export const enum DoAction {
	None,
	Boop,
	Swing,
	HoldPoof,
	Kiss,
	Dance1,
}

/** Client-side pony with animation, appearance and equipment state. */
export interface Pony extends Entity {
	info: string | Uint8Array | undefined;
	expr: number;
	currentExpression: number;
	extra: boolean;
	toy: number;
	swimming: boolean;
	inTheAirDelay: number;
	hold: number;
	palettePonyInfo: PalettePonyInfo | undefined;
	headAnimation: HeadAnimation | undefined;
	batch: Batch | undefined;
	discardBatch: boolean;
	headTime: number;
	blinkTime: number;
	nextBlink: number;
	ponyState: PonyState;
	drawingOptions: DrawPonyOptions;
	animator: Animator<BodyAnimation>;
	initialized: boolean;
	doAction: DoAction;
	paletteManager: PaletteManager;
	magicColor: number;

	// movement modifier applied by server (/speed command)
	speedMultiplier?: number;
	modal?: boolean;

	// player info
	name: string | undefined;
	tag: string | undefined;
	site: SocialSite | undefined;
	modInfo: ModInfo | undefined;
	ex: boolean; // extended data indicator, sent in extended options

	// effect animations
	zzzEffect: AnimationPlayer;
	cryEffect: AnimationPlayer;
	sneezeEffect: AnimationPlayer;
	holdPoofEffect: AnimationPlayer;
	heartsEffect: AnimationPlayer;
	magicEffect: AnimationPlayer;

	// last state
	lastX: number;
	lastY: number;
	lastRight: boolean;
	lastState: PonyState;

	lastBoopSplash: number;
}

export interface CharacterTag {
	id: string;
	name: string;
	label: string;
	className: string;
	tagClass: string;
	color: number;
	icon?: IconDefinition;
}

export interface SocialSiteInfo {
	id: string;
	name: string;
	url: string;
	icon?: string;
	color?: string;
}

/** Rendering quality choices available to the client. */
export const enum GraphicsQuality {
	Low,
	Medium,
	High
}

export type InterfaceTheme = 'auto' | 'light' | 'dark';

export interface BrowserSettings {
	interfaceTheme?: InterfaceTheme;
	lowGraphicsMode?: boolean;
	graphicsQuality?: GraphicsQuality;
	enhancedLighting?: boolean;
	chatlogClosed?: boolean;
	chatlogTab?: string;
	chatlogWidth?: number;
	chatlogHeight?: number;
	volume?: number;
	soundEffects?: boolean;
	uiSounds?: boolean;
	playerSounds?: boolean;
	playerSoundAudience?: 'self' | 'friends' | 'everyone';
	playerSoundVolume?: number;
	disableGamepad?: boolean;
	disableFKeys?: boolean;
	showStats?: boolean;
	showFps?: boolean;
	powerSaving?: boolean;
	scale?: number;
	walkByDefault?: boolean;
	brightNight?: boolean;
	timestamp?: '24' | '12';
	hideChangelogModal?: boolean;
	enableTestModalHotkey?: boolean;
	showLookClickZones?: boolean;
}

export interface Region extends SharedRegion {
	frozenTileIndices?: Int16Array;
	lastTileUpdate?: number;
}

/** Client map whose regions may be absent until the server sends them. */
export interface WorldMap extends IMap<Region | undefined> {
	lockedTiles?: Set<number>;
	floorBounds?: Rect;
	woodenDecks?: Rect[];
	protectedFloors?: Set<number>;
	useOwnMap?: boolean;
	type: MapType;
	flags: MapFlags;
	tileTime: number;
	entities: Entity[];
	entitiesDrawable: Entity[];
	entitiesGround: Entity[];
	geometryRevision?: number;
	entitiesWithNames: Entity[];
	entitiesWithChat: Entity[];
	entitiesMoving: Entity[];
	entitiesTriggers: Entity[];
	entitiesLight: Entity[];
	entitiesLightSprite: Entity[];
	entitiesById: Map<number, Entity>;
	poniesToDecode: Pony[];
	width: number;
	height: number;
	regionsX: number;
	regionsY: number;
	defaultTile: TileType;
	regions: (Region | undefined)[];
	minRegionX: number;
	minRegionY: number;
	maxRegionX: number;
	maxRegionY: number;
	state: MapState;
	editableArea?: Rect;
}

export interface PartyMember {
	id: number;
	pony: Pony | undefined;
	self: boolean;
	leader: boolean;
	pending: boolean;
	offline: boolean;
}

export interface PartyInfo {
	details?: PartyDetails;
	leaderId: number;
	members: PartyMember[];
}

/** A message prepared for display in the chat log. */
export interface ChatMessage {
	id: number;
	crc: number | undefined;
	name: string;
	message: string;
	type: MessageType;
}

export interface CommonButtonAction {
	title?: string;
}

export interface ExpressionButtonAction {
	type: 'expression';
	expression: Expression | undefined;
	title?: string;
}

export interface CommandButtonAction {
	type: 'command';
	title: string;
	icon: string;
	command: string;
}

export interface ActionButtonAction {
	type: 'action';
	title: string;
	action: string;
	sendAction: Action;
}

export interface ItemButtonAction {
	type: 'item';
	icon: ColorExtra;
	count?: number;
}

export interface EntityButtonAction {
	type: 'entity';
	entity: string;
	title?: string;
}

export type ButtonAction = CommonButtonAction &
	(ExpressionButtonAction | CommandButtonAction | ActionButtonAction | ItemButtonAction | EntityButtonAction);

export interface ButtonActionSlot {
	action: ButtonAction | undefined;
}

export interface PaletteSpriteSet extends SpriteSetBase {
	type: number;
	pattern: number;
	palette: Palette;
	extraPalette?: Palette;
}

export interface PalettePonyInfo extends PonyInfoBase<Palette, PaletteSpriteSet> {
	coatPalette: Palette;
	eyePaletteLeft: Palette;
	eyePalette: Palette;
	cmPalette?: Palette;
	defaultPalette: Palette;
	waterPalette: Palette;
	// faceAccessoryExtraPalette: Palette | undefined;
	body: PaletteSpriteSet | undefined;
	backLegs: PaletteSpriteSet | undefined;
	frontLegs: PaletteSpriteSet | undefined;
	magicColorValue: number;
}

export interface BodyAnimationFrame {
	body: number;
	head: number;
	wing: number;
	tail: number;

	frontLeg: number;
	frontFarLeg: number;
	backLeg: number;
	backFarLeg: number;

	bodyX: number;
	bodyY: number;
	headX: number;
	headY: number;
	frontLegX: number;
	frontLegY: number;
	frontFarLegX: number;
	frontFarLegY: number;
	backLegX: number;
	backLegY: number;
	backFarLegX: number;
	backFarLegY: number;
}

export interface BodyShadow {
	frame: number;
	offset: number;
}

export interface BodyAnimation {
	name: string;
	loop: boolean;
	fps: number;
	frames: BodyAnimationFrame[];
	shadow?: BodyShadow[];
	disableHeadTurnFrames: number;
}

export interface HeadAnimationFrame {
	headX: number;
	headY: number;
	left: Eye;
	right: Eye;
	mouth: Muzzle;
	rightIris?: Iris;
	leftIris?: Iris;
}

/** Constraints on how a head animation changes eyes and mouth. */
export const enum HeadAnimationProperties {
	None = 0,
	DontIncreaseEyeOpenness = 1,
	DontDecreaseMouthOpenness = 2
}

export interface HeadAnimation {
	name: string;
	loop: boolean;
	fps: number;
	properties: HeadAnimationProperties;
	frames: HeadAnimationFrame[];
}

/** Local pose modifiers such as a curled tail or forward-facing head. */
export const enum PonyStateFlags {
	None = 0,
	CurlTail = 1,
	FaceForward = 2,
}

/** Local pose attachments. Draw within the current animation and facing transforms. */
export interface PonyEquipment {
	magic?: boolean;
	/** Draw floating equipment for the supplied pony. */
	float?(batch: PaletteSpriteBatch, pony: Pony): void;
	facingRight?: boolean;
	/** Draw the held item at the mouth anchor. */
	mouth?(batch: PaletteSpriteBatch, x: number, y: number): void;
	/** Draw head equipment using the supplied magic color. */
	head?(batch: PaletteSpriteBatch, magicColor: number): void;
	/** Draw equipment at the back anchor. */
	back?(batch: PaletteSpriteBatch, x: number, y: number): void;
	/** Draw equipment at the side anchor. */
	side?(batch: PaletteSpriteBatch, x: number, y: number): void;
}

export interface PonyState {
	equipment?: PonyEquipment;
	animation: BodyAnimation;
	animationFrame: number;
	headAnimation: HeadAnimation | undefined;
	headAnimationFrame: number;
	headTurned: boolean;
	headTilt: number;
	headTurn: number;
	blinkFrame: number;
	expression: Expression | undefined;
	holding: Entity | undefined;
	blushColor: number;
	drawFaceExtra?: ((batch: PaletteSpriteBatch) => void) | undefined;
	flags: PonyStateFlags;
}

/** Bit mask suppressing individual drawing layers. */
export const enum NoDraw {
	None = 0x0,
	Front = 0x1,
	Front2 = 0x2,
	BehindLeg = 0x4,
	BehindBody = 0x8,
	Behind = 0x10,
	Body = 0x20,
	BodyOnly = 0x40,
	FarEar = 0x80,
	CloseEar = 0x100,
	FaceAccessory1 = 0x200,
	FaceAccessory2 = 0x400,
	TopMane = 0x800,
	FrontMane = 0x1000,
	Nose = 0x2000,
	Head = 0x4000,
	Eyes = 0x8000,
	BackAccessory = 0x10000,
	BackLeg = 0x20000,
	BackFarLeg = 0x40000,
	FrontLeg = 0x80000,
	FrontFarLeg = 0x100000,
	FarSleeves = 0x200000,
	CloseSleeves = 0x400000,
	FarEarShade = 0x800000,
	Ears = NoDraw.FarEar | NoDraw.CloseEar,
	WholeHead = NoDraw.Head | NoDraw.Nose | NoDraw.Ears,
	FarLegs = NoDraw.BackFarLeg | NoDraw.FrontFarLeg,
	CloseLegs = NoDraw.BackLeg | NoDraw.FrontLeg,
	AllLegs = NoDraw.FarLegs | NoDraw.CloseLegs,
	Sleeves = NoDraw.FarSleeves | NoDraw.CloseSleeves,
}

export interface DrawPonyOptions {
	flipped: boolean;
	selected: boolean;
	shadow: boolean;
	extra: boolean;
	toy: number;
	swimming: boolean;
	bounce: boolean;
	shadowColor: number;
	noEars: boolean;
	gameTime: number;
	outlineMode?: boolean; // Draw pony in white for selection outline

	// sheet generation switches
	no: NoDraw;
	useAllHooves: boolean;
}

/** Client rendering engine choices. */
export enum Engine {
	Default,
	LayeredTiles,
	Whiteness,
	NewLighting,
	Total,
}

export interface DrawOptions {
	tallWalls?: boolean;
	gameTime: number;
	lightColor: number;
	shadowColor: number;
	drawHidden: boolean;
	showColliderMap: boolean;
	showHeightmap: boolean;
	showLookClickZones: boolean;
	debug: DebugFlags;
	gridLines: boolean;
	tileIndices: boolean;
	tileGrid: boolean;
	engine: Engine;
	season: Season;
	useDepthBuffer: boolean;
	error: (message: string) => void;
}

export interface EngineInfo {
	name: string;
	engine: Engine;
}

export interface DebugFlags {
	showHelpers?: boolean;
	showPalette?: boolean;
	showRegions?: boolean;
	showInfo?: boolean;
	engine?: number;
	debugCamera?: boolean;
	// entity helpers
	bounds?: boolean;
	collider?: boolean;
	id?: boolean;
	cover?: boolean;
	interact?: boolean;
	trigger?: boolean;
}
