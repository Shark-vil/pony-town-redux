import { compact, clamp } from 'lodash';
import { registerModeObjects } from '../modes/shared';
import {
	Entity, ServerFlags, EntityDescriptor, EntityOptions, CreateEntityMethod, EntityFlags, MixinEntity,
	EntityWorldState, defaultWorldState, InteractAction, Season, SignEntityOptions
} from './interfaces';
import { tileWidth, tileHeight, ENTITY_TYPE_LIMIT, PONY_TYPE } from './constants';
import { mixTrigger, mixInteract, mixMinimap, mixInteractAt } from './mixins';
import {
	collider, taperColliderSW, taperColliderNE, taperColliderSE, taperColliderNW, skewColliderNE, ponyColliders,
	ponyCollidersBounds, mixColliderRect, mixColliderRounded, mixColliders, skewColliderNW, triangleColliderNE,
	triangleColliderNW
} from './colliders';
import { times, hasFlag } from './utils';
import { rect } from './rect';
import { setNativeRange } from './entityUtils';
import { entityBounds } from '../generated/gameplay';
import { fabric, cabinet, seating, storageBox, upholstery } from './furniture';

const entities: EntityDescriptor[] = [];

export function createBaseEntity(type: number, id: number, x: number, y: number): Entity {
	return { id, type, x, y, z: 0, vx: 0, vy: 0, order: 0, state: 0, playerState: 0, flags: 0, timestamp: 0 };
}

const tileCollider = mixColliderRect(-tileWidth / 2, -tileHeight / 2, tileWidth, tileHeight);

export function createEntity(
	type: number, id: number, x: number, y: number, options: EntityOptions, worldState: EntityWorldState
): Entity {
	const descriptor = entities[type];

	if (!descriptor) {
		throw new Error(`Invalid entity type ${type}`);
	}

	const base = descriptor.create(createBaseEntity(type, id, x, y), options, worldState);
	if (options?.editor) {
		// Only the copy's Use binding determines whether it can be picked.
		base.options = { ...base.options, editor: options.editor };
		if (options.editor.use) base.flags |= EntityFlags.Interactive;
		else base.flags &= ~EntityFlags.Interactive;
		base.interactAction = undefined;
		base.interactBounds = undefined;
		base.interactRange = options.editor.range;
		if (options.editor.collision === 'block') tileCollider(base, options, worldState);
		if (options.editor.collision === 'pass') {
			base.flags &= ~EntityFlags.CanCollideWith;
			base.colliders = base.collidersBounds = undefined;
		}
	} else if (options?.nativeRange !== undefined) {
		setNativeRange(base, options.nativeRange);
	}
	return base;
}

// Registration order is part of the wire and save formats.
const keys: string[] = [];
const typesByKey = new Map<string, number>();

export function getEntityKeys(): readonly string[] {
	return keys;
}

function register(name: string, ...mixins: MixinEntity[]): CreateEntityMethod {
	if (entities.length >= ENTITY_TYPE_LIMIT) {
		throw new Error(`Exceeded entity limit of ${ENTITY_TYPE_LIMIT} with (${name})`);
	}

	if (typesByKey.has(name)) {
		throw new Error(`Entity name already registered (${name})`);
	}
	const type = entities.length;
	const bounds = entityBounds[name];
	// The production client historically exposes only the leaf-pile variant suffix.
	const typeName = DEVELOPMENT || SERVER ? name : name.startsWith('leafpile-') ? name.slice(-2) : '';
	keys.push(name);
	typesByKey.set(name, type);
	entities.push({
		type, typeName,
		create(base, options, world) {
			if (bounds) base.bounds = bounds;
			for (const apply of mixins) apply(base, options, world);
			return base;
		},
	});
	const method = (x: number, y: number, options: EntityOptions = {}, world: EntityWorldState = defaultWorldState) =>
		createEntity(type, 0, x, y, options, world);
	return Object.assign(method, { type, typeName });
}

export function getEntityTypeName(type: number): string {
	return entities[type].typeName;
}

export function getEntityType(typeName: string): number {
	return typesByKey.get(typeName) || 0;
}

export function getEntityTypesAndNames() {
	return entities.map(({ type, typeName }) => ({ type, name: typeName }));
}

function mixFlags(flags: EntityFlags): MixinEntity {
	return base => base.flags |= flags;
}

function mixInteractAction(action: InteractAction): MixinEntity {
	return base => base.interactAction = action;
}

function mixBounds(x: number, y: number, w: number, h: number): MixinEntity {
	const bounds = rect(x, y, w, h);
	return base => base.bounds = bounds;
}

function mixServerFlags(flags: ServerFlags): MixinEntity {
	if (SERVER) {
		return base => base.serverFlags! |= flags;
	} else {
		return () => { };
	}
}

function mixOrder(order: number): MixinEntity {
	return base => base.order = order;
}

const collectableInteractive = mixInteract(-8, -12, 16, 16, 1.5);

function seasonal(autumn: boolean): MixinEntity {
	return (base, input) => {
		const fixed = input && input.buildSeason;
		if (fixed === Season.Summer || fixed === Season.Winter || (autumn && fixed === Season.Autumn))
			base.options = { buildSeason: fixed };
	};
}

const fixedSeason: MixinEntity = (base, input) => {
	if (input && input.buildSeason) base.options = { ...base.options, buildSeason: input.buildSeason };
};

const mirrorTool: MixinEntity = (base, input) => {
	if (!input || input.buildDirection !== 1) return;
	base.options = { buildDirection: 1 };
	const bounds = base.bounds!;
	base.bounds = { ...bounds, x: -bounds.x - bounds.w };
};

const signSize: MixinEntity = (base, options = {}) => {
	const { sign: { w = [], e = [], s = [], n = [] } = {} } = options as SignEntityOptions;
	const rows = clamp(Math.max(w.length, e.length, s.length, n.length), 3, 5);
	const height = 7 + rows * 11;
	base.bounds = rect(-20, -height, 40, height);
	base.options = options;
};

const hangingSpider: MixinEntity = (base, options) => {
	const data = { height: 20, time: 0, ...options };
	base.options = data;
	const bounds = base.bounds!;
	base.bounds = { ...bounds, y: bounds.y - data.height, h: bounds.h + data.height };
};

function leafPiles(name: string, collider: MixinEntity) {
	return times(3, i => register(name + '-' + i, collider));
}

// placeholder entity

register('null', () => { throw new Error('Invalid type (0)'); });

// entities

export const pony = register('pony',
	base => {
		base.flags = EntityFlags.Movable | EntityFlags.CanCollide;
		base.colliders = ponyColliders;
		base.collidersBounds = ponyCollidersBounds;
	},
	mixServerFlags(ServerFlags.DoNotSave));

// triggers

export const triggerDoor = register('trigger-door', mixTrigger(-32, -6, 64, 12, true));

export const triggerHouseDoor = register('trigger-house-door', mixTrigger(-32, -6, 64, 12, false));

export const triggerBoat = register('trigger-boat', mixTrigger(-50, -12, 100, 24, false));

export const trigger3x1 = register('trigger-3x1', mixTrigger(-48, 0, 96, 24, true));

export const house = register('house',
	seasonal(false),
	mixColliders(
		collider(-70, -92, 137, 90, true),
		collider(-70, -2, 32, 2, true),
		collider(-70, 0, 30, 3, true),
		collider(0, -2, 67, 2, true),
		collider(2, 0, 65, 3, true),
	),
	mixInteract(-35, -49, 32, 49, 3));

export const window1 = register('window-1', mixOrder(1));

export const picture1 = register('picture-1');
export const picture2 = register('picture-2');
export const cushion1 = register('cushion-1', fabric('cushion'), mixFlags(EntityFlags.Decal));
export const cushion2 = register('cushion-2', fabric('cushion'), mixFlags(EntityFlags.Decal));
export const cushion3 = register('cushion-3', fabric('cushion'), mixFlags(EntityFlags.Decal));

export const bookshelf = register('bookshelf', mixColliderRect(-32, -14, 66, 15));

// boat

const boatMinimap = mixMinimap(0x725d3fff, rect(-3, -1, 6, 2));
const boatSailCollider = mixColliderRect(-5, -3, 11, 6);

export const boat = register('boat', boatMinimap, mixOrder(-1));

export const boatBob = register('boat-bob',
	boatMinimap,
	mixFlags(EntityFlags.Bobbing),
	mixOrder(-1),
	mixFlags(EntityFlags.StaticY));

export const boatFrontBob = register('boat-front-bob', boatMinimap, mixFlags(EntityFlags.Bobbing), mixFlags(EntityFlags.StaticY));

export const boatSail = register('boat-sail', boatSailCollider);

export const rope = register('rope');

export const ropeRack = register('rope-rack', mixInteract(-10, -31, 23, 31, 5), mixFlags(EntityFlags.StaticY));

export const boatRopeBob = register('boat-rope-bob', mixFlags(EntityFlags.Bobbing), mixFlags(EntityFlags.StaticY));

export const boatWake = register('boat-wake', mixFlags(EntityFlags.StaticY));

export function fullBoat(x: number, y: number, sail = true) {
	const sailEntities = sail ? [
		boatSail(x - (12 / tileWidth), y + (16 / tileHeight)),
		boatRopeBob(x - (91 / tileWidth), y + (8 / tileHeight)),
	] : [];

	return [
		boatBob(x, y),
		boatFrontBob(x, y + (29 / tileHeight)),
		...sailEntities,
		boatWake(x, y + (5 / tileHeight)),
	];
}

// pier

export const pierLeg = register('pier-leg', mixOrder(-2), mixFlags(EntityFlags.StaticY));

// planks

const plankMinimap = mixMinimap(0x9c6141ff, rect(-1, 0, 2, 1));
const plankFlags = mixFlags(EntityFlags.StaticY);
const plankShortMinimap = mixMinimap(0x9c6141ff, rect(0, 0, 1, 1));

export const plank1 = register('plank-1', mixFlags(EntityFlags.Decal), plankMinimap, plankFlags);
export const plank2 = register('plank-2', mixFlags(EntityFlags.Decal), plankMinimap, plankFlags);
export const plank3 = register('plank-3', mixFlags(EntityFlags.Decal), plankMinimap, plankFlags);
export const plank4 = register('plank-4', mixFlags(EntityFlags.Decal), plankMinimap, plankFlags);

export const planks = [plank1, plank2, plank3, plank4];

export const plankShort1 = register('plank-short-1', mixFlags(EntityFlags.Decal), plankShortMinimap, plankFlags);
export const plankShort2 = register('plank-short-2', mixFlags(EntityFlags.Decal), plankShortMinimap, plankFlags);
export const plankShort3 = register('plank-short-3', mixFlags(EntityFlags.Decal), plankShortMinimap, plankFlags);

export const planksShort = [plankShort1, plankShort2, plankShort3];

export const plankShadow = register('plank-shadow', mixFlags(EntityFlags.Decal | EntityFlags.StaticY), mixOrder(-1));

