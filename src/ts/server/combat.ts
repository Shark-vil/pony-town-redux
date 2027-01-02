import { randomUUID } from 'node:crypto';
import { compressPonyString } from '../common/compressPony';
import { PONY_TYPE } from '../common/constants';
import { pony } from '../common/entities';
import { isPonyFallen, setPonyState } from '../common/entityUtils';
import { EntityState, Point, PonyInfo } from '../common/interfaces';
import { isScalar, objectPrefix, playerPrefix, SPAWN_LIMIT, Vector } from '../common/logic';
import { roundPosition } from '../common/positionUtils';
import { obstruction } from '../common/trace';
import { distance } from '../common/utils';
import type { Shot, Weapon } from '../common/weapons';
import { isInWaterAt } from '../common/worldMap';
import { encryptInfo } from './characterUtils';
import { moveTowards, setEntityName, updateEntity, updateEntityState, updateEntityVelocity } from './entityUtils';
import { modeClientReady } from './modeNetwork';
import { teleportTo } from './playerUtils';
import { updateRegion } from './regionUtils';
import type { IClient, ServerEntity, ServerMap } from './serverInterfaces';
import { findEntitiesInBounds } from './serverMap';
import type { World } from './world';

/** @inline */
interface Npc { name: string; appearance: PonyInfo; health: number; speed: number; swims?: boolean; }

/** Only a server map builder supplies these definitions. Graphs select entries by key. */
export interface CombatDefinitions {
	health: number;
	spawns: Record<string, readonly Vector[]>;
	weapons: Record<string, Weapon>;
	npcs: Record<string, Npc>;
	/** Show fallen ponies until revival and keep defeated NPCs for four seconds. */
	showBodies?: boolean;
	/** Runs after damage, including a lethal hit that removed the target from the map. */
	onShot?(client: IClient, weapon: string, target: Readonly<Point & { id: number }>, lethal: boolean): void;
}

/** Object and player references that own a combat session. */
export interface CombatOwner { object: string; actor: string; }
interface Fighter {
	ref: string;
	body: ServerEntity;
	health: number;
	owner?: CombatOwner;
	death: (ref: string) => void;
	removeAt?: number;
	valid: () => boolean;
	weapon: string;
	firearm?: string;
	ammo: number;
	nextShot: number;
	speed: number;
	swims?: boolean;
}

const amount = (n: number) => Number.isInteger(n) && n > 0 && n <= 10000;
const point = (v: Vector) => ({ x: v[0], y: v[1] });

function entries<T>(record: Record<string, T>, valid: (item: T) => boolean) {
	const entries = Object.entries(record);
	if (entries.length > 64 || !entries.every(([key, item]) => /^[a-z][a-z0-9_-]{0,31}$/.test(key) && valid(item)))
		throw new Error('Invalid combat definition');
	return new Map(entries);
}

/** One map, no persistence. Live player handles expire even on a round trip to the same map. */
export class Combat {
	private fighters = new Map<string, Fighter>();
	private weapons: Map<string, Weapon>;
	private npcs: Map<string, Npc>;
	private spawns: Map<string, readonly Vector[]>;
	private disposed = false;
	private spawnTick = -1;
	private spawned = 0;

	/** Validate combat definitions before accepting participants on this map. */
	constructor(private world: World, private map: ServerMap, private definitions: CombatDefinitions) {
		if (!amount(definitions.health)) throw new Error('Invalid starting health');
		this.spawns = entries(definitions.spawns, spots => spots.length > 0 && spots.length <= 128 &&
			spots.every(v => isScalar('vector', v) && v[0] >= 0 && v[1] >= 0 && v[0] < map.width && v[1] < map.height));
		this.weapons = entries(definitions.weapons, w => amount(w.damage) && (w.melee ? w.melee === true && w.rounds === 0 : amount(w.rounds)) &&
			(w.hits === undefined || amount(w.hits) && w.hits <= 3) && Number.isFinite(w.range) && w.range > 0 && w.range <= 32 &&
			Number.isInteger(w.cooldownMs) && w.cooldownMs >= 100 && w.cooldownMs <= 60000);
		this.npcs = entries(definitions.npcs, n => amount(n.health) && Number.isFinite(n.speed) && n.speed >= .1 && n.speed <= 6 &&
			(n.swims === undefined || typeof n.swims === 'boolean') && isScalar('string', n.name) && !!n.name.trim());
	}

