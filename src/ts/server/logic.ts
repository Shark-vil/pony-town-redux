import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tileHeight, tileWidth } from '../common/constants';
import { ponyCollidersBounds } from '../common/colliders';
import { isOutsideMap } from '../common/collision';
import type { MapObject } from '../common/mapEditor';
import { logicUiContract, UI_EVENT_ID, UI_PANEL_ID, UI_PANEL_NAME, uiPanelField, UiPanel } from '../common/logicUi';
import { mapChannel, ModeChannel } from './modeNetwork';
import { createEntity, editorEntities, getEntityType } from '../common/entities';
import { Behavior, DELAY_LIMIT, DELAY_MIN, Handler, isValue, LogicContext, LogicEvent, sameValue, Value, Variable, Vector } from '../common/logic';
import { executeUse, markClaimed } from './mapActions';
import { operationArgument, validVariables } from '../common/logicGraph';
import { toWorldX, toWorldY } from '../common/positionUtils';
import { filterBadWords } from '../common/swears';
import { filterUrls } from './chat';
import { ServerFlags } from '../common/interfaces';
import { saySystem } from './chat';
import { logger } from './consoleLogger';
import { canUseObject, setEntityName } from './entityUtils';
import type { IClient, ServerEntity, ServerMap } from './serverInterfaces';
import type { World } from './world';

export interface LogicPlacement {
	/** Permanent identity. Persistent object variables use it. */
	id: string;
	/** Author-chosen name for {@link LogicContext.find}. */
	key?: string;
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

interface Instance {
	place: LogicPlacement;
	behavior: Behavior;
	entity: ServerEntity;
	/** Set for runtime objects. They are removed with their owner. */
	owner?: string;
	authored: boolean;
	alive: boolean;
	removing?: boolean;
	/** Collider restored by setCollision. An object placed as pass becomes a full tile. */
	solid: 'sprite' | 'block';
	inside: Set<string>;
	timers: Map<string, number>;
	delays: { due: number; run(): void }[];
}

const QUEUE_LIMIT = 256, EVENTS_PER_PUMP = 64, SPAWN_LIMIT = 16, OBJECT_LIMIT = 256, DELAY_QUEUE = 16;
/** One panel per player per map. */
const PANEL_LIMIT = 4;
const STATE_BYTES = 256 * 1024;
const sprites = new Set(editorEntities.map(e => e.type));
const logics = new WeakMap<ServerMap, MapLogic>();

/**
 * One server-owned logic runtime per map. TypeScript modes call {@link MapLogic.add}; published
 * Blueprint objects use the same method.
 */
export class MapLogic {
	private objects = new Map<string, Instance>();
	private keys = new Map<string, string>();
	private placed = { claimed: new Map<string, string>(), exchanges: new Map<string, number>() };
	private queue: { target: Instance; run: Handler; event: LogicEvent; use?: LogicContext['run'] }[] = [];
	private memory = new Map<string, Value>();
	private spawned = 0;
	private pumping = false;
	private dirty = false;
	private saved = 0;
	private broken = false;
	private channel?: ModeChannel;
	private panels = new Map<string, { owner: Instance; name: string; panel: UiPanel }>();
	/** Panel names each owner has used. A removed owner starts again. */
	private panelNames = new WeakMap<Instance, Set<string>>();

	constructor(private world: World, readonly map: ServerMap, private file?: string) {
		this.load();
	}

	/** Place an object with behavior. Throws on an invalid placement or declaration. */
	add(place: LogicPlacement, behavior: Behavior = {}, authored = false, existing?: ServerEntity): string {
		const ref = 'o:' + place.id;
		if (this.objects.has(ref) || (place.key && this.keys.has(place.key))) throw new Error('Duplicate object ID or key');
		if (!sprites.has(getEntityType(place.sprite)) || !this.inside(place.x, place.y) || !validVariables(behavior.variables || []) ||
			this.objects.size >= OBJECT_LIMIT) throw new Error('Invalid logic object ' + place.id);
		const object: Instance = {
			place: { ...place }, solid: place.collision === 'sprite' ? 'sprite' : 'block', behavior, entity: undefined!, authored, alive: true, inside: new Set(), timers: new Map(), delays: [],
		};
		this.objects.set(ref, object);
		if (place.key) this.keys.set(place.key, ref);
		if (existing) this.attach(object, existing);
		else this.createEntity(object);
		return ref;
	}