export const plankShadow2 = register('plank-shadow-2', mixFlags(EntityFlags.Decal | EntityFlags.StaticY), mixOrder(-1));

export const plankShadowShort = register('plank-shadow-short', mixFlags(EntityFlags.Decal | EntityFlags.StaticY), mixOrder(-1));
export const apple = register('apple', collectableInteractive);
export const apple2 = register('apple-2', collectableInteractive);
export const appleGreen = register('apple-green', collectableInteractive);
export const appleGreen2 = register('apple-green-2', collectableInteractive);
export const orange = register('orange', collectableInteractive);
export const orange2 = register('orange-2', collectableInteractive);

export const pear = register('pear', collectableInteractive);

export const banana = register('banana', collectableInteractive);
export const lemon = register('lemon', collectableInteractive);
export const lime = register('lime', collectableInteractive);
export const carrot1 = register('carrot-1', collectableInteractive);
export const carrot1b = register('carrot-1b', collectableInteractive);
export const carrot2 = register('carrot-2');
export const carrot2b = register('carrot-2b');
export const carrot3 = register('carrot-3');
export const carrot4 = register('carrot-4');
export const carrotHeld = register('carrot-held');

export const grapePurple = register('grape-purple', collectableInteractive);
export const grapeGreen = register('grape-green', collectableInteractive);

export const grapesPurple = [
	register('grapes-purple-1', collectableInteractive),
	register('grapes-purple-2', collectableInteractive),
	register('grapes-purple-3', collectableInteractive),
	register('grapes-purple-4', collectableInteractive),
	register('grapes-purple-5', collectableInteractive),
	register('grapes-purple-6', collectableInteractive),
	register('grapes-purple-7', collectableInteractive),
];

export const grapesGreen = [
	register('grapes-green-1', collectableInteractive),
	register('grapes-green-2', collectableInteractive),
	register('grapes-green-3', collectableInteractive),
	register('grapes-green-4', collectableInteractive),
	register('grapes-green-5', collectableInteractive),
	register('grapes-green-6', collectableInteractive),
	register('grapes-green-7', collectableInteractive),
];

export const mango = register('mango', collectableInteractive);

export const candyCane1 = register('candy-cane-1', collectableInteractive);
export const candyCane2 = register('candy-cane-2', collectableInteractive);
export const cookie = register('cookie', collectableInteractive);
export const cookiePony = register('cookie-pony', collectableInteractive);

export const cookieTable = register('cookie-table',
	mixFlags(EntityFlags.Interactive),
	base => base.interactRange = 5,
	mixInteractAction(InteractAction.GiveCookie1),
	mixColliderRect(-13, -12, 26, 14));

export const cookieTable2 = register('cookie-table-2',
	mixFlags(EntityFlags.Interactive),
	base => base.interactRange = 5,
	mixInteractAction(InteractAction.GiveCookie2),
	mixColliderRect(-13, -12, 26, 14));

export const letter = register('letter');

export const rose = register('rose');

// tools

export const hammer = register('hammer', mixFlags(EntityFlags.Usable));

export const shovel = register('shovel', mixFlags(EntityFlags.Usable));

export const rake = register('rake', mirrorTool);

export const pickaxe = register('pickaxe', mirrorTool);

export const broom = register('broom');

export const saw = register('saw');
const jackLanternCollider = mixColliderRect(-5, -5, 10, 10, false);

export const jackoLanternOff = register('jacko-lantern-off', collectableInteractive, jackLanternCollider);

export const jackoLanternOn = register('jacko-lantern-on', collectableInteractive, jackLanternCollider);

export const jackoLantern = register('jacko-lantern', collectableInteractive, jackLanternCollider, mixFlags(EntityFlags.OnOff));
const lanternCollider = mixColliderRounded(-5, -5, 10, 10, 2, false);

export const lanternOn = register('lantern-on', lanternCollider);

export const lanternOnWall = register('lantern-on-wall');

export const lanternOnTable = register('lantern-on-table');

export const candy = register('candy', mixInteract(-6, -6, 13, 13, 1.5));

const eggInteractive = mixInteract(-6, -6, 13, 13, 1.5);

export const eggs = [
	// upright
	register('egg-1-0', collectableInteractive, eggInteractive),
	register('egg-1-1', collectableInteractive, eggInteractive),
	register('egg-1-2', collectableInteractive, eggInteractive),
	register('egg-2-0', collectableInteractive, eggInteractive),
	register('egg-3-0', collectableInteractive, eggInteractive),
	register('egg-3-1', collectableInteractive, eggInteractive),
	register('egg-3-2', collectableInteractive, eggInteractive),
	register('egg-4-0', collectableInteractive, eggInteractive),
	register('egg-5-0', collectableInteractive, eggInteractive),
	register('egg-5-1', collectableInteractive, eggInteractive),
	register('egg-6-0', collectableInteractive, eggInteractive),
	register('egg-6-1', collectableInteractive, eggInteractive),
	register('egg-7-0', collectableInteractive, eggInteractive),
	register('egg-7-1', collectableInteractive, eggInteractive),
	register('egg-8-0', collectableInteractive, eggInteractive),
	register('egg-8-1', collectableInteractive, eggInteractive),
	register('egg-9-0', collectableInteractive, eggInteractive),
	register('egg-10-0', collectableInteractive, eggInteractive),
	register('egg-11-0', collectableInteractive, eggInteractive),
	register('egg-12-0', collectableInteractive, eggInteractive),
	register('egg-13-0', collectableInteractive, eggInteractive),
	register('egg-14-0', collectableInteractive, eggInteractive),
	// tilted
	register('egg-14-1', collectableInteractive, eggInteractive),
	register('egg-14-2', collectableInteractive, eggInteractive),
	register('egg-15-0', collectableInteractive, eggInteractive),
	register('egg-15-1', collectableInteractive, eggInteractive),
	register('egg-15-2', collectableInteractive, eggInteractive),
	register('egg-16-0', collectableInteractive, eggInteractive),
	register('egg-16-1', collectableInteractive, eggInteractive),
	register('egg-17-0', collectableInteractive, eggInteractive),
	register('egg-17-1', collectableInteractive, eggInteractive),
	register('egg-18-0', collectableInteractive, eggInteractive),
	register('egg-18-1', collectableInteractive, eggInteractive),
	register('egg-19-0', collectableInteractive, eggInteractive),
	register('egg-20-0', collectableInteractive, eggInteractive),
	register('egg-21-0', collectableInteractive, eggInteractive),
	register('egg-22-0', collectableInteractive, eggInteractive),
	register('egg-23-0', collectableInteractive, eggInteractive),
];
const eggBasketCollider = mixColliderRect(-5, -5, 11, 6);

export const basket = register('egg-basket-1', eggBasketCollider);
export const eggBasket2 = register('egg-basket-2', eggBasketCollider);
export const eggBasket3 = register('egg-basket-3', eggBasketCollider);
export const eggBasket4 = register('egg-basket-4', eggBasketCollider);
export const eggBaskets = [basket, eggBasket2, eggBasket3, eggBasket4];

export const basketBin = register('basket-bin',
	mixColliderRect(-20, -8, 46, 26),
	mixFlags(EntityFlags.Interactive),
	base => base.interactRange = 3);

const signCollider = mixColliderRect(-6, -1, 16, 2);
const signInteractive = mixFlags(EntityFlags.Interactive);
const signInteractRange: MixinEntity = base => base.interactRange = 5;
const signParts = [signCollider, signInteractive, signInteractRange];

export const sign = register('sign', seasonal(false), ...signParts);

export const signQuest = register('sign-quest', ...signParts);
export const signQuestion = register('sign-question', ...signParts);
export const signDonate = register('sign-donate', ...signParts);
export const signDebug = register('sign-debug', ...signParts, mixFlags(EntityFlags.Debug));

export const tile = register('tile', mixFlags(EntityFlags.Decal));

// direction signs

export const enum SignIcon {
	Spawn,
	Pumpkins,
	TownCenter,
	PineForest,
	Boat,
	Mountains,
	GiftPile,
	Forest,
	Lake,
	Bridge,
	Mines,
	Barrels,
	Fields,
	Carrots,
}

export const directionSign = register('direction-sign',
	signSize,
	mixColliderRect(-10, -8, 20, 16),
	mixFlags(EntityFlags.Interactive),
	base => base.interactRange = 10);

export const directionSignLefts = times(5, i => register(`direction-sign-left-${i}`, mixBounds(-10, -59 + i * 11, 14, 10)));

export const directionSignRights = times(5, i => register(`direction-sign-right-${i}`, mixBounds(-4, -59 + i * 11, 14, 10)));

export const directionSignUpsLeft = times(5, i => register(`direction-sign-up-left-${i}`, mixBounds(-6, -70 + i * 12, 6, 11)));

export const directionSignUpsRight = times(5, i => register(`direction-sign-up-right-${i}`, mixBounds(1, -70 + i * 12, 5, 11)));

export const directionSignDownsLeft = times(5, i => register(`direction-sign-down-left-${i}`, mixBounds(-6, -57 + i * 13, 7, 12)));

export const directionSignDownsRight = times(5, i => register(`direction-sign-down-right-${i}`, mixBounds(0, -57 + i * 13, 5, 12)));

// box

const boxCollider = mixColliderRect(-17, -22, 35, 22);
const boxInteractive = mixInteract(-16, -32, 32, 36, 4);
const boxInteractiveClose = mixInteract(-16, -32, 32, 36, 3);
const boxParts = [boxCollider, boxInteractive];

export const box = register('box', fixedSeason, ...boxParts);

export const boxLanterns = register('box-lanterns', ...boxParts, mixInteractAction(InteractAction.GiveLantern));

export const boxBaskets = register('box-baskets', ...boxParts);

export const boxFruits = register('box-fruits', ...boxParts, mixInteractAction(InteractAction.GiveFruits));

export const boxGifts = register('box-gifts', boxCollider, boxInteractiveClose);

const toolboxParts = [mixColliderRect(-15, -10, 30, 10), mixInteractAt(5)];

export const toolboxEmpty = register('toolbox-empty', ...toolboxParts);
export const toolboxFull = register('toolbox-full',
	...toolboxParts,
	base => base.interactRange = 20,
	mixInteractAction(InteractAction.Toolbox),
	mixFlags(EntityFlags.IgnoreTool));

export const barrel = register('barrel',
	fixedSeason,
	mixColliderRounded(-12, -8, 24, 13, 5),
	mixFlags(EntityFlags.Interactive),
	base => base.interactRange = 3);

export const bench1 = register('bench-1', mixColliderRect(-37, -3, 75, 8));
export const benchSeat = register('bench-seat');
export const benchBack = register('bench-back', mixColliderRect(-37, -3, 75, 8));
export const benchSeatH = register('bench-seat-h');
export const benchBackH = register('bench-back-h', mixColliderRect(-15, -64, 30, 65));
export const benchBackH2 = register('bench-back-h2', mixColliderRect(-15, -64, 30, 65));

