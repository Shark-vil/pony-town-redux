import { randomUUID } from 'node:crypto';
import { cloneDeep } from 'lodash';
import { opaque, readRecord, writeRecord } from './editorRecords';
import { join } from 'node:path';
import { rectsIntersect } from '../common/rect';
import { containsPoint } from '../common/utils';
import { isOutsideMap } from '../common/collision';
import type { MapObject } from '../common/mapEditor';
import { logicUiContract, logicUiMessages, UI_PANEL_NAME, panelState, PanelState } from '../common/logicUi';
import { activeChannel, mapChannel, ModeChannel, modeClientReady } from './modeNetwork';
import { createBaseEntity, createEntity, editorEntities, getEntityType } from '../common/entities';
import {
	Behavior, DELAY_LIMIT, DELAY_MIN, Handler, initialValue, isRuntimeValue, LogicContext, LogicEvent, PANEL_LIMIT,
	objectPrefix, PENDING_LIMIT, playerPrefix, referenceKind, sameValue, SPAWN_LIMIT, validReturnSeconds, validSignField, validUseMessage,
	Value, Variable, variableActions, Vector,
} from '../common/logic';
import { placementFootprint } from '../common/elevation';
import { completeUse, liveClearance, waitForReturn } from './placement';
import { Combat, CombatDefinitions, CombatOwner } from './combat';
import { signReader } from './controllerUtils';
import { executeUse, markClaimed } from './mapActions';
import { compileGraph, operationArgument, validVariables, valueTypes } from '../common/logicGraph';
import type { LogicGraph } from '../common/logicGraph';
import { roundPosition } from '../common/positionUtils';
import { forEachRegionInBounds } from './serverMap';
import { filterBadWords } from '../common/swears';
import { filterUrls } from './chat';
import { ServerFlags } from '../common/interfaces';
import { saySystem } from './chat';
import { logger } from './consoleLogger';
import { canUseObject, setEntityName } from './entityUtils';
import type { IClient, ServerEntity, ServerMap } from './serverInterfaces';
import type { World } from './world';

/** Map-local identity, sprite and coordinates for a scripted object. */
export interface LogicPlacement {
	/** Permanent identity. Persistent object variables use it. */
	id: string;
	/** Author-chosen name for {@link LogicContext.find}. */
	key?: string;
	/** Registered sprite key available to this map's editor. */
	sprite: string;
	x: number;
	y: number;
	label?: string;
	/** Defaults to `pass`. */
	collision?: MapObject['collision'];
	/** Use range in tiles. */
	range?: number;
	/** Trigger rectangle in tiles, centred on the object. */
	area?: { w: number; h: number };
}

interface Viewer {
	client: IClient;
	character: string;
	account: string;
	pony: ServerEntity;
	revision?: number;
}

type Use = Pick<LogicContext, 'run' | 'finishUse'> & { enter(): boolean };

interface Instance {
	ref: string;
	place: LogicPlacement;
	behavior: Behavior;
	graph?: LogicGraph;
	variables: Variable[];
	entity: ServerEntity;
	/** Set for runtime objects. They are removed with their owner. */
	owner?: string;
	authored: boolean;
	readonly alive: boolean;
	removed?: boolean;
	removing?: boolean;
	/** Retain this instance's data and timers while its entity is away. */
	returnAt?: number;
	/** Collider restored by setCollision. An object placed as pass becomes a full tile. */
	solid: 'sprite' | 'block';
	inside: Set<string>;
	timers: Map<string, number>;
	delays: { due: number; actor: string | null; source: string | null; session?: CombatOwner; run(): void }[];
}

const QUEUE_LIMIT = 256, EVENTS_PER_PUMP = 64, OBJECT_LIMIT = 256;
const STATE_BYTES = 256 * 1024, VARIABLE_LIMIT = 4096;
const sprites = new Set(editorEntities.map(e => e.type));
const logics = new WeakMap<ServerMap, MapLogic>();

function variableKey(where: string, variable: Variable) {
	return (variable.persist ? '!' : '') + where + ':' + variable.name + ':' + variable.type;
}

// Parse from the right because a mode's permanent placement ID may itself contain colons.
function validEntry(key: string, initial: Value) {
	return valueTypes.some(type => {
		if (!key.endsWith(':' + type)) return false;
		const end = key.length - type.length - 1;
		const start = key.lastIndexOf(':', end - 1);
		if (start < 1) return false;
		const name = key.slice(start + 1, end);
		const owner = key.slice(0, start);
		const scope = owner === 'm' ? 'map' : /^p:[^:]+$/.test(owner) ? 'player' : owner.startsWith('o:') ? 'object' : undefined;
		return !!scope && validVariables([{ name, type, scope, initial, persist: true }]);
	});
}

// Values have at most two array levels after validation (a list of vectors).
function snapshot(value: Value): Value {
	return Array.isArray(value) ? Object.freeze(value.map(snapshot)) : value;
}