	/** Run On Created after every object of a load exists, so references resolve. */
	start(refs: string[]) {
		for (const ref of refs) {
			const object = this.objects.get(ref);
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
		if (this.channel) return this.channel;
		const mode = this.world.mode.id;
		const schema = logicUiContract(mode);
		const channel = mapChannel(this.world, this.map, schema);
		if (!channel) return;
		channel.state(channel.schema.find(mode + ':' + UI_PANEL_ID) as any, (character: string) => {
			const entry = this.panels.get(character);
			if (!entry?.owner.alive) throw new Error('No panel');
			return entry.panel;
		});
		channel.on(channel.schema.find(mode + ':' + UI_EVENT_ID) as any, (actor: IClient, data: { element: string; value: string }) => {
			const entry = this.panels.get(actor.characterId);
			const { owner, panel } = entry || {};
			if (!owner || !owner.alive || panel!.enabled === false) return;
			if (data.element === 'button' && !panel!.button || data.element === 'input' && !panel!.input) return;
			if (data.element !== 'button' && data.element !== 'input') return;
			this.emit(owner, owner.behavior.ui?.[data.element], { actor: actor.characterId, value: data.element === 'input' ? data.value : null });
			this.pump();
		});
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

	/** Why published objects cannot join the ones TypeScript already placed. */
	conflict(keys: (string | undefined)[]): string | undefined {
		const fixed = [...this.objects.values()].filter(o => !o.authored);
		if (fixed.length + keys.length > OBJECT_LIMIT) return 'Logic object limit reached.';
		const key = keys.find(k => k !== undefined && fixed.some(o => o.place.key === k));
		return key === undefined ? undefined : 'Logic key ' + key + ' is used by the mode. Choose another.';
	}

	entity(ref: string) {
		return this.objects.get(ref)?.entity;
	}

	initialize() { }

	update(_delta: number, now: number) {
		// A panel ends with its viewer's connection, map or character, and with its owner.
		for (const [character, entry] of this.panels) {
			if (!entry.owner.alive || !this.client(character)) this.panels.delete(character);
		}
		for (const [ref, object] of this.objects) {
			if (!object.alive) continue;
			const { area } = object.place;
			if (area) this.updateArea(object, area);
			for (const [name, due] of object.timers) {
				if (due > now * 1000) continue;
				object.timers.delete(name);
				this.emit(object, object.behavior.timer?.[name]);
			}
			const ready = object.delays.filter(d => d.due <= now * 1000);
			if (ready.length) {
				object.delays = object.delays.filter(d => d.due > now * 1000);
				for (const delay of ready) {
					if (this.objects.get(ref) === object) this.safely(ref, delay.run);
				}
			}
		}
		this.pump();
		if (this.dirty && now - this.saved >= 1) {
			this.saved = now;
			this.flush();
		}
	}

	dispose() {
		this.flush();
		this.queue.length = 0;
		this.panels.clear();
		for (const object of this.objects.values()) object.alive = false;
		this.placed.claimed.clear();
		this.placed.exchanges.clear();
		this.objects.clear();
		this.keys.clear();
	}

	/** Write persistent values atomically. A record that failed to load is never overwritten. */
	flush(): void {
		if (!this.dirty || !this.file || this.broken) return;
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
			mkdirSync(join(this.file, '..'), { recursive: true });
			writeFileSync(this.file + '.tmp', raw);
			renameSync(this.file + '.tmp', this.file);
			this.dirty = false;
		} catch (e) {
			logger.error('Failed to save logic state', e);
		}
	}

	private load() {
		if (!this.file) return;
		try {
			const raw = readFileSync(this.file, 'utf8');
			const record = JSON.parse(raw);
			if (raw.length > STATE_BYTES || record.schema !== 1 || !record.values) throw new Error('Unknown logic state');
			for (const [key, value] of Object.entries(record.values)) this.memory.set('!' + key, value as Value);
		} catch (e) {
			if (e.code === 'ENOENT') return;
			this.broken = true;
			logger.error('Cannot read logic state. The file is kept and saving is disabled.', this.file, e);
		}
	}

	private inside(x: number, y: number) {
		return Number.isFinite(x) && Number.isFinite(y) && !isOutsideMap(x, y, this.map);
	}

	private client(player: string | null | undefined): IClient | undefined {
		return player ? this.world.clients.find(c => c.characterId === player && c.map === this.map && c.isConnected && !c.offline &&
			!c.loading && !c.isSwitchingMap) : undefined;
	}

	private createEntity(object: Instance) {
		const { place, behavior } = object;
		const editor = { collision: place.collision || 'pass', range: place.range || 3, use: !!behavior.use };
		const entity: ServerEntity = createEntity(getEntityType(place.sprite), 0, place.x, place.y, { editor }, this.world);
		if (place.label) setEntityName(entity, place.label);
		if (object.entity) this.world.removeEntity(object.entity, this.map);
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
			this.emit(object, behavior.use, { actor: characterId }, (id, version, moduleVersion, args) => {
				const op = operations?.find(entry => entry.id === id);
				if (!op || (op.version ?? 1) !== version || (op.moduleVersion ?? 1) !== moduleVersion)
					throw new Error('Unavailable operation or version');
				const value = operationArgument(op, args);
				if (value === undefined) throw new Error('Invalid argument for ' + op.id);
				if (attempted || !ledger || !object.alive || object.entity !== target || map.editor !== live ||
					client.pony !== pony || client.accountId !== accountId || client.characterId !== characterId ||
					client.interactionRevision !== interactionRevision || client.nextMapAction !== cooldown) return null;
				attempted = true;
				return executeUse(world, map, ledger, object.place, target, client, op, value);
			});
			this.pump();
		};
	}

