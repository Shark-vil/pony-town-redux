import { boundedFrame, Contract, frame, Message } from '../common/modeNetwork';
import type { GameServer } from '../common/serverContracts';
import { uiClientMode } from './logicUiMode';
import type { PonyTownGame } from './game';
import type { Lighting } from './lighting';
import type { Pony, PonyEquipment } from './interfaces';
import type { PaletteSpriteBatch, SpriteBatch } from '../graphics/interfaces';
import type { Point, Season } from '../common/interfaces';

/** Local buttons for a typed channel. The server still authorizes each request. */
export interface ModePanel {
	/** Visible panel heading and accessible name. */
	title: string;
	/** Body rendered as plain text below the title. */
	text: string;
	/** Percentage from 0 to 100. Omit the field to hide the bar. */
	progress?: number;
	/** Feedback displayed after the action buttons. */
	status?: string;
	/** Buttons in display order. Keep labels distinct and stable so the view can retain focus. */
	actions: { label: string; disabled?: boolean; silent?: boolean; run(): void }[];
}

/** A static mode entry. Return a cleanup function for the view and any DOM listeners. */
export interface ClientMode {
	/** Shared contract matched by mode ID and ordered signature. */
	schema: Contract;
	/** Register listeners before the initial snapshots arrive. Return a cleanup callback for travel or disconnect. */
	open(channel: ClientChannel): () => void;
}

type Listener = (data: unknown) => void;

// Keep private payloads out of the socket error reporter even when a mode view fails.
function notify(run: () => void) {
	try { run(); } catch { console.error('Mode view callback failed'); }
}

/** A single live map session. Old handles cannot send after travel. */
export class ClientChannel {
	/**
	 * Set the built-in panel while the game UI is visible. A server prompt takes priority.
	 * @example
	 * ```ts
	 * net.panel = { title: 'Meadow', text: 'Ready', actions: [] };
	 * ```
	 */
	panel?: ModePanel;
	equipment?: (pony: Pony) => PonyEquipment | undefined;
	npcSteps?: ReadonlySet<number>;
	interactPony?: (pony: Pony) => boolean;
	aim?: (at: Point) => boolean;
	point?: (at?: Point) => void;
	armory?: () => void;
	preview?: (batch: PaletteSpriteBatch, season: Season) => void;
	/** World-space drawing passes. Effects remain visible with the HUD hidden. */
	ground?: (batch: PaletteSpriteBatch) => void;
	lights?: (batch: SpriteBatch, now: number, lighting?: Lighting) => void;
	effects?: (batch: PaletteSpriteBatch, now: number) => void;
	private listeners = new Map<string, Listener>();
	private pending = new Set<() => void>();
	private sent = 0;
	// A later notice cannot invalidate an in-flight snapshot for an unrelated field.
	private received = new Map<string, number>();
	private closed = false;

	/** Bind one map ticket to the connection’s shared request and traffic limits. */
	constructor(readonly schema: Contract, readonly ticket: string, private server: Pick<GameServer, 'modeCommand' | 'modeRequest'>,
		private outstanding: Set<Promise<unknown>>, private traffic: { time: number; bytes: number }[],
		readonly game?: PonyTownGame) { }

	private encode<T>(m: Message, data: T) {
		if (this.closed) throw new Error('disconnect');
		if (this.schema.find(m.id) !== m) throw new Error('version');
		const json = frame([this.ticket, ++this.sent, m.id, m.version, m.data.read(data)]);
		const time = performance.now();
		while (this.traffic.length && time - this.traffic[0].time >= 1000) this.traffic.shift();
		const bytes = new TextEncoder().encode(json).length + 8;
		if (this.traffic.reduce((total, item) => total + item.bytes, bytes) > 2048) throw new Error('busy');
		this.traffic.push({ time, bytes });
		return json;
	}

	/** Send one validated command to this game server. There is no acknowledgement. */
	send<T>(m: Message<'command', T>, data: NoInfer<T>) {
		this.server.modeCommand(this.encode(m, data));
	}