/**
 * One server-owned logic runtime per map. TypeScript modes call {@link MapLogic.add}; published
 * Blueprint objects use the same method.
 */
export class MapLogic {
	private objects = new Map<string, Instance>();
	private objectIds = new Map<string, string>();
	private viewers = new Map<string, Viewer>();
	private byClient = new WeakMap<IClient, string>();
	private disposed = false;
	private keys = new Map<string, string>();
	private placed = { claimed: new Map<string, string>(), exchanges: new Map<string, number>() };
	private queue: { target: Instance; run: Handler; event: LogicEvent; use?: Use; session?: CombatOwner }[] = [];
	private memory = new Map<string, Value>();
	private owners = new Map<string, string>();
	private pumping = false;
	private dirty = false;
	private saved = 0;
	private broken = false;
	private combat?: Combat;
	private stamp?: string;
	private channel?: ModeChannel;
	private offUi?: () => void;
	private panels = new Map<string, { owner: Instance; name: string; panel: PanelState }>();
	/** Panel names each owner has used. A removed owner starts again. */
	private panelNames = new WeakMap<Instance, Set<string>>();

	/** Load stored variables for one map. Use mapLogic to share the runtime across placements. */
	constructor(private world: World, readonly map: ServerMap, private file?: string) {
		this.load();
	}

	/** Opt this map into combat. A script still needs a player's live Use to enter a session. */
	registerCombat(definitions: CombatDefinitions) {
		if (this.disposed || this.combat) throw new Error('Cannot register combat');
		this.combat = new Combat(this.world, this.map, definitions);
	}

	/** Preserve the original placement geometry for later editor validation. @internal */
	static captureTemplate(map: ServerMap) {
		const runtime = logics.get(map);
		if (!runtime || map.logicTemplate || map.editor) return;
		// The cold loader sees the builder's objects even if gameplay later moves or consumes them.
		const placements = [...runtime.objects.values()].filter(o => !o.authored).map(({ place, entity }) => {
			const { type, x, y, flags, colliders, collidersBounds } = entity;
			const use = !!entity.interact || entity.interactAction !== undefined;
			const body = { ...createBaseEntity(type, 0, x, y), flags, colliders, collidersBounds };
			return { id: place.id, key: place.key, body, use };
		});
		map.logicTemplate = { placements, owners: new Map(runtime.owners) };
	}

	/** Place an object with behavior. Throws on an invalid placement or declaration. */
	add(place: LogicPlacement, behavior: Behavior = {}, authored = false, existing?: ServerEntity): string {
		if (this.disposed) throw new Error('Map logic is disposed');
		const { map } = this;
		if (map.editorInterrupted) throw new Error('Map activation interrupted');
		// Storage keeps the authored ID. Live references identify this incarnation on this map only.
		const ref = objectPrefix + randomUUID();
		if (this.objectIds.has(place.id) || (place.key && this.keys.has(place.key))) throw new Error('Duplicate object ID or key');
		if (!sprites.has(getEntityType(place.sprite)) || !this.inside(place.x, place.y) || !validVariables(behavior.variables || []) ||
			this.objects.size >= OBJECT_LIMIT) throw new Error('Invalid logic object ' + place.id);
		const variables = (behavior.variables || []).map(v => ({ ...v, initial: snapshot(v.initial) }));
		if (this.addressConflict(place.id, variables)) throw new Error('Conflicting variable address on ' + place.id);
		const object: Instance = {
			ref, place: { ...place }, solid: place.collision === 'sprite' ? 'sprite' : 'block', behavior, variables,
			entity: undefined!, authored, inside: new Set(), timers: new Map(), delays: [],
			// A partial installation must also revoke timers, queued events and contexts retained by mode code.
			get alive() { return !this.removed && !map.editorInterrupted; },
		};
		for (const variable of variables) {
			if (variable.scope === 'object') this.owners.set(variableKey('o:' + place.id, variable), place.id);
		}
		this.objects.set(ref, object);
		this.objectIds.set(place.id, ref);
		if (place.key) this.keys.set(place.key, ref);
		if (existing) this.attach(object, existing);
		else this.createEntity(object);
		return ref;
	}

	/** Install a Blueprint and make its source available as a copy in the map inspector. */
	addGraph(place: LogicPlacement, graph: LogicGraph): string {
		const source = cloneDeep(graph);
		const ref = this.add(place, compileGraph(source, undefined, this.world.mode.operations));
		this.objects.get(ref)!.graph = source;
		return ref;
	}

	/** @internal Separate code-installed graphs from the editable layout. */
	static editorGraphs(map: ServerMap) {
		const result = new Map<ServerEntity, MapObject>();
		for (const { entity, place, graph } of logics.get(map)?.objects.values() || []) {
			if (!graph || !entity.region) continue;
			result.set(entity, {
				id: 'script:' + place.id, sprite: place.sprite, x: entity.x, y: entity.y,
				label: entity.name || place.label || '', collision: place.collision || 'pass', range: place.range ?? 3,
				logic: { graph, key: place.key, area: place.area },
			});
		}
		return result;
	}