	/** Whether a solid object here would trap a connected player. */
	private occupied(place: LogicPlacement) {
		const probe: ServerEntity = createEntity(getEntityType(place.sprite), 0, place.x, place.y,
			{ editor: { collision: place.collision || 'pass', range: 1, use: false } }, this.world);
		const bounds = probe.collidersBounds;
		if (!bounds) return false;
		const pony = ponyCollidersBounds;
		const x = place.x + toWorldX(bounds.x + pony.x), y = place.y + toWorldY(bounds.y + pony.y);
		const w = (bounds.w + pony.w) / tileWidth, h = (bounds.h + pony.h) / tileHeight;
		return this.world.clients.some(c => c.map === this.map && c.pony.x >= x && c.pony.x <= x + w && c.pony.y >= y && c.pony.y <= y + h);
	}

	private updateArea(object: Instance, { w, h }: { w: number; h: number }) {
		const { x, y } = object.entity;
		const now = new Set<string>();
		for (const c of this.world.clients) {
			if (c.map === this.map && c.isConnected && !c.offline && !c.loading && !c.isSwitchingMap && !c.shadowed &&
				Math.abs(c.pony.x - x) <= w / 2 && Math.abs(c.pony.y - y) <= h / 2) now.add(c.characterId);
		}
		const before = object.inside;
		object.inside = now;
		for (const actor of now) if (!before.has(actor)) this.emit(object, object.behavior.enter, { actor });
		for (const actor of before) if (!now.has(actor)) this.emit(object, object.behavior.exit, { actor });
	}

	private emit(target: Instance, run: Handler | undefined, event: Partial<LogicEvent> = {}, use?: LogicContext['run']): void {
		if (!run) return;
		if (this.queue.length >= QUEUE_LIMIT) {
			logger.warn('Logic event queue is full', this.map.id);
			return;
		}
		this.queue.push({ target, run, use, event: { actor: null, source: null, value: null, ...event } });
	}