export const table1 = register('table-1', mixColliderRect(-18, -22, 37, 23));
export const table2 = register('table-2', mixColliderRect(-27, -21, 56, 49));
export const table3 = register('table-3', mixColliderRect(-23, -14, 45, 14));

export const wallMap = register('wall-map', mixFlags(EntityFlags.StaticY));

export const crate1A = register('crate-1a', fixedSeason, mixColliderRect(-15, -20, 30, 20));
export const crate1B = register('crate-1b', fixedSeason, mixColliderRect(-15, -20, 30, 20));
export const crate1AHigh = register('crate-1a-high', mixColliderRect(-15, -20 - 25, 30, 20));
export const crate1BHigh = register('crate-1b-high', mixColliderRect(-15, -20 - 25, 30, 20));

export const crate2A = register('crate-2a', storageBox, fixedSeason);
export const crate2B = register('crate-2b', storageBox, fixedSeason);
export const crate3A = register('crate-3a', mixColliderRect(-14, -14, 29, 14));
export const crate3B = register('crate-3b', storageBox, fixedSeason);

// walls

export type Walls = ReturnType<typeof createWalls>;

function createWalls(name: string) {
	const wallStyle: MixinEntity = (base, input) => {
		if (input && input.wall) base.options = { wall: input.wall };
	};
	const flags = [wallStyle, mixFlags(EntityFlags.StaticY), mixServerFlags(ServerFlags.DoNotSave)];
	const minimap = mixMinimap(0x503d45ff, rect(0, 0, 1, 1));
	const wall = (suffix: string, ...mixins: MixinEntity[]) => register(name + '-' + suffix, minimap, ...flags, ...mixins);
	const horizontal = mixColliderRect(-16, -6, 32, 6);
	const vertical = mixColliderRect(-10, -15, 20, 30);
	const corner = (i: number) => (i < 10 ? '0' : '') + i;
	return {
		wallH: wall('h', horizontal),
		wallHShort: wall('h-short', horizontal),
		wallV: wall('v', vertical),
		wallVShort: wall('v-short', vertical),
		wallCutL: register(name + '-cut-l', ...flags, horizontal),
		wallCutR: register(name + '-cut-r', ...flags, horizontal),
		wallCorners: times(16, i => wall(corner(i))),
		wallCornersShort: times(16, i => wall(corner(i) + '-short')),
	};
}

export const woodenWalls = createWalls('wall');
export const stoneWalls = createWalls('wall-stone');

const rockMinimap = mixMinimap(0x78716aff, rect(0, 0, 1, 1));

export const rock = register('rock', mixColliderRounded(-16, -12, 32, 12, 3, false), rockMinimap);

export const rock2 = register('rock-2', fixedSeason, mixColliderRounded(-10, -4, 17, 5, 2, false), rockMinimap);

export const rock3 = register('rock-3', fixedSeason, mixColliderRounded(-10, -4, 18, 5, 2, false), rockMinimap);

export const rockB = register('rockb', mixColliderRounded(-16, -12, 32, 12, 3, false), rockMinimap);

export const rock2B = register('rock-2b', mixColliderRounded(-10, -4, 17, 5, 2, false), rockMinimap);

export const rock3B = register('rock-3b', mixColliderRounded(-10, -4, 18, 5, 2, false), rockMinimap);

export const waterRock1 = register('water-rock-1', mixColliderRounded(-12, -6, 25, 7, 2, false), mixFlags(EntityFlags.StaticY));

export const waterRock2 = register('water-rock-2', mixColliderRounded(-12, -5, 22, 8, 2, false), mixFlags(EntityFlags.StaticY));

export const waterRock3 = register('water-rock-3', mixColliderRounded(-12, -4, 22, 7, 2, false), mixFlags(EntityFlags.StaticY));

export const waterRock4 = register('water-rock-4', mixColliderRounded(-10, -4, 18, 7, 2, false), mixFlags(EntityFlags.StaticY));

export const waterRock5 = register('water-rock-5', mixColliderRounded(-12, -4, 22, 7, 2, false), mixFlags(EntityFlags.StaticY));

export const waterRock6 = register('water-rock-6', mixColliderRounded(-12, -4, 22, 7, 2, false), mixFlags(EntityFlags.StaticY));

export const waterRock7 = register('water-rock-7', mixColliderRounded(-12, -4, 22, 7, 2, false), mixFlags(EntityFlags.StaticY));

export const waterRock8 = register('water-rock-8', mixColliderRounded(-12, -4, 22, 7, 2, false), mixFlags(EntityFlags.StaticY));

export const waterRock9 = register('water-rock-9', mixColliderRounded(-12, -4, 22, 7, 2, false), mixFlags(EntityFlags.StaticY));

export const waterRock10 = register('water-rock-10', mixColliderRounded(-12, -4, 22, 7, 2, false), mixFlags(EntityFlags.StaticY));

export const waterRock11 = register('water-rock-11', mixColliderRounded(-12, -4, 22, 7, 2, false), mixFlags(EntityFlags.StaticY));

// stone wall (old)

export const stoneWallFull = register('stone-wall-full', mixColliderRect(-38, -4, 76, 6));

// stone wall

const stoneWallMinimapColor = 0x9b9977ff;

export const stoneWallPole1 = register('stone-wall-pole-1',
	seasonal(false),
	mixColliderRect(-7, -6, 14, 12, false),
	mixMinimap(stoneWallMinimapColor, rect(0, 0, 1, 1)),
	mixOrder(1));

export const stoneWallBeamH1 = register('stone-wall-beam-h-1',
	seasonal(false),
	mixColliderRect(-25, -6, 50, 12, false),
	mixMinimap(stoneWallMinimapColor, rect(0, 0, 2, 1)));

export const stoneWallBeamV1 = register('stone-wall-beam-v-1',
	seasonal(false),
	mixColliderRect(-7, 0, 14, 48, false),
	mixMinimap(stoneWallMinimapColor, rect(0, 0, 1, 2)),
	mixOrder(2));

// wooden fence (modular)

const woodenFenceTall = false;
const woodenFenceMinimapColor = 0xac7146ff;
const woodenFenceMinimap = mixMinimap(woodenFenceMinimapColor, rect(0, 0, 1, 1));

function woodenFencePole(name: string) {
	return register(name,
		seasonal(false),
		mixColliderRect(-4, -3, 8, 6, woodenFenceTall),
		woodenFenceMinimap,
		mixOrder(1));
}

function woodenFenceBeamH(name: string) {
	return register(name, seasonal(false), mixColliderRect(-12, -3, 24, 6, woodenFenceTall), woodenFenceMinimap);
}

function woodenFenceBeamV(name: string) {
	return register(name,
		seasonal(false),
		mixColliderRect(-4, 0, 8, 24, woodenFenceTall),
		woodenFenceMinimap,
		mixOrder(2));
}

export const spawnPole = register('spawn-pole', mixFlags(EntityFlags.Debug));
export const routePole = register('route-pole', mixFlags(EntityFlags.Debug));

export const woodenFencePole1 = woodenFencePole('wooden-fence-pole-1');
export const woodenFencePole2 = woodenFencePole('wooden-fence-pole-2');
export const woodenFencePole3 = woodenFencePole('wooden-fence-pole-3');
export const woodenFencePole4 = woodenFencePole('wooden-fence-pole-4');
export const woodenFencePole5 = woodenFencePole('wooden-fence-pole-5');

export const woodenFenceBeamH1 = woodenFenceBeamH('wooden-fence-beam-h-1');
export const woodenFenceBeamH2 = woodenFenceBeamH('wooden-fence-beam-h-2');
export const woodenFenceBeamH3 = woodenFenceBeamH('wooden-fence-beam-h-3');
export const woodenFenceBeamH4 = woodenFenceBeamH('wooden-fence-beam-h-4');
export const woodenFenceBeamH5 = woodenFenceBeamH('wooden-fence-beam-h-5');
export const woodenFenceBeamH6 = woodenFenceBeamH('wooden-fence-beam-h-6');

export const woodenFenceBeamV1 = woodenFenceBeamV('wooden-fence-beam-v-1');
export const woodenFenceBeamV2 = woodenFenceBeamV('wooden-fence-beam-v-2');
export const woodenFenceBeamV3 = woodenFenceBeamV('wooden-fence-beam-v-3');

// fence

export const fence1 = register('fence-1',
	seasonal(false),
	mixColliderRect(-38, -2, 83, 4, false),
	mixMinimap(woodenFenceMinimapColor, rect(0, 0, 1, 1)));

export const fence2 = register('fence-2',
	seasonal(false),
	mixColliderRect(-70, -2, 148, 4, false),
	mixMinimap(woodenFenceMinimapColor, rect(0, 0, 2, 1)));

export const fence3 = register('fence-3',
	seasonal(false),
	mixColliderRect(-102, -2, 204, 4, false),
	mixMinimap(woodenFenceMinimapColor, rect(0, 0, 3, 1)));

export const rain = register('rain');

export const raindrop = register('raindrop');

export const weatherRain = register('weather-rain');

// flowers

export const flower1 = register('flower-1', mixFlags(EntityFlags.Decal));
export const flower2 = register('flower-2', mixFlags(EntityFlags.Decal));
export const flower3 = register('flower-3', mixFlags(EntityFlags.Decal));

export const flowerPatch1 = register('flowers-1', mixFlags(EntityFlags.Decal));
export const flowerPatch2 = register('flowers-2', mixFlags(EntityFlags.Decal));
export const flowerPatch3 = register('flowers-3', mixFlags(EntityFlags.Decal));
export const flowerPatch4 = register('flowers-4', mixFlags(EntityFlags.Decal));
export const flowerPatch5 = register('flowers-5', mixFlags(EntityFlags.Decal));
export const flowerPatch6 = register('flowers-6', mixFlags(EntityFlags.Decal));
export const flowerPatch7 = register('flowers-7', mixFlags(EntityFlags.Decal));

export const flower3Pickable = register('flower-3-pickable', mixFlags(EntityFlags.Decal), mixInteract(-7, -3, 15, 15, 1.5));

export const flowerPick = register('flower-pick', mixFlags(EntityFlags.Decal));

// clovers

export const clover1 = register('clover-1', mixFlags(EntityFlags.Decal));
export const clover2 = register('clover-2', mixFlags(EntityFlags.Decal));
export const clover3 = register('clover-3', mixFlags(EntityFlags.Decal));
export const clover4 = register('clover-4', mixFlags(EntityFlags.Decal));

export const fourLeafClover = register('four-leaf-clover', mixFlags(EntityFlags.Decal), mixInteract(-7, -3, 15, 15, 1.5));

export const cloverPatch3 = register('clovers-3', mixFlags(EntityFlags.Decal));
export const cloverPatch4 = register('clovers-4', mixFlags(EntityFlags.Decal));
export const cloverPatch5 = register('clovers-5', mixFlags(EntityFlags.Decal));
export const cloverPatch6 = register('clovers-6', mixFlags(EntityFlags.Decal));
export const cloverPatch7 = register('clovers-7', mixFlags(EntityFlags.Decal));