	/** Register a connected player with a death handler for this map session. */
	join(client: IClient, death: Fighter['death'], owner?: CombatOwner) {
		const { pony: body, interactionRevision, characterId } = client;
		const valid = () => client.map === this.map && modeClientReady(this.world, client) &&
			client.pony === body && client.characterId === characterId && client.interactionRevision === interactionRevision;
		if (this.disposed || !valid()) return null;
		const ref = owner?.actor || playerPrefix + randomUUID();
		const old = this.get(ref);
		if (old) return old.body === body && old.owner?.object === owner?.object ? ref : null;
		if (this.fighters.size >= 128 || [...this.fighters.values()].some(f => f.body === body && f.valid())) return null;
		this.fighters.set(ref, {
			ref, body, valid, owner, death, health: this.definitions.health, weapon: '', ammo: 0, nextShot: 0, speed: 0,
		});
		return ref;
	}

	/** Resolve a current fighter handle. Missing or expired handles return undefined. */
	get(ref: string | null): Readonly<Fighter> | undefined {
		return this.current(ref);
	}

	private current(ref: string | null) {
		const f = ref && this.fighters.get(ref);
		if (!f || !f.valid() || this.world.getEntityById(f.body.id) !== f.body) return;
		const region = f.body.region;
		return region && this.map.regions[region.x + region.y * this.map.regionsX] === region ? f : undefined;
	}

	private vacant(at: Point, except?: ServerEntity) {
		return !obstruction(this.map, at, at) && !findEntitiesInBounds(this.map,
			{ x: at.x - .8, y: at.y - .4, w: 1.6, h: .8 }).some(e => e !== except && e.type === PONY_TYPE && !isPonyFallen(e));
	}

	/** Find an available position in the named spawn group. */
	spawnPoint(key: string, except?: ServerEntity) {
		if (this.disposed) return;
		for (const v of this.spawns.get(key) || []) {
			const at = point(v);
			roundPosition(at);
			if (this.vacant(at, except)) return at;
		}
		return undefined;
	}

	/** Revive a defeated player at a free spawn point. Living fighters cannot respawn. */
	respawn(ref: string | null, key: string) {
		const f = this.current(ref);
		if (!f?.body.client || f.health) return false;
		const at = this.spawnPoint(key, f.body);
		if (!at) return false;
		updateEntityVelocity(f.body, 0, 0, this.world.now / 1000);
		if (isPonyFallen(f.body)) updateEntityState(f.body, setPonyState(f.body.state, EntityState.PonyStanding));
		teleportTo(f.body.client, at.x, at.y);
		// Make this point occupied for the next revival in the same tick.
		updateRegion(f.body, this.map);
		f.health = this.definitions.health;
		return true;
	}

	/** Place a registered NPC at a valid position and bind its death handler. */
	spawnNpc(id: string, position: Vector, death: Fighter['death'], owner?: CombatOwner) {
		const npc = this.npcs.get(id);
		if (!npc || this.disposed || !this.world.maps.includes(this.map) || this.map.editorInterrupted ||
			this.fighters.size >= 128 || !isScalar('vector', position)) return null;
		if (owner && (!this.get(owner.actor)?.health || this.get(owner.actor)?.owner !== owner ||
			[...this.fighters.values()].filter(f => f.owner?.object === owner.object && !f.body.client).length >= SPAWN_LIMIT)) return null;
		if (this.spawnTick !== this.world.now) {
			this.spawnTick = this.world.now;
			this.spawned = 0;
		}
		// Spawning and immediately removing the same NPC must not bypass the per-tick limit.
		if (this.spawned >= SPAWN_LIMIT) return null;
		const at = point(position);
		roundPosition(at);
		if (!this.vacant(at)) return null;
		const body = pony(at.x, at.y) as ServerEntity;
		setEntityName(body, npc.name);
		body.info = body.infoSafe = compressPonyString(npc.appearance);
		body.encryptedInfoSafe = encryptInfo(body.info);
		body.crc = 0;
		this.world.addEntity(body, this.map);
		this.spawned++;
		const ref = objectPrefix + randomUUID();
		const expires = this.world.now + 120000;
		const valid = () => this.world.now < expires && !!body.region && this.world.maps.includes(this.map) &&
			!this.map.editorInterrupted && (!owner || !!this.get(owner.actor));
		this.fighters.set(ref, {
			ref, body, valid, owner, death, health: npc.health, speed: npc.speed, swims: npc.swims, weapon: '', ammo: 0, nextShot: 0,
		});
		return ref;
	}

