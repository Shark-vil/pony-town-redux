import { Injectable, NgZone } from '@angular/core';
import { OwnerTools } from './ownerTools';
import { BuildBox } from '../components/shared/build-box/build-box';
import { hasRole } from '../common/accountUtils';
import { EditorAccess } from '../common/mapEditor';
import { Subject, BehaviorSubject } from 'rxjs';
import { debounce } from 'lodash';
import {
	EntityState, TileType, Action, Season, WorldState, Holiday, ChatType, WorldStateFlags, MessageType, AccountSettings,
	SelectFlags, Point, MapType, MapFlags, EntityFlags, houseTiles, MAX_FLOOR_AREA, isValidTile, Iris, Eye, Muzzle,
	ExpressionExtra, Expression
} from '../common/interfaces';
import {
	Pony, Notification, ChatMessage, PartyInfo, Entity, DrawOptions, Engine, PonyStateFlags, DoAction, DebugFlags,
	FakeEntity, WorldMap, GraphicsQuality
} from './interfaces';
import { TileSets, Matrix4 } from '../graphics/interfaces';
import { GameServer } from '../common/serverContracts';
import type { ScriptReport } from '../common/scriptReport';
import { defaultDrawOptions } from './ponyHelpers';
import { encodeExpression } from '../common/encoders/expressionEncoder';
import {
	clamp, lengthOfXY, setFlag, hasFlag, boundsIntersect, point, toInt, lerpColor, distanceXY
} from '../common/utils';
import {
	OFFLINE_PONY, CAMERA_WIDTH_MIN, CAMERA_WIDTH_MAX, CAMERA_HEIGHT_MIN, CAMERA_HEIGHT_MAX, SECOND, TILE_CHANGE_RANGE,
	MINUTE, PONY_TYPE, REGION_SIZE, tileWidth, tileHeight, WATER_FPS
} from '../common/constants';
import { MAX_SCALE, SUPPORTER_PONY, DISCORD_PONY, MIN_SCALE } from './constants';
import {
	ensureAllVisiblePoniesAreDecoded, invalidatePalettes, updateMap, updateEntities, updateEntitiesWithNames,
	updateEntitiesCoverLifted, pickEntities, updateEntitiesTriggers, getElevation, setElevation, createWorldMap
} from './worldMap';
import { getMapHeightAt, getTile } from '../common/worldMap';
import { updateCamera, centerCameraOn, screenToWorld, createCamera } from '../common/camera';
import { WHITE, BLACK, getTileColor } from '../common/colors';
import { SHADOW_COLOR, CAVE_LIGHT, CAVE_SHADOW } from './colors';
import { formatHourMinutes } from '../common/timeUtils';
import { Lighting } from './lighting';
import { EnvironmentClock, createLightData } from './environmentClock';
import { directions, fabrics, hasFabric, floorId, plainWood, floorMaterials, floorFinishes, fitsBuildingArea, isTallWall } from '../common/buildMaterials';
import { drawFloor, drawWall } from './buildPatterns';
import { loadTerrain } from './terrainData';
import { TILE_MAP_MAP } from '../common/terrain';
import { toggleWalls } from './mixins';
import { mockPaletteManager, PaletteManager } from '../graphics/paletteManager';
import { getEntityTypeName, hammer, broom, saw, placeableEntities, shovel, tools } from '../common/entities';
import { createAnEntity } from './entities';
import { hasExtendedInfo, setHeadAnimation, createPony, releaseEntity } from './pony';
import { isWebGL2 } from '../graphics/webgl/webglUtils';
import { drawFullScreenMessage, drawPresence, drawNames, drawChat } from '../graphics/graphicsUtils';
import { Key } from './input/input';
import { loadAndInitSpriteSheets } from './spriteUtils';
import { version, isMobile } from './data';
import { Game } from './gameLoop';
import { resetGameFields } from './gameUtils';
import { Audio, SoundEffect } from '../components/services/audio';
import { getPixelRatio } from './canvasUtils';
import { colorToFloatArray, parseColor, colorToExistingFloatArray } from '../common/color';
import { nom } from './ponyAnimations';
import { InputManager } from './input/inputManager';
import { roundPositionX, roundPositionY, toScreenX, toScreenY, toWorldX, toWorldY } from '../common/positionUtils';
import { StorageService } from '../components/services/storageService';
import { SettingsService } from '../components/services/settingsService';
import {
	isPonyLying, isPonySitting, setPonyState, getInteractBounds, entityInRange, isFacingRight, isHidden, isPonyFallen
} from '../common/entityUtils';
import { updateEntityVelocity, addChatBubble } from './entityUtils';
import { vectorToDir, dirToVector, flagsToSpeed, encodeMovement, isMovingRight } from '../common/movementUtils';
import { createDefaultButtonActions, useAction, deserializeActions } from './buttonActions';
import { ClientSocketService } from '../components/services/gameService';
import { attachDebugMethod, initFeatureFlags, updateRangeIndicator, initLogger, log, getSaysTime } from './clientUtils';
import { restorePlayerPosition, savePlayerPosition } from './sec';
import { drawEntityLights, drawEntityLightSprites, drawMap, drawDebugRegions } from './draw';
import { updateTileSets } from './tileUtils';
import {
	downAction, upAction, turnHeadAction, boopAction, interact, wallSection, editorSelectEntities
} from './playerActions';
import { fontPal, fontSmallPal, fontSmall, font, fontMono } from './fonts';
import { drawText, drawOutlinedText, measureText } from '../graphics/spriteFont';
import { getPonyHeadPosition, initializeToys } from './ponyDraw';
import { ErrorReporter } from '../components/services/errorReporter';
import { timeStart, timeEnd, timingCollate, timeReset } from './timing';
import { createFrameBuffer, bindFrameBuffer, unbindFrameBuffer, disposeFrameBuffer } from '../graphics/webgl/frameBuffer';
import { WebGL, initWebGL, disposeWebGL, initWebGLResources, setEnhanced } from './webgl';
import { bindTexture } from '../graphics/webgl/texture2d';
import { normalSpriteSheet, paletteSpriteSheet, defaultPalette } from '../generated/sprites';
import { createMat4, ortho } from '../graphics/mat4';
import { Model } from '../components/services/model';
import { filterEntityName } from './handlers';
import { isOutsideMap } from '../common/collision';

export interface Minimap {
	visible: boolean;
	width: number;
	height: number;
	data: Uint32Array;
}

interface IncompleteSay {
	id: number;
	message: string;
	type: MessageType;
	time: number;
}

const LOG_POSITION = false;
const CONNECTION_ISSUE_TIMEOUT = 10 * SECOND;
const white = colorToFloatArray(WHITE);
const light = colorToFloatArray(WHITE);
const highlightColor = new Float32Array([2, 2, 2, 0.5]);
const blockedBuildColor = new Float32Array([2, 0.6, 0.6, 0.5]);
const toggleWallsTool = saw;
const removeEntitiesTool = broom;
const placeEntitiesTool = hammer;
const changeTileTool = shovel;

export const engines = [
	{ name: 'Default', engine: Engine.Default },
	{ name: 'LayeredTiles', engine: Engine.LayeredTiles },
	{ name: 'Whiteness', engine: Engine.Whiteness },
	// { name: 'NewLighting', engine: Engines.NewLighting },
];

let pixelRatioEnabled = true;
let pixelRatioCache = 1;

function pixelRatio() {
	return pixelRatioEnabled ? pixelRatioCache : 1;
}

function integerPixelRatio() {
	return Math.max(1, Math.floor(pixelRatio()));
}

function getMovementFlag(x: number, y: number, walkKey: boolean) {
	const len = lengthOfXY(x, y);
	const walk = len < 0.5 || walkKey;
	return (x || y) ? (walk ? EntityState.PonyWalking : EntityState.PonyTrotting) : EntityState.None;
}

export const actionButtons: { dirty: boolean; draw(): void; }[] = [];

/** Redraw dirty action buttons, or all buttons when forced. */
export function redrawActionButtons(force: boolean) {
	for (const button of actionButtons) {
		if (force || button.dirty) {
			button.draw();
		}
	}
}