export const cloverPick = register('clover-pick');

export const cloverPick2 = register('clover-pick-2');

// autumn

export const leaves1 = register('leaves-1', mixFlags(EntityFlags.Decal));
export const leaves2 = register('leaves-2', mixFlags(EntityFlags.Decal));
export const leaves3 = register('leaves-3', mixFlags(EntityFlags.Decal));
export const leaves4 = register('leaves-4', mixFlags(EntityFlags.Decal));
export const leaves5 = register('leaves-5', mixFlags(EntityFlags.Decal));

const smallLeafPileCollider = mixColliderRect(-12, -7, 25, 12);
const mediumLeafPileCollider = mixColliderRect(-16, -8, 34, 15);
const bigLeafPileCollider = mixColliderRect(-30, -13, 60, 24);

export const [leafpileSmallYellow, leafpileSmallOrange, leafpileSmallRed]
	= leafPiles('leafpile-small', smallLeafPileCollider);

export const [leafpileStickYellow, leafpileStickOrange, leafpileStickRed]
	= leafPiles('leafpile-stick', smallLeafPileCollider);

export const [leafpileMediumYellow, leafpileMediumOrange, leafpileMediumRed]
	= leafPiles('leafpile-medium', mediumLeafPileCollider);

export const [leafpileMediumAltYellow, leafpileMediumAltOrange, leafpileMediumAltRed]
	= leafPiles('leafpile-mediumalt', mediumLeafPileCollider);

export const [leafpileBigYellow, leafpileBigOrange, leafpileBigRed]
	= leafPiles('leafpile-big', bigLeafPileCollider);

export const [leafpileBigstickYellow, leafpileBigstickOrange, leafpileBigstickRed]
	= leafPiles('leafpile-bigstick', bigLeafPileCollider);

// gifts

const giftInteractive = mixInteract(-9, -15, 18, 20, 1.5);

export const gift1 = register('gift-1', giftInteractive, mixFlags(EntityFlags.Usable));

export const gift2 = register('gift-2', giftInteractive, mixFlags(EntityFlags.Usable));

export const gift3 = register('gift-3', giftInteractive);

// gift piles

export const giftPileSign = register('giftpile-sign', mixColliderRounded(-44, -21, 89, 55, 7));
export const giftPileTree = register('giftpile-tree', mixColliderRounded(-41, -12, 83, 28, 7));
export const giftPilePine = register('giftpile-pine', mixColliderRounded(-51, -19, 102, 40, 7));

export const giftPile1 = register('giftpile-1', mixColliderRect(-28, -12, 57, 33));
export const giftPile2 = register('giftpile-2', mixColliderRect(-28, -12, 57, 31));
export const giftPile3 = register('giftpile-3', mixColliderRect(-28, -12, 57, 31));
export const giftPile4 = register('giftpile-4', mixColliderRect(-25, -12, 51, 24));
export const giftPile5 = register('giftpile-5', mixColliderRect(-19, -7, 42, 19));
export const giftPile6 = register('giftpile-6', mixColliderRect(-19, -12, 38, 28));

export const giftPileInteractive = register('giftpile-5-interactive',
	mixColliderRect(-19, -7, 42, 19),
	mixFlags(EntityFlags.Interactive),
	base => base.interactRange = 5);

// winter

const snowponyCollider = mixColliderRounded(-12, -4, 25, 7, 2);
export const snowpony1 = register('snowpony-1', snowponyCollider);
export const snowpony2 = register('snowpony-2', snowponyCollider);
export const snowpony3 = register('snowpony-3', snowponyCollider);
export const snowpony4 = register('snowpony-4', snowponyCollider);
export const snowpony5 = register('snowpony-5', snowponyCollider);
export const snowpony6 = register('snowpony-6', snowponyCollider);
export const snowpony7 = register('snowpony-7', snowponyCollider);
export const snowpony8 = register('snowpony-8', snowponyCollider);
export const snowpony9 = register('snowpony-9', snowponyCollider);
export const mistletoe = register('mistletoe');
export const holly = register('holly', mixOrder(1));

export const snowponies = [
	snowpony1,
	snowpony2,
	snowpony3,
	snowpony4,
	snowpony5,
	snowpony6,
	snowpony7,
	snowpony8,
	snowpony9,
];

export const snowPileTinier = register('snowpile-tinier', mixFlags(EntityFlags.Decal));
export const snowPileTiny = register('snowpile-tiny', mixFlags(EntityFlags.Decal));
export const snowPileSmall = register('snowpile-small', mixColliderRounded(-15, -4, 31, 7, 2, false));
export const snowPileMedium = register('snowpile-medium', mixColliderRounded(-23, -4, 46, 12, 4, false));
export const snowPileBig = register('snowpile-big', mixColliderRounded(-39, -2, 78, 16, 6, false));

export const sandPileTinier = register('sandpile-tinier', mixFlags(EntityFlags.Decal));
export const sandPileTiny = register('sandpile-tiny', mixFlags(EntityFlags.Decal));
export const sandPileSmall = register('sandpile-small', mixColliderRounded(-15, -4, 31, 7, 2, false));
export const sandPileMedium = register('sandpile-medium', mixColliderRounded(-23, -4, 46, 12, 4, false));
export const sandPileBig = register('sandpile-big', mixColliderRounded(-39, -2, 78, 16, 6, false));
const pumpkinCollider = mixColliderRounded(-11, -6, 22, 12, 5, false);

export const pumpkin = register('pumpkin', pumpkinCollider);

export const jackoOff = register('jacko-off', pumpkinCollider);

export const jackoOn = register('jacko-on', pumpkinCollider);

export const jacko = register('jacko', pumpkinCollider, mixFlags(EntityFlags.OnOff));

// tombstones

export const tombstone1 = register('tombstone-1', mixColliderRect(-14, -4, 29, 9));

export const tombstone2 = register('tombstone-2', mixColliderRect(-12, -3, 26, 6));

// torch

const torchCollider = mixColliderRounded(-2, -2, 4, 4, 1, false);

export const torchOff = register('torch-off', torchCollider);

export const torchOn = register('torch-on', torchCollider);

export const torch = register('torch', torchCollider, mixFlags(EntityFlags.OnOff));

export const poof = register('poof', mixOrder(100));

export const poof2 = register('poof-2', mixOrder(100));

export const splash = register('splash', mixOrder(50));

export const boopSplashRight = register('boop-splash-right', mixOrder(51));

export const boopSplashLeft = register('boop-splash-left', mixOrder(51));

// critters

export const butterfly = register('butterfly', mixFlags(EntityFlags.Critter | EntityFlags.Movable | EntityFlags.StaticY));

export const firefly = register('firefly', mixFlags(EntityFlags.Critter | EntityFlags.Movable | EntityFlags.StaticY));

export const bat = register('bat', mixFlags(EntityFlags.Critter | EntityFlags.Movable | EntityFlags.StaticY));

export const spider = register('spider', hangingSpider, mixFlags(EntityFlags.Critter));

export const enum CatAnimation {
	Sit = 0,
	Enter = 1,
	Exit = 2,
	Blink = 3,
	Wag = 4,
}

export const cat = register('cat');

// bunny

export const enum BunnyAnimation {
	Sit = 0,
	Walk = 1,
	Blink = 2,
	Clean = 3,
	Look = 4,
}

export const bunny = register('bunny', mixFlags(EntityFlags.Movable));

export const eyes = register('eyes');

export const enum GhostAnimation {
	None = 0,
	Anim1 = 1,
	Anim2 = 2,
	Anim3 = 3,
}

export const ghost1 = register('ghost-1', mixOrder(-1));
export const ghost2 = register('ghost-2', mixOrder(-1));
export const ghostHooves1 = register('ghost-hooves-1', mixOrder(-1));
export const ghostHooves2 = register('ghost-hooves-2', mixOrder(-1));

export const cloud = register('cloud', mixFlags(EntityFlags.StaticY | EntityFlags.Decal | EntityFlags.Movable));

// vegetation

const largeLeafedBushLarge = mixColliderRounded(-14, -6, 28, 12, 2, false);
const largeLeafedBushSmall = mixColliderRounded(-8, -4, 16, 8, 2, false);

export const largeLeafedBush1 = register('large-leafed-bush-1', seasonal(true), largeLeafedBushLarge);

export const largeLeafedBush2 = register('large-leafed-bush-2', seasonal(true), largeLeafedBushLarge);

export const largeLeafedBush3 = register('large-leafed-bush-3', seasonal(false), largeLeafedBushSmall);

export const largeLeafedBush4 = register('large-leafed-bush-4', seasonal(false), largeLeafedBushSmall);

// cliffs

const cliffTall = false;
const cliffCollider = mixColliderRect(-16, 0, 32, 24, cliffTall);
const cliffColliderTop = mixColliderRect(-16, 0, 32, 8, cliffTall);
const cliffColliderLeft = mixColliderRect(-18, 0, 6, 24, cliffTall);
const cliffColliderRight = mixColliderRect(12, 0, 6, 24, cliffTall);
const cliffColliderTrimLeft = mixColliderRect(-16, 0, 16, 24, cliffTall);
const cliffColliderTrimRight = mixColliderRect(0, 0, 16, 24, cliffTall);

const cliffColor = 0x908d7cff;
const cliffExtra = mixMinimap(cliffColor, rect(-1, 0, 1, 1));

export const cliffSW = register('cliff-sw',
	seasonal(true),
	mixFlags(EntityFlags.StaticY),
	mixColliders(
		...taperColliderSW(-16, -3, 32, 25, cliffTall),
		collider(-16, 22, 35, 24 * 2 + 7, cliffTall),
		...taperColliderNE(-16, 22 + 24 * 2 + 7, 32, 24, cliffTall),
	),
	mixMinimap(cliffColor, rect(-1, 0, 1, 4)));

export const cliffSE = register('cliff-se',
	seasonal(true),
	mixFlags(EntityFlags.StaticY),
	mixColliders(
		...taperColliderSE(-16, -3, 32, 25, cliffTall),
		collider(-19, 22, 35, 24 * 2 + 7, cliffTall),
		...taperColliderNW(-16, 22 + 24 * 2 + 7, 32, 24, cliffTall),
	),
	mixMinimap(cliffColor, rect(-1, 0, 1, 4)));

const cliffSCollider = mixColliderRect(-16, -3, 32, 24 * 3 + 8, cliffTall);

export const cliffS1 = register('cliff-s1',
	seasonal(true),
	mixFlags(EntityFlags.StaticY),
	cliffSCollider,
	mixMinimap(cliffColor, rect(-1, 0, 1, 3)));

export const cliffS2 = register('cliff-s2',
	seasonal(true),
	mixFlags(EntityFlags.StaticY),
	cliffSCollider,
	mixMinimap(cliffColor, rect(-1, 0, 1, 3)));

export const cliffS3 = register('cliff-s3',
	seasonal(true),
	mixFlags(EntityFlags.StaticY),
	cliffSCollider,
	mixMinimap(cliffColor, rect(-1, 0, 1, 3)));

