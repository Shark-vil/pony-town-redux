import { randomUUID } from 'crypto';
import { boundedFrame, Contract, frame, Message, ModeReply } from '../common/modeNetwork';
import { logger } from './consoleLogger';
import { canUseObject } from './entityUtils';
import { isHiddenBy } from './playerVisibility';
import { isSubscribedToRegion } from './regionUtils';
import type { IClient, ServerEntity, ServerMap } from './serverInterfaces';
import type { World } from './world';

/** @inline */
type Audience = IClient | readonly IClient[] | 'instance' | 'nearby' | 'world';
type Handler = (actor: IClient, value: unknown) => unknown;
type Reader = (characterId: string) => unknown;

interface Session {
	channel: ModeChannel;
	closing?: boolean;
	character: string;
	pony: ServerEntity;
	ticket: string;
	last: number;
	next: number;
	cursor: number;
	values: Map<string, string>;
}

interface Budget {
	start: number;
	received: number;
	sent: number;
	calls: Map<string, number>;
}

const channels = new WeakMap<ServerMap, ModeChannel>();
const sessions = new WeakMap<IClient, Session>();

// One failed socket must not interrupt delivery to the rest of the map.
function trySend(send: () => void) {
	try {
		send();
		return true;
	} catch {
		logger.warn('Mode message delivery failed');
		return false;
	}
}

function sendState(client: IClient, session: Session, id: string, json: string) {
	if (!trySend(() => client.modeMessage(session.ticket, ++session.next, id, json))) return;
	if (json) session.values.set(id, json);
	else session.values.delete(id);
}

/** Check that this connection still owns its character and is active on a live map. */
export function modeClientReady(world: World, actor: IClient) {
	return !actor.map.editorInterrupted && actor.isConnected && !actor.offline && !actor.loading && !actor.isSwitchingMap && !actor.shadowed &&
		world.clientsByAccount.get(actor.accountId) === actor && actor.pony.client === actor && world.maps.includes(actor.map);
}

// A new map or character changes the ticket, never the socket's allowance.
const budgets = new WeakMap<IClient, Budget>();
const EVENT_LIMIT = 8;

function budget(client: IClient, now: number) {
	let current = budgets.get(client);
	if (!current || now >= current.start + 1000) {
		current = { start: now, received: 0, sent: 0, calls: new Map() };
		budgets.set(client, current);
	}
	return current;
}

/**
 * Install one server-owned channel on a live map. The mode and contract IDs must agree.
 * Register handlers before players arrive. Map disposal closes all its sessions.
 * @see [Build a mode channel](/network-sdk.html)
 */
export function createChannel(world: World, map: ServerMap, schema: Contract) {
	if (world.mode.id !== schema.mode || channels.has(map)) throw new Error('Invalid mode channel');
	const channel = new ModeChannel(world, map, schema);
	channels.set(map, channel);
	return channel;
}

/**
 * The map's channel when it has the same schema, otherwise a new one when the map has none.
 * A map holds one channel, so a mode with its own contract includes the built-in messages.
 */
export function mapChannel(world: World, map: ServerMap, schema: Contract) {
	const existing = channels.get(map);
	if (existing) return existing.schema.signature === schema.signature ? existing : undefined;
	if (world.mode.id !== schema.mode) return undefined;
	const channel = new ModeChannel(world, map, schema);
	channels.set(map, channel);
	return channel;
}

/** Look up an installed channel without creating one. */
export function activeChannel(map: ServerMap) { return channels.get(map); }

/** Close the channel for a map if present. */
export function disposeChannel(map: ServerMap) {
	channels.get(map)?.dispose();
}

/**
 * A registered map channel. Call {@link createChannel} to install one.
 * Define messages in the mode's shared directory with the [contract helpers](/engine/modules/common_modeNetwork.html).
 */
export class ModeChannel {
	private handlers = new Map<string, Handler>();
	private readers = new Map<string, (client: IClient) => unknown>();

	/** Bind the map and its schema. Use createChannel to register it. @internal */
	constructor(private world: World, private map: ServerMap, readonly schema: Contract) { }

	private register<T>(table: Map<string, T>, m: Message, handler: T) {
		if (channels.get(this.map) !== this || this.schema.find(m.id) !== m || table.has(m.id))
			throw new Error('Unknown or duplicate handler ' + m.id);
		table.set(m.id, handler);
		return () => {
			if (table.get(m.id) === handler) table.delete(m.id);
		};
	}

