/**
 * Object logic shared by the TypeScript SDK and Blueprint graphs. A graph compiles to the same
 * {@link Behavior} an author writes by hand, and both act only through {@link LogicContext}.
 */
import type { UiPanel } from './logicUi';
export type { UiPanel } from './logicUi';
/** Ordered pair of horizontal and vertical components. */
export type Vector = readonly [x: number, y: number];
/** Name of one primitive, vector or live reference accepted by a logic variable. */
export type ScalarType = 'boolean' | 'int' | 'number' | 'string' | 'vector' | 'object' | 'player';
/** A scalar or a homogeneous list of scalars. */
export type ValueType = ScalarType | `list:${ScalarType}`;
/** `null` is the only absent value. It is never equal to false, zero or an empty string. */
export type Value = null | boolean | number | string | Vector | readonly Value[];
/** Choose one value per object, map or player. */
export type Scope = 'object' | 'map' | 'player';

export const LOGIC_STEPS = 512;
export const LOGIC_ITERATIONS = 64;
export const LIST_LIMIT = 32;
export const TEXT_LIMIT = 96;
export const SIGN_LABEL_LIMIT = 48;
export const DELAY_MIN = 0.1;
export const DELAY_LIMIT = 3600;
// Per owner, independent of capacity shared by all scripts on the live map.
export const SPAWN_LIMIT = 16;
export const PENDING_LIMIT = 16;
export const PANEL_LIMIT = 4;

/** Typed initial state for a behavior. The scope determines which users share a change. */
export interface Variable {
	name: string;
	type: ValueType;
	scope: Scope;
	initial: Value;
	/** Survives a server restart. Object and player references cannot persist. */
	persist?: boolean;
	/** Other objects on the same map can read an object variable marked public. */
	public?: boolean;
}

/** Context passed to a handler. Use live references only for the lifetime of this event chain. */
export interface LogicEvent {
	/** Map-local reference to the player who started this chain. Expires on travel, disconnect or character change. */
	actor: string | null;
	/** Reference to the sending object. A replacement with the same permanent ID has a different reference. */
	source: string | null;
	value: Value;
}

/** Synchronous callback invoked by the map runtime or the editor preview. */
export type Handler = (ctx: LogicContext, event: LogicEvent) => void;

/** Object event handlers and their variable declarations. Omit events the object ignores. */
export interface Behavior {
	variables?: readonly Variable[];
	use?: Handler;
	init?: Handler;
	destroy?: Handler;
	enter?: Handler;
	exit?: Handler;
	/** Once at zero HP. Actor is the participating player, source is the defeated NPC or null for the player. */
	death?: Handler;
	message?: Readonly<Record<string, Handler>>;
	timer?: Readonly<Record<string, Handler>>;
	/** Map listeners must declare the same map variable, including type and persistence. */
	changed?: Readonly<Record<string, Handler>>;
	/** Button presses and input submissions by element: `button` or `input`. */
	ui?: Readonly<Record<string, Handler>>;
}

/** Server SDK v1. Result of a successful interaction with a live placement. */
export interface UseResult {
	/** Private system message for the player who used the object. */
	message: string;
	/** A finite positive delay in seconds removes the object until its return spot is clear. */
	respawnSeconds?: number;
}

/** Require nonblank text within the logic string limit. */
export function validUseMessage(value: unknown): value is string {
	return typeof value === 'string' && !!value.trim() && isScalar('string', value);
}

/** Accept zero for no return delay or 0.1–3,600 seconds. */
export function validReturnSeconds(value: unknown): value is number {
	return typeof value === 'number' && (value === 0 || value >= DELAY_MIN && value <= DELAY_LIMIT);
}

/**
 * Everything authored logic can do. Every method validates its target on the current map.
 * Methods returning a boolean report false when the server refuses the change.
 */