	// Events never run inside each other. Mutual messages continue on later ticks instead of recursing.
	private pump() {
		if (this.pumping) return;
		this.pumping = true;
		try {
			for (let i = 0; i < EVENTS_PER_PUMP && this.queue.length; i++) {
				const { target, run, event, use } = this.queue.shift()!;
				if (target.alive) this.safely('o:' + target.place.id, () => run(this.context(target, event, use), event));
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
		object.alive = false;
		object.timers.clear();
		object.delays.length = 0;
		for (const [other, child] of this.objects) {
			if (child.owner === ref) this.destroy(other, child, notify);
		}
		for (const [character, entry] of this.panels) if (entry.owner === object) this.panels.delete(character);
		this.world.removeEntity(object.entity, this.map);
		this.objects.delete(ref);
		if (!object.authored) {
			this.placed.claimed.delete(object.place.id);
			this.placed.exchanges.delete(object.place.id);
		}
		if (object.place.key) this.keys.delete(object.place.key);
		for (const key of this.memory.keys()) {
			if (key.startsWith(ref + ':') || !object.authored && key.startsWith('!' + ref + ':')) {
				this.memory.delete(key);
				if (key.startsWith('!')) this.dirty = true;
			}
		}
	}

	private context(owner: Instance, event: LogicEvent, use?: LogicContext['run']): LogicContext {
		const self = 'o:' + owner.place.id;
		const object = (ref: string | null) => ref && owner.alive ? this.objects.get(ref) : undefined;
		const declared = (from: Instance, name: string) => from.behavior.variables?.find(v => v.name === name);
		// Type is part of the address, so changing a declaration leaves the old stored value intact.
		const address = (from: Instance, variable: Variable, player?: string | null) => {
			const { scope, name, type, persist } = variable;
			if (scope === 'player' && !player) throw new Error(name + ' needs a player');
			const where = scope === 'object' ? 'o:' + from.place.id : scope === 'map' ? 'm' : 'p:' + player;
			return (persist ? '!' : '') + where + ':' + name + ':' + type;
		};
		const lookup = (name: string) => {
			const variable = declared(owner, name);
			if (!variable) throw new Error('Unknown variable ' + name);
			return variable;
		};
		const stored = (from: Instance, variable: Variable, player?: string | null) => {
			const value = this.memory.get(address(from, variable, player));
			return value !== undefined && isValue(variable.type, value) ? value : variable.initial;
		};
		const get = (name: string, player?: string | null) => stored(owner, lookup(name), player);
		const set = (name: string, value: Value, player?: string | null) => {
			const variable = lookup(name);
			if (!owner.alive) return;
			if (!isValue(variable.type, value)) throw new Error(name + ' expects ' + variable.type);
			if (sameValue(get(name, player), value)) return;
			const key = address(owner, variable, player);
			if (!this.memory.has(key) && this.memory.size >= 4096) throw new Error('Variable limit reached');
			this.memory.set(key, value);
			if (variable.persist) this.dirty = true;
			const listeners = variable.scope === 'map' ? [...this.objects.values()] : [owner];
			for (const listener of listeners) {
				this.emit(listener, listener.behavior.changed?.[name], { actor: player ?? event.actor, source: self, value });
			}
		};
		const delayed = (seconds: number) => {
			if (!(seconds >= DELAY_MIN && seconds <= DELAY_LIMIT)) throw new Error('Delay must be ' + DELAY_MIN + ' to ' + DELAY_LIMIT + ' seconds');
			return this.world.now + seconds * 1000;
		};

		return {
			self,
			run: use || (() => null),
			find: key => this.keys.get(key) ?? null,
			exists: ref => !!object(ref),
			get, set,
			reset: (name, player) => set(name, lookup(name).initial, player),
			take: (name, amount, player) => {
				const have = get(name, player);
				if (!(amount > 0) || typeof have !== 'number' || have < amount) return false;
				set(name, have - amount, player);
				return true;
			},
			compareAndSet: (name, expected, value, player) => {
				if (!sameValue(get(name, player), expected)) return false;
				set(name, value, player);
				return true;
			},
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
				this.emit(target, run, { actor: event.actor, source: self, value });
				return true;
			},
			after: (seconds, run) => {
				const due = delayed(seconds);
				if (owner.delays.length >= DELAY_QUEUE) throw new Error('Too many pending delays');
				if (owner.alive) owner.delays.push({ due, run });
			},
			startTimer: (name, seconds) => {
				const due = delayed(seconds);
				if (!owner.timers.has(name) && owner.timers.size >= DELAY_QUEUE) throw new Error('Too many timers');
				if (owner.alive) owner.timers.set(name, due);
			},
			cancelTimer: name => { owner.timers.delete(name); },
			position: ref => {
				const target = object(ref);
				if (target) return [target.entity.x, target.entity.y];
				const client = this.client(ref);
				return client ? [client.pony.x, client.pony.y] : null;
			},
			// Players are not valid targets: only logic objects can be moved, changed or removed.
			setPosition: (ref, [x, y]) => {
				const target = object(ref);
				if (!target || !this.inside(x, y)) return false;
				const place = { ...target.place, x, y };
				if (place.collision !== 'pass' && this.occupied(place)) return false;
				target.place = place;
				this.createEntity(target);
				return true;
			},
			collision: ref => {
				const target = object(ref);
				return target ? (target.place.collision || 'pass') !== 'pass' : null;
			},
			setCollision: (ref, solid) => {
				const target = object(ref);
				if (!target) return false;
				if (((target.place.collision || 'pass') !== 'pass') === solid) return true;
				const place = { ...target.place, x: target.entity.x, y: target.entity.y, collision: solid ? target.solid : 'pass' as const };
				if (solid && this.occupied(place)) return false;
				target.place = place;
				this.createEntity(target);
				return true;
			},
			spawn: (sprite, [x, y]: Vector) => {
				const owned = [...this.objects.values()].filter(o => o.owner === self).length;
				if (!owner.alive || owned >= SPAWN_LIMIT || this.objects.size >= OBJECT_LIMIT ||
					!sprites.has(getEntityType(sprite)) || !this.inside(x, y)) return null;
				const ref = this.add({ id: 'spawn-' + ++this.spawned, sprite, x, y }, {}, owner.authored);
				this.objects.get(ref)!.owner = self;
				return ref;
			},
			remove: ref => {
				const target = object(ref);
				if (!target) return false;
				this.destroy(ref!, target, true);
				return true;
			},
			say: (player, text) => {
				const client = this.client(player);
				if (!client) return false;
				saySystem(client, filterBadWords(filterUrls(text)));
				return true;
			},
			showUi: (player, name, content) => {
				const client = this.client(player);
				if (!client || !owner.alive || !UI_PANEL_NAME.test(name) || !this.uiChannel()) return false;
				// An omitted part takes its default. An explicit undefined must not erase it.
				const clean = uiPanelField.read({
					title: content.title,
					text: content.text ?? '', input: content.input ?? '', button: content.button ?? '',
					progress: content.progress ?? -1, enabled: content.enabled ?? true,
				}) as UiPanel;
				// -1 hides the bar.
				if (clean.progress !== undefined && (clean.progress < -1 || clean.progress > 100)) return false;
				// An owner uses at most 4 panel names. Each player sees one panel.
				const names = this.panelNames.get(owner) || new Set<string>();
				if (!names.has(name) && names.size >= PANEL_LIMIT) return false;
				names.add(name);
				this.panelNames.set(owner, names);
				this.panels.set(client.characterId, { owner, name, panel: clean });
				return true;
			},
			hideUi: (player, name) => {
				const client = this.client(player);
				const entry = client && this.panels.get(client.characterId);
				if (!client || !entry || entry.owner !== owner || entry.name !== name) return false;
				this.panels.delete(client.characterId);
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
		const name = createHash('sha256').update(JSON.stringify([world.server.id, world.mode.id, map.id, instance])).digest('hex').slice(0, 32);
		const file = world.editorDirectory && !instance.startsWith('party-') ? join(world.editorDirectory, name + '.state.json') : undefined;
		logics.set(map, logic = new MapLogic(world, map, file));
		map.controllers.push(logic);
	}
	return logic;
}