/** Browser game session that connects input, local world state, rendering and the game socket. */
@Injectable({ providedIn: 'root' })
export class PonyTownGame implements Game {
	fallbackPonies = new Map<number, Pony>();
	positions: { x: number; y: number; moved: boolean; }[] = [];
	lastChatMessageType = ChatType.Say;
	nextFriendsCRC = 0;
	editingActions = false;
	placeInQueue = 0;
	time = performance.now();
	worldState: WorldState | undefined = undefined;
	season = Season.Summer;
	holiday = Holiday.None;
	worldFlags = WorldStateFlags.None;
	minimap: Minimap | undefined = undefined;
	mapEditorAccess = new BehaviorSubject<EditorAccess | null>(null);
	/** Suspend game input and cancel unfinished wall and floor strokes when entering the editor. */
	set editingMap(value: boolean) {
		// Clearing a held pointer must not finish a live building stroke.
		if (value) this.wallStart = this.floorStart = undefined;
		this.input.suspended = value;
	}
	editor = {
		type: '',
		elevation: '',
		special: '',
		selectingEntities: false,
		selectedEntities: [] as Entity[],
		customLight: false,
		lightColor: 'ffffff',
	};
	incompleteSays: IncompleteSay[] = [];
	shadowColor = SHADOW_COLOR;
	onChat = new Subject<void>();
	onToggleChat = new Subject<void>();
	onSearch = new Subject<void>();
	onCommand = new Subject<void>();
	chatCommands = new BehaviorSubject<string[]>([]);
	onOpenTestModal = new Subject<void>();
	onOpenGameCharacter = new Subject<void>();
	/** Return true when a local control consumes cancellation before the game handles Escape. */
	onCancel = () => false;
	onClock = new BehaviorSubject<string>('');
	onJoined = new Subject<void>();
	onLeft = new Subject<void>();
	onFrame = new Subject<void>();
	onMessage = new Subject<ChatMessage>();
	messageQueue: ChatMessage[] = [];
	lastWhisperFrom: { entityId: number; accountId?: string; } | undefined = undefined;
	onPonyAddOrUpdate = new Subject<Pony>();
	onActionsUpdate = new Subject<void>();
	onPartyUpdate = new Subject<void>();
	announcements = new Subject<string>();
	onEntityIdUpdate = new Subject<{ old: number; new: number; }>();
	loaded = false;
	fullyLoaded = false;
	fps = 0;
	player: Pony | undefined = undefined;
	playerId: number | undefined = undefined;
	playerName: string | undefined = undefined;
	playerInfo: string | undefined = undefined;
	playerCRC: number | undefined = undefined;
	selected: Pony | undefined = undefined;
	party: PartyInfo | undefined = undefined;
	notifications: Notification[] = [];
	scriptReport?: ScriptReport;
	map = createWorldMap();
	camera = createCamera();
	paletteManager = new PaletteManager();
	tileSets?: TileSets;
	offlinePony = createPony(0, 0, OFFLINE_PONY, mockPaletteManager.addArray(defaultPalette), mockPaletteManager);
	supporterPony = createPony(0, 0, SUPPORTER_PONY, mockPaletteManager.addArray(defaultPalette), mockPaletteManager);
	discordPony = createPony(0, 0, DISCORD_PONY, mockPaletteManager.addArray(defaultPalette), mockPaletteManager);
	scale: number;
	rightOverride?: boolean;
	headTurnedOverride?: boolean;
	stateOverride?: EntityState;
	actions = createDefaultButtonActions();
	mod = false;
	ownerTools?: OwnerTools;
	builder?: BuildBox;
	webgl?: WebGL;
	actionsChanged = true;
	debug: DebugFlags = {};
	whisperTo: Entity | FakeEntity | undefined = undefined;
	findEntityFromChatLog: (id: number) => FakeEntity | undefined = () => undefined;
	findEntityFromChatLogByName: (name: string) => FakeEntity | undefined = () => undefined;
	private drawOptions: DrawOptions = {
		...defaultDrawOptions,
	};
	private input = new InputManager();
	socket?: ClientSocketService;
	private canvas?: HTMLCanvasElement;
	private statsText?: Text;
	private timeSize = 0;
	private lastStats = 0;
	private sent = 0;
	private recv = 0;
	private hideText = false;
	private hidePublicChat = false;
	private hover = point(0, 0);
	private viewMatrix = createMat4();
	private fboMatrix = createMat4();
	private initialized = false;
	private changedScale = false;
	private baseTime = 0;
	lighting?: Lighting;
	readonly environmentClock = new EnvironmentClock();
	private connectedTime = 0;
	private lastPixelRatio = pixelRatio();
	private resized = true;
	private resizedCamera = true;
	private bg = colorToFloatArray(BLACK);
	private deltaMultiplier = 1;
	private lastDraw = 0;
	private entitiesDrawn = 0;
	private lightEntitiesDrawn = 0;
	private lightSpriteEntitiesDrawn = 0;
	private lastFps = performance.now();
	private frames = 0;
	private drawFps = 0;
	private lastCanvasRatio = 0;
	private extraStats = '';
	private timingsText = '';
	private statsTextValue = '';
	private windowWidth = 0;
	private windowHeight = 0;
	private debugShortcuts: string[] = [];
	private cameraShiftOn = false;
	private cameraShiftTarget = 0;
	private debugShowingRange = false;
	private loseContext: WEBGL_lose_context | null = null;
	private showLookClickZones = false;
	private lastEyeClickTime = 0;
	private lastLookIris = Iris.Forward;
	private lastLookBaseLeft?: Eye;
	private lastLookBaseRight?: Eye;
	private lastIsKeyboardOpen = false;
	private element?: HTMLElement;
	wallStart?: Point;
	private eraseStroke = false;
	buildHintUntil = 0;
	private requestedTool?: { type: number; until: number; };
	/** Request a different tool and use it for subsequent clicks while waiting for the server echo. */
	equipBuildTool(action: Action, type: number) {
		if (!this.canBuild || this.heldBuildTool === type) return;
		this.buildHintUntil = this.time + 5500;
		// Requests on this socket arrive in order. Use the new tool for clicks before its echo.
		this.requestedTool = { type, until: this.time + 1000 };
		this.send(server => server.equipBuildTool(action));
	}
	/** Return the pending tool for up to one second, then use the player's reported held item. */
	get heldBuildTool() {
		return this.requestedTool && this.time < this.requestedTool.until ? this.requestedTool.type : this.player && this.player.hold;
	}
	private highlightEntity?: Entity;
	placeEntity = 0;
	placeTile = 0;
	floorColor = 0;
	wall = { ...plainWood };
	removeWalls = false;
	/** Combine the selected floor tile and color into a floor ID. */
	get floorType() { return floorId(houseTiles[this.placeTile].type, this.floorColor); }
	buildMode: 'place' | 'move' | 'clone' | 'paint' | 'rotate' | 'season' = 'place';
	placeSeason?: Season;
	placeColor = 0;
	placeDirection = 0;
	private get finish() {
		return { buildSeason: this.placeSeason, buildColor: this.placeColor, buildDirection: this.placeDirection };
	}
	moveId?: number;
	floorArea = false;
	floorStart?: { x: number; y: number; };
	/** Connect browser services, restore local settings and initialize the audio preferences. */
	constructor(
		public audio: Audio,
		private storage: StorageService,
		public settings: SettingsService,
		public model: Model,
		private errorReporter: ErrorReporter,
		private zone: NgZone,
	) {
		if (settings.browser.lowGraphicsMode !== undefined) {
			settings.browser.graphicsQuality = (settings.browser.lowGraphicsMode === true ? GraphicsQuality.Low : GraphicsQuality.High);
			settings.browser.lowGraphicsMode = undefined;
			settings.saveBrowserSettings();
		}
		if (settings.browser.graphicsQuality === undefined) {
			settings.browser.graphicsQuality = GraphicsQuality.High;
			settings.saveBrowserSettings();
		}

		this.scale = this.getScale();
		this.audio.initTracks(this.season, this.holiday, this.map.type);
		this.audio.setVolume(this.volume);
		if (this.uiSoundsEnabled) this.audio.prepareEffects();
		if (this.playerSoundsEnabled) this.audio.hooves.prepare();
		this.debug = storage.getJSON('debug', {});
		this.showLookClickZones = !!this.settings.browser.showLookClickZones;
		this.drawOptions.error = message => errorReporter.reportError(message);
		this.onActionsUpdate.subscribe(() => this.actionsChanged = true);

		if (DEVELOPMENT) {
			attachDebugMethod('setScale', (x: number) => this.setScale(x));
			attachDebugMethod('game', this);
		}
	}
	/** Read browser volume, defaulting to zero. */
	get volume() {
		return this.settings.browser.volume || 0;
	}
	/** Check whether sound effects are explicitly enabled. */
	get soundEffectsEnabled() {
		return this.settings.browser.soundEffects === true;
	}
	/** Require sound effects and allow UI sounds unless disabled separately. */
	get uiSoundsEnabled() {
		return this.soundEffectsEnabled && this.settings.browser.uiSounds !== false;
	}
	/** Require sound effects and allow player sounds unless disabled separately. */
	get playerSoundsEnabled() {
		return this.soundEffectsEnabled && this.settings.browser.playerSounds !== false;
	}
	/** Play the requested effect when UI sounds are enabled. */
	playEffect(effect: SoundEffect) {
		if (this.uiSoundsEnabled) this.audio.playEffect(effect);
	}
	/** Disable lighting on low quality or after a framebuffer failure. */
	get disableLighting() {
		if (this.settings.browser.graphicsQuality === GraphicsQuality.Low) {
			return true;
		}
		if (this.webgl) {
			return this.webgl.failedFBO;
		}
		return false;
	}
	/** Disable mask correction below high quality or after a depth buffer failure. */
	get disableLightMasksFixing() {
		if (this.settings.browser.graphicsQuality !== GraphicsQuality.High) {
			return true;
		}
		if (this.webgl) {
			return this.webgl.failedDepthBuffer;
		}
		return false;
	}
	/** Frame interval in milliseconds for power saving or editing actions. Zero means no added delay. */
	get frameDelay() {
		return (this.settings.browser.powerSaving || this.editingActions) ? (1000 / 45) : 0;
	}
	/** Select the default renderer. Only beta builds honor and store renderer overrides. */
	get engine() {
		return BETA ? (this.debug.engine || Engine.Default) : Engine.Default;
	}
	/** Save a renderer override in beta builds. Other builds ignore it. */
	set engine(value: Engine) {
		if (BETA) {
			this.debug.engine = value;
			this.saveDebug();
		}
	}
	/** Run a callback inside Angular’s zone so bindings can update. */
	apply = (func: () => void) => {
		return this.zone.run(func);
	}
	/** Re-enter the Angular zone to refresh bindings after an external event. */
	applyChanges = () => this.zone.run(() => { });
	private getScale() {
		const defaultScale = pixelRatio() > 1 ? 3 : 2;
		const scale = toInt(this.settings.browser.scale) || defaultScale;
		return clamp(scale, MIN_SCALE, MAX_SCALE);
	}
	private setScale(scale: number) {
		if (this.scale !== scale) {
			this.scale = scale;
			this.settings.browser.scale = this.scale;
			this.settings.saveBrowserSettings();
			this.changedScale = true;
		}
	}
	private toggleDisableLighting() {
		if (!this.webgl) {
			return;
		}
		if (!this.webgl.failedFBO) {
			if (this.settings.browser.graphicsQuality === GraphicsQuality.Low) {
				this.settings.browser.graphicsQuality = GraphicsQuality.High;
			}
			else {
				this.settings.browser.graphicsQuality = GraphicsQuality.Low;
			}
			this.settings.saveBrowserSettings();
		}
	}
	/** Toggle an available minimap while the game UI is enabled. */
	toggleMinimap() {
		if (this.minimap && !this.settings.account.disableUI) {
			this.minimap.visible = !this.minimap.visible;
		}
	}
	/** Exercise head directions on the current player in a beta build. */
	debugRunHeadTurnTest(useShiftMode: boolean) {
		if (!BETA || !this.player) return;

		if (useShiftMode) {
			let faceDir = 0;
			let dir = 1;
			this.player.doAction = DoAction.Swing;
			const state = this.player.ponyState;

			const interval = setInterval(() => {
				faceDir += dir;

				if (faceDir < 0) {
					clearInterval(interval);
					return;
				}

				state.headTurn = faceDir;

				if (faceDir === 3) {
					turnHeadAction(this);
				}

				if (faceDir >= 6) {
					dir = -1;
				}
			}, 1000 / 24);
		} else {
			let faceDir = 0;
			const state = this.player.ponyState;

			const interval = setInterval(() => {
				faceDir++;
				state.headTurn = faceDir;

				if (faceDir === 3) {
					turnHeadAction(this);
				}

				if (faceDir >= 7) {
					clearInterval(interval);
				}
			}, 1000 / 24);
		}
	}
	/** Toggle the saved diagnostic overlay in beta builds. */
	debugToggleShowInfo() {
		if (!BETA) return;
		this.debug.showInfo = !this.debug.showInfo;
		this.saveDebug();
	}
	/** Toggle the terrain height overlay in beta builds. */
	debugToggleWaterBounds() {
		if (BETA) {
			this.drawOptions.showHeightmap = !this.drawOptions.showHeightmap;
		}
	}
	/** Toggle the collision overlay in beta builds or active owner tools outside player view. Returns its current state. */
	debugToggleCollisionMap() {
		if (BETA || (this.ownerTools && !this.ownerTools.player)) {
			this.drawOptions.showColliderMap = !this.drawOptions.showColliderMap;
		}
		return this.drawOptions.showColliderMap;
	}
	/** Toggle and save helper overlays in beta builds. */
	debugToggleHelpers() {
		if (!BETA) return;
		this.debug.showHelpers = !this.debug.showHelpers;
		this.saveDebug();
	}
	/** Show or hide tile indices in beta builds. */
	debugToggleTileIndices() {
		if (BETA) {
			this.drawOptions.tileIndices = !this.drawOptions.tileIndices;
		}
	}
	/** Show or hide the tile grid in beta builds. */
	debugToggleTileGrid() {
		if (BETA) {
			this.drawOptions.tileGrid = !this.drawOptions.tileGrid;
		}
	}
	/** Toggle the page grayscale filter in beta builds. */
	debugToggleGrayscale() {
		if (BETA) {
			document.documentElement.style.filter = document.documentElement.style.filter ? '' : 'grayscale(100%)';
		}
	}
	/** Toggle and save region visualization in beta builds. */
	debugToggleRegions() {
		if (!BETA) return;
		this.debug.showRegions = !this.debug.showRegions;
		this.saveDebug();
	}
	/** Toggle the chat range indicator in development. */
	debugToggleChatlogRange() {
		if (!DEVELOPMENT) return;
		this.debugShowingRange = !this.debugShowingRange;
		updateRangeIndicator(this.debugShowingRange ? this.settings.account.chatlogRange : undefined, this);
	}
	/** Test the vertical camera shift in development. */
	debugToggleCameraShift() {
		if (!DEVELOPMENT) return;
		this.cameraShiftOn = !this.cameraShiftOn;
		this.cameraShiftTarget = 400;
	}
	/** Toggle and save the palette overlay in development. */
	debugTogglePalette() {
		if (!DEVELOPMENT) return;
		this.debug.showPalette = !this.debug.showPalette;
		this.saveDebug();
	}
	/** Simulate WebGL context loss or restoration in development with the context-loss extension. */
	debugToggleWebglContextLoss() {
		if (!DEVELOPMENT || !this.webgl) return;

		if (this.loseContext) {
			this.loseContext.restoreContext();
			this.loseContext = null;
		} else {
			this.loseContext = this.webgl.gl.getExtension('WEBGL_lose_context')!;
			this.loseContext.loseContext();
		}
	}
	/** Toggle the local bright night setting in development. */
	debugToggleBrightNight() {
		if (DEVELOPMENT) {
			this.settings.browser.brightNight = !this.settings.browser.brightNight;
		}
	}
	/** Development placeholder. The inspection branch is inactive under normal clock values. */
	debugRunActionR() {
		if (!DEVELOPMENT) return;

		this.apply(() => {
			if (!Date.now() && this.player) {
				const bounds = getInteractBounds(this.player);
				const entities = this.map.entities.filter(e =>
					e !== this.player && boundsIntersect(e.x, e.y, e.bounds, 0, 0, bounds));

				if (entities.length) {
					const entity = entities[0];
					const typeName = getEntityTypeName(entity.type);
					this.announce(`${typeName}${entities.length > 1 ? ` (1 of ${entities.length})` : ''}`);
				} else {
					this.announce('nothing');
				}
			}
		});
	}
	/** Add a tilt offset to the current player's head in development. */
	debugAdjustHeadTilt(delta: number) {
		if (!DEVELOPMENT || !this.player) return;
		this.player.ponyState.headTilt = (this.player.ponyState.headTilt || 0) + delta;
	}
	/** Trigger the eating animation on the current player in development. */
	debugSetNomAnimation() {
		if (DEVELOPMENT && this.player) {
			setHeadAnimation(this.player, nom);
		}
	}
	/** Send a leave request in development. */
	debugLeaveServer() {
		if (DEVELOPMENT) {
			this.send(server => server.leave());
		}
	}
	/** Toggle local lighting in development. */
	debugToggleDisableLighting() {
		if (DEVELOPMENT) {
			this.toggleDisableLighting();
		}
	}
	/** Print tile and region coordinates for the current player in development. */
	debugLogPlayerPosition() {
		if (!DEVELOPMENT || !this.player) return;

		console.log(
			`position: ${this.player.x.toFixed(2)}, ${this.player.y.toFixed(2)} ` +
			`region: ${Math.floor(this.player.x / REGION_SIZE)}, ${Math.floor(this.player.y / REGION_SIZE)}`);
	}
	/** Flip the local tail curl flag in development. */
	debugToggleCurlTail() {
		if (!DEVELOPMENT || !this.player) return;

		const state = this.player.ponyState;
		state.flags = setFlag(state.flags, PonyStateFlags.CurlTail, !hasFlag(state.flags, PonyStateFlags.CurlTail));
	}
	/** Request a random audio track in development. */
	debugPlayRandomTrack() {
		if (DEVELOPMENT) {
			this.audio.playRandomTrack();
		}
	}
	/** Toggle wall visualization in development. */
	debugToggleWalls() {
		if (DEVELOPMENT) {
			toggleWalls();
		}
	}
	/** Change the local frame time multiplier in development. */
	debugSetDeltaMultiplier(value: number) {
		if (DEVELOPMENT) {
			this.deltaMultiplier = value;
		}
	}
	/** Toggle the look controls overlay and save the browser setting. */
	debugToggleLookClickZones() {
		this.showLookClickZones = !this.showLookClickZones;
		this.settings.browser.showLookClickZones = this.showLookClickZones;
		this.settings.saveBrowserSettings();
	}
	/** Read the current visibility of look control zones. */
	debugAreLookClickZonesEnabled() {
		return this.showLookClickZones;
	}
	/**
	 * Call a GameServer method on the current game socket. Returns the callback's
	 * result, or undefined when disconnected. A one-way send also returns undefined.
	 * @example
	 * ```ts
	 * game.send(server => server.interact(entity.id));
	 * ```
	 */
	send<T>(action: (server: GameServer) => T) {
		if (this.socket && this.socket.isConnected) {
			return action(this.socket.server);
		} else {
			return undefined;
		}
	}
	/** Cycle the game view through the available zoom levels. */
	changeScale() {
		this.setScale((this.scale % MAX_SCALE) + 1);
		this.changedScale = true;
	}
	/** Increase the game view scale within its limits. */
	zoomIn() {
		this.setScale(Math.min(MAX_SCALE, this.scale + 1));
	}
	/** Decrease the game view scale within its limits. */
	zoomOut() {
		this.setScale(Math.max(1, this.scale - 1));
	}
	/** Select a pony or pass undefined to clear the selection. */
	select(pony: Pony | undefined) {
		if (this.selected === pony)
			return;

		if (pony && isHidden(pony) && !this.mod)
			return;

		this.zone.run(() => {
			if (this.selected) {
				this.selected.selected = false;
			}

			this.selected = pony;

			if (pony && !pony.info && !pony.palettePonyInfo) {
				this.send(server => server.select(pony.id, SelectFlags.FetchEx | SelectFlags.FetchInfo));
			} else {
				this.sendSelected();
			}

			if (this.selected) {
				this.selected.selected = true;
			}
		});
	}
	private sendSelected = debounce(() => {
		const pony = this.selected;
		const id = pony ? pony.id : 0;
		const fetchEx = !!pony && !hasExtendedInfo(pony);
		this.send(server => server.select(id, fetchEx ? SelectFlags.FetchEx : SelectFlags.None));
	}, 300);
	/** Load and initialize sprite sheets before loading terrain. */
	load() {
		return loadAndInitSpriteSheets().then(loadTerrain);
	}
	/** Bind the game canvas, tiles and input handlers. */
	init() {
		this.canvas = document.getElementById('canvas') as HTMLCanvasElement;
		this.updateTileSets();
		this.input.initialize(this.canvas);

		if (!this.initialized) {
			this.canvas.addEventListener('webglcontextlost', e => {
				e.preventDefault();
				DEVELOPMENT && console.warn('Context lost');
				this.errorReporter.captureEvent({ name: 'Context lost' });
			});

			this.canvas.addEventListener('webglcontextrestored', () => {
				DEVELOPMENT && console.warn('Context restored');
				this.errorReporter.captureEvent({ name: 'Context restored' });

				if (this.webgl) {
					this.webgl = initWebGLResources(this.webgl.gl, this.paletteManager, this.camera);
				}
			});

			this.initialized = true;

			const stats = document.getElementById('stats') as HTMLElement;
			this.statsText = document.createTextNode('');
			stats.appendChild(this.statsText);

			this.input.onReleased(Key.KEY_O, () => this.zoomOut());
			this.input.onReleased(Key.KEY_P, () => this.zoomIn());
			this.input.onReleased(Key.GAMEPAD_BUTTON_Y, () => this.changeScale());

			this.input.onPressed(Key.ENTER, () => this.onChat.next());
			this.input.onPressed(Key.ESCAPE, () => this.escape());
			this.input.onPressed(Key.GAMEPAD_BUTTON_X, () => this.onToggleChat.next());
			// this.input.onPressed(Key.BACKSPACE, () => this.backspace());
			this.input.onPressed(Key.KEY_H, () => turnHeadAction(this));
			this.input.onPressed(Key.FORWARD_SLASH, () => this.onCommand.next());
			this.input.onPressed([Key.KEY_B, Key.GAMEPAD_BUTTON_B, Key.TOUCH_SECOND_CLICK], () => boopAction(this));
			this.input.onPressed([Key.KEY_E, Key.GAMEPAD_BUTTON_A], () => {
				interact(this, this.input.isPressed(Key.SHIFT));
			});
			this.input.onPressed([Key.KEY_X, Key.GAMEPAD_BUTTON_DOWN], () => downAction(this));
			this.input.onPressed([Key.KEY_C, Key.GAMEPAD_BUTTON_UP], () => {
				if (!this.input.isPressed(Key.CTRL)) {
					upAction(this);
				}
			});
			this.input.onPressed(Key.KEY_F, () => {
				if (this.input.isPressed(Key.CTRL)) {
					this.onSearch.next();
				}
			});
			this.input.onPressed(Key.F2, () => {
				if (!this.settings.browser.disableFKeys) {
					this.hideText = !this.hideText;
					this.hidePublicChat = false;
				}
			});
			this.input.onPressed(Key.F3, () => {
				if (!this.settings.browser.disableFKeys) {
					this.hideText = false;
					this.hidePublicChat = !this.hidePublicChat;
				}
			});
			this.input.onPressed(Key.F4, () => {
				if (!this.settings.browser.disableFKeys) {
					this.settings.account.seeThroughObjects = !this.settings.account.seeThroughObjects;
					this.settings.saveAccountSettings(this.settings.account);
					const message = this.settings.account.seeThroughObjects
						? 'Включён показ сквозь объекты'
						: 'Отключён показ сквозь объекты';
					this.announcements.next(message);
				}
			});

			this.input.onPressed(Key.F6, () => {
				if (!this.settings.browser.disableFKeys) {
					this.settings.account.disableUI = !this.settings.account.disableUI;
					this.settings.saveAccountSettings(this.settings.account);
					const message = this.settings.account.disableUI
						? 'Отключён интерфейс'
						: 'Включён интерфейс';
					this.announcements.next(message);
				}
			});

			this.input.onPressed(Key.F5, () => {
				if (!this.settings.browser.disableFKeys && this.settings.browser.enableTestModalHotkey !== false) {
					this.onOpenTestModal.next();
				}
			});

			[
				Key.KEY_1, Key.KEY_2, Key.KEY_3, Key.KEY_4, Key.KEY_5, Key.KEY_6,
				Key.KEY_7, Key.KEY_8, Key.KEY_9, Key.KEY_0, Key.DASH, Key.EQUALS,
			].forEach((key, index) => this.input.onPressed(key, () => {
				if (this.actions[index]) {
					this.zone.run(() => useAction(this, this.actions[index].action));
				}
			}));

			this.debugShortcuts.length = 0;

			window.addEventListener('resize', () => {
				this.resized = true;
				DEVELOPMENT && log(`resized ${window.innerHeight} (${window.scrollY})`);
			});

			this.canvas.addEventListener('touchstart', () => this.audio.touch());
		}

		this.resized = true;

		if (!this.webgl) {
			this.initWebGL();
		}
	}
	/** Request departure from the current socket session. */
	leave() {
		if (this.socket) {
			if (this.socket.isConnected) {
				this.socket.server.leave();
			} else {
				this.socket.disconnect();
			}
		}
	}
	/** Record the connection time and notify join subscribers. */
	joined() {
		this.connectedTime = Math.round(performance.now());
		this.onJoined.next();
	}
	/** Toggle device pixel ratio handling for the game view. */
	togglePixelRatio() {
		pixelRatioEnabled = !pixelRatioEnabled;
	}
	private escape() {
		if (this.socket && !this.onCancel()) {
			this.select(undefined);
		}
	}
	/** Send the dismiss marker when the player's speech bubble is active. */
	backspace() {
		if (this.player && this.player.says !== undefined) {
			this.send(server => server.say(0, '.', ChatType.Dismiss));
		}
	}
	private initWebGL() {
		this.errorReporter.captureEvent({ name: 'game.initWebGL' });

		if (!this.canvas) {
			throw new Error('Missing canvas');
		}

		try {
			this.resizeCamera();
			this.webgl = initWebGL(this.canvas, this.paletteManager, this.camera);
			const { failedFBO, palettes, renderer } = this.webgl;

			if (renderer) {
				this.errorReporter.configureData({ renderer });
			}

			if (failedFBO) {
				this.errorReporter.captureEvent({ name: 'game.initWebGL failed FBO' });
			}

			this.offlinePony = createPony(0, 0, OFFLINE_PONY, palettes.defaultPalette, this.paletteManager);
			this.supporterPony = createPony(0, 0, SUPPORTER_PONY, palettes.defaultPalette, this.paletteManager);
			this.discordPony = createPony(0, 0, DISCORD_PONY, palettes.defaultPalette, this.paletteManager);
			initializeToys(this.paletteManager);
		} catch (e) {
			const err: any = e as any;
			this.errorReporter.captureEvent({ name: 'failed game.initWebGL', error: err.message, stack: err.stack });
			this.releaseWebGL();
			DEVELOPMENT && console.error(err);
			throw new Error(`Failed to initialize graphics device (${err.message})`);
		}
	}
	private releaseWebGL() {
		this.errorReporter.captureEvent({ name: 'game.releaseWebGL' });

		if (this.webgl) {
			try {
				this.paletteManager.dispose(this.webgl.gl);
				disposeWebGL(this.webgl);
			} catch (e) {
				const err: any = e as any;
				DEVELOPMENT && console.error(err);
			}

			this.webgl = undefined;
		}
	}
	private resizeCamera() {
		if (this.canvas) {
			const actualScale = this.scale * integerPixelRatio();
			const w = clamp(Math.ceil(this.canvas.width / actualScale), CAMERA_WIDTH_MIN, CAMERA_WIDTH_MAX);
			const h = clamp(Math.ceil(this.canvas.height / actualScale), CAMERA_HEIGHT_MIN, CAMERA_HEIGHT_MAX);

			if (this.camera.w !== w || this.camera.h !== h) {
				this.camera.w = w;
				this.camera.h = h;
				this.resizedCamera = true;
			}
		}
	}
	/** Release local game state and close owner tools when leaving play. */
	release() {
		this.lighting = undefined;
		if (this.ownerTools) this.ownerTools.close();
		this.settings.saving(() => false);
		resetGameFields(this);
		this.fullyLoaded = false;
		this.player = undefined;
		this.selected = undefined;
		this.rightOverride = undefined;
		this.headTurnedOverride = undefined;
		this.stateOverride = undefined;
		this.notifications = [];
		this.scriptReport = undefined;
		this.map = createWorldMap();
		this.camera = createCamera();

		const socket = this.socket;
		socket?.client?.modes?.close();
		this.socket = undefined;
		socket?.disconnect();

		this.audio.stop();
		this.audio.hooves.stop();
		this.input.release();
		this.releaseWebGL();
	}
	/** Restore action buttons and initialize the session with the supplied socket. */
	startup(socket: ClientSocketService, mod: boolean) {
		if (this.settings.account.actions) {
			this.actions = deserializeActions(this.settings.account.actions);
		} else {
			this.actions = createDefaultButtonActions();
		}

		const saveSettings = (settings: AccountSettings) => this.send(server => server.saveSettings(settings));
		const saveSettingsDebounced = debounce(saveSettings, 1500);

		this.element = document.getElementById('app-game')!;
		this.settings.saving((settings, immediate) => {
			saveSettingsDebounced(settings);
			if (immediate) saveSettingsDebounced.flush();
			return true;
		});
		this.lastChatMessageType = ChatType.Say;
		this.selected = undefined;
		this.party = undefined;
		this.socket = socket;
		this.audio.setVolume(this.volume);
		// this.audio.play();
		this.mod = mod;
		this.nextFriendsCRC = 0;

		if (DEVELOPMENT) {
			initLogger(message => this.onMessage.next({
				id: 1, crc: 1, name: 'log', type: MessageType.System,
				message: `[${((performance.now() | 0) % 10000)}] ${message}`
			}));
		}

		if (DEVELOPMENT && LOG_POSITION) {
			this.positions.length = 0;
		}
	}
	private getPixelScale() {
		return this.scale * (integerPixelRatio() / pixelRatio());
	}
	/** Advance input and local simulation for a frame. */
	update(delta: number, now: number, last: number) {
		TIMING && timeStart('update');
		delta *= this.deltaMultiplier;

		const shiftSpeed = delta * 10;

		if (this.cameraShiftOn && this.camera.shiftRatio !== 1) {
			this.camera.shiftRatio = Math.min(1, this.camera.shiftRatio + shiftSpeed);
		} else if (!this.cameraShiftOn && this.camera.shiftRatio !== 0) {
			this.camera.shiftRatio = Math.max(0, this.camera.shiftRatio - shiftSpeed);
		}

		updateMap(this.map, delta);

		if (!this.socket || !this.socket.isConnected || !this.element)
			return;

		// Animation and tool deadlines keep advancing even when the map clock is stopped.
		this.time = this.baseTime + performance.now();

		if (this.lastPixelRatio !== pixelRatio()) {
			this.lastPixelRatio = pixelRatio();
			this.resized = true;
		}

		if (this.resized) {
			this.resizeCanvas();
		}

		const player = this.player;
		const camera = this.camera;
		const input = this.input;
		const server = this.socket.server;

		restorePlayerPosition();

		input.disabledGamepad = !!this.settings.browser.disableGamepad;
		input.update();

		this.resizeCamera();
		this.updateCameraShift();

		const actualScale = this.scale * integerPixelRatio();
		this.camera.offset = this.cameraShiftTarget / actualScale;

		let moved = false;

		if (player && this.loaded) {
			if (this.highlightEntity) {
				if (this.highlightEntity.id === 0) {
					releaseEntity(this.highlightEntity);
				}

				this.highlightEntity = undefined;
			}

			const shift = input.isPressed(Key.SHIFT);
			const movable = this.fullyLoaded && !isPonyFallen(player);
			const x = movable ? input.axisX : 0;
			const y = movable ? input.axisY : 0;
			const dir = vectorToDir(x, y);
			const vec = (x || y) ? dirToVector(dir) : { x: 0, y: 0 };
			const walk = input.isMovementFromButtons ? (this.settings.browser.walkByDefault ? !shift : shift) : false;
			const flags = getMovementFlag(x, y, walk);
			// apply server-provided speed multiplier if present (default 1)
			// apply optional server-specified speed multiplier
		const speed = flagsToSpeed(flags) * (player.speedMultiplier || 1);
			const vx = vec.x * speed;
			const vy = vec.y * speed;

			if (BETA) {
				input.disableArrows = false;
			}

			if (player.vx !== vx || player.vy !== vy) {
				if (vx === 0) {
					player.x = roundPositionX(player.x) + 0.5 / tileWidth;
				}

				if (vy === 0) {
					player.y = roundPositionY(player.y) + 0.5 / tileHeight;
				}

				const time = (last - this.connectedTime) >>> 0;
				const [a, b, c, d, e] = encodeMovement(player.x, player.y, dir, flags, time, camera);
				server.move(a, b, c, d, e);
				moved = true;
				this.resizedCamera = false;
			}

			if ((vx || vy) && (isPonySitting(player) || isPonyLying(player))) {
				player.state = setPonyState(player.state, EntityState.PonyStanding);
			}

			updateEntityVelocity(this.map, player, vx, vy);

			const facingRight = isFacingRight(player);
			const right = isMovingRight(vx, facingRight);

			if (facingRight !== right) {
				player.state = setFlag(player.state, EntityState.FacingRight, right);
				player.state = setFlag(player.state, EntityState.HeadTurned, false);
				this.rightOverride = right;
			}

			updateCamera(camera, player, this.map);

			const scale = this.getPixelScale();
			const hover = screenToWorld(camera, point(input.pointerX / scale, input.pointerY / scale));

			if (input.usingTouch && !input.wasPressed(Key.TOUCH_CLICK) && !input.isPressed(Key.TOUCH)) {
				hover.x = -1;
				hover.y = -1;
			}

			this.hover = hover;
			const pointing = input.pointerX >= 0 && !(hover.x === -1 && hover.y === -1);
			this.socket?.client?.modes?.channel?.point?.(pointing ? hover : undefined);
			if (this.requestedTool && (player.hold === this.requestedTool.type || this.time >= this.requestedTool.until))
				this.requestedTool = undefined;
			const held = this.heldBuildTool;
			input.dragToBuild = this.canBuild && (held === saw.type || held === shovel.type && !this.floorArea);
			const touching = input.usingTouch && input.dragToBuild;
			const released = touching ? input.wasPressed(Key.TOUCH_CLICK) : !input.isPressed(Key.MOUSE_BUTTON1);
			const cancelled = touching && !input.isPressed(Key.TOUCH) && !released;
			const startTouch = touching && input.wasPressed(Key.TOUCH) && !cancelled;
			const finishTouch = touching && released && !!(this.wallStart || this.floorStart);
			if (this.wallStart) {
				if (held !== saw.type || !this.canBuild || cancelled) this.wallStart = undefined;
				else if (released) this.finishWall();
			}
			if (this.floorStart) {
				if (held !== changeTileTool.type || !this.canBuild || cancelled) this.floorStart = undefined;
				else if (released && (!input.usingTouch || touching)) this.finishFloor();
			}

			if (this.fullyLoaded) {
				if (hasFlag(this.map.flags, MapFlags.EditableEntities)) {
					if (held === removeEntitiesTool.type ||
						(held === placeEntitiesTool.type && this.buildMode !== 'place' && !this.moveId)) {
						this.highlightEntity = pickEntities(this.map, hover, true, false, true)[0];
					} else if (held === placeEntitiesTool.type) {
						if (!isOutsideMap(hover.x, hover.y, this.map)) {
							const { type } = placeableEntities[this.placeEntity];
							const { x, y } = hover;
							const area = this.map.editableArea;
							if (!area || (x >= area.x && y >= area.y && x < area.x + area.w && y < area.y + area.h)) {
								const options = this.finish;
								this.highlightEntity = createAnEntity(type, 0, x, y, options, this.paletteManager, this);
							}
						}
					}
				}

				if (!finishTouch && (startTouch || input.wasPressed(Key.MOUSE_BUTTON1) || input.wasPressed(Key.TOUCH_CLICK))) {
					this.buildHintUntil = 0;
					const pickedEntities = pickEntities(this.map, hover, shift, this.mod);
					const pickedEntity = pickedEntities[(pickedEntities.indexOf(this.selected!) + 1) % pickedEntities.length];
					const holdingRemoveTool = held === removeEntitiesTool.type;
					const holdingPlaceTool = held === placeEntitiesTool.type;
					const editableMap = hasFlag(this.map.flags, MapFlags.EditableEntities);
					const holdingTool = holdingRemoveTool || holdingPlaceTool ||
						held === changeTileTool.type || held === toggleWallsTool.type;

					if (BETA && this.editor.selectingEntities) {
						editorSelectEntities(this, hover, shift);
					} else if (held === shovel.type && hasFlag(this.map.flags, MapFlags.EditableTiles)) {
						if (shift) this.sampleFloor(hover);
						else if (this.floorStart) this.finishFloor();
						else {
							this.floorStart = { x: Math.floor(hover.x), y: Math.floor(hover.y) };
							if (released && (!input.usingTouch || touching)) this.finishFloor();
						}
					} else if (held === saw.type && hasFlag(this.map.flags, MapFlags.EditableWalls)) {
						if (shift) this.sampleWall(hover);
						else {
							this.eraseStroke = this.removeWalls || input.isPressed(Key.CTRL);
							this.wallStart = hover;
							if (released) this.finishWall();
						}
					} else if (pickedEntity && (!holdingTool || !editableMap || hasFlag(pickedEntity.flags, EntityFlags.IgnoreTool))) {
						if (pickedEntity.type === PONY_TYPE) {
							const pony = pickedEntity as Pony;
							if (!this.socket?.client?.modes?.channel?.interactPony?.(pony)) this.select(pony);
						} else if (entityInRange(pickedEntity, player)) {
							server.interact(pickedEntity.id);
						}
					} else if (!(holdingTool && editableMap) && this.socket?.client?.modes?.channel?.aim?.(hover)) {
						// The active mode consumed this click or tap.
						this.lastEyeClickTime = 0;
					// Check if clicking on empty area to close profile
					} else if (this.selected && distanceXY(player.x, player.y, hover.x, hover.y) >= TILE_CHANGE_RANGE) {
						this.select(undefined);
					// фича, которая делает взгляд только на дабл-клик
					} else if (!(holdingTool && editableMap) && distanceXY(player.x, player.y, hover.x, hover.y) < TILE_CHANGE_RANGE) {
						const nowClick = performance.now();
						const isDouble = this.lastEyeClickTime > 0 && (nowClick - this.lastEyeClickTime) < 350;
						if (isDouble) {
							const { x: headX, y: headY } = this.getHeadLookAnchor(player);
							const iris = this.getLookIrisFromHeadDelta(hover.x - headX, hover.y - headY);
							this.setIris(iris);
						} else if (this.selected) {
							// Close profile on any click near self if not double-clicking
							this.select(undefined);
						}
						this.lastEyeClickTime = nowClick;
					} else if (holdingRemoveTool && this.highlightEntity && editableMap) {
						const id = this.highlightEntity.id;
						this.send(server => server.actionParam(Action.RemoveEntity, id));
					} else if (holdingPlaceTool && this.highlightEntity && editableMap) {
						this.buildObject(this.highlightEntity);
					} else if (this.selected) {
						this.select(undefined);
					} else if (hasFlag(this.map.flags, MapFlags.EdibleGrass)) {
						const tile = getTile(this.map, hover.x, hover.y);

						if (isValidTile(tile) && distanceXY(player.x, player.y, hover.x, hover.y) < TILE_CHANGE_RANGE) {
							const x = hover.x | 0;
							const y = hover.y | 0;
							let type = tile === TileType.Grass ? TileType.Dirt : TileType.Grass;
							server.changeTile(x, y, type);
						}
					} else if (DEVELOPMENT && this.engine === Engine.LayeredTiles && this.editor.elevation) {
						const value = getElevation(this.map, hover.x, hover.y);
						setElevation(this.map, hover.x, hover.y, clamp(this.editor.elevation === 'up' ? value + 1 : value - 1, 0, 10));
					}
				}

				if (this.player && input.wheelY) {
					if (input.isPressed(Key.SHIFT)) {
						if (hasFlag(this.map.flags, MapFlags.EditableEntities)) {
							this.resetBuildMode();
							const action = input.wheelY < 0 ? Action.SwitchTool : Action.SwitchToolRev;
							this.send(server => server.action(action));
						}
					} else {
						if (held === placeEntitiesTool.type) {
							this.changePlaceEntity(input.wheelY < 0);
						} else if (held === changeTileTool.type) {
							this.changePlaceTile(input.wheelY < 0);
						} else if (held === saw.type && this.builder) {
							this.builder.cycleWall(input.wheelY < 0);
						}
					}
				}

				const isHeadTurned = hasFlag(player.state, EntityState.HeadTurned);
				const isHeadFacingRight = right ? !isHeadTurned : isHeadTurned;

				if (((input.axis2X < 0 && isHeadFacingRight) || (input.axis2X > 0 && !isHeadFacingRight))) {
					if (server.action(Action.TurnHead) as any) {
						player.state = (player.state) ^ EntityState.HeadTurned;
					}
				}

				// взгляд по numpad
				if (input.wasPressed(Key.NUMPAD_4)) this.setIrisFromZone(-1, 0);
				if (input.wasPressed(Key.NUMPAD_6)) this.setIrisFromZone(1, 0);
				if (input.wasPressed(Key.NUMPAD_8)) this.setIrisFromZone(0, -1);
				if (input.wasPressed(Key.NUMPAD_2)) this.setIrisFromZone(0, 1);
				if (input.wasPressed(Key.NUMPAD_7)) this.setIrisFromZone(-1, -1);
				if (input.wasPressed(Key.NUMPAD_9)) this.setIrisFromZone(1, -1);
				if (input.wasPressed(Key.NUMPAD_1)) this.setIrisFromZone(-1, 1);
				if (input.wasPressed(Key.NUMPAD_3)) this.setIrisFromZone(1, 1);
				if (input.wasPressed(Key.NUMPAD_5)) this.setIris(Iris.Forward);

				// эффекты на numpad
				if (input.wasPressed(Key.NUMPAD_0)) this.setExpressionEffect(ExpressionExtra.Zzz);
				if (input.wasPressed(Key.DECIMAL)) this.setExpressionEffect(ExpressionExtra.Hearts);
				if (input.wasPressed(Key.ADD)) this.setExpressionEffect(ExpressionExtra.Blush);
				if (input.wasPressed(Key.DIVIDE)) this.setExpressionEffect(ExpressionExtra.Cry);
				if (input.wasPressed(Key.MULTIPLY)) this.setExpressionEffect(ExpressionExtra.Tears);
			}
		}

		if (player) {
			const safe = hasFlag(this.worldFlags, WorldStateFlags.Safe);
			updateEntities(this, this.time, delta, safe);
			savePlayerPosition();
		}

		if (this.changedScale) {
			this.changedScale = false;
			this.resizedCamera = true;

			if (player) {
				centerCameraOn(camera, player);
			}
		}

		if (player) {
			updateCamera(camera, player, this.map);
		}

		if (this.resizedCamera) {
			server.updateCamera(camera.x, camera.y, camera.w, camera.h);
			this.resizedCamera = false;
		}

		if (player) {
			updateEntitiesCoverLifted(this.map, player, !!this.settings.account.seeThroughObjects, delta);
			updateEntitiesWithNames(this.map, this.hover, player);
			updateEntitiesTriggers(this.map, player, this);
		}

		input.end();

		if (this.nextFriendsCRC < now && this.model.friends) {
			this.send(server => server.actionParam(Action.FriendsCRC, this.model.computeFriendsCRC()));
			this.nextFriendsCRC = now + 15 * MINUTE;
		}

		const threshold = Date.now() - 10 * SECOND;

		for (let i = this.incompleteSays.length - 1; i >= 0; i--) {
			if (this.incompleteSays[i].time < threshold) {
				this.incompleteSays.splice(i, 1);
			}
		}

		this.updateSocketStats(delta);
		TIMING && timeEnd();

		if (DEVELOPMENT && LOG_POSITION) {
			if (this.player) {
				this.positions.push({ x: this.player.x, y: this.player.y, moved });
			}
		}
	}
	private updateSocketStats(delta: number) {
		this.timeSize += delta;

		if (this.timeSize > 1) {
			this.sent = 8 * this.socket!.sentSize / this.timeSize / 1024;
			this.recv = 8 * this.socket!.receivedSize / this.timeSize / 1024;
			this.socket!.sentSize = 0;
			this.socket!.receivedSize = 0;
			this.timeSize = 0;
		}
	}
	/** Toggle the player perspective and clear privileged diagnostics when entering it. */
	setPlayerView(player: boolean) {
		this.model.setPlayerView(player);
		if (player) this.scriptReport = undefined;
		this.mod = this.model.isMod;
		this.selected = undefined;
		this.editor.selectedEntities.length = 0;
		this.editor.selectingEntities = this.editor.customLight = false;
		this.editor.elevation = this.editor.special = '';
		this.drawOptions.showColliderMap = false;
		this.debug.showRegions = false;
		this.resetBuildMode();
		if (this.player) this.player.vx = this.player.vy = 0;
	}
	/** Apply the initial server environment or a later world change. */
	setWorldState(state: WorldState, initial: boolean) {
		this.worldState = state;
		this.holiday = state.holiday;
		this.worldFlags = state.flags;
		const env = this.map.state.environment;
		if (initial || this.season !== (env && env.season || state.season)) this.applyMapSeason();
		initFeatureFlags(state.featureFlags);
		if (initial && state.featureFlags.localDebug && hasRole(this.model.account, 'owner')) {
			this.ownerTools = new OwnerTools(this, this.zone);
			this.ownerTools.publish();
		}

		const now = performance.now();
		if (initial) this.baseTime = state.time - now;
		this.environmentClock.sync(now, env, state, initial);

		if (this.model.friends) {
			for (const friend of this.model.friends) {
				friend.actualName = filterEntityName(this, friend.name, friend.nameBad) || '';
			}
		}
	}
	/** Install the pony controlled by this client. */
	setPlayer(player: Pony) {
		this.player = player;
		centerCameraOn(this.camera, player);
		// Chat can arrive with the first snapshot, before a render frame updates the visible bounds.
		updateCamera(this.camera, player, this.map);
		this.send(server => server.loaded());
	}
	/** Read diagnostics for the current graphics backend. */
	graphicsStats() {
		const l = this.lighting;
		return {
			time: this.mapTime, season: this.season, quality: this.settings.browser.graphicsQuality,
			entities: this.entitiesDrawn, lights: this.lightEntitiesDrawn, sprites: this.lightSpriteEntitiesDrawn,
			enhanced: l && { projected: l.projected.size, emitters: l.emitters, masks: l.masks,
				spans: l.spans, rebuilds: l.rebuilds, hits: l.hits, direction: l.sky.x, strength: l.sky.strength },
		};
	}
	/** Read the local environment clock for the active map. */
	get mapTime() {
		return this.environmentClock.read(performance.now());
	}
	/** Apply the map override or world season and refresh seasonal lighting. */
	applyMapSeason() {
		const env = this.map.state.environment;
		this.season = env && env.season || (this.worldState ? this.worldState.season : Season.Summer);
		this.environmentClock.lightData = createLightData(this.season);
		// Palette coordinates are assigned at commit, before any draw call.
		const season = this.surfaceSeason;
		for (const e of this.map.entitiesDrawable) if (e.prepareSeason) e.prepareSeason(season);
		if (this.highlightEntity && this.highlightEntity.prepareSeason) this.highlightEntity.prepareSeason(season);
		const frozen = this.map.type === MapType.Island && this.season === Season.Winter && this.map.defaultTile === TileType.Water;
		this.bg = colorToFloatArray(getTileColor(frozen ? TileType.Ice : this.map.defaultTile, this.surfaceSeason));
		this.minimap = undefined;
		this.updateTileSets();
	}
	/** Initialize local resources for the current map. */
	setupMap() {
		this.audio.hooves.stop();
		this.lighting = undefined;
		this.environmentClock.sync(performance.now(), this.map.state.environment, undefined, true);
		this.requestedTool = undefined;
		this.input.dragToBuild = false;
		this.resetBuildMode();
		this.applyMapSeason();
		this.audio.initTracks(this.season, this.holiday, this.map.type);
		this.audio.playOrSwitchToRandomTrack();
	}
	/** Use spring for houses and caves and the current season elsewhere. */
	get surfaceSeason() {
		return this.map.type === MapType.House || this.map.type === MapType.Cave ? Season.Spring : this.season;
	}
	private updateTileSets() {
		this.tileSets = updateTileSets(this.paletteManager, this.tileSets, this.surfaceSeason, this.map.type);
	}
	/** Render the current frame to the game canvas. */
	draw() {
		redrawActionButtons(this.actionsChanged);
		this.actionsChanged = false;

		if (!this.webgl)
			return;

		if (this.webgl.gl.isContextLost()) {
			DEVELOPMENT && console.warn('Context is lost');
			return;
		}

		// start frame
		const now = performance.now();

		if ((now - this.lastDraw) < this.frameDelay) {
			return;
		}

		this.frames++;

		if ((now - this.lastFps) > 1000) {
			this.drawFps = this.frames * 1000 / (now - this.lastFps);
			this.frames = 0;
			this.lastFps = now;
		}

		this.lastDraw = now;

		// draw
		const { gl, frameBuffer, frameBuffer2, spriteBatch, paletteBatch, palettes,
			paletteShader, spriteShader, spriteShaderWithColor } = this.webgl;

		TIMING && timeStart('draw');

		TIMING && timeStart('draw init');
		let lightColor = WHITE;
		let shadowColor = 0;

		if (this.map.type === MapType.Cave) {
			lightColor = CAVE_LIGHT;
			shadowColor = CAVE_SHADOW;
		} else {
			lightColor = this.environmentClock.light(now);
			shadowColor = this.environmentClock.shadow(now);
		}

		if (BETA && this.editor.customLight) {
			lightColor = parseColor(this.editor.lightColor);
			shadowColor = this.shadowColor;
		}

		const camera = this.camera;
		const width = camera.w;
		const height = camera.h;
		const channel = this.socket?.client?.modes?.channel;
		const ratio = integerPixelRatio();
		const actualScale = this.scale * ratio;
		const bg = this.bg;

		colorToExistingFloatArray(light, lightColor);

		const drawOptions = this.drawOptions;
		drawOptions.gameTime = this.time;
		drawOptions.lightColor = lightColor;
		drawOptions.shadowColor = shadowColor;
		drawOptions.drawHidden = this.mod;
		drawOptions.season = this.surfaceSeason;
		drawOptions.tallWalls = !!(this.map.state.environment && this.map.state.environment.tall);

		if (DEVELOPMENT) {
			drawOptions.debug = this.debug;
		}

		if (DEVELOPMENT || BETA) {
			drawOptions.engine = this.engine;
		}

		ortho(this.fboMatrix, 0, gl.drawingBufferWidth / actualScale, gl.drawingBufferHeight / actualScale, 0, 0, 1000, false);
		TIMING && timeEnd();

		TIMING && timeStart('ensureAllVisiblePon...');
		ensureAllVisiblePoniesAreDecoded(this.map, camera, this.paletteManager);
		TIMING && timeEnd();

		TIMING && timeStart('commit+invalidatePalettes');
		if (this.paletteManager.commit(gl)) {
			invalidatePalettes(this.map.entitiesDrawable);
		}
		TIMING && timeEnd();

		if (this.settings.browser.brightNight) {
			lerpColor(light, white, 0.3);
		}

		// you'd draw directly onto the screen only when there's no framebuffer
		// or the graphics is low and framebuffer size matches screen size

		TIMING && timeStart('initializeFrameBuffers');
		if (!this.webgl.failedFBO) {
			try {
				this.initializeFrameBuffers(this.webgl, width, height, this.settings.browser.graphicsQuality === GraphicsQuality.High);
			} catch {
				unbindFrameBuffer(gl);
				disposeFrameBuffer(gl, frameBuffer2);
				disposeFrameBuffer(gl, frameBuffer);
				this.webgl.failedFBO = true;
			}
		}
		const failedFBO = this.webgl.failedFBO;
		TIMING && timeEnd();

		const useDepthBuffer =
			!failedFBO && (this.settings.browser.graphicsQuality === GraphicsQuality.High) && !!frameBuffer!.depthStencilRenderbuffer;
		const useLighting = !failedFBO && (this.settings.browser.graphicsQuality !== GraphicsQuality.Low);
		const drawSceneDirectlyOntoScreen =
			failedFBO || (useLighting === false);

		drawOptions.useDepthBuffer = useDepthBuffer;
		const enhanced = setEnhanced(this.webgl, useLighting && this.settings.browser.enhancedLighting === true && !!this.player, useDepthBuffer);
		const lightShader = enhanced ? enhanced.light : this.webgl.lightShader;
		const mergeShader = enhanced ? enhanced.merge : this.webgl.mergeShader;
		if (enhanced) {
			if (!this.lighting) this.lighting = new Lighting();
			this.lighting.prepare(this.map, this.environmentClock.read(now), light, useDepthBuffer);
			drawOptions.lightColor = this.lighting.paneColor;
		} else {
			this.lighting = undefined;
		}

		let matrixTop = camera.actualY;
		let matrixBottom = camera.actualY + camera.h;
		if (!drawSceneDirectlyOntoScreen) {
			[matrixTop, matrixBottom] = [matrixBottom, matrixTop];
		}

		ortho(this.viewMatrix, camera.x, camera.x + camera.w, matrixBottom, matrixTop, 0, 1000, false);

		let mapDrawingColor = white;
		if (!useLighting) {
			mapDrawingColor = light;
			lerpColor(mapDrawingColor, white, 0.1); // adjust lighting for missing lights
		}

		const exposure = enhanced ? .5 : 1;
		gl.clearColor(bg[0] * exposure, bg[1] * exposure, bg[2] * exposure, bg[3]);
		gl.enable(gl.BLEND);
		gl.blendEquation(gl.FUNC_ADD);
		gl.depthFunc(gl.ALWAYS);

		if (drawSceneDirectlyOntoScreen) {
			this.lightEntitiesDrawn = this.lightSpriteEntitiesDrawn = 0;
			TIMING && timeStart('color -> screen');
			gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
			gl.clear(gl.COLOR_BUFFER_BIT);
			gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
			this.drawMap(this.webgl, this.map, this.viewMatrix, mapDrawingColor, drawOptions);
			TIMING && timeEnd();
		}
		else {
			// if (!isWebGL2(gl)) {
			// 	gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
			// 	gl.clear(gl.COLOR_BUFFER_BIT); // hack, doing this clear fixes black screen issues for some older devices
			// }

			let clearMask = gl.COLOR_BUFFER_BIT;
			if (useDepthBuffer) {
				gl.depthMask(true);
				clearMask |= gl.DEPTH_BUFFER_BIT;
			}

			TIMING && timeStart('color -> framebuffer');
			bindFrameBuffer(gl, frameBuffer!);
			gl.viewport(0, 0, frameBuffer!.width, frameBuffer!.height); // clearing the whole surface is preferable for most GPUs
			gl.clear(clearMask);
			gl.viewport(0, 0, width, height);
			this.drawMap(this.webgl, this.map, this.viewMatrix, mapDrawingColor, drawOptions);
			gl.depthMask(false);
			TIMING && timeEnd();

			if (useLighting && lightShader && mergeShader) {
				TIMING && timeStart('light -> fbo');
				bindFrameBuffer(gl, frameBuffer2!);
				gl.viewport(0, 0, frameBuffer2!.width, frameBuffer2!.height); // clearing the whole surface is preferable for most GPUs
				gl.clearColor(light[0], light[1], light[2], light[3]);
				gl.clear(gl.COLOR_BUFFER_BIT);
				gl.viewport(0, 0, width, height);
				gl.blendFunc(gl.ONE, gl.ONE);

				gl.useProgram(lightShader.program);
				gl.uniformMatrix4fv(lightShader.uniforms.transform, false, this.viewMatrix);
				gl.uniform4fv(lightShader.uniforms.lighting, white);
				spriteBatch.begin();
				if (this.lighting) this.lighting.drawWindows(spriteBatch);
				this.lightEntitiesDrawn = drawEntityLights(spriteBatch, this.map.entitiesLight, this.camera, drawOptions, this.lighting);
				channel?.lights?.(spriteBatch, now, this.lighting);
				spriteBatch.end();

				if (useDepthBuffer) {
					gl.depthFunc(gl.GEQUAL);
				}
				gl.useProgram(spriteShaderWithColor.program);
				gl.uniformMatrix4fv(spriteShaderWithColor.uniforms.transform, false, this.viewMatrix);
				gl.uniform2f(spriteShaderWithColor.uniforms.textureSize,
					normalSpriteSheet.texture!.width, normalSpriteSheet.texture!.height);
				bindTexture(gl, 0, normalSpriteSheet.texture);
				spriteBatch.begin();
				this.lightSpriteEntitiesDrawn = drawEntityLightSprites(spriteBatch, this.map.entitiesLightSprite, this.camera, drawOptions);
				spriteBatch.end();
				gl.depthFunc(gl.ALWAYS);
				if (isWebGL2(gl)) {
					(gl as WebGL2RenderingContext).invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH_ATTACHMENT]);
				}
				TIMING && timeEnd();

				TIMING && timeStart('color + lights -> screen');
				unbindFrameBuffer(gl);
				gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
				gl.disable(gl.BLEND);

				gl.useProgram(mergeShader.program);
				gl.uniformMatrix4fv(mergeShader.uniforms.transform, false, this.fboMatrix);
				gl.uniform2f(mergeShader.uniforms.textureSize, frameBuffer!.colorTexture.width, frameBuffer!.colorTexture.height);
				if (enhanced) gl.uniform3f(mergeShader.uniforms.ambient, light[0] * 2, light[1] * 2, light[2] * 2);
				bindTexture(gl, 0, frameBuffer!.colorTexture);
				bindTexture(gl, 1, frameBuffer2!.colorTexture);
				spriteBatch.begin();
				spriteBatch.drawImage(WHITE, 0, 0, width, height, 0, 0, width, height);
				spriteBatch.end();
				TIMING && timeEnd();
			}
			else {
				TIMING && timeStart('color framebuffer -> screen');
				unbindFrameBuffer(gl);
				gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
				gl.disable(gl.BLEND);

				gl.useProgram(spriteShader.program);
				gl.uniformMatrix4fv(spriteShader.uniforms.transform, false, this.fboMatrix);
				gl.uniform2f(spriteShader.uniforms.textureSize, frameBuffer!.colorTexture.width, frameBuffer!.colorTexture.height);
				bindTexture(gl, 0, frameBuffer!.colorTexture);
				spriteBatch.begin();
				spriteBatch.drawImage(WHITE, 0, 0, width, height, 0, 0, width, height);
				spriteBatch.end();
				TIMING && timeEnd();
			}
		}

		// ui -> screen
		gl.enable(gl.BLEND);
		gl.blendEquation(gl.FUNC_ADD);
		gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

		TIMING && timeStart('drawNames+drawChat');
		gl.useProgram(paletteShader.program);
		gl.uniformMatrix4fv(paletteShader.uniforms.transform, false, this.fboMatrix);
		gl.uniform4fv(paletteShader.uniforms.lighting, white);
		gl.uniform1f(paletteShader.uniforms.pixelSize, this.paletteManager.pixelSize);
		gl.uniform1f(paletteShader.uniforms.textureSize, 1.0 / paletteSpriteSheet.texture!.width);
		bindTexture(gl, 0, paletteSpriteSheet.texture);
		bindTexture(gl, 1, this.paletteManager.texture);
		paletteBatch.begin();

		if (this.highlightEntity && this.highlightEntity.draw) {
			const blocked = !this.highlightEntity.id && !fitsBuildingArea(this.map, this.highlightEntity);
			ortho(this.viewMatrix, camera.x, camera.x + camera.w, camera.actualY + camera.h, camera.actualY, 0, 1000, false);
			gl.uniformMatrix4fv(paletteShader.uniforms.transform, false, this.viewMatrix);
			gl.uniform4fv(paletteShader.uniforms.lighting, blocked ? blockedBuildColor : highlightColor);
			this.highlightEntity.draw(paletteBatch, this.drawOptions);
			paletteBatch.flush();
			gl.uniformMatrix4fv(paletteShader.uniforms.transform, false, this.fboMatrix);
			gl.uniform4fv(paletteShader.uniforms.lighting, white);
		}

		if (channel?.effects) {
			paletteBatch.save();
			paletteBatch.translate(-camera.x, -camera.actualY);
			channel.effects(paletteBatch, now);
			paletteBatch.restore();
		}
		if (!this.hideText) {
			const preview = channel?.preview;
			if (preview) {
				paletteBatch.save();
				paletteBatch.translate(-camera.x, -camera.actualY);
				preview(paletteBatch, drawOptions.season);
				paletteBatch.restore();
			}
			drawPresence(paletteBatch, this.map.entitiesDrawable, this.player, this.camera, this.hover, palettes, this.settings.account);
			drawNames(
				paletteBatch, this.map.entitiesWithNames, this.player, this.party, this.camera, this.hover, this.mod, palettes);
			drawChat(
					paletteBatch, this.map.entitiesWithChat, this.camera, this.mod, palettes, this.hidePublicChat, this.hover);
		} else if (!this.loaded) {
			if (this.placeInQueue) {
				this.drawMessage(this.webgl, `Waiting in queue (${this.placeInQueue})`);
			} else {
				this.drawMessage(this.webgl, 'Loading...');
			}
		} else if (this.socket && (performance.now() - this.socket.lastPacket) > CONNECTION_ISSUE_TIMEOUT) {
			// this.drawMessage('Connection issues...');
		}

		if (BETA && this.debug.showInfo) {
			try {
				const scale = this.getPixelScale();
				const x = this.input.pointerX / scale + 5;
				const y = this.input.pointerY / scale;
				const height = getMapHeightAt(this.map, this.hover.x, this.hover.y, this.time);
				drawText(paletteBatch, `${height.toFixed(2)}`, fontSmallPal, BLACK, x, y);
			} catch (e) {
				const err: any = e as any;
				console.warn(err.message);
			}
		}

		if (this.canBuild && this.player && this.tileSets && !isOutsideMap(this.hover.x, this.hover.y, this.map)) {
			const sawHeld = this.heldBuildTool === saw.type;
			if (sawHeld || this.heldBuildTool === shovel.type) {
				const start = this.wallStart || this.hover;
				const section = wallSection(start, this.hover);
				const horizontal = section.type === TileType.WallH;
				const { x, y, w, h } = sawHeld ?
					{ ...section, w: horizontal ? section.length : 1, h: horizontal ? 1 : section.length } :
					this.floorSelection(this.floorStart || { x: Math.floor(this.hover.x), y: Math.floor(this.hover.y) });
				const left = toScreenX(x);
				const top = toScreenY(y);
				const width = w * tileWidth, height = h * tileHeight;
				const islandFloor = !sawHeld && this.map.type === MapType.Island;
				const area = islandFloor ? this.map.floorBounds : this.map.editableArea;
				let valid = x >= 0 && y >= 0 && x + w <= this.map.width && y + h <= this.map.height &&
					(islandFloor || w * h <= MAX_FLOOR_AREA) &&
					(area ? x >= area.x && y >= Math.floor(area.y) && x + w <= area.x + area.w && y + h <= area.y + area.h : islandFloor);
				if (sawHeld && this.map.type === MapType.House && area)
					valid = valid && (horizontal ? y > Math.floor(area.y) : x > area.x);
				const locked = !islandFloor && this.map.lockedTiles;
				const floors = !sawHeld && this.map.protectedFloors;
				if (valid && (locked || floors)) {
					for (let j = y; valid && j < y + h; j++) for (let i = x; i < x + w; i++) {
						const index = i + j * this.map.width;
						if ((locked && locked.has(index)) || (floors && floors.has(index))) valid = false;
					}
				}
				const remove = sawHeld && (this.wallStart ? this.eraseStroke : this.removeWalls || this.input.isPressed(Key.CTRL));
				const outline = !valid || remove ? 0xff5454ff : WHITE;
				paletteBatch.save();
				paletteBatch.translate(-this.camera.x, -this.camera.actualY);
				paletteBatch.globalAlpha = .55;
				if (sawHeld) {
					const tall = isTallWall(this.wall.height, !!drawOptions.tallWalls);
					for (let i = 0; i < section.length; i++) {
						const sx = left + (horizontal ? i * tileWidth : 0);
						const sy = top + (horizontal ? 0 : i * tileHeight);
						if (remove || !valid) paletteBatch.drawRect(outline, sx - 3, sy - 3, horizontal ? 32 : 6, horizontal ? 6 : 24);
						else {
							drawWall(paletteBatch, this.wall, horizontal ? 16 : 17, sx + (horizontal ? 16 : 0),
								sy + (horizontal ? 3 : 12), tall, drawOptions.season);
							if (this.wall.material < 2) drawWall(paletteBatch, this.wall, 4, sx, sy + 3, tall, drawOptions.season);
						}
					}
					if (valid && !remove && this.wall.material < 2)
						drawWall(paletteBatch, this.wall, 1, left + (horizontal ? width : 0), top + (horizontal ? 0 : height) + 3, tall, drawOptions.season);
				} else {
					const type = this.floorType;
					const finish = floorFinishes[type];
					if (!valid || w * h > 1) paletteBatch.drawRect(outline, left, top, width, height);
					else if (finish) drawFloor(paletteBatch, finish, left, top, 15, drawOptions.season);
					else {
						const set = this.tileSets[type === TileType.Water ? 2 : type === TileType.Ice ? 8 :
							type === TileType.Wood ? 3 : type === TileType.Stone || type === TileType.Stone2 ? type : 1];
						paletteBatch.drawSprite(set.sprites[type === TileType.Dirt ? TILE_MAP_MAP[47] : 0], WHITE, set.palette, left, top);
					}
					paletteBatch.globalAlpha = 1;
					paletteBatch.drawRect(outline, left - 1, top - 1, width + 2, 1);
					paletteBatch.drawRect(outline, left - 1, top + height, width + 2, 1);
					paletteBatch.drawRect(outline, left - 1, top, 1, height);
					paletteBatch.drawRect(outline, left + width, top, 1, height);
				}
				paletteBatch.restore();

				if (this.time < this.buildHintUntil && !this.input.usingTouch && !(this.builder && this.builder.popup)) {
					const text = tools.find(t => t.type === this.heldBuildTool)!.text;
					const { w, h } = measureText(text, fontPal);
					const px = left - this.camera.x, py = top - this.camera.actualY;
					const dx = px + 48 + w < this.camera.w - 4 ? px + 48 : px - w - 32;
					const dy = Math.min(py - h, Math.floor((this.camera.h - h) / 2));
					if (dx >= 4 && dy >= 4) {
						paletteBatch.drawRect(0x121419aa, dx - 4, dy - 4, w + 8, h + 8);
						drawText(paletteBatch, text, fontPal, 0xffffffcc, dx, dy, { palette: palettes.mainFont.white });
					}
				}
			}
		}

		paletteBatch.end();
		TIMING && timeEnd();

		gl.useProgram(spriteShaderWithColor.program);
		gl.uniformMatrix4fv(spriteShaderWithColor.uniforms.transform, false, this.fboMatrix);

		if (((BETA && this.debug.showRegions) || (this.ownerTools && this.ownerTools.regions)) && this.player) {
			gl.uniform2f(spriteShaderWithColor.uniforms.textureSize,
				normalSpriteSheet.texture!.width, normalSpriteSheet.texture!.height);
			bindTexture(gl, 0, normalSpriteSheet.texture);
			spriteBatch.begin();
			drawDebugRegions(spriteBatch, this.map, this.player, this.camera);
			spriteBatch.end();
		}

		if (this.showLookClickZones && this.player) {
			gl.uniform2f(spriteShaderWithColor.uniforms.textureSize,
				normalSpriteSheet.texture!.width, normalSpriteSheet.texture!.height);
			bindTexture(gl, 0, normalSpriteSheet.texture);
			spriteBatch.begin();

			const anchor = this.getHeadLookAnchor(this.player);
			const cx = toScreenX(anchor.x) - this.camera.x;
			const cy = toScreenY(anchor.y) - this.camera.actualY;
			const zoneSize = 12;
			const centerZoneSize = 28;
			const zoneStepX = 15;
			const zoneStepY = 13;
			const currentIris = this.getCurrentLookIris(this.player);

			for (let iy = -1; iy <= 1; iy++) {
				for (let ix = -1; ix <= 1; ix++) {
					const zoneIris = this.getLookIrisFromZone(ix, iy);
					const isCenter = ix === 0 && iy === 0;
					const isActive = zoneIris === currentIris;
					const size = isCenter ? centerZoneSize : zoneSize;
					const color = isActive ? 0x33ff33cc : (isCenter ? 0x33aaff88 : 0xffffff55);
					spriteBatch.drawRect(
						color,
						Math.round(cx + ix * zoneStepX - size * 0.5),
						Math.round(cy + iy * zoneStepY - size * 0.5),
						size,
						size,
					);
				}
			}

			spriteBatch.end();
		}

		const showFPS = !!this.settings.browser.showFps;
		const showHelp = BETA && this.input.isPressed(Key.F1);
		const showPalette = DEVELOPMENT && this.debug.showPalette;
		const showAdditionalStats = false;

		if (showFPS || showHelp || showPalette || showAdditionalStats) {
			// 1 to 1 pixel scale drawing
			TIMING && timeStart('showFps');
			const scale = 2;
			ortho(this.fboMatrix, 0, gl.drawingBufferWidth / ratio, gl.drawingBufferHeight / ratio, 0, 0, 1000, false);
			gl.uniformMatrix4fv(spriteShaderWithColor.uniforms.transform, false, this.fboMatrix);
			gl.uniform2f(spriteShaderWithColor.uniforms.textureSize,
				normalSpriteSheet.texture!.width, normalSpriteSheet.texture!.height);
			bindTexture(gl, 0, normalSpriteSheet.texture);
			spriteBatch.begin();
			spriteBatch.save();
			spriteBatch.scale(scale, scale);

			if (showFPS) {
				drawOutlinedText(spriteBatch, this.drawFps.toFixed(), fontSmall, WHITE, BLACK, 2, 2);

				if (this.timingsText) {
					const size = measureText(this.timingsText, fontMono);
					spriteBatch.drawRect(0x000000aa, 2, 26, 220, size.h + 8);
					drawText(spriteBatch, this.timingsText, fontMono, WHITE, 2, 30);
				}
			}

			if (BETA && showHelp) {
				let y = 25;

				for (const shortcut of this.debugShortcuts) {
					drawOutlinedText(spriteBatch, shortcut, font, WHITE, BLACK, 5, y);
					y += 10;
				}
			}

			if (showAdditionalStats) {
				const width = gl.drawingBufferWidth / (ratio * scale);
				const text =
					`entities ${this.entitiesDrawn}/${this.map.entitiesDrawable.length}\n` +
					`light enitities ${this.lightEntitiesDrawn}/${this.map.entitiesLight.length}\n` +
					`light sprite entities ${this.lightSpriteEntitiesDrawn}/${this.map.entitiesLightSprite.length}`;
				const size = measureText(text, fontMono);
				const x = width - Math.max(160, size.w);
				const y = 26;
				spriteBatch.drawRect(0x000000aa, x, y, 150, size.h + 10);
				drawText(spriteBatch, text, fontMono, WHITE, x + 5, y + 5);
			}

			spriteBatch.restore();
			spriteBatch.end();

			if (DEVELOPMENT && showPalette) {
				const paletteTexture = this.paletteManager.texture!;
				const { width, height } = paletteTexture;

				gl.uniform2f(spriteShaderWithColor.uniforms.textureSize,
					normalSpriteSheet.texture!.width, normalSpriteSheet.texture!.height);
				bindTexture(gl, 0, normalSpriteSheet.texture);
				spriteBatch.begin();
				spriteBatch.drawRect(0x00000066, 20, 20, width, height);
				spriteBatch.end();

				gl.uniform2f(spriteShaderWithColor.uniforms.textureSize, width, height);
				bindTexture(gl, 0, paletteTexture);
				spriteBatch.begin();
				spriteBatch.drawImage(WHITE, 0, 0, width, height, 20, 20, width, height);
				spriteBatch.end();
			}

			TIMING && timeEnd();
		}

		bindTexture(gl, 0, undefined);
		bindTexture(gl, 1, undefined);
		gl.useProgram(null);

		TIMING && timeEnd();
		this.updateStatsText();

		TIMING && timeStart('messageQueue');
		while (this.messageQueue.length) {
			this.onMessage.next(this.messageQueue.shift()!);
		}
		TIMING && timeEnd();

		TIMING && timeStart('onFrame');
		this.onFrame.next();
		TIMING && timeEnd();
	}
	private drawMessage({ paletteBatch, palettes }: WebGL, message: string) {
		drawFullScreenMessage(paletteBatch, this.camera, message, palettes.mainFont.white);
	}
	private drawMap(webgl: WebGL, map: WorldMap, viewMatrix: Matrix4, lighting: Float32Array, options: DrawOptions) {
		const { gl, paletteBatch, paletteShader, paletteShaderWithDepth } = webgl;

		const mapPaletteShader = webgl.enhanced ? webgl.enhanced.palette : options.useDepthBuffer ? paletteShaderWithDepth : paletteShader;

		TIMING && timeStart('drawMap');
		if (this.tileSets && this.player) {
			gl.useProgram(mapPaletteShader.program);
			if (this.lighting) {
				const sky = this.lighting.sky;
				if (map.type === MapType.Cave) gl.uniform4f(mapPaletteShader.uniforms.sun, 0, 0, 0, 1);
				else gl.uniform4f(mapPaletteShader.uniforms.sun, sky.x, sky.elevation, sky.night ? -sky.strength : sky.strength, sky.daylight);
				gl.uniform4f(mapPaletteShader.uniforms.scene, map.width * tileWidth, map.height * tileHeight,
					(map.tileTime / WATER_FPS) % (Math.PI * 20), options.season);
			}
			gl.uniformMatrix4fv(mapPaletteShader.uniforms.transform, false, viewMatrix);
			gl.uniform4fv(mapPaletteShader.uniforms.lighting, lighting);
			gl.uniform1f(mapPaletteShader.uniforms.pixelSize, this.paletteManager.pixelSize);
			gl.uniform1f(mapPaletteShader.uniforms.textureSize, 1.0 / paletteSpriteSheet.texture!.width);
			bindTexture(gl, 0, paletteSpriteSheet.texture);
			bindTexture(gl, 1, this.paletteManager.texture);
			paletteBatch.begin();
			this.entitiesDrawn = drawMap(
				paletteBatch, map, this.camera, this.player, options, this.tileSets, this.editor.selectedEntities, this.lighting,
				this.socket?.client?.modes?.channel?.ground);
			paletteBatch.end();
		}
		TIMING && timeEnd();
	}
	private updateCameraShift() {
		if (isMobile) {
			const isKeyboardOpen = !!document.activeElement && /input/i.test(document.activeElement.tagName);

			if (this.lastIsKeyboardOpen !== isKeyboardOpen) {
				DEVELOPMENT && log(`keyboard open ${isKeyboardOpen}`);
				this.lastIsKeyboardOpen = isKeyboardOpen;
			}

			if (isKeyboardOpen) {
				if (!this.cameraShiftOn && window.scrollY > 100) {
					this.cameraShiftOn = true;
					this.cameraShiftTarget = window.scrollY;

					if (DEVELOPMENT) {
						log(`shift camera ${this.cameraShiftTarget} (${this.windowHeight} - ${window.innerHeight}, ${window.scrollY})`);
					}
				}
			} else {
				if (this.cameraShiftOn && window.scrollY < 100) {
					this.cameraShiftOn = false;
					DEVELOPMENT && log(`unshift camera`);
				}
			}
		}
	}
	private resizeCanvas() {
		pixelRatioCache = getPixelRatio();
		const canvas = this.canvas;
		const ratio = pixelRatio();
		const rect = this.element!.getBoundingClientRect();
		this.windowWidth = rect.width;
		this.windowHeight = rect.height;
		let w = Math.ceil(this.windowWidth * ratio);
		let h = Math.ceil(this.windowHeight * ratio);

		while ((w % 12) !== 0) {
			w++;
		}

		while ((h % 12) !== 0) {
			h++;
		}

		if (canvas && w && h && (canvas.width !== w || canvas.height !== h || this.lastCanvasRatio !== ratio)) {
			canvas.width = w;
			canvas.height = h;
			canvas.style.width = `${w / ratio}px`;
			canvas.style.height = `${h / ratio}px`;
			this.lastCanvasRatio = ratio;
			this.resized = false;
			DEVELOPMENT && log(`scrollY: ${window.scrollY}`);
		}
	}
	private initializeFrameBuffers(
		webgl: WebGL, width: number, height: number, useDepthBuffer: boolean
	) {
		const { gl, frameBuffer, frameBuffer2 } = webgl;
		if (!frameBuffer || !frameBuffer2) {
			return;
		}

		useDepthBuffer = useDepthBuffer && !webgl.failedDepthBuffer;
		const hasDepth = frameBuffer.depthStencilRenderbuffer !== null;
		const isSizeChanged = width !== frameBuffer.width || height !== frameBuffer.height;
		const isDepthChanged = hasDepth !== useDepthBuffer;

		if (isSizeChanged || isDepthChanged) {
			const maxSize = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE);
			const isSizeTooBig = maxSize != null && (width > maxSize || height > maxSize);

			if (isSizeTooBig) {
				throw new Error('Framebuffer exceeds hardware limit');
			} else {
				disposeFrameBuffer(gl, frameBuffer);
				disposeFrameBuffer(gl, frameBuffer2);
				createFrameBuffer(gl, frameBuffer, width, height, useDepthBuffer, null);
				if (useDepthBuffer && !frameBuffer.depthStencilRenderbuffer) webgl.failedDepthBuffer = true;
				createFrameBuffer(gl, frameBuffer2, width, height, false, frameBuffer.depthStencilRenderbuffer);
			}
		}
	}
	private announce(announcement: string) {
		this.announcements.next(announcement);
	}
	/** Require a loaded player and the editable entities flag. Server restrictions still apply. */
	get canBuild() {
		return this.loaded && !!this.player && hasFlag(this.map.flags, MapFlags.EditableEntities);
	}
	private finishWall() {
		const section = wallSection(this.wallStart!, this.hover);
		this.wallStart = undefined;
		const style = this.eraseStroke ? null : this.wall;
		this.send(server => server.buildWall({ ...section, style }));
	}
	private sampleWall(hover: Point) {
		const { x, y, type } = wallSection(hover, hover);
		const vertical = type === TileType.WallV;
		const edge = this.map.entitiesDrawable.find(e => e.wallPart === (vertical ? 17 : 16) &&
			Math.floor(e.x) === x && Math.floor(e.y) === y);
		if (!edge) return;
		this.wall = { ...((edge.options && edge.options.wall) || plainWood) };
		this.removeWalls = false;
		if (this.builder) this.builder.syncSelection();
	}
	private sampleFloor(hover: Point) {
		const tile = getTile(this.map, Math.floor(hover.x), Math.floor(hover.y));
		const finish = floorFinishes[tile];
		const type = finish ? finish.type : tile;
		const index = houseTiles.findIndex(t => t.type === type);
		if (index < 0) return;
		const material = floorMaterials.find(t => t.type === type)!;
		this.placeTile = index;
		this.floorColor = Math.max(0, material.colors.findIndex((_, i) => floorId(type, i) === tile));
		if (this.builder) this.builder.syncSelection();
	}
	private floorSelection(start: { x: number; y: number; }) {
		const x = this.hover.x < 0 ? start.x : Math.floor(this.hover.x);
		const y = this.hover.y < 0 ? start.y : Math.floor(this.hover.y);
		return {
			x: Math.min(start.x, x), y: Math.min(start.y, y),
			w: Math.abs(start.x - x) + 1, h: Math.abs(start.y - y) + 1, type: this.floorType,
		};
	}
	private finishFloor() {
		const area = this.floorSelection(this.floorStart!);
		this.floorStart = undefined;
		if (area.w === 1 && area.h === 1) this.send(server => server.changeTile(area.x, area.y, area.type));
		else this.send(server => server.paintArea(area));
	}
	/** Reset the current building interaction. */
	resetBuildMode() {
		this.floorArea = false;
		this.wallStart = undefined;
		this.floorStart = undefined;
		this.removeWalls = false;
		this.moveId = undefined;
		this.buildMode = 'place';
	}
	/** Read the seasonal variant under the build cursor. */
	get hoveredBuildSeason() {
		const target = this.highlightEntity;
		if (target && placeableEntities.some(item => item.type === target.type && item.seasonal))
			return target.options && target.options.buildSeason || 0;
		return undefined;
	}
	/** Cycle the placement's seasonal variant. */
	nextBuildSeason(season?: Season, autumn?: boolean) {
		if (autumn && season === Season.Summer) return Season.Autumn;
		return season === Season.Summer || season === Season.Autumn ? Season.Winter : season === Season.Winter ? undefined : Season.Summer;
	}
	private buildObject({ x, y, type, id, options }: Entity) {
		const mode = this.buildMode;
		if (mode === 'place' || this.moveId) {
			const moveId = this.moveId;
			const finish = this.finish;
			this.send(server => server.actionParam(Action.PlaceEntity, { x, y, type, moveId, ...finish }));
			this.moveId = undefined;
			return;
		}

		const index = placeableEntities.findIndex(item => item.type === type);
		if (index === -1) return;
		const item = placeableEntities[index];
		const season = options && options.buildSeason;
		if (mode === 'rotate') {
			const count = directions(item);
			if (count) {
				const buildDirection = ((options && options.buildDirection || 0) + 1) % count;
				this.send(server => server.actionParam(Action.PlaceEntity, { x, y, type, moveId: id, buildDirection }));
			} else if (item.rotatedType) this.send(server => server.actionParam(Action.PlaceEntity,
				{ x, y, type: item.rotatedType, moveId: id }));
		} else if (mode === 'season') {
			if (item.seasonal) this.send(server => server.actionParam(Action.PlaceEntity,
				{ x, y, type, moveId: id, buildSeason: this.nextBuildSeason(season, item.autumn) || 0 }));
		} else if (mode === 'paint') {
			const { variant } = placeableEntities[index];
			if (!variant || (variant === 'small-crate' && options && (options.buildDirection || season))) return;
			if (variant === 'seat' || (options && options.buildColor)) {
				const buildColor = (options && options.buildColor || 0) % fabrics.length + 1;
				this.send(server => server.actionParam(Action.PlaceEntity, { x, y, type, moveId: id, buildColor }));
				return;
			}
			const colors = placeableEntities.filter(item => item.variant === variant);
			if (colors.length < 2) {
				if (hasFabric(variant)) this.send(server => server.actionParam(Action.PlaceEntity, { x, y, type, moveId: id, buildColor: 1 }));
				return;
			}
			const next = colors[(colors.indexOf(placeableEntities[index]) + 1) % colors.length];
			this.send(server => server.actionParam(Action.PlaceEntity, { x, y, type: next.type, moveId: id }));
		} else {
			this.selectPlaceEntity(index, season, options && options.buildColor, options && options.buildDirection);
			if (mode === 'move') {
				this.buildMode = 'move';
				this.moveId = id;
			}
		}
	}
	/** Advance the placement direction and wrap at the item's direction count. */
	rotatePlaceEntity() {
		const item = placeableEntities[this.placeEntity];
		const count = directions(item);
		if (count) {
			this.placeDirection = (this.placeDirection + 1) % count;
		} else if (item.rotatedType !== undefined) {
			this.placeEntity = placeableEntities.findIndex(option => option.type === item.rotatedType);
		} else {
			return;
		}
		if (this.builder) this.builder.syncSelection();
		this.playEffect('rotate');
	}
	/** Cycle the selected build object in either direction. */
	changePlaceEntity(reverse: boolean) {
		const count = placeableEntities.length;
		this.selectPlaceEntity((this.placeEntity + (reverse ? count - 1 : 1)) % count);
	}
	/** Reset build mode and choose a catalog index, season, color and direction. */
	selectPlaceEntity(index: number, season?: Season, color = 0, direction = 0) {
		this.resetBuildMode();
		this.placeEntity = index;
		this.placeSeason = season;
		this.placeColor = color;
		this.placeDirection = direction;
		if (this.builder) this.builder.syncSelection();
		const { name } = placeableEntities[index];
		const total = getSaysTime(name);
		addChatBubble(this.map, this.player!, { message: name, type: MessageType.System, total, timer: total, created: Date.now() });
	}
	/** Cycle the selected floor tile forward or backward. */
	changePlaceTile(reverse: boolean) {
		this.floorColor = 0;
		const index = floorMaterials.findIndex(f => f.type === houseTiles[this.placeTile].type);
		const count = floorMaterials.length;
		const next = floorMaterials[(index + count + (reverse ? -1 : 1)) % count];
		this.placeTile = houseTiles.findIndex(t => t.type === next.type);

		if (this.builder) this.builder.syncSelection();
		const { name } = houseTiles[this.placeTile];
		const total = getSaysTime(name);
		addChatBubble(this.map, this.player!, { message: name, type: MessageType.System, total, timer: total, created: Date.now() });
	}
	/** Persist the current debug flags in browser storage. */
	saveDebug() {
		this.storage.setJSON('debug', this.debug);
	}
	private updateStatsText() {
		const { gl, spriteBatch, paletteBatch } = this.webgl!;

		if ((performance.now() - this.lastStats) > SECOND) {
			TIMING && timingCollate();

			if (TIMING) {
				const timings = timingCollate();
				this.timingsText = timings
					.map(({ selfTime, selfPercent, totalPercent, count, name }) =>
						`${selfTime.toFixed(2).padStart(6)}ms` +
						`${selfPercent.toFixed(2).padStart(6)}%` +
						`${totalPercent.toFixed(2).padStart(6)}%` +
						`${count.toString().padStart(6)} ${name}`)
					.join('\n');
			}

			if (this.statsText) {
				let value = '';

				if (this.settings.browser.showStats) {
					const tris = spriteBatch.drawnTrisStats + paletteBatch.drawnTrisStats;
					const flush = paletteBatch.flushes;
					const sent = this.sent.toFixed();
					const recv = this.recv.toFixed();
					const drawn = this.entitiesDrawn;
					const total = this.map.entities.length;
					const ponies = this.map.entities.reduce((sum, e) => sum + (e.type === PONY_TYPE ? 1 : 0), 0);
					const extra = DEVELOPMENT ? `(${drawn}/${total}) ${tris} tris, ${flush} flush, ${this.audio.trackName}` : version;
					const gl2 = isWebGL2(gl) ? ' WebGL2' : '';
					const engine = this.engine === Engine.Default ? '' : Engine[this.engine].toUpperCase();
					const fps = this.drawFps.toFixed(0);
					const low = this.disableLighting ? ' LOW' : '';
					const extraStats = this.extraStats;
					const palSize = ` pal ${this.paletteManager.textureSize}`;
					const coords = this.player ? ` Your Cords: X${Math.round(this.player.x)} Y${Math.round(this.player.y)}` : '';
					value = `${extraStats}${engine} ${fps} fps ${sent}/${recv} kb/s ${ponies} ponies${coords} ${extra}${gl2}${low}${palSize}`.trim();
				}
				try {
					const parent = this.statsText && (this.statsText.parentElement || this.statsText.parentNode);
					const parentEl = parent instanceof HTMLElement ? parent : null;

					if (parentEl) {
						parentEl.style.right = '';
						parentEl.style.bottom = '';

						// Новое положение статы (вверху по центру)
						parentEl.style.position = 'absolute';
						parentEl.style.top = '8px';
						parentEl.style.left = '50%';
						parentEl.style.transform = 'translateX(-50%)';
						parentEl.style.textAlign = 'center';
						parentEl.style.pointerEvents = 'none';
						parentEl.style.zIndex = '9999';
					}
				} catch (e) {
					// fallback при ошибке
				}


				if (value !== this.statsTextValue) {
					this.statsText.nodeValue = value;
					this.statsTextValue = value;
				}
			}

			this.lastStats = performance.now();
			this.onClock.next(formatHourMinutes(this.mapTime));
		}

		TIMING && timeReset();

		spriteBatch!.drawnTrisStats = 0;
		spriteBatch!.flushes = 0;
		paletteBatch!.drawnTrisStats = 0;
		paletteBatch!.flushes = 0;
	}

	private setIris(iris: Iris) {
		if (!this.player) return;
		this.applyIrisToPlayer(this.player, iris);
	}

	private setIrisFromZone(ix: number, iy: number) {
		if (!this.player) return;
		const iris = this.getLookIrisFromZone(ix, iy);
		this.applyIrisToPlayer(this.player, iris);
	}

	private setExpressionEffect(extra: ExpressionExtra) {
		if (!this.player) return;
		const current = this.player.ponyState.expression;
		const next = current && current.extra === extra ? ExpressionExtra.None : extra;
		this.applyExtraToPlayer(this.player, next);
	}

	private getHeadLookAnchor(player: Pony) {
		const headPosition = getPonyHeadPosition(player.ponyState, 0, 0);
		const headTurnOffsetX = [0, 1, 1, 1, 1, 1, 0][clamp(player.ponyState.headTurn, 0, 6)];
		const headTurnOffsetY = [0, 0, 1, 1, 0, 0, 0][clamp(player.ponyState.headTurn, 0, 6)];
		const localHeadX = headPosition.x + headTurnOffsetX + 35.5;
		const mirroredHeadX = isFacingRight(player) ? -localHeadX : localHeadX;
		const centerX = player.x + toWorldX(mirroredHeadX);
		const centerY = player.y + toWorldY(headPosition.y + headTurnOffsetY + 42);

		return { x: centerX, y: centerY };
	}

	private getLookIrisFromHeadDelta(dx: number, dy: number): Iris {
		const centerZoneX = toWorldX(24);
		const centerZoneY = toWorldY(20);
		const ix = Math.abs(dx) <= centerZoneX ? 0 : (dx < 0 ? -1 : 1);
		const iy = Math.abs(dy) <= centerZoneY ? 0 : (dy < 0 ? -1 : 1);
		return this.getLookIrisFromZone(ix, iy);
	}

	private getLookIrisFromZone(ix: number, iy: number): Iris {
		const x = ix;

		if (x === 0 && iy === 0) return Iris.Forward;
		if (x === 1 && iy === 0) return Iris.Left;
		if (x === 1 && iy === -1) return Iris.UpLeft;
		if (ix === 0 && iy === -1) return Iris.Up;
		if (x === -1 && iy === -1) return Iris.UpRight;
		if (x === -1 && iy === 0) return Iris.Right;
		if (ix === 0 && iy === 1) return Iris.Down;
		if (x === -1 && iy === 1) return Iris.DownLeft;
		if (x === 1 && iy === 1) return Iris.DownRight;
		return Iris.Forward;
	}

	private getCurrentLookIris(player: Pony): Iris {
		const expression = player.ponyState.expression;
		if (!expression) {
			return this.lastLookIris;
		}

		return this.engineIrisToVisualIris(expression.leftIris);
	}

	private visualIrisToEngineIris(iris: Iris): Iris {
		return iris;
	}

	private engineIrisToVisualIris(iris: Iris): Iris {
		return iris;
	}

	private getBaseEyeForLook(currentEye: Eye, rememberedEye: Eye | undefined): Eye {
		if (rememberedEye !== undefined && currentEye === adjustEyeForIris(rememberedEye, this.lastLookIris)) {
			return rememberedEye;
		}

		return currentEye;
	}

	private createExpressionWithIris(player: Pony, iris: Iris): Expression {
		const current = player.ponyState.expression;
		const info = player.palettePonyInfo;
		const currentLeft = current ? current.left :
			((info && info.eyeOpennessLeft !== undefined) ? info.eyeOpennessLeft : Eye.Neutral);
		const currentRight = current ? current.right :
			((info && info.eyeOpennessRight !== undefined) ? info.eyeOpennessRight : Eye.Neutral);
		const baseLeft = this.getBaseEyeForLook(currentLeft, this.lastLookBaseLeft);
		const baseRight = this.getBaseEyeForLook(currentRight, this.lastLookBaseRight);
		const left = adjustEyeForIris(baseLeft, iris);
		const right = adjustEyeForIris(baseRight, iris);

		this.lastLookBaseLeft = baseLeft;
		this.lastLookBaseRight = baseRight;

		if (current) {
			return { ...current, left, right, leftIris: iris, rightIris: iris };
		}

		const muzzle = (info && info.muzzle !== undefined) ? info.muzzle : Muzzle.Neutral;

		return {
			left,
			right,
			leftIris: iris,
			rightIris: iris,
			muzzle,
			extra: ExpressionExtra.None,
		};
	}

	private createExpressionWithExtra(player: Pony, extra: ExpressionExtra): Expression {
		const current = player.ponyState.expression;

		if (current) {
			if (extra === ExpressionExtra.Zzz) {
				return { ...current, left: Eye.Closed, right: Eye.Closed, extra };
			}

			if (hasFlag(current.extra, ExpressionExtra.Zzz) && !hasFlag(extra, ExpressionExtra.Zzz)) {
				const info = player.palettePonyInfo;
				const left = (info && info.eyeOpennessLeft) || Eye.Neutral;
				const right = (info && info.eyeOpennessRight) || Eye.Neutral;
				return { ...current, left, right, extra };
			}

			return { ...current, extra };
		}

		const info = player.palettePonyInfo;
		const left = extra === ExpressionExtra.Zzz ? Eye.Closed : ((info && info.eyeOpennessLeft) || Eye.Neutral);
		const right = extra === ExpressionExtra.Zzz ? Eye.Closed : ((info && info.eyeOpennessRight) || Eye.Neutral);
		const muzzle = (info && info.muzzle !== undefined) ? info.muzzle : Muzzle.Neutral;
		const iris = this.visualIrisToEngineIris(this.lastLookIris);

		return {
			left,
			right,
			leftIris: iris,
			rightIris: iris,
			muzzle,
			extra,
		};
	}

	private applyIrisToPlayer(player: Pony, iris: Iris) {
		const engineIris = this.visualIrisToEngineIris(iris);
		const newExpr = this.createExpressionWithIris(player, engineIris);
		const encoded = encodeExpression(newExpr);

		this.lastLookIris = iris;
		player.ponyState.expression = newExpr;
		player.expr = encoded;
		this.send(server => server.expression(encoded));
		this.onActionsUpdate.next();
	}

	private applyExtraToPlayer(player: Pony, extra: ExpressionExtra) {
		const newExpr = this.createExpressionWithExtra(player, extra);
		const encoded = encodeExpression(newExpr);

		this.lastLookBaseLeft = undefined;
		this.lastLookBaseRight = undefined;

		player.ponyState.expression = newExpr;
		player.expr = encoded;
		this.send(server => server.expression(encoded));
		this.onActionsUpdate.next();
	}
}