	/** Run On Created after every object of a load exists, so references resolve. */
	start(refs: string[]) {
		for (const ref of refs) {
			// Code written against the original start API may still name a placement as o:<id>.
			const object = this.objects.get(ref.startsWith('o:') ? this.objectIds.get(ref.slice(2))! : ref);
			if (object) this.emit(object, object.behavior.init);
		}
		this.pump();
	}

	/** Drop published objects with their timers and runtime copies. Persistent values stay on disk. */
	clearAuthored() {
		for (const [ref, object] of this.objects) {
			if (object.authored) this.destroy(ref, object, false);
		}
		this.queue = this.queue.filter(e => e.target.alive);
	}

	/** The built-in UI channel. Absent when the map already has an incompatible channel. */
	private uiChannel() {
		const current = activeChannel(this.map);
		if (this.channel && this.channel === current) return this.channel;
		this.offUi?.();
		const channel = current || mapChannel(this.world, this.map, logicUiContract(this.world.mode.id));
		const messages = channel && logicUiMessages(channel.schema);
		if (!channel || !messages) return;
		const offState = channel.viewerState(messages.panel, client => {
			const ref = this.byClient.get(client);
			const entry = ref && this.panels.get(ref);
			if (!entry || !entry.owner.alive || this.client(ref) !== client) throw new Error('No panel');
			return entry.panel;
		});
		let offEvent: () => void;
		try {
			offEvent = channel.on(messages.event, (actor, data) => {
				const ref = this.byClient.get(actor);
				const entry = ref && this.panels.get(ref);
				if (!entry || entry.panel.generation !== data.generation || !entry.owner.alive || this.client(ref) !== actor || entry.panel.enabled === false) return;
				if (referenceKind(data.value)) return;
				if (data.element !== 'button' && data.element !== 'input' || !entry.panel[data.element]) return;
				this.emit(entry.owner, entry.owner.behavior.ui?.[data.element], { actor: ref, value: data.element === 'input' ? data.value : null });
				this.pump();
			});
		} catch (error) {
			offState();
			throw error;
		}
		this.offUi = () => {
			offState();
			offEvent();
			this.panels.clear();
			this.offUi = this.channel = undefined;
			if (!current) channel.dispose();
		};
		return this.channel = channel;
	}

	/** Number of open panels, for tests and diagnostics. */
	panelsSize() { return this.panels.size; }

	/** Remove an object the mode placed. Published objects leave with publication. */
	remove(ref: string) {
		const object = this.objects.get(ref);
		if (object) this.destroy(ref, object, true);
		this.pump();
	}

	// An ID ending in ":door" and a variable named "list" can alias a list named "door" on another ID.
	private addressConflict(id: string, variables: readonly Variable[]) {
		return variables.some(variable => {
			if (variable.scope !== 'object') return false;
			const key = variableKey('o:' + id, variable);
			const owner = this.owners.get(key), original = this.map.logicTemplate?.owners.get(key);
			if (owner !== undefined && owner !== id || original !== undefined && original !== id) return true;
			const saved = this.memory.get(key);
			return saved !== undefined && !isRuntimeValue(variable.type, saved);
		});
	}

	/** Why published objects cannot join the ones TypeScript already placed. */
	conflict(keys: (string | undefined)[], copies: (string | MapObject)[] = []): string | undefined {
		const live = [...this.objects.values()].filter(o => !o.authored).map(o => o.place);
		const original = this.map.logicTemplate?.placements || [];
		if (Math.max(live.length, original.length) + keys.length > OBJECT_LIMIT) return 'Logic object limit reached.';
		const fixed = [...live, ...original];
		if (copies.some(c => fixed.some(o => o.id === (typeof c === 'string' ? c : c.id)))) return 'Logic object ID is used by the mode. Place another copy.';
		if (copies.some(c => typeof c !== 'string' && c.logic && this.addressConflict(c.id, c.logic.graph.variables)))
			return 'A Logic variable address conflicts with the mode or a stored value.';
		const key = keys.find(k => k !== undefined && fixed.some(o => o.key === k));
		return key === undefined ? undefined : 'Logic key ' + key + ' is used by the mode. Choose another.';
	}

	/** Look up the entity associated with a live logic reference. */
	entity(ref: string) {
		const object = this.objects.get(ref);
		return object?.alive && object.returnAt === undefined ? object.entity : undefined;
	}

	/** Controller hook. Object initialization is deferred until start receives the installed references. */
	initialize() { }