export interface LogicContext {
	/** Live reference to the object running this handler. */
	readonly self: string;
	/** Resolve a map lookup key to the current object reference. Missing keys return null. */
	find(key: string): string | null;
	/** Check whether a reference still resolves before acting on it. */
	exists(ref: string | null): boolean;
	/** `player` is required for player variables and ignored otherwise. */
	get(name: string, player?: string | null): Value;
	/** Write a declared variable. Supply the actor reference for player scope. */
	set(name: string, value: Value, player?: string | null): void;
	/** Restore the variable's initial value for the selected scope. */
	reset(name: string, player?: string | null): void;
	/** Subtract a positive amount atomically. Refuse fractional int debits and changes lost to rounding. */
	take(name: string, amount: number, player?: string | null): boolean;
	/**
	 * Replace a declared variable only while it equals `expected`. Returns false if another handler changed it first.
	 * @example
	 * ```ts
	 * // Declare claimed as a map-scoped boolean initialized to false.
	 * if (ctx.compareAndSet('claimed', false, true)) {
	 *     ctx.say(event.actor, 'You claimed the chest.');
	 * }
	 * ```
	 */
	compareAndSet(name: string, expected: Value, value: Value, player?: string | null): boolean;
	/** Read a public object variable from another object. Absent or private reads return null. */
	read(ref: string | null, name: string): Value;
	/**
	 * Queue a named message on another object. Returns false if the receiver or handler is absent or the queue is full.
	 * @example
	 * ```ts
	 * const door = ctx.find('gate');
	 * if (!ctx.send(door, 'open')) ctx.say(event.actor, 'Gate unavailable');
	 * ```
	 */
	send(target: string | null, message: string, value?: Value): boolean;
	/** Run later while the owner, source and original player session remain on this map. */
	after(seconds: number, run: () => void): void;
	/** Schedule the named timer handler in seconds. Starting the same name replaces its deadline. */
	startTimer(name: string, seconds: number): void;
	/** Drop a pending named timer. A missing timer has no effect. */
	cancelTimer(name: string): void;
	/** Tile coordinates of a current logic object, owned NPC or player. */
	position(ref: string | null): Vector | null;
	/** Move a live logic object in tile coordinates. A solid object needs a vacant destination. */
	setPosition(ref: string | null, at: Vector): boolean;
	/** Read solidity. Returns null for a missing object or one waiting to return. */
	collision(ref: string | null): boolean | null;
	/** Make an object passable or restore solidity. An occupied footprint blocks restoration. */
	setCollision(ref: string | null, solid: boolean): boolean;
	/** Create a runtime object. It is never saved into the map and leaves with its owner. */
	spawn(sprite: string, at: Vector): string | null;
	/** Create an owned, passable sign. Its label is public. Each visitor reads the message privately. */
	spawnSign(at: Vector, label: string, text: string): string | null;
	/** Opt into this object's combat session from Use. The map builder registers the available definitions. */
	enterCombat(player: string | null): boolean;
	/** Release the actor's equipment and NPCs. Old contexts cannot control a new session. */
	leaveCombat(player: string | null): boolean;
	/** Read the participating actor or an owned NPC. A missing or retired reference returns null. */
	health(ref: string | null): number | null;
	/** Apply 1–10000 damage. Reaching zero emits death once and retires a defeated NPC. */
	damage(ref: string | null, amount: number): boolean;
	/** Restore a dead actor at the first vacant point in the named spawn group. */
	respawn(player: string | null, spawn: string): boolean;
	/** Create a registered NPC on vacant ground. The returned object reference lasts up to two minutes. */
	spawnNpc(kind: string, at: Vector): string | null;
	/** Start a straight leg of up to eight tiles. A later obstruction stops the NPC. */
	moveNpc(ref: string | null, at: Vector): boolean;
	/** Select a different registered weapon with its starting rounds. Keeps the firing cooldown. */
	equip(player: string | null, weapon: string): boolean;
	/** Read the actor's supply. Returns zero before equipping and null outside the session. */
	ammo(player: string | null): number | null;
	/** Add whole rounds to the equipped weapon, up to 10000 total. */
	refill(player: string | null, rounds: number): boolean;
	/** Aim in tile coordinates at an owned NPC. Only a clear, in-range hit consumes a round. */
	shoot(player: string | null, weapon: string, target: string | null, aim: Vector): boolean;
	/** Retire a logic object or owned NPC. Players cannot be removed through this method. */
	remove(ref: string | null): boolean;
	/** Private system message. */
	say(player: string | null, text: string): boolean;
	/** Show a panel to one connected player. A newer panel replaces the previous one. */
	showUi(player: string | null, panel: string, content: UiPanel): boolean;
	/** Close a matching panel for the specified player. */
	hideUi(player: string | null, panel: string): boolean;
	/** Finish the current Use with a private reply and an optional return. Shares the single attempt with run. */
	finishUse(result: UseResult): boolean;
	/**
	 * Attempt one registered operation from Use or its delayed continuation. Other events return null. The same
	 * operation, argument rules, one-use claim and reply as a direct Use binding. `args` holds `value`
	 * for an integer or text operation and `dialogue` with `stock` for a trader offer.
	 * Returns the private reply, or null when the server declines. An unavailable operation, a wrong
	 * version or an argument outside its bounds is an error that stops the handler.
	 */
	run(id: string, version: number, module: number, args: Readonly<Record<string, Value>>): string | null;
}

/** Check nonblank sign text or a label of at most 48 UTF-16 units. */
export function validSignField(field: string, value: unknown) {
	return validUseMessage(value) &&
		(field === 'text' || field === 'label' && value.length <= SIGN_LABEL_LIMIT);
}