export const cliffSb = register('cliff-sb',
	seasonal(true),
	mixFlags(EntityFlags.StaticY),
	cliffSCollider,
	mixMinimap(cliffColor, rect(-1, 0, 1, 3)));

export const cliffSbEntrance = register('cliff-sb-entrance',
	seasonal(true),
	mixFlags(EntityFlags.StaticY),
	mixColliderRect(-16, -3, 32, 24 * 3, cliffTall),
	mixMinimap(cliffColor, rect(-1, 0, 1, 3)));

const cliffNWColliders = mixColliders(...skewColliderNW(0, 0, 21, 24, cliffTall));
const cliffNEColliders = mixColliders(...skewColliderNE(-22, 0, 21, 24, cliffTall));

const cliffColliderTrimLeftBot = mixColliders(
	collider(-16, 0, 16, 17, cliffTall),
	...taperColliderNW(-16, 17, 16, 11, cliffTall),
);

const cliffColliderTrimRightBot = mixColliders(
	collider(0, 0, 16, 17, cliffTall),
	...taperColliderNE(0, 17, 16, 11, cliffTall),
);

export const cliffTopNW = register('cliff-top-nw', seasonal(true), mixFlags(EntityFlags.StaticY), cliffNWColliders, cliffExtra);
export const cliffTopN = register('cliff-top-n', seasonal(true), mixFlags(EntityFlags.StaticY), cliffColliderTop, cliffExtra);
export const cliffTopNE = register('cliff-top-ne', seasonal(true), mixFlags(EntityFlags.StaticY), cliffNEColliders, cliffExtra);
export const cliffTopW = register('cliff-top-w', seasonal(true), mixFlags(EntityFlags.StaticY), cliffColliderLeft, cliffExtra);
export const cliffTopE = register('cliff-top-e', seasonal(true), mixFlags(EntityFlags.StaticY), cliffColliderRight, cliffExtra);
export const cliffTopSW = register('cliff-top-sw', seasonal(true), mixFlags(EntityFlags.StaticY), cliffCollider, cliffExtra);
export const cliffTopSE = register('cliff-top-se', seasonal(true), mixFlags(EntityFlags.StaticY), cliffCollider, cliffExtra);

export const cliffTopS1 = register('cliff-top-s1', seasonal(true), mixFlags(EntityFlags.StaticY), cliffCollider, cliffExtra);
export const cliffTopS2 = register('cliff-top-s2', seasonal(true), mixFlags(EntityFlags.StaticY), cliffCollider, cliffExtra);
export const cliffTopS3 = register('cliff-top-s3', seasonal(true), mixFlags(EntityFlags.StaticY), cliffCollider, cliffExtra);
export const cliffTopSb = register('cliff-top-sb', seasonal(true), mixFlags(EntityFlags.StaticY), cliffCollider, cliffExtra);

export const cliffMidS1 = register('cliff-mid-s1', seasonal(true), mixFlags(EntityFlags.StaticY), cliffCollider, cliffExtra);
export const cliffMidS2 = register('cliff-mid-s2', seasonal(true), mixFlags(EntityFlags.StaticY), cliffCollider, cliffExtra);
export const cliffMidS3 = register('cliff-mid-s3', seasonal(true), mixFlags(EntityFlags.StaticY), cliffCollider, cliffExtra);
export const cliffMidSb = register('cliff-mid-sb', seasonal(true), mixFlags(EntityFlags.StaticY), cliffCollider, cliffExtra);

export const cliffMidSW1 = register('cliff-mid-sw1', seasonal(true), mixFlags(EntityFlags.StaticY), cliffCollider, cliffExtra);
export const cliffMidSE1 = register('cliff-mid-se1', seasonal(true), mixFlags(EntityFlags.StaticY), cliffCollider, cliffExtra);
export const cliffMidSW2 = register('cliff-mid-sw2', seasonal(true), mixFlags(EntityFlags.StaticY), cliffCollider, cliffExtra);
export const cliffMidSE2 = register('cliff-mid-se2', seasonal(true), mixFlags(EntityFlags.StaticY), cliffCollider, cliffExtra);

export const cliffBotS1 = register('cliff-bot-s1', seasonal(true), mixFlags(EntityFlags.StaticY), cliffCollider, cliffExtra);
export const cliffBotS2 = register('cliff-bot-s2', seasonal(true), mixFlags(EntityFlags.StaticY), cliffCollider, cliffExtra);
export const cliffBotS3 = register('cliff-bot-s3', seasonal(true), mixFlags(EntityFlags.StaticY), cliffCollider, cliffExtra);
export const cliffBotSb = register('cliff-bot-sb', seasonal(true), mixFlags(EntityFlags.StaticY), cliffCollider, cliffExtra);

export const cliffBotSW = register('cliff-bot-sw', seasonal(true), mixFlags(EntityFlags.StaticY), cliffCollider, cliffExtra);
export const cliffBotSE = register('cliff-bot-se', seasonal(true), mixFlags(EntityFlags.StaticY), cliffCollider, cliffExtra);

export const cliffTopTrimLeft = register('cliff-top-trim-left',
	mixFlags(EntityFlags.Decal),
	seasonal(true),
	mixFlags(EntityFlags.StaticY),
	cliffColliderTrimRight,
	mixOrder(1));
export const cliffMidTrimLeft = register('cliff-mid-trim-left',
	mixFlags(EntityFlags.Decal),
	seasonal(true),
	mixFlags(EntityFlags.StaticY),
	cliffColliderTrimRight,
	mixOrder(1));
export const cliffBotTrimLeft = register('cliff-bot-trim-left',
	mixFlags(EntityFlags.Decal),
	seasonal(true),
	mixFlags(EntityFlags.StaticY),
	cliffColliderTrimRightBot,
	mixOrder(1));

export const cliffTopTrimRight = register('cliff-top-trim-right',
	mixFlags(EntityFlags.Decal),
	seasonal(true),
	mixFlags(EntityFlags.StaticY),
	cliffColliderTrimLeft);
export const cliffMidTrimRight = register('cliff-mid-trim-right',
	mixFlags(EntityFlags.Decal),
	seasonal(true),
	mixFlags(EntityFlags.StaticY),
	cliffColliderTrimLeft);
export const cliffBotTrimRight = register('cliff-bot-trim-right',
	mixFlags(EntityFlags.Decal),
	seasonal(true),
	mixFlags(EntityFlags.StaticY),
	cliffColliderTrimLeftBot);

export const cliffDecal1 = register('cliff-decal-1',
	mixFlags(EntityFlags.Decal),
	seasonal(true),
	mixFlags(EntityFlags.StaticY),
	mixOrder(2));
export const cliffDecal2 = register('cliff-decal-2',
	mixFlags(EntityFlags.Decal),
	seasonal(true),
	mixFlags(EntityFlags.StaticY),
	mixOrder(2));
export const cliffDecal3 = register('cliff-decal-3',
	mixFlags(EntityFlags.Decal),
	seasonal(true),
	mixFlags(EntityFlags.StaticY),
	mixOrder(2));
export const cliffDecalL = register('cliff-decal-l',
	mixFlags(EntityFlags.Decal),
	seasonal(true),
	mixFlags(EntityFlags.StaticY),
	mixOrder(2));
export const cliffDecalR = register('cliff-decal-r',
	mixFlags(EntityFlags.Decal),
	seasonal(true),
	mixFlags(EntityFlags.StaticY),
	mixOrder(2));

// cave

const caveTall = true;
const caveCollider = mixColliderRect(-16, 0, 32, 24, caveTall);
const caveColliderTop = mixColliderRect(-16, 0, 32, 24, caveTall);
const caveColliderLeft = mixColliderRect(-18, 0, 24, 24, caveTall);
const caveColliderRight = mixColliderRect(-16, 0, 34, 24, caveTall);
const caveColliderTrimLeft = mixColliderRect(-16, 0, 16, 24, caveTall);
const caveColliderTrimRight = mixColliderRect(0, 0, 16, 24, caveTall);

const caveColor = 0x6a6f73ff;
const caveExtra = mixMinimap(caveColor, rect(-1, 0, 1, 1));

export const caveSW = register('cave-sw',
	seasonal(true),
	mixFlags(EntityFlags.StaticY),
	mixColliders(
		collider(-16, -3, 35, 24 * 2 + 7 + 25, caveTall),
		...taperColliderNE(-16, 22 + 24 * 2 + 7, 32, 24, caveTall),
	),
	mixMinimap(caveColor, rect(-1, 0, 1, 4)));

export const caveSE = register('cave-se',
	seasonal(true),
	mixFlags(EntityFlags.StaticY),
	mixColliders(
		collider(-19, -3, 35, 24 * 2 + 7 + 25, caveTall),
		...taperColliderNW(-16, 22 + 24 * 2 + 7, 32, 24, caveTall),
	),
	mixMinimap(caveColor, rect(-1, 0, 1, 4)));

const caveSCollider = mixColliderRect(-16, -3, 32, 24 * 3 + 8, caveTall);

export const caveS1 = register('cave-s1',
	seasonal(true),
	mixFlags(EntityFlags.StaticY),
	caveSCollider,
	mixMinimap(caveColor, rect(-1, 0, 1, 3)));

export const caveS2 = register('cave-s2',
	seasonal(true),
	mixFlags(EntityFlags.StaticY),
	caveSCollider,
	mixMinimap(caveColor, rect(-1, 0, 1, 3)));

export const caveS3 = register('cave-s3',
	seasonal(true),
	mixFlags(EntityFlags.StaticY),
	caveSCollider,
	mixMinimap(caveColor, rect(-1, 0, 1, 3)));

export const caveSb = register('cave-sb',
	seasonal(true),
	mixFlags(EntityFlags.StaticY),
	caveSCollider,
	mixMinimap(caveColor, rect(-1, 0, 1, 3)));

const caveNWColliders = mixColliders(...triangleColliderNW(0, 0, 21, 24, caveTall));
const caveNEColliders = mixColliders(...triangleColliderNE(-22, 0, 21, 24, caveTall));

const caveColliderTrimLeftBot = mixColliders(
	collider(-16, 0, 16, 17, caveTall),
	...taperColliderNW(-16, 17, 16, 11, caveTall),
);

const caveColliderTrimRightBot = mixColliders(
	collider(0, 0, 16, 17, caveTall),
	...taperColliderNE(0, 17, 16, 11, caveTall),
);

export const caveTopNW = register('cave-top-nw', seasonal(true), mixFlags(EntityFlags.StaticY), caveNWColliders, caveExtra);
export const caveTopN = register('cave-top-n', seasonal(true), mixFlags(EntityFlags.StaticY), caveColliderTop, caveExtra);
export const caveTopNE = register('cave-top-ne', seasonal(true), mixFlags(EntityFlags.StaticY), caveNEColliders, caveExtra);
export const caveTopW = register('cave-top-w', seasonal(true), mixFlags(EntityFlags.StaticY), caveColliderLeft, caveExtra);
export const caveTopE = register('cave-top-e', seasonal(true), mixFlags(EntityFlags.StaticY), caveColliderRight, caveExtra);
export const caveTopSW = register('cave-top-sw', seasonal(true), mixFlags(EntityFlags.StaticY), caveCollider, caveExtra);
export const caveTopSE = register('cave-top-se', seasonal(true), mixFlags(EntityFlags.StaticY), caveCollider, caveExtra);