	/** Advance logic timers, delayed handlers and object returns on a server tick. */
	update(_delta: number, now: number) {
		if (this.disposed) return;
		this.combat?.update();
		if (this.channel && this.channel !== activeChannel(this.map)) this.offUi?.();
		for (const ref of this.viewers.keys()) {
			if (!this.client(ref)) {
				this.panels.delete(ref);
				this.viewers.delete(ref);
			}
		}
		for (const object of this.objects.values()) {
			if (!object.alive) continue;
			if (object.returnAt !== undefined && now >= object.returnAt) {
				const target = object.entity;
				const wait = waitForReturn(this.world, this.map, now, object.returnAt, placementFootprint(target));
				if (wait === undefined) {
					object.place.x = target.x;
					object.place.y = target.y;
					this.createEntity(object);
					this.map.logicReturns?.delete(target);
				}
				object.returnAt = wait;
			}
			const { area } = object.place;
			if (area && object.returnAt === undefined) this.updateArea(object, area);
			for (const [name, due] of object.timers) {
				if (due > now * 1000) continue;
				object.timers.delete(name);
				this.emit(object, object.behavior.timer?.[name]);
			}
			if (!object.delays.length) continue;
			const ready: typeof object.delays = [];
			object.delays = object.delays.filter(delay => {
				if (!this.pending(delay)) return false;
				if (delay.due > now * 1000) return true;
				ready.push(delay);
				return false;
			});
			for (const delay of ready) {
				if (object.alive && this.pending(delay)) this.safely(object.ref, delay.run);
			}
		}
		this.pump();
		if (this.dirty && now - this.saved >= 1) {
			this.saved = now;
			this.flush();
		}
	}

	private pending({ actor, source, session }: Instance['delays'][number]) {
		return (!actor || this.client(actor)) && (!source || this.objects.has(source)) &&
			(!session || this.combat?.get(actor)?.owner === session);
	}

	/** Release the map runtime and its pending work. */
	dispose() {
		if (this.disposed) return;
		this.flush();
		this.disposed = true;
		this.combat?.dispose();
		this.offUi?.();
		if (logics.get(this.map) === this) {
			logics.delete(this.map);
			// World iterates controllers after detaching a dead map.
			const index = this.map.controllers.indexOf(this);
			if (index >= 0 && this.world.maps.includes(this.map)) this.map.controllers.splice(index, 1);
		}
		this.viewers.clear();
		this.memory.clear();
		this.owners.clear();
		this.objectIds.clear();
		this.queue.length = 0;
		this.panels.clear();
		for (const object of this.objects.values()) {
			object.removed = true;
			object.delays.length = 0;
			object.timers.clear();
			if (object.returnAt !== undefined) this.map.logicReturns?.delete(object.entity);
			else if (this.world.maps.includes(this.map)) this.world.removeEntity(object.entity, this.map);
		}
		this.placed.claimed.clear();
		this.placed.exchanges.clear();
		this.objects.clear();
		this.keys.clear();
	}

	/** Write persistent values atomically. A record that failed to load is never overwritten. */
	flush(): void {
		if (this.disposed || !this.dirty || !this.file || this.broken) return;
		const values: Record<string, Value> = {};
		for (const [key, value] of this.memory) {
			if (key.startsWith('!')) values[key.slice(1)] = value;
		}
		const raw = JSON.stringify({ schema: 1, values });
		if (Buffer.byteLength(raw) > STATE_BYTES) {
			logger.error('Logic state exceeds its size limit', this.file);
			return;
		}
		try {
			if (!writeRecord(this.file, raw, this.stamp, STATE_BYTES)) {
				this.broken = true;
				logger.error('Logic state changed on disk. Reload before saving.', this.file);
				return;
			}
			this.stamp = opaque(raw);
			this.dirty = false;
		} catch (e) {
			logger.error('Failed to save logic state', e);
		}
	}

	private load() {
		if (!this.file) return;
		try {
			const raw = readRecord(this.file, STATE_BYTES);
			if (raw === undefined) return;
			const record = JSON.parse(raw);
			if (record?.schema !== 1 || Object.keys(record).length !== 2 ||
				!record.values || Object.getPrototypeOf(record.values) !== Object.prototype) throw new Error('Unknown logic state');
			const entries = Object.entries<Value>(record.values);
			if (entries.length > VARIABLE_LIMIT || entries.some(([key, value]) => !validEntry(key, value))) throw new Error('Invalid saved variable');
			for (const [key, value] of entries) this.memory.set('!' + key, snapshot(value));
			this.stamp = opaque(raw);
		} catch (e) {
			this.broken = true;
			logger.error('Cannot read logic state. The file is kept and saving is disabled.', this.file, e);
		}
	}

	private inside(x: number, y: number) {
		return Number.isFinite(x) && Number.isFinite(y) && !isOutsideMap(x, y, this.map);
	}

	private player(client: IClient) {
		const old = this.byClient.get(client);
		if (old && this.client(old) === client) return old;
		if (old) {
			this.viewers.delete(old);
			this.panels.delete(old);
		}
		const ref = playerPrefix + randomUUID();
		this.viewers.set(ref, { client, character: client.characterId, account: client.accountId, pony: client.pony, revision: client.interactionRevision });
		this.byClient.set(client, ref);
		return ref;
	}