	/** One straight leg. Recheck each swept step because a wall can appear during motion. */
	moveNpc(ref: string | null, position: Vector) {
		const f = this.get(ref);
		if (!f?.speed || !f.health || !isScalar('vector', position)) return false;
		const { body, speed, swims } = f, to = point(position);
		if (distance(body, to) > 8 || obstruction(this.map, body, to, !swims)) return false;
		const stop = () => {
			body.advance = undefined;
			updateEntityVelocity(body, 0, 0, this.world.now / 1000);
		};
		if (!distance(body, to)) {
			stop();
			return true;
		}
		body.advance = delta => {
			// Match client prediction in updatePosition at the shoreline.
			const dt = Math.min(delta, .2) * (swims && isInWaterAt(this.map, body.x, body.y) ? .5 : 1);
			const last = distance(body, to) <= dt * speed;
			const step = last ? to : { x: body.x + body.vx * dt, y: body.y + body.vy * dt };
			if (!this.get(ref) || obstruction(this.map, body, step, !swims)) return stop();
			body.x = step.x;
			body.y = step.y;
			if (last) stop();
			else if (delta > .2) updateEntity(body, false);
		};
		moveTowards(body, to.x, to.y, speed, this.world.now / 1000);
		return true;
	}

	/** Apply damage to a living fighter and process defeat when health reaches zero. */
	damage(ref: string | null, value: number) {
		const f = this.current(ref);
		if (!f?.health || !amount(value)) return false;
		f.health = Math.max(0, f.health - value);
		if (!f.health) {
			if (this.definitions.showBodies) {
				const body = f.body;
				body.advance = undefined;
				updateEntityVelocity(body, 0, 0, this.world.now / 1000);
				updateEntityState(body, setPonyState(body.state & EntityState.FacingRight, EntityState.PonyFallen));
				if (!body.client) f.removeAt = this.world.now + 4000;
			} else if (!f.body.client) this.remove(f.ref);
			f.death(f.ref);
		}
		return true;
	}

	/** Restore health to a living player. Defeated players require respawn. */
	heal(ref: string | null, value: number) {
		const f = this.current(ref);
		if (!f?.health || !f.body.client || !amount(value)) return false;
		f.health = Math.min(this.definitions.health, f.health + value);
		return true;
	}

	/** Select a registered weapon for the fighter. */
	equip(ref: string | null, key: string) {
		const weapon = this.weapons.get(key);
		const f = this.current(ref);
		if (!weapon || !f?.health || !f.body.client || f.weapon === key) return false;
		f.weapon = key;
		if (!weapon.melee && f.firearm !== key) {
			f.firearm = key;
			f.ammo = weapon.rounds;
		}
		return true;
	}

	/** Add ammunition to a living fighter's firearm. Refuse totals above 10,000. */
	refill(ref: string | null, rounds: number) {
		const f = this.current(ref);
		if (!f?.health || !f.firearm || !amount(rounds) || f.ammo + rounds > 10000) return false;
		f.ammo += rounds;
		return true;
	}