export const caveTopS1 = register('cave-top-s1', seasonal(true), mixFlags(EntityFlags.StaticY), caveCollider, caveExtra);
export const caveTopS2 = register('cave-top-s2', seasonal(true), mixFlags(EntityFlags.StaticY), caveCollider, caveExtra);
export const caveTopS3 = register('cave-top-s3', seasonal(true), mixFlags(EntityFlags.StaticY), caveCollider, caveExtra);
export const caveTopSb = register('cave-top-sb', seasonal(true), mixFlags(EntityFlags.StaticY), caveCollider, caveExtra);

export const caveMidS1 = register('cave-mid-s1', seasonal(true), mixFlags(EntityFlags.StaticY), caveCollider, caveExtra);
export const caveMidS2 = register('cave-mid-s2', seasonal(true), mixFlags(EntityFlags.StaticY), caveCollider, caveExtra);
export const caveMidS3 = register('cave-mid-s3', seasonal(true), mixFlags(EntityFlags.StaticY), caveCollider, caveExtra);
export const caveMidSb = register('cave-mid-sb', seasonal(true), mixFlags(EntityFlags.StaticY), caveCollider, caveExtra);

export const caveMidSW1 = register('cave-mid-sw1', seasonal(true), mixFlags(EntityFlags.StaticY), caveCollider, caveExtra);
export const caveMidSE1 = register('cave-mid-se1', seasonal(true), mixFlags(EntityFlags.StaticY), caveCollider, caveExtra);
export const caveMidSW2 = register('cave-mid-sw2', seasonal(true), mixFlags(EntityFlags.StaticY), caveCollider, caveExtra);
export const caveMidSE2 = register('cave-mid-se2', seasonal(true), mixFlags(EntityFlags.StaticY), caveCollider, caveExtra);

export const caveBotS1 = register('cave-bot-s1', seasonal(true), mixFlags(EntityFlags.StaticY), caveCollider, caveExtra);
export const caveBotS2 = register('cave-bot-s2', seasonal(true), mixFlags(EntityFlags.StaticY), caveCollider, caveExtra);
export const caveBotS3 = register('cave-bot-s3', seasonal(true), mixFlags(EntityFlags.StaticY), caveCollider, caveExtra);
export const caveBotSb = register('cave-bot-sb', seasonal(true), mixFlags(EntityFlags.StaticY), caveCollider, caveExtra);

export const caveBotSW = register('cave-bot-sw', seasonal(true), mixFlags(EntityFlags.StaticY), caveCollider, caveExtra);
export const caveBotSE = register('cave-bot-se', seasonal(true), mixFlags(EntityFlags.StaticY), caveCollider, caveExtra);

export const caveTopTrimLeft = register('cave-top-trim-left',
	mixFlags(EntityFlags.Decal),
	seasonal(true),
	mixFlags(EntityFlags.StaticY),
	caveColliderTrimRight,
	mixOrder(1));
export const caveMidTrimLeft = register('cave-mid-trim-left',
	mixFlags(EntityFlags.Decal),
	seasonal(true),
	mixFlags(EntityFlags.StaticY),
	caveColliderTrimRight,
	mixOrder(1));
export const caveBotTrimLeft = register('cave-bot-trim-left',
	mixFlags(EntityFlags.Decal),
	seasonal(true),
	mixFlags(EntityFlags.StaticY),
	caveColliderTrimRightBot,
	mixOrder(1));

export const caveTopTrimRight = register('cave-top-trim-right',
	mixFlags(EntityFlags.Decal),
	seasonal(true),
	mixFlags(EntityFlags.StaticY),
	caveColliderTrimLeft);
export const caveMidTrimRight = register('cave-mid-trim-right',
	mixFlags(EntityFlags.Decal),
	seasonal(true),
	mixFlags(EntityFlags.StaticY),
	caveColliderTrimLeft);
export const caveBotTrimRight = register('cave-bot-trim-right',
	mixFlags(EntityFlags.Decal),
	seasonal(true),
	mixFlags(EntityFlags.StaticY),
	caveColliderTrimLeftBot);

export const caveDecal1 = register('cave-decal-1',
	mixFlags(EntityFlags.Decal),
	seasonal(true),
	mixFlags(EntityFlags.StaticY),
	mixOrder(2));
export const caveDecal2 = register('cave-decal-2',
	mixFlags(EntityFlags.Decal),
	seasonal(true),
	mixFlags(EntityFlags.StaticY),
	mixOrder(2));
export const caveDecal3 = register('cave-decal-3',
	mixFlags(EntityFlags.Decal),
	seasonal(true),
	mixFlags(EntityFlags.StaticY),
	mixOrder(2));
export const caveDecalL = register('cave-decal-l',
	mixFlags(EntityFlags.Decal),
	seasonal(true),
	mixFlags(EntityFlags.StaticY),
	mixOrder(2));
export const caveDecalR = register('cave-decal-r',
	mixFlags(EntityFlags.Decal),
	seasonal(true),
	mixFlags(EntityFlags.StaticY),
	mixOrder(2));

export const caveFill = register('cave-fill', mixColliderRect(0, 0, 32, 24, true, true), mixFlags(EntityFlags.StaticY));

export const caveCover = register('cave-cover', mixFlags(EntityFlags.StaticY));

// stalactites

export const stalactite1 = register('stalactite-1', mixColliderRounded(-4, -3, 8, 5, 2), mixFlags(EntityFlags.StaticY));

export const stalactite2 = register('stalactite-2', mixColliderRounded(-5, -4, 10, 5, 2), mixFlags(EntityFlags.StaticY));

export const stalactite3 = register('stalactite-3', mixColliderRounded(-6, -6, 12, 7, 3), mixFlags(EntityFlags.StaticY));

export const crystals1 = register('crystals-1', mixColliderRounded(-7, -4, 16, 4, 1));

export const crystals2 = register('crystals-2', mixColliderRounded(-9, -4, 18, 4, 1));

export const crystals3 = register('crystals-3', mixColliderRounded(-9, -4, 18, 4, 1));

export const crystals4 = register('crystals-4', mixColliderRounded(-9, -4, 18, 4, 1));

export const crystals5 = register('crystals-5', mixColliderRounded(-9, -4, 18, 4, 1));

export const crystals6 = register('crystals-6', mixColliderRounded(-9, -4, 18, 4, 1));

export const crystals7 = register('crystals-7', mixColliderRounded(-9, -4, 18, 4, 1));

export const crystals8 = register('crystals-8', mixColliderRounded(-9, -4, 18, 4, 1));

export const crystals9 = register('crystals-9', mixColliderRounded(-9, -4, 18, 4, 1));

export const crystals10 = register('crystals-10', mixColliderRounded(-9, -4, 18, 4, 1));

export const crystalsCartPile = register('crystals-cart-pile',
	mixInteract(-20, -28, 40, 40, 3),
	mixFlags(EntityFlags.StaticY),
	mixOrder(2));

export const crystalHeld = register('crystal-held');

export const crystalLantern = register('crystal-lantern');

export const waterCrystal1 = register('water-crystal-1', mixColliderRounded(-4, -4, 9, 8, 2, false), mixFlags(EntityFlags.StaticY));

export const waterCrystal2 = register('water-crystal-2',
	mixColliderRounded(-9, -6, 16, 7, 2, false),
	mixFlags(EntityFlags.StaticY));

export const waterCrysta3 = register('water-crystal-3', mixColliderRounded(-4, -4, 7, 5, 2, false), mixFlags(EntityFlags.StaticY));

// mine

export const mineEntrance = register('mine-entrance', mixInteract(-32, -48, 65, 46, 3), mixOrder(10));

export const mineClosed = register('mine-closed', mixOrder(11));

export const mineCart = register('mine-cart', mixColliderRect(-27, 0, 54, 21), mixFlags(EntityFlags.StaticY), mixOrder(1));

export const mineCartFront = register('mine-cart-front',
	mixColliders(
		collider(-30, -25, 55, 4),
		collider(-30, -19, 15, 20),
		collider(-30, 2, 55, 4),
	),
	mixFlags(EntityFlags.StaticY));

export const mineCartBack = register('mine-cart-back', mixFlags(EntityFlags.StaticY));

const railsExtra = mixFlags(EntityFlags.StaticY);

export const mineRailsH = register('mine-rails-h', mixFlags(EntityFlags.Decal), railsExtra);
export const mineRailsV = register('mine-rails-v', mixFlags(EntityFlags.Decal), railsExtra);
export const mineRailsSE = register('mine-rails-se', mixFlags(EntityFlags.Decal), railsExtra);
export const mineRailsSW = register('mine-rails-sw', mixFlags(EntityFlags.Decal), railsExtra);
export const mineRailsNE = register('mine-rails-ne', mixFlags(EntityFlags.Decal), railsExtra);
export const mineRailsNW = register('mine-rails-nw', mixFlags(EntityFlags.Decal), railsExtra);

export const mineRailsNSW = register('mine-rails-nsw', mixFlags(EntityFlags.Decal), railsExtra);
export const mineRailsNSE = register('mine-rails-nse', mixFlags(EntityFlags.Decal), railsExtra);
export const mineRailsNWE = register('mine-rails-nwe', mixFlags(EntityFlags.Decal), railsExtra);
export const mineRailsSWE = register('mine-rails-swe', mixFlags(EntityFlags.Decal), railsExtra);

export const mineRailsEndLeft = register('mine-rails-end-left', mixColliderRect(-20, -10, 38, 23), railsExtra);

export const mineRailsEndRight = register('mine-rails-end-right', mixColliderRect(-16, -10, 38, 23), railsExtra);

export const mineRailsEndTop = register('mine-rails-end-top', mixColliderRect(-16, -32, 32, 32), railsExtra);

export const mineRailsFadeUp = register('mine-rails-fade-up', mixFlags(EntityFlags.Decal), railsExtra);

// collider utils

export const collider1x1 = register('collider-1x1', mixColliderRect(0, 0, 1 * tileWidth, 1 * tileHeight, false, true));
export const collider2x1 = register('collider-2x1', mixColliderRect(0, 0, 2 * tileWidth, 1 * tileHeight, false, true));
export const collider3x1 = register('collider-3x1', mixColliderRect(0, 0, 3 * tileWidth, 1 * tileHeight, false, true));
export const collider1x2 = register('collider-1x2', mixColliderRect(0, 0, 1 * tileWidth, 2 * tileHeight, false, true));
export const collider1x3 = register('collider-1x3', mixColliderRect(0, 0, 1 * tileWidth, 3 * tileHeight, false, true));