	private client(ref: string | null | undefined): IClient | undefined {
		const viewer = ref && this.viewers.get(ref);
		if (!viewer) return;
		const { client, character, account, pony, revision } = viewer;
		if (client.map === this.map && client.characterId === character && client.accountId === account && client.pony === pony &&
			client.interactionRevision === revision && modeClientReady(this.world, client)) return client;
		return undefined;
	}

	private createEntity(object: Instance) {
		const { place, behavior } = object;
		const editor = { collision: place.collision || 'pass', range: place.range || 3, use: !!behavior.use };
		const entity: ServerEntity = createEntity(getEntityType(place.sprite), 0, place.x, place.y, { editor }, this.world);
		if (place.label) setEntityName(entity, place.label);
		if (object.entity && object.returnAt === undefined) this.world.removeEntity(object.entity, this.map);
		this.attach(object, this.world.addEntity(entity, this.map));
	}

	private attach(object: Instance, entity: ServerEntity) {
		const { behavior } = object;
		object.entity = entity;
		entity.serverFlags! |= ServerFlags.DoNotSave;
		// Publication retires authored entities by this ID and keeps the ones a TypeScript mode placed.
		if (object.authored) entity.editorId = object.place.id;
		const claimedBy = (object.authored ? this.map.editor : this.placed)?.claimed.get(object.place.id);
		if (claimedBy) {
			const copy = this.map.editor?.layout.objects.find(o => o.id === object.place.id);
			const effect = this.world.mode.operations?.find(op => op.id === claimedBy)?.onClaim;
			if (effect && (!object.authored || copy?.logic?.graph.nodes.some(n => n.op === 'use:' + claimedBy)))
				markClaimed(entity, object.place.label, effect);
		}
		if (!behavior.use) return;
		entity.interact = (target, client) => {
			if (target !== object.entity || !object.alive || !canUseObject(this.world, this.map, client, target) ||
				(client.nextMapAction || 0) > this.world.now) return;
			const { pony, accountId, characterId, interactionRevision } = client;
			const { world, map } = this;
			const live = map.editor;
			const ledger = object.authored ? live : this.placed;
			const operations = world.mode.operations?.slice();
			const cooldown = client.nextMapAction = world.now + 250;
			let attempted = false;
			// Only the original Use handler and its continuations inherit this one-shot authority.
			const attempt = () => {
				if (attempted || !object.alive || object.removing || object.entity !== target || map.editor !== live ||
					client.pony !== pony || client.accountId !== accountId || client.characterId !== characterId ||
					client.interactionRevision !== interactionRevision || client.nextMapAction !== cooldown) return false;
				attempted = true;
				return true;
			};
			this.emit(object, behavior.use, { actor: this.player(client) }, {
				enter: () => attempt() && canUseObject(world, map, client, target),
				run: (id, version, moduleVersion, args) => {
					const op = operations?.find(entry => entry.id === id);
					if (!op || (op.version ?? 1) !== version || (op.moduleVersion ?? 1) !== moduleVersion)
						throw new Error('Unavailable operation or version');
					const value = operationArgument(op, args);
					if (value === undefined) throw new Error('Invalid argument for ' + op.id);
					if (!ledger || !attempt()) return null;
					return executeUse(world, map, ledger, object.place, target, client, op, value);
				},
				finishUse: ({ message, respawnSeconds = 0 }) => {
					if (!attempt() || !validUseMessage(message) || !validReturnSeconds(respawnSeconds) ||
						!canUseObject(world, map, client, target) || map.editorIssue || client.pendingMapAction) return false;
					object.returnAt = completeUse(world, map, target, client, { message: filterBadWords(filterUrls(message)), respawnSeconds });
					if (object.returnAt !== undefined) {
						object.inside.clear();
						// A mode placement survives publication. Its return spot follows the map during a resize.
						if (!object.authored) (map.logicReturns ||= new Set()).add(target);
					}
					return true;
				},
			});
			this.pump();
		};
	}

	/** Guard the installed footprint even when a graph changes it after publication. */
	private occupied(place: LogicPlacement) {
		const probe: ServerEntity = createEntity(getEntityType(place.sprite), 0, place.x, place.y,
			{ editor: { collision: place.collision || 'pass', range: 1, use: false } }, this.world);
		if (!probe.collidersBounds) return false;
		roundPosition(probe);
		const area = liveClearance(placementFootprint(probe)), map = this.map;
		if (this.world.clients.some(c => c.map === map && containsPoint(0, 0, area, c.pony.x, c.pony.y))) return true;
		if (rectsIntersect(area, map.spawnArea)) return true;
		for (const spawn of map.spawns.values()) if (rectsIntersect(area, spawn)) return true;
		const blocks = (e: ServerEntity) => {
			const b = e.triggerBounds;
			return b && rectsIntersect(area, { ...b, x: e.x + b.x, y: e.y + b.y });
		};
		// The region query includes one neighboring region, wider than every catalog trigger.
		let blocked = false;
		forEachRegionInBounds(map, area, region => { blocked ||= region.entities.some(blocks); });
		if (blocked) return true;
		// A slot may hide the island door until the original house is restored.
		for (const group of map.islandScenery?.groups.values() || []) if (group.entities.some(blocks)) return true;
		return false;
	}