/** Check one value against its declared scalar type. */
export function isScalar(type: ScalarType, value: unknown): boolean {
	switch (type) {
		case 'boolean': return typeof value === 'boolean';
		case 'int': return Number.isSafeInteger(value);
		case 'number': return typeof value === 'number' && Number.isFinite(value);
		case 'string': return typeof value === 'string' && value.length <= TEXT_LIMIT && !/[\x00-\x1f\x7f]/.test(value);
		case 'vector': return Array.isArray(value) && value.length === 2 && Number.isFinite(value[0]) && Number.isFinite(value[1]);
		case 'object':
		case 'player': return typeof value === 'string' && value.length <= 64;
		default: return false;
	}
}

/** `null` satisfies every type. A variable's initial value and stored records use this check. */
export function isValue(type: ValueType, value: unknown): value is Value {
	if (value === null) return true;
	if (!type.startsWith('list:')) return isScalar(type as ScalarType, value);
	if (!Array.isArray(value) || value.length > LIST_LIMIT) return false;
	// Array.every skips holes. JSON would write them as null and break the next load.
	for (const item of value) if (!isScalar(type.slice(5) as ScalarType, item)) return false;
	return true;
}

// A live reference belongs to a different domain from all valid Logic strings.
// The separator cannot enter through a text field, be joined from text or be saved as text.
export const objectPrefix = 'o@\x1f', playerPrefix = 'p@\x1f';
/** Identify a tagged object or player handle. */
export function referenceKind(value: unknown) {
	if (typeof value !== 'string') return;
	if (value.includes(objectPrefix)) return 'object';
	if (value.includes(playerPrefix)) return 'player';
	return;
}

/** Keep legacy literals readable, but never let a live handle cross reference domains via untyped data. */
export function isRuntimeValue(type: ValueType, value: Value) {
	if (!isValue(type, value)) return false;
	const wrong = type.endsWith('player') ? 'o@' : type.endsWith('object') ? 'p@' : '';
	if (!wrong) return true;
	const matches = (item: Value) => typeof item !== 'string' || !item.startsWith(wrong);
	return Array.isArray(value) ? value.every(matches) : matches(value);
}

/** Obtain the starting value from the variable declaration. */
export function initialValue({ type, initial }: Variable) {
	return isRuntimeValue(type, initial) ? initial : null;
}

/** Shared by live variables and the inspector's in-memory trace. Storage owns validation and notifications. */
export function variableActions(get: LogicContext['get'], set: LogicContext['set'], lookup: (name: string) => Variable,
	alive: () => boolean): Pick<LogicContext, 'get' | 'set' | 'reset' | 'take' | 'compareAndSet'> {
	return {
		get, set,
		reset: (name, player) => set(name, initialValue(lookup(name)), player),
		take: (name, amount, player) => {
			const have = get(name, player);
			if (!Number.isFinite(amount) || amount <= 0 || typeof have !== 'number' || have < amount) return false;
			const left = have - amount;
			if (left === have || (lookup(name).type === 'int' && !Number.isSafeInteger(amount))) return false;
			set(name, left, player);
			return true;
		},
		compareAndSet: (name, expected, value, player) => {
			if (!alive() || !sameValue(get(name, player), expected)) return false;
			set(name, value, player);
			return true;
		},
	};
}

/** Compare logic values by content, including vector and list elements. */
export function sameValue(a: Value, b: Value): boolean {
	if (!Array.isArray(a) || !Array.isArray(b)) return a === b;
	return a.length === b.length && a.every((item, i) => sameValue(item, b[i]));
}

/** Add two vectors component by component. */
export const addVector = (a: Vector, b: Vector): Vector => [a[0] + b[0], a[1] + b[1]];
/** Return the first vector minus the second. */
export const subtractVector = (a: Vector, b: Vector): Vector => [a[0] - b[0], a[1] - b[1]];
/** Multiply both coordinates by the same factor. */
export const scaleVector = (a: Vector, n: number): Vector => [a[0] * n, a[1] * n];
/** Return the Euclidean length of the vector. */
export const vectorLength = (a: Vector) => Math.hypot(a[0], a[1]);
/** Return a unit vector in the same direction. A zero vector stays zero. */
export const normalizeVector = (a: Vector): Vector => vectorLength(a) ? scaleVector(a, 1 / vectorLength(a)) : [0, 0];
/** Interpolate from the first vector to the second. Values outside 0–1 extrapolate. */
export const lerpVector = (a: Vector, b: Vector, t: number): Vector => addVector(a, scaleVector(subtractVector(b, a), t));