// trees

const stumpsTall = false;

export const web = register('web');

export const xmasLights = register('xmas-lights');
export const xmasLight = register('xmas-light');

export const trees1 = times(3, i => register(`tree1-${i}`, seasonal(true)));

export const trees2 = times(3, i => register(`tree2-${i}`, seasonal(true)));

export const trees3 = times(3, i => register(`tree3-${i}`, seasonal(true), mixColliderRounded(-3, -2, 6, 4, 1)));

export const tree1 = trees1[0];
export const tree2 = trees2[0];
export const tree3 = trees3[0];

export const [tree4] = createTree('tree4', 3, 12, {
	stumpCollider: mixColliderRounded(-5, -1, 12, 6, 1, stumpsTall),
	trunkCollider: mixColliderRounded(-5, -1, 12, 6, 1),
}, true);

export const [tree5, [tree5Stump]] = createTree('tree5', 3, 24, {
	stumpCollider: mixColliderRounded(-8, -2, 16, 8, 2, stumpsTall),
	trunkCollider: mixColliderRounded(-8, -2, 16, 8, 2),
}, true);

export const [tree, [treeStump1, treeStump2]] = createTree('tree', 12, 30, {
	stumpCollider: mixColliderRounded(-16, -1, 32, 12, 4, stumpsTall),
	trunkCollider: mixColliderRounded(-16, -1, 32, 12, 4),
}, true);

export const pine1 = register('pine1', seasonal(true));

export const pine2 = register('pine2', seasonal(true), mixColliderRounded(-3, -2, 6, 4, 1));

export const [pine3] = createTree('pine3', 1, 2, {
	stumpCollider: mixColliderRounded(-5, -1, 12, 6, 1, stumpsTall),
	trunkCollider: mixColliderRounded(-5, -1, 12, 6, 1),
	crownCollider: mixColliderRounded(-14, -6, 29, 12, 4),
});

export const [pine4] = createTree('pine4', 1, 8, {
	stumpCollider: mixColliderRounded(-5, 4, 11, 6, 1, stumpsTall),
	trunkCollider: mixColliderRounded(-5, 4, 11, 6, 1),
	crownCollider: mixColliderRounded(-23, -8, 46, 20, 6),
});

export const [pine5] = createTree('pine5', 1, 5, {
	stumpCollider: mixColliderRounded(-8, -3, 18, 10, 4, stumpsTall),
	trunkCollider: mixColliderRounded(-8, -3, 18, 10, 4),
	crownCollider: mixColliderRounded(-29, -12, 60, 25, 6),
});

export const [pine] = createTree('pine', 2, 17, {
	stumpCollider: mixColliderRounded(-16, -1, 32, 14, 4, stumpsTall),
	trunkCollider: mixColliderRounded(-16, -1, 32, 14, 4),
	crownCollider: mixColliderRounded(-38, -21, 76, 31, 7),
});

// tree helpers

interface TreeParams {
	stumpCollider: MixinEntity;
	trunkCollider: MixinEntity;
	crownCollider?: MixinEntity;
}

type CreateTreeMethod = (x: number, y: number, v: number, hasWeb?: boolean, hasSpider?: boolean, spiderTime?: number) => Entity[];

const webs = [
	{ webX: 0, webY: 0, spiderHeight: 19 },
	{ webX: -2, webY: 0, spiderHeight: 19 },
	{ webX: 0, webY: -4, spiderHeight: 27 },
	{ webX: -2, webY: -4, spiderHeight: 27 },
];

function createTree(
	name: string, count: number, crownOffset: number, { stumpCollider, trunkCollider, crownCollider }: TreeParams,
	hasTrunk = false,
): [CreateTreeMethod, CreateEntityMethod[]] {
	const stumps = times(count, i => register(name + '-stump-' + i, seasonal(true), stumpCollider, mixOrder(1)));
	const stumpsTall = times(count, i => register(name + '-stump-tall-' + i, seasonal(true), trunkCollider, mixOrder(1)));
	const trunks = hasTrunk ? times(count, i => register(name + '-trunk-' + i, seasonal(true), mixOrder(2))) : [];
	const crowns = times(count, i => register(name + '-crown-' + i, seasonal(true),
		...(crownCollider ? [crownCollider] : []), mixServerFlags(ServerFlags.TreeCrown), mixMinimap(0x386c4fff, rect(-1, -1, 3, 3), 2)));

	function tree(x: number, y: number, variant: number, hasWeb?: boolean, hasSpider?: boolean, spiderTime?: number): Entity[] {
		const v = variant || 0;
		const trunk = trunks[v];
		const { webX, webY, spiderHeight } = webs[v % webs.length];
		return compact([
			stumpsTall[v](x, y),
			trunk && trunk(x, y),
			crowns[v](x, y + (crownOffset / tileHeight)),
			hasWeb ? web(x + (webX / tileWidth), y + (webY / tileHeight)) : undefined,
			hasSpider ? spider(x - 1, y + 0.3, { height: spiderHeight, time: spiderTime ?? Math.random() * 100 }) : undefined,
		]);
	}

	return [tree, stumps];
}

export const stashEntities = [
	rose, cookie, cookiePony, letter, rope,
];

export interface PlaceableEntity {
	type: number;
	name: string;
	variant?: string;
	rotatedType?: number;
	seasonal?: boolean;
	autumn?: boolean;
	mirror?: boolean;
}

export const placeableEntities: PlaceableEntity[] = [
	{ type: cushion1.type, name: 'Cushion (red)', variant: 'cushion' },
	{ type: cushion2.type, name: 'Cushion (blue)', variant: 'cushion' },
	{ type: cushion3.type, name: 'Cushion (green)', variant: 'cushion' },
	{ type: barrel.type, name: 'Barrel', seasonal: true },
	{ type: box.type, name: 'Box', seasonal: true },
	{ type: boxLanterns.type, name: 'Box of lanterns' },
	{ type: boxFruits.type, name: 'Box of fruits' },
	{ type: cookieTable2.type, name: 'Cookie table' },
	{ type: table1.type, name: 'Small table' },
	{ type: table2.type, name: 'Large table' },
	{ type: table3.type, name: 'Long table' },
	{ type: lanternOn.type, name: 'Lantern' },
	{ type: pumpkin.type, name: 'Pumpkin' },
	{ type: jackoOn.type, name: `Jack-o'-lantern (lit)` },
	{ type: jackoOff.type, name: `Jack-o'-lantern (unlit)` },
	{ type: crate1A.type, name: 'Large crate', seasonal: true, variant: 'large-crate' },
	{ type: crate3A.type, name: 'Small crate (1)', variant: 'small-crate' },
	{ type: crate2A.type, name: 'Lockbox', seasonal: true, variant: 'lockbox' },
	{ type: largeLeafedBush1.type, name: 'Large plant', seasonal: true, autumn: true },
	{ type: largeLeafedBush3.type, name: 'Small plant', seasonal: true },
	{ type: picture1.type, name: 'Picture (1)' },
	{ type: picture2.type, name: 'Picture (2)' },
	{ type: window1.type, name: 'Window' },
	{ type: bookshelf.type, name: 'Bookshelf' },
	{ type: rock.type, name: 'Rock' },
];

export const lindenFurniture: PlaceableEntity[] = [
	{ type: register('linden-chair-rose', fabric('chair')).type,
		name: 'Armchair (rose)', variant: 'chair' },
	{ type: register('linden-chair-lagoon', fabric('chair')).type,
		name: 'Armchair (lagoon)', variant: 'chair' },
	{ type: register('linden-chair-plum', fabric('chair')).type,
		name: 'Armchair (plum)', variant: 'chair' },
	{ type: register('linden-sofa-rose', fabric('sofa')).type,
		name: 'Sofa (rose)', variant: 'sofa' },
	{ type: register('linden-sofa-lagoon', fabric('sofa')).type,
		name: 'Sofa (lagoon)', variant: 'sofa' },
	{ type: register('linden-sofa-plum', fabric('sofa')).type,
		name: 'Sofa (plum)', variant: 'sofa' },
	{ type: register('linden-bed-rose', fabric('bed')).type,
		name: 'Bed (rose)', variant: 'bed' },
	{ type: register('linden-bed-lagoon', fabric('bed')).type,
		name: 'Bed (lagoon)', variant: 'bed' },
	{ type: register('linden-bed-plum', fabric('bed')).type,
		name: 'Bed (plum)', variant: 'bed' },
	{ type: register('linden-nightstand', cabinet('nightstand', 23, 12, 21, 19, 17)).type,
		name: 'Nightstand', variant: 'nightstand' },
	{ type: register('linden-dresser', cabinet('dresser', 45, 12, 21, 21, 31)).type, name: 'Dresser', variant: 'dresser' },
	{ type: register('linden-desk', cabinet('desk', 51, 14, 17, 23, 38)).type,
		name: 'Writing desk', variant: 'desk' },
	{ type: register('linden-hutch', cabinet('hutch', 37, 10, 40, 20, 28)).type,
		name: 'Book cabinet', variant: 'hutch' },
	{ type: register('linden-bench', cabinet('bench', 49, 9, 12, 18, 36)).type,
		name: 'Garden bench', variant: 'bench' },
	{ type: register('linden-planter', mixColliderRect(-12, -7, 25, 7)).type,
		name: 'Rose planter' },
	{ type: register('linden-tea').type,
		name: 'Tea tray' },
];

// Freestanding pieces use the object budget. The saw still edits joined wall edges.
export const fencePieces: PlaceableEntity[] = [
	{ type: woodenFencePole1.type, name: 'Wooden fence post', seasonal: true },
	{ type: woodenFenceBeamH1.type, name: 'Wooden fence (horizontal)', rotatedType: woodenFenceBeamV1.type, seasonal: true },
	{ type: woodenFenceBeamV1.type, name: 'Wooden fence (vertical)', rotatedType: woodenFenceBeamH1.type, seasonal: true },
	{ type: stoneWallPole1.type, name: 'Stone fence pillar', seasonal: true },
	{ type: stoneWallBeamH1.type, name: 'Stone fence (horizontal)', rotatedType: stoneWallBeamV1.type, seasonal: true },
	{ type: stoneWallBeamV1.type, name: 'Stone fence (vertical)', rotatedType: stoneWallBeamH1.type, seasonal: true },
];

placeableEntities.push(...lindenFurniture, ...fencePieces,
	{ type: lanternOnWall.type, name: 'Wall lantern' },
	{ type: lanternOnTable.type, name: 'Table lantern' },
	{ type: crystalLantern.type, name: 'Crystal lantern' },
	{ type: crate1B.type, name: 'Large crate (2)', seasonal: true, variant: 'large-crate' },
	{ type: crate3B.type, name: 'Small crate (2)', variant: 'small-crate', seasonal: true },
	{ type: crate2B.type, name: 'Lockbox (2)', seasonal: true, variant: 'lockbox' },
);

// Use a separate decoration for tools. A placed hammer must never equip a builder.
export const gardenLanternPost = register('garden-lantern-post', mixColliderRect(-4, -3, 8, 6, false));

