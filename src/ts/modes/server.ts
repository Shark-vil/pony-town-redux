import { BuildSound, Holiday, Season } from '../common/interfaces';
import { TEXT_LIMIT } from '../common/logic';
import type { ServerConfig } from '../server/adminInterfaces';
import type { RegisteredOperation } from '../server/mapActions';
import type { ServerMap } from '../server/serverInterfaces';
import type { World } from '../server/world';
import { town } from '../server/maps/town';
import { expedition } from './expedition/server';
import { survival } from './survival/server';

/** Startup hooks and capabilities for one registered game mode. */
export interface ServerMode {
	/** Configuration key used by servers[].mode. Multiple servers can run the same mode. */
	readonly id: string;
	/** Build maps and their controllers for this world before players join. */
	install(world: World): void;
	/** Enable named interactions for this mode. */
	readonly namedInteractions?: boolean;
	/** Offer these registered actions to map authors. */
	readonly operations?: readonly RegisteredOperation[];
	/** Allow private town map destinations. */
	readonly privateMaps?: boolean;
	/** Apply season and holiday changes to a map owned by this mode. */
	updateSeason?(world: World, map: ServerMap, season: Season, holiday: Holiday): void;
}

const modes = [town, expedition, survival];
/** Union of the IDs in the static server registry. */
export type ModeId = typeof modes[number]['id'];

/** Index modes by ID. Throws on duplicates or malformed operation definitions. */
export function registerModes(entries: readonly ServerMode[]) {
	const byId = new Map<string, ServerMode>();
	for (const entry of entries) {
		if (byId.has(entry.id)) throw new Error(`Duplicate mode "${entry.id}"`);
		const ids = new Set<string>();
		for (const op of entry.operations || []) {
			if (typeof op.id !== 'string' || ids.has(op.id) || !/^[a-z][a-zA-Z0-9.]{0,79}$/.test(op.id) ||
				typeof op.name !== 'string' || !op.name.trim() || op.name.length > 48 || typeof op.run !== 'function' ||
				(op.once !== undefined && typeof op.once !== 'boolean') || typeof op.field !== 'string' ||
				(op.type === 'text' && op.replyEvent !== undefined && (op.replyEvent.kind !== 'event' ||
					!op.replyEvent.id.startsWith(entry.id + ':') || op.version !== op.replyEvent.version ||
					op.maxLength !== Math.min(TEXT_LIMIT, op.replyEvent.data.maxLength || 0))) ||
				(op.onClaim !== undefined && (!op.once || !op.onClaim ||
					![BuildSound.Place, BuildSound.Undo, BuildSound.Rotate].includes(op.onClaim.sound) ||
					[op.onClaim.label, op.onClaim.suffix, op.onClaim.notice, op.onClaim.repeat]
						.some(s => typeof s !== 'string' || !s.trim() || s.length > 96))) ||
				[op.version, op.moduleVersion].some(v => v !== undefined && (!Number.isSafeInteger(v) || v < 1)) ||
				(op.help !== undefined && (typeof op.help !== 'string' || op.help.length > 160)) ||
				!/^[a-z][a-zA-Z0-9]{0,31}$/.test(op.field) || ['actor', 'target', 'constructor'].includes(op.field) ||
				(op.type === 'text' ? !Number.isInteger(op.maxLength) || op.maxLength < 1 || op.maxLength > TEXT_LIMIT :
					op.type === 'offer' ? !!op.once :
						op.type !== 'integer' || !Number.isSafeInteger(op.min) || !Number.isSafeInteger(op.max) || op.min > op.max)) {
				throw new Error('Invalid or duplicate operation ' + op.id + ' in ' + entry.id);
			}
			ids.add(op.id);
		}
		byId.set(entry.id, entry);
	}
	return byId;
}

const registered = registerModes(modes);
type Selection = Pick<ServerConfig, 'id' | 'mode'>;

/** Resolve a server configuration. An omitted mode selects town. An unknown name throws. */
export function selectMode({ id, mode = town.id }: Selection): ServerMode {
	const selected = registered.get(mode);
	if (!selected) {
		throw new Error(`Unknown mode "${mode}" for server "${id}". Expected ${[...registered.keys()].join(' or ')}.`);
	}
	return selected;
}

/** Check mode selection and reject unsafe or conflicting non-town server IDs before startup. */
export function validateServerModes(servers: Selection[]) {
	for (const [index, server] of servers.entries()) {
		if (selectMode(server) === town) continue;
		// IDs are MongoDB path segments in state.<id> and keys in server settings.
		const { id } = server;
		if (typeof id !== 'string' || !/^[a-zA-Z_][a-zA-Z0-9_-]*$/.test(id) || id in Object.prototype ||
			id === 'login' || id === 'admin' || servers.some((other, i) => i !== index && String(other.id).split('.')[0] === id)) {
			throw new Error(`Invalid server ID "${id}". Start with a letter or _, then use letters, digits, - or _. Choose a unique, non-reserved ID.`);
		}
	}
}