// Iris направления с вертикальной составляющей (вверх или вниз)
function irisHasVertical(iris: Iris): boolean {
	return iris === Iris.Up ||
		iris === Iris.Down ||
		iris === Iris.Down2 ||
		iris === Iris.UpLeft ||
		iris === Iris.UpRight ||
		iris === Iris.DownLeft ||
		iris === Iris.DownRight ||
		iris === Iris.DownLeft2 ||
		iris === Iris.DownRight2 ||
		iris === Iris.ShockedUp ||
		iris === Iris.ShockedDown ||
		iris === Iris.ShockedDown2 ||
		iris === Iris.ShockedUpLeft ||
		iris === Iris.ShockedUpRight ||
		iris === Iris.ShockedDownLeft ||
		iris === Iris.ShockedDownRight ||
		iris === Iris.ShockedDownLeft2 ||
		iris === Iris.ShockedDownRight2;
}

// Пары: [низкий (narrow), высокий (open)]
const EYE_VERTICAL_PAIRS: ReadonlyArray<[Eye, Eye]> = [
	[Eye.Neutral4, Eye.Neutral3],
	[Eye.Frown2,   Eye.Frown],
	[Eye.Sad4,     Eye.Sad3],
	[Eye.Angry2,   Eye.Angry],
];

// При взгляде вверх/вниз — расширить «низкий» глаз до «высокого» варианта,
// при взгляде в стороны/вперёд — вернуть обратно.
function adjustEyeForIris(eye: Eye, iris: Iris): Eye {
	const vertical = irisHasVertical(iris);
	if (vertical) {
		for (const [narrow, open] of EYE_VERTICAL_PAIRS) {
			if (eye === narrow) return open;
		}
	}
	return eye;
}