	/** A rejected shot spends nothing. No user callback runs between validation and the hit. */
	shoot(player: string | null, weapon: string, target: string | null, aim: Vector) {
		const from = this.current(player), to = this.get(target), w = this.weapons.get(weapon);
		if (!from?.health || !from.body.client || !to?.health || to.body.client || !w || w.melee || from.weapon !== weapon ||
			!from.ammo || this.world.now < from.nextShot || !isScalar('vector', aim)) return false;
		const end = point(aim);
		if (distance(end, to.body) > .65 || distance(from.body, to.body) > w.range ||
			obstruction(this.map, from.body, end, false) || obstruction(this.map, from.body, to.body, false)) return false;
		from.ammo--;
		from.nextShot = this.world.now + w.cooldownMs;
		const client = from.body.client;
		if (!this.damage(target, w.damage)) return false;
		this.definitions.onShot?.(client, weapon, to.body, !to.health);
		return true;
	}

	/** A direction costs a round even on a miss. Only NPCs selected by the map can take damage. */
	attack(player: string | null, weapon: string, aim: Vector, targets: readonly string[]): Shot | undefined {
		const f = this.current(player), w = this.weapons.get(weapon);
		if (!f?.health || !f.body.client || !w || f.weapon !== weapon || !w.melee && !f.ammo ||
			this.world.now < f.nextShot || !isScalar('vector', aim)) return;
		const { x, y, id } = f.body;
		const length = Math.hypot(aim[0] - x, aim[1] - y);
		if (!Number.isFinite(length) || length < .001) return;
		const dx = (aim[0] - x) / length, dy = (aim[1] - y) / length;
		const edge = (at: number, dir: number, size: number) => dir > 0 ? (size - .001 - at) / dir : dir < 0 ? -at / dir : Infinity;
		const reach = Math.min(w.range, edge(x, dx, this.map.width), edge(y, dy, this.map.height));
		const end = { x: Math.max(0, x + dx * reach), y: Math.max(0, y + dy * reach) };
		const wall = obstruction(this.map, f.body, end, false);
		const limit = wall ? distance(f.body, wall) : reach;
		const candidates = [];
		for (const ref of new Set(targets)) {
			const npc = this.get(ref);
			if (!npc?.health || npc.body.client) continue;
			const vx = npc.body.x - x, vy = npc.body.y - y, d = Math.hypot(vx, vy);
			const along = vx * dx + vy * dy;
			if (d > w.range || along < 0) continue;
			if (w.melee ? along < d * .45 : along > limit || Math.abs(vx * dy - vy * dx) > .55) continue;
			if (!obstruction(this.map, f.body, npc.body, false)) candidates.push({ npc, d });
		}
		if (!w.melee) f.ammo--;
		f.nextShot = this.world.now + w.cooldownMs;
		const hits: Shot['hits'] = [];
		for (const { npc } of candidates.sort((a, b) => a.d - b.d)) {
			const { id: target, x, y } = npc.body;
			if (this.damage(npc.ref, w.damage)) hits.push({ target, x, y, lethal: !npc.health });
			if (hits.length === (w.hits || 1)) break;
		}
		const stop = !w.melee && hits.length === (w.hits || 1) ? hits[hits.length - 1] : undefined;
		const at = stop || wall || end;
		return { player: id, weapon, x: at.x, y: at.y, wall: !stop && !!wall, hits };
	}

	/** Retire a fighter reference and remove its combat state. */
	remove(ref: string) {
		const f = this.fighters.get(ref);
		if (!f) return;
		this.fighters.delete(ref);
		if (!f.speed) {
			if (f.owner) for (const other of this.fighters.values()) if (other.owner?.actor === ref) this.remove(other.ref);
		} else if (this.world.getEntityById(f.body.id) === f.body) {
			f.body.advance = undefined;
			this.world.removeEntity(f.body, this.map);
		}
	}

	/** Remove fighters owned by this logic object. */
	release(object: string) {
		for (const f of this.fighters.values()) if (f.owner?.object === object) this.remove(f.ref);
	}

	/** Advance combat and retire invalid or expired fighters. */
	update() {
		for (const f of this.fighters.values()) {
			if (!this.get(f.ref) || f.removeAt !== undefined && this.world.now >= f.removeAt) this.remove(f.ref);
		}
	}

	/** Close combat for this map and remove remaining fighters. */
	dispose() {
		this.disposed = true;
		for (const ref of this.fighters.keys()) this.remove(ref);
	}
}