	/**
	 * Send a request and validate the reply. A five-second timeout leaves the outcome unknown.
	 * Refresh state before attempting another mutation.
	 * @example
	 * ```ts
	 * try {
	 *     const won = await net.call(take, { expected: stock });
	 *     console.log(won ? 'You won' : 'Empty or bag full');
	 * } catch {
	 *     console.log('Check your bag before trying again.');
	 * }
	 * ```
	 * @see [Handle a button](/button.html)
	 */
	async call<T, R>(m: Message<'request', T, R>, data: NoInfer<T>): Promise<R> {
		if (this.outstanding.size >= 4) throw new Error('busy');
		const response = this.server.modeRequest(this.encode(m, data));
		this.outstanding.add(response);
		return new Promise<R>((resolve, reject) => {
			const cancel = () => finish('disconnect');
			const timer = setTimeout(() => finish('timeout'), 5000);
			this.pending.add(cancel);
			const finish = (error?: string, value?: R) => {
				if (!this.pending.delete(cancel)) return;
				clearTimeout(timer);
				if (error) reject(new Error(error));
				else resolve(value!);
			};
			response.then(result => {
				this.outstanding.delete(response);
				if (!this.pending.has(cancel)) return;
				try {
					if (!result || typeof result !== 'object' || Object.keys(result).length !== 1) return finish('version');
					if ('error' in result) {
						return finish(Object.hasOwn(result, 'error') && result.error === 'refused' ? 'refused' : 'version');
					}
					if (!Object.hasOwn(result, 'data') || !boundedFrame(result.data)) return finish('version');
					finish(undefined, m.reply!.read(JSON.parse(result.data)));
				} catch {
					finish('version');
				}
			}, () => {
				this.outstanding.delete(response);
				finish(this.closed ? 'disconnect' : 'refused');
			});
		});
	}

	/** Register during open. State observers receive undefined when visibility ends. */
	on<T>(m: Message<'event', T>, listener: (value: T) => void): () => void;
	/** Subscribe to snapshots. Clear stale values on undefined and call the returned function to unsubscribe. */
	on<T>(m: Message<'instance' | 'owner', T>, listener: (value: T | undefined) => void): () => void;
	on(m: Message, listener: Listener) {
		if (this.closed || this.schema.find(m.id) !== m || this.listeners.has(m.id)) throw new Error('Invalid listener');
		this.listeners.set(m.id, listener);
		return () => {
			if (this.listeners.get(m.id) === listener) this.listeners.delete(m.id);
		};
	}

	/** Deliver a newer frame to the registered listener. An empty state frame clears the value. */
	receive(sequence: number, id: string, data: string) {
		if (this.closed || !Number.isSafeInteger(sequence) || sequence <= (this.received.get(id) || 0) || !boundedFrame(data)) return;
		const m = this.schema.find(id);
		const listener = this.listeners.get(id);
		if (!listener || !m || m.kind === 'request' || m.kind === 'command') return;
		const value = !data && m.kind !== 'event' ? undefined : m.data.read(JSON.parse(data));
		this.received.set(id, sequence);
		notify(() => listener(value));
	}

	/** Cancel pending calls, clear state listeners and release the panel and drawing hooks. */
	close() {
		if (this.closed) return;
		this.closed = true;
		for (const cancel of this.pending) cancel();
		for (const [id, listener] of this.listeners) {
			if (this.schema.find(id)?.kind !== 'event') notify(() => listener(undefined));
		}
		this.listeners.clear();
		this.received.clear();
		this.panel = undefined;
		this.equipment = this.interactPony = this.preview = undefined;
		this.aim = this.armory = this.point = undefined;
		this.ground = this.lights = this.effects = undefined;
	}
}

/** Owned by ClientActions, including Native requests still waiting after an SDK timeout. */
export class ModeConnection {
	private traffic: { time: number; bytes: number }[] = [];
	private outstanding = new Set<Promise<unknown>>();
	/** The open channel, for a view that sends commands on the current map. */
	channel?: ClientChannel;
	private dispose?: () => void;

	/** Use this registry to match server handshakes to local views. */
	constructor(private modes: readonly ClientMode[], private game?: PonyTownGame) { }

	/** Open a matching view on sequence zero, then route frames only to the active ticket. */
	receive(server: GameServer, ticket: string, sequence: number, id: string, data: string) {
		if (!sequence) {
			this.close();
			// A mode with its own channel opens it; otherwise the built-in UI channel of that mode opens.
			let mode = this.modes.find(entry => entry.schema.mode === id && entry.schema.signature === data);
			if (!mode) {
				try { mode = uiClientMode(id); } catch { return false; }
			}
			if (mode.schema.signature !== data) return false;
			this.channel = new ClientChannel(mode.schema, ticket, server, this.outstanding, this.traffic, this.game);
			this.dispose = mode.open(this.channel);
		} else if (ticket === this.channel?.ticket) {
			if (!id) this.close();
			else this.channel.receive(sequence, id, data);
		}
		return true;
	}

	/** Close the channel and run the view cleanup once. */
	close() {
		const { channel, dispose } = this;
		this.channel = undefined;
		this.dispose = undefined;
		channel?.close();
		if (dispose) notify(dispose);
	}
}