	private updateArea(object: Instance, { w, h }: { w: number; h: number }) {
		const { x, y } = object.entity;
		const now = new Set<string>();
		for (const c of this.world.clients) {
			if (c.map === this.map && modeClientReady(this.world, c) &&
				Math.abs(c.pony.x - x) <= w / 2 && Math.abs(c.pony.y - y) <= h / 2) now.add(this.player(c));
		}
		const before = object.inside;
		object.inside = now;
		for (const actor of now) if (!before.has(actor)) this.emit(object, object.behavior.enter, { actor });
		for (const actor of before) if (!now.has(actor)) this.emit(object, object.behavior.exit, { actor });
	}

	private emit(target: Instance, run: Handler | undefined, event: Partial<LogicEvent> = {}, use?: Use, inherited?: CombatOwner): void {
		if (!run || !target.alive) return;
		if (this.queue.length >= QUEUE_LIMIT) {
			logger.warn('Logic event queue is full', this.map.id);
			return;
		}
		// Keep the originating session through relays. A reply can outlive a leave and re-entry.
		const owner = this.combat?.get(event.actor ?? null)?.owner;
		const session = inherited && inherited.actor === event.actor ? inherited : owner?.object === target.ref ? owner : undefined;
		this.queue.push({ target, run, use, session, event: { actor: null, source: null, value: null, ...event } });
	}

	// Events never run inside each other. Mutual messages continue on later ticks instead of recursing.
	private pump() {
		if (this.pumping) return;
		this.pumping = true;
		try {
			for (let i = 0; i < EVENTS_PER_PUMP && this.queue.length; i++) {
				const { target, run, event, use, session } = this.queue.shift()!;
				if (session && this.combat?.get(event.actor)?.owner !== session) continue;
				if (target.alive) this.safely('o:' + target.place.id, () => run(this.context(target, event, use, session), event));
			}
		} finally {
			this.pumping = false;
		}
	}

	private safely(ref: string, run: () => void) {
		try {
			run();
		} catch (e) {
			logger.warn('Logic handler failed', this.map.id, ref, e.message);
		}
	}

	private destroy(ref: string, object: Instance, notify: boolean) {
		if (!object.alive || object.removing) return;
		// On Removed may remove its own owner again.
		object.removing = true;
		if (notify && object.behavior.destroy) {
			const event = { actor: null, source: null, value: null };
			this.safely(ref, () => object.behavior.destroy!(this.context(object, event), event));
		}
		object.removed = true;
		this.combat?.release(ref);
		object.timers.clear();
		object.delays.length = 0;
		for (const [other, child] of this.objects) {
			if (child.owner === ref) this.destroy(other, child, notify);
		}
		for (const [character, entry] of this.panels) if (entry.owner === object) this.panels.delete(character);
		if (object.returnAt !== undefined) this.map.logicReturns?.delete(object.entity);
		else this.world.removeEntity(object.entity, this.map);
		this.objects.delete(ref);
		this.objectIds.delete(object.place.id);
		if (!object.authored) {
			this.placed.claimed.delete(object.place.id);
			this.placed.exchanges.delete(object.place.id);
		}
		if (object.place.key) this.keys.delete(object.place.key);
		for (const variable of object.variables) {
			if (variable.scope !== 'object') continue;
			const key = variableKey('o:' + object.place.id, variable);
			if (object.authored && variable.persist && this.memory.has(key)) continue;
			this.owners.delete(key);
			if (this.memory.delete(key) && variable.persist) this.dirty = true;
		}
	}