function verticalTable(name: string, horizontal: CreateEntityMethod, width: number, depth: number) {
	const table = register(name, mixColliderRect(-width / 2, -depth, width, depth));
	const item = placeableEntities.find(p => p.type === horizontal.type)!;
	item.rotatedType = table.type;
	placeableEntities.push({ name: item.name + ' (vertical)', type: table.type, rotatedType: horizontal.type });
}

verticalTable('small-table-v', table1, 24, 36);
verticalTable('large-table-v', table2, 42, 54);
verticalTable('long-table-v', table3, 18, 48);

placeableEntities.push(
	{ type: gardenLanternPost.type, name: 'Lantern post' },
	{ type: torchOn.type, name: 'Torch (lit)' }, { type: torchOff.type, name: 'Torch (unlit)' },
	{ type: boxBaskets.type, name: 'Box of baskets' }, { type: boxGifts.type, name: 'Box of gifts' },
	{ type: register('display-hammer', mirrorTool).type, name: 'Hammer', mirror: true },
	{ type: register('display-saw', mirrorTool).type, name: 'Saw', mirror: true },
	{ type: register('display-shovel', mirrorTool).type, name: 'Shovel', mirror: true },
	{ type: rake.type, name: 'Rake', mirror: true }, { type: pickaxe.type, name: 'Pickaxe', mirror: true },
	{ type: rock2.type, name: 'Small rock (1)', seasonal: true }, { type: rock3.type, name: 'Small rock (2)', seasonal: true },
	{ type: largeLeafedBush2.type, name: 'Large plant (2)', seasonal: true, autumn: true },
	{ type: largeLeafedBush4.type, name: 'Small plant (2)', seasonal: true },
	...[flower1, flower2, flower3].map((f, i) => ({ type: f.type, name: 'Flower (' + (i + 1) + ')' })),
	...[flowerPatch1, flowerPatch2, flowerPatch3, flowerPatch4, flowerPatch5, flowerPatch6, flowerPatch7]
		.map((f, i) => ({ type: f.type, name: 'Flower patch (' + (i + 1) + ')' })),
	...[clover1, clover2, clover3, clover4].map((f, i) => ({ type: f.type, name: 'Clover (' + (i + 1) + ')' })),
	{ type: register('cushioned-seat',
		fabric('cushion'),
		(base, options, world) => seating('cushion', base, options, world, 28, 10)).type, name: 'Cushioned seat', variant: 'seat' },
);

function scenery(name: string, variants: CreateEntityMethod[]) {
	return variants.map((v, i) => ({ type: v.type, name: name + ' (' + (i + 1) + ')' }));
}

// Display copies have no pickup, seasonal reward or tool interaction.
function display(id: string, name: string): PlaceableEntity {
	return { name, type: register('display-' + id).type };
}

placeableEntities.push(
	{ type: register('display-toolbox', mixColliderRect(-15, -10, 30, 10)).type, name: 'Toolbox' },
	{ type: register('display-empty-toolbox', mixColliderRect(-15, -10, 30, 10)).type, name: 'Empty toolbox' },
	display('apple', 'Apple'), display('green-apple', 'Green apple'),
	display('orange', 'Orange'), display('pear', 'Pear'),
	display('banana', 'Banana'), display('mango', 'Mango'),
	display('lemon', 'Lemon'), display('lime', 'Lime'),
	display('carrot', 'Carrot'),
	display('grapes', 'Grapes'), display('green-grapes', 'Green grapes'),
	display('cookie', 'Cookie'), display('pony-cookie', 'Pony cookie'),
	display('cane', 'Candy cane'), display('candy', 'Candy'),
	display('gift', 'Small gift'), display('box-gift', 'Box gift'),
	display('striped-gift', 'Striped gift'),
	display('basket', 'Basket'), display('egg-basket', 'Egg basket'),
	display('egg-basket-3', 'Egg basket (2)'), display('egg-basket-4', 'Egg basket (3)'),
	...[tree1, tree2, tree3, pine1, pine2].map((v, i) => ({
		type: v.type, name: ['Sapling', 'Small tree', 'Young tree', 'Pine sapling', 'Small pine'][i], seasonal: true, autumn: true,
	})),
	...scenery('Tree stump', [tree5Stump, treeStump1, treeStump2]),
	...scenery('Leaves', [leaves1, leaves2, leaves3, leaves4, leaves5]),
	...scenery('Carrot plant', [carrot2, carrot2b, carrot3, carrot4]),
	...scenery('Cave rock', [rockB, rock2B, rock3B]),
	...scenery('Water rock', [waterRock1, waterRock2, waterRock3, waterRock4, waterRock5, waterRock6,
		waterRock7, waterRock8, waterRock9, waterRock10, waterRock11]),
	...scenery('Crystal group', [crystals1, crystals2, crystals3, crystals4, crystals5,
		crystals6, crystals7, crystals8, crystals9, crystals10]),
	...scenery('Water crystal', [waterCrystal1, waterCrystal2, waterCrysta3]),
	...scenery('Sand pile', [sandPileTinier, sandPileTiny, sandPileSmall, sandPileMedium, sandPileBig]),
	...scenery('Snow pile', [snowPileTinier, snowPileTiny, snowPileSmall, snowPileMedium, snowPileBig]),
	...scenery('Snowpony', snowponies),
	...scenery('Gift pile', [giftPile1, giftPile2, giftPile3, giftPile4, giftPile5, giftPile6]),
	{ type: holly.type, name: 'Holly' }, { type: mistletoe.type, name: 'Mistletoe' },
);

function softFurniture(name: string, kind: string, width: number, depth: number, sideWidth: number, sideDepth: number): PlaceableEntity {
	const entity = register('linden-' + kind, upholstery(kind, width, depth, sideWidth, sideDepth));
	return { name, type: entity.type, variant: kind };
}

placeableEntities.push(
	softFurniture('Small pillow', 'small-pillow', 20, 14, 14, 20),
	softFurniture('Large pillow', 'large-pillow', 32, 20, 20, 32),
	softFurniture('Pillow seat', 'pillow-seat', 32, 21, 23, 30),
	softFurniture('Pillow blanket (1)', 'pillow-blanket', 48, 23, 48, 23),
	softFurniture('Pillow blanket (2)', 'pillow-blanket-trim', 54, 28, 54, 28),
	softFurniture('Small sofa', 'small-sofa', 42, 13, 23, 31),
	softFurniture('Small armless sofa', 'small-armless', 36, 13, 23, 27),
	softFurniture('Large sofa', 'large-sofa', 72, 13, 23, 54),
	softFurniture('Large armless sofa', 'large-armless', 66, 13, 23, 50),
	softFurniture('Corner sofa', 'corner-sofa', 34, 25, 34, 25),
);

// The map editor can layer cliffs over terrain; the house and island furniture tools cannot.
export const editorCliffs = [
	{ type: cliffS1.type, name: 'Cliff face (left end)' },
	{ type: cliffS2.type, name: 'Cliff face (middle)' },
	{ type: cliffS3.type, name: 'Cliff face (right end)' },
	{ type: cliffSb.type, name: 'Cliff face (straight)' },
	{ type: cliffSW.type, name: 'Cliff face (southwest corner)' },
	{ type: cliffSE.type, name: 'Cliff face (southeast corner)' },
	{ type: cliffTopN.type, name: 'Cliff top (north edge)' },
	{ type: cliffTopNW.type, name: 'Cliff top (northwest corner)' },
	{ type: cliffTopNE.type, name: 'Cliff top (northeast corner)' },
	{ type: cliffTopW.type, name: 'Cliff top (west edge)' },
	{ type: cliffTopE.type, name: 'Cliff top (east edge)' },
	{ type: cliffTopTrimLeft.type, name: 'Cliff top trim (left)' },
	{ type: cliffTopTrimRight.type, name: 'Cliff top trim (right)' },
	{ type: cliffMidTrimLeft.type, name: 'Cliff middle trim (left)' },
	{ type: cliffMidTrimRight.type, name: 'Cliff middle trim (right)' },
	{ type: cliffBotTrimLeft.type, name: 'Cliff bottom trim (left)' },
	{ type: cliffBotTrimRight.type, name: 'Cliff bottom trim (right)' },
];
// The base catalog occupies slots 0–712. Append new types in modes/shared.ts to keep later IDs stable.
export const modeEntities = registerModeObjects(register);
export const editorEntities: PlaceableEntity[] = [
	...placeableEntities, ...editorCliffs, { type: sign.type, name: 'Sign' },
	{ type: modeEntities.invisibleWall.type, name: 'Invisible wall' },
];

export const fruits = [
	apple, apple2, appleGreen, appleGreen2, orange, pear, banana,
	lemon, lime, carrotHeld, mango, grapesGreen[0], grapesPurple[0],
];

export const tools = [
	{ type: saw.type,
		text: 'Saw: place & remove walls\nUse [mouse wheel] to switch wall type\nDrag selection to place or remove wall section\n' +
			'Hold [Shift] to pick wall type\nHold [Control] to remove wall section\nPress [Space] to switch colors\nPress [Escape] to cancel',
		textMobile: 'Saw: tap an edge to build. Select Remove walls to erase.' },
	{ type: broom.type, text: 'Broom: remove furniture', textMobile: undefined },
	{ type: hammer.type,
		text: 'Hammer: place furniture\nuse [Tab] to search or [mouse wheel] to switch item',
		textMobile: 'Hammer: place furniture\ntap the hammer button to choose an item' },
	{ type: shovel.type,
		text: 'Shovel: change floor\nUse [mouse wheel] to switch floor type\nHold [Shift] to pick floor type\n' +
			'Press [Space] to switch colors\nPress [Escape] to cancel',
		textMobile: 'Shovel: change floor\nTap a tile or choose Paint area and tap two corners.' },
];

export const candies1Types = [candyCane1, candyCane2, cookie, cookiePony].map(e => e.type);
export const candies2Types = [cookie, cookiePony].map(e => e.type);

if (DEVELOPMENT) {
	if (pony.type !== PONY_TYPE) {
		throw new Error(`Invalid pony type ${pony.type} !== ${PONY_TYPE}`);
	}

	for (const { type } of entities) {
		if (type === 0)
			continue;

		const entity = createEntity(type, 0, 0, 0, {}, defaultWorldState);
		const name = getEntityTypeName(type);

		if (entity.colliders) {
			const maxWidth = (hasFlag(entity.flags, EntityFlags.Movable) ? 1 : 4) * tileWidth;
			const maxHeight = (hasFlag(entity.flags, EntityFlags.Movable) ? 1 : 5) * tileHeight;

			for (const { x, y, w, h } of entity.colliders) {
				if ((x < -maxWidth || (x + w) > maxWidth || y < -maxHeight || (y + h) > maxHeight)) {
					throw new Error(`Invalid entity "${name}": Collider too large ${JSON.stringify({ x, y, w, h })}`);
				}
			}
		}
	}
}