	/**
	 * Handle a request synchronously. Return undefined to refuse it. A supplied target must be live and in range.
	 * @example
	 * ```ts
	 * target.interactRange = 4;
	 * net.on(take, (actor, { expected }) => {
	 *     if (stock !== expected || stock === 0 || bags.get(actor.characterId)) return false;
	 *     bags.set(actor.characterId, 1);
	 *     stock--;
	 *     return true;
	 * }, target);
	 * ```
	 * @see [Complete Meadow example](/network-sdk.html)
	 */
	on<T, R>(m: Message<'request', T, R>, run: (actor: IClient, data: T) => R | undefined, target?: ServerEntity): () => void;
	/** Register a one-way command handler. The returned function removes it. */
	on<T>(m: Message<'command', T>, run: (actor: IClient, data: T) => undefined, target?: ServerEntity): () => void;
	on(m: Message, run: Handler, target?: ServerEntity) {
		return this.register(this.handlers, m, (actor, data) => {
			if (target && (!target.interactRange || target.interactRange < 0 || !Number.isFinite(target.interactRange) ||
				!canUseObject(this.world, this.map, actor, target))) return;
			return run(actor, data);
		});
	}

	/**
	 * Send each player the value for their current character. Call the returned function to unregister this reader.
	 * @example
	 * ```ts
	 * const bags = new Map<string, number>();
	 * const off = net.state(bag, id => bags.get(id) ?? 0);
	 * ```
	 */
	state<T>(m: Message<'owner', T>, read: (characterId: string) => T): () => void;
	/**
	 * Publish one current value to every connected player in this instance. Avoid private data here.
	 * @example
	 * ```ts
	 * let stock = 1;
	 * net.state(chest, () => stock);
	 * ```
	 */
	state<T>(m: Message<'instance', T>, read: () => T): () => void;
	state(m: Message, read: Reader) {
		return this.register(this.readers, m, m.kind === 'owner' ? client => read(client.characterId) : () => (read as () => unknown)());
	}

	/** @internal Personal panels must check the connection, even if a character reconnects within a tick. */
	viewerState<T>(m: Message<'owner', T>, read: (client: IClient) => T) {
		if (m.kind !== 'owner') throw new Error('Expected owner state');
		return this.register(this.readers, m, read);
	}

	private recipient(actor: IClient, recipient: IClient, audience: Audience) {
		const session = sessions.get(recipient);
		if (!session || session.closing || session.channel.schema !== this.schema || session.channel !== channels.get(recipient.map) ||
			session.character !== recipient.characterId || session.pony !== recipient.pony || !modeClientReady(this.world, recipient) ||
			recipient.map !== this.map && audience !== 'world' || isHiddenBy(recipient, actor) ||
			audience === 'nearby' && (!actor.pony.region || !isSubscribedToRegion(recipient, actor.pony.region))) return;
		return session;
	}

	/** @internal Use the event audience for a durable, per-viewer snapshot as well. */
	nearby(actor: IClient, viewer: IClient) {
		return actor.map === this.map && modeClientReady(this.world, actor) && !!this.recipient(actor, viewer, 'nearby');
	}

	/** @internal Check the same viewer and event budget before committing a private Use. */
	canNotify(actor: IClient, event: Message<'event', string>) {
		return channels.get(actor.map) === this && this.schema.find(event.id) === event &&
			event.kind === 'event' && !!this.recipient(actor, actor, actor) && budget(actor, this.world.now).sent < EVENT_LIMIT;
	}

	/**
	 * Send one transient effect. Select a client, an instance-local list or a named audience.
	 * Nearby follows the actor's region subscribers. Only world delivery crosses instances.
	 * Hidden, stale and over-budget recipients are skipped.
	 */
	send<T>(actor: IClient, audience: Audience, m: Message<'event', T>, data: T) {
		const { world, map } = this;
		if (channels.get(map) !== this || actor.map !== map || !modeClientReady(world, actor) || this.schema.find(m.id) !== m) return;
		const recipients = audience === 'nearby' ? actor.pony.region?.clients || [] :
			typeof audience === 'string' ? world.clients : Array.isArray(audience) ? new Set(audience) : [audience as IClient];
		const json = frame(m.data.read(data));
		for (const recipient of recipients) {
			const session = this.recipient(actor, recipient, audience);
			if (!session) continue;
			const traffic = budget(recipient, world.now);
			if (traffic.sent >= EVENT_LIMIT) continue;
			traffic.sent++;
			trySend(() => recipient.modeMessage(session.ticket, ++session.next, m.id, json));
		}
	}