	private context(owner: Instance, event: LogicEvent, use?: Use, session?: CombatOwner): LogicContext {
		const self = owner.ref;
		const { actor } = event, combat = this.combat;
		const participant = () => actor && owner.alive && !owner.removing && this.client(actor);
		const permitted = (ref: string | null) => {
			const scope = combat?.get(ref)?.owner;
			return scope && scope === session && scope.object === self && scope.actor === actor && participant() ? ref : null;
		};
		const death = (ref: string) => {
			// A defeated NPC is event data. Delays depend on the session, not a live message sender.
			const run = owner.behavior.death;
			if (run) this.emit(owner, (ctx, e) => run(ctx, { ...e, source: ref === actor ? null : ref }), { actor });
		};
		const viewer = (ref?: string | null) => {
			if (!owner.alive || !ref) return;
			// A TypeScript Use handler may also supply the current actor's character ID.
			const actor = this.client(event.actor);
			return actor && actor.characterId === ref ? actor : this.client(ref);
		};
		const object = (ref: string | null) => ref && owner.alive ? this.objects.get(ref) : undefined;
		const declared = (from: Instance, name: string) => from.variables.find(v => v.name === name);
		// Type is part of the address, so changing a declaration leaves the old stored value intact.
		const address = (from: Instance, variable: Variable, player?: string | null) => {
			const { scope, name } = variable;
			const character = scope === 'player' && viewer(player)?.characterId;
			if (scope === 'player' && !character) throw new Error(name + ' needs a current player');
			const where = scope === 'object' ? 'o:' + from.place.id : scope === 'map' ? 'm' : 'p:' + character;
			return variableKey(where, variable);
		};
		const lookup = (name: string) => {
			const variable = declared(owner, name);
			if (!variable) throw new Error('Unknown variable ' + name);
			return variable;
		};
		const stored = (from: Instance, variable: Variable, player?: string | null) => {
			const value = this.memory.get(address(from, variable, player));
			return value !== undefined && isRuntimeValue(variable.type, value) ? value : initialValue(variable);
		};
		const get = (name: string, player?: string | null) => owner.alive ? stored(owner, lookup(name), player) : null;
		const set = (name: string, value: Value, player?: string | null) => {
			const variable = lookup(name);
			if (!owner.alive) return;
			if (!isRuntimeValue(variable.type, value)) throw new Error(name + ' expects ' + variable.type);
			if (sameValue(get(name, player), value)) return;
			const key = address(owner, variable, player);
			if (!this.memory.has(key) && this.memory.size >= VARIABLE_LIMIT) throw new Error('Variable limit reached');
			value = snapshot(value);
			this.memory.set(key, value);
			if (variable.persist) this.dirty = true;
			const listeners = variable.scope === 'map' ? [...this.objects.values()] : [owner];
			const actor = variable.scope === 'player' ? this.player(viewer(player)!) : event.actor;
			for (const listener of listeners) {
				const handler = listener.behavior.changed?.[name];
				if (!handler) continue;
				if (listener !== owner) {
					const other = declared(listener, name);
					if (other?.scope !== 'map' || address(listener, other) !== key) continue;
				}
				this.emit(listener, handler, { actor, source: self, value }, undefined, session);
			}
		};
		const delayed = (seconds: number) => {
			if (!(seconds >= DELAY_MIN && seconds <= DELAY_LIMIT)) throw new Error('Delay must be ' + DELAY_MIN + ' to ' + DELAY_LIMIT + ' seconds');
			return this.world.now + seconds * 1000;
		};

		const spawn = (sprite: string, [x, y]: Vector, sign?: { label: string; text: string }) => {
			const owned = [...this.objects.values()].filter(o => o.owner === self).length;
			if (!owner.alive || owned >= SPAWN_LIMIT || this.objects.size >= OBJECT_LIMIT ||
				!sprites.has(getEntityType(sprite)) || !this.inside(x, y)) return null;
			const place: LogicPlacement = { id: 'spawn-' + randomUUID(), sprite, x, y };
			const behavior: Behavior = {};
			if (sign) {
				if (!validSignField('label', sign.label) || !validSignField('text', sign.text)) return null;
				place.label = filterBadWords(filterUrls(sign.label.trim()));
				place.range = 5;
				const read = signReader(filterBadWords(filterUrls(sign.text.trim())));
				behavior.use = (ctx, { actor }) => {
					const client = this.client(actor), target = this.entity(ctx.self);
					if (client && target && canUseObject(this.world, this.map, client, target)) read(target, client);
				};
			}
			const ref = this.add(place, behavior, owner.authored);
			this.objects.get(ref)!.owner = self;
			return ref;
		};
		return {
			self,
			run: use?.run || (() => null),
			finishUse: use?.finishUse || (() => false),
			find: key => owner.alive ? this.keys.get(key) ?? null : null,
			exists: ref => !!object(ref) || !!(ref && ref !== actor && permitted(ref)),
			enterCombat: ref => {
				const client = participant();
				if (!combat || !actor || ref !== actor || !client || !use?.enter() ||
					!combat.join(client, death, { object: self, actor })) return false;
				session = combat.get(actor)?.owner;
				return !!session;
			},
			leaveCombat: ref => {
				if (!combat || !actor || ref !== actor || !permitted(actor)) return false;
				combat.remove(actor);
				return true;
			},
			health: ref => combat?.get(permitted(ref))?.health ?? null,
			damage: (ref, value) => !!combat?.damage(permitted(ref), value),
			respawn: (ref, key) => !!combat?.respawn(permitted(ref), key),
			spawnNpc: (id, at) => combat && session && permitted(actor) ? combat.spawnNpc(id, at, death, session) : null,
			moveNpc: (ref, at) => !!combat?.moveNpc(permitted(ref), at),
			equip: (ref, weapon) => !!combat?.equip(permitted(ref), weapon),
			ammo: ref => ref === actor ? combat?.get(permitted(ref))?.ammo ?? null : null,
			refill: (ref, rounds) => !!combat?.refill(permitted(ref), rounds),
			shoot: (ref, weapon, target, aim) => !!combat?.shoot(permitted(ref), weapon, permitted(target), aim),
			...variableActions(get, set, lookup, () => owner.alive),
			read: (ref, name) => {
				const other = object(ref);
				const variable = other && declared(other, name);
				return variable?.public ? stored(other!, variable) : null;
			},
			send: (ref, message, value = null) => {
				const target = object(ref);
				const handlers = target?.behavior.message;
				const run = handlers && Object.hasOwn(handlers, message) ? handlers[message] : undefined;
				if (!target || !run || this.queue.length >= QUEUE_LIMIT) return false;
				this.emit(target, run, { actor, source: self, value }, undefined, session);
				return true;
			},
			after: (seconds, run) => {
				const due = delayed(seconds);
				if (owner.delays.length >= PENDING_LIMIT) throw new Error('Too many pending delays');
				if (owner.alive) owner.delays.push({ due, actor, source: event.source, session, run });
			},
			startTimer: (name, seconds) => {
				const due = delayed(seconds);
				if (!owner.timers.has(name) && owner.timers.size >= PENDING_LIMIT) throw new Error('Too many timers');
				if (owner.alive) owner.timers.set(name, due);
			},
			cancelTimer: name => { owner.timers.delete(name); },
			position: ref => {
				const target = object(ref);
				if (target) return target.returnAt === undefined ? [target.entity.x, target.entity.y] : null;
				const npc = combat?.get(permitted(ref));
				if (npc) return [npc.body.x, npc.body.y];
				const client = viewer(ref);
				return client ? [client.pony.x, client.pony.y] : null;
			},
			// Players are not valid targets: only logic objects can be moved, changed or removed.
			setPosition: (ref, [x, y]) => {
				const target = object(ref);
				if (!target || target.returnAt !== undefined || !this.inside(x, y)) return false;
				const place = { ...target.place, x, y };
				if (place.collision !== 'pass' && this.occupied(place)) return false;
				target.place = place;
				this.createEntity(target);
				return true;
			},
			collision: ref => {
				const target = object(ref);
				return target && target.returnAt === undefined ? (target.place.collision || 'pass') !== 'pass' : null;
			},
			setCollision: (ref, solid) => {
				const target = object(ref);
				if (!target || target.returnAt !== undefined) return false;
				if (((target.place.collision || 'pass') !== 'pass') === solid) return true;
				const place = { ...target.place, x: target.entity.x, y: target.entity.y, collision: solid ? target.solid : 'pass' as const };
				if (solid && this.occupied(place)) return false;
				target.place = place;
				this.createEntity(target);
				return true;
			},
			spawn: (sprite, at) => spawn(sprite, at),
			spawnSign: (at, label, text) => spawn('sign', at, { label, text }),
			remove: ref => {
				if (ref && ref !== actor && combat && permitted(ref)) {
					combat.remove(ref);
					return true;
				}
				const target = object(ref);
				if (!target) return false;
				this.destroy(ref!, target, true);
				return true;
			},
			say: (player, text) => {
				const client = viewer(player);
				if (!client || referenceKind(text)) return false;
				saySystem(client, filterBadWords(filterUrls(text)));
				return true;
			},
			showUi: (player, name, content) => {
				const client = viewer(player);
				if (!client || !owner.alive || !UI_PANEL_NAME.test(name) || !this.uiChannel()) return false;
				const clean = panelState(content, randomUUID());
				if (!clean || Object.values(clean).some(referenceKind)) return false;
				// An owner uses at most 4 panel names. Each player sees one panel.
				const names = this.panelNames.get(owner) || new Set<string>();
				if (!names.has(name) && names.size >= PANEL_LIMIT) return false;
				names.add(name);
				this.panelNames.set(owner, names);
				this.panels.set(this.player(client), { owner, name, panel: clean });
				return true;
			},
			hideUi: (player, name) => {
				const client = viewer(player);
				const ref = client && this.byClient.get(client);
				const entry = ref && this.panels.get(ref);
				if (!ref || !entry || entry.owner !== owner || entry.name !== name) return false;
				this.panels.delete(ref);
				return true;
			},
		};
	}
}

/** The map's runtime, created on first use. Party maps keep state only for this process. */
export function mapLogic(world: World, map: ServerMap) {
	let logic = logics.get(map);
	if (!logic) {
		const instance = map.instance || '';
		const name = opaque(world.server.id, world.mode.id, map.id, instance);
		const file = world.editorDirectory && !instance.startsWith('party-') ? join(world.editorDirectory, name + '.state.json') : undefined;
		logics.set(map, logic = new MapLogic(world, map, file));
		map.controllers.push(logic);
	}
	return logic;
}