	/** Send changed snapshots and clear state no longer visible to the client. @internal */
	sync(client: IClient, session: Session) {
		const traffic = budget(client, this.world.now);
		for (const id of session.values.keys()) {
			if (!this.readers.has(id) && traffic.sent < 12) {
				traffic.sent++;
				sendState(client, session, id, '');
			}
		}
		if (!this.readers.size || traffic.sent >= 12) return;
		const ids = [...this.readers.keys()];
		for (let i = 0; i < ids.length && traffic.sent < 12; i++) {
			const id = ids[session.cursor % ids.length];
			session.cursor = (session.cursor + 1) % ids.length;
			const read = this.readers.get(id)!;
			const m = this.schema.find(id)!;
			let json: string;
			try {
				json = frame(m.data.read(read(client)));
			} catch {
				// A broken mode reader must not abort the world tick or leave stale private state visible.
				if (!session.values.has(id)) continue;
				traffic.sent++;
				sendState(client, session, id, '');
				continue;
			}
			if (session.values.get(id) === json) continue;
			traffic.sent++;
			sendState(client, session, id, json);
		}
	}

	/** Decode a validated session message, invoke the handler and encode its reply. @internal */
	dispatch(actor: IClient, m: Message, data: unknown): ModeReply {
		const handler = this.handlers.get(m.id);
		if (!handler) return { error: 'refused' };
		const result = handler(actor, m.data.read(data));
		if (m.kind === 'command') {
			// A player can play entirely through a mode panel without moving or chatting.
			actor.lastPacket = this.world.now;
			return { data: '' };
		}
		return result === undefined ? { error: 'refused' } : { data: frame(m.reply!.read(result)) };
	}

	/** Close this map's sessions and remove all handlers. Map teardown does this automatically. */
	dispose() {
		if (channels.get(this.map) !== this) return;
		channels.delete(this.map);
		this.handlers.clear();
		this.readers.clear();
		for (const client of this.world.clients) {
			if (sessions.get(client)?.channel === this) closeChannel(client);
		}
	}
}

/** End one client's session. A disconnect needs no final close frame. */
export function closeChannel(client: IClient, disconnecting = false) {
	const session = sessions.get(client);
	if (!session) return true;
	// Retry a missed close on the next sync, unless this client is leaving the world.
	session.closing = true;
	const closed = !client.isConnected || client.offline || trySend(() => client.modeMessage(session.ticket, ++session.next, '', ''));
	if (closed || disconnecting) sessions.delete(client);
	return closed;
}

/** Flush after region updates. Slow state changes coalesce to the latest snapshot. */
export function syncChannel(world: World, client: IClient) {
	const channel = channels.get(client.map);
	let session = sessions.get(client);
	if (!channel && !session) return;
	if (session && (session.closing || session.channel !== channel || session.character !== client.characterId ||
		session.pony !== client.pony || !modeClientReady(world, client))) {
		if (!closeChannel(client)) return;
		session = undefined;
	}
	if (!channel || !modeClientReady(world, client)) return;
	if (!session) {
		const ticket = randomUUID();
		if (!trySend(() => client.modeMessage(ticket, 0, channel.schema.mode, channel.schema.signature))) return;
		session = { channel, character: client.characterId, pony: client.pony, ticket,
			last: 0, next: 0, cursor: 0, values: new Map() };
		sessions.set(client, session);
	}
	channel.sync(client, session);
}

/** Check session, sequence, budget and payload before dispatching a client command or request. */
export function receiveMode(world: World, actor: IClient, data: string, kind: 'command' | 'request'): ModeReply {
	const session = sessions.get(actor);
	const refused = { error: 'refused' } as const;
	if (!session || session.closing || session.character !== actor.characterId || session.pony !== actor.pony ||
		!modeClientReady(world, actor) || channels.get(actor.map) !== session.channel) return refused;
	const traffic = budget(actor, world.now);
	if (++traffic.received > 8 || !boundedFrame(data)) return refused;
	try {
		const input = JSON.parse(data);
		if (!Array.isArray(input) || input.length !== 5) return refused;
		const [ticket, sequence, id, version, value] = input;
		if (ticket !== session.ticket || !Number.isSafeInteger(sequence) || sequence <= session.last) return refused;
		const m = session.channel.schema.find(id);
		if (!m || m.kind !== kind) return refused;
		if (m.version !== version) return { error: 'version' };
		session.last = sequence;
		const count = (traffic.calls.get(id) || 0) + 1;
		traffic.calls.set(id, count);
		if (count > 4) return refused;
		return session.channel.dispatch(actor, m, value);
	} catch {
		return refused;
	}
}
