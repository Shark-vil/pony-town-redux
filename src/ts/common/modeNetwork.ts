import { stringLengthInBytes } from 'ag-sockets/dist/utf8';

/** Portable mode payload. The same reader validates both ends before dispatch. */
export interface Field<T> {
	readonly shape: string;
	readonly depth: number;
	/** Declared maximum for a single text field. */
	readonly maxLength?: number;
	readonly read: (input: unknown) => T;
}

export type Payload<F> = F extends Field<infer T> ? T : never;

function requireValue(valid: boolean): asserts valid {
	if (!valid) throw new Error('Invalid mode payload');
}

function field<T>(shape: string, read: Field<T>['read'], depth = 0): Field<T> {
	requireValue(depth <= 4 && shape.length <= 512);
	return Object.freeze({ shape, read, depth });
}

/** Integer widths specify the accepted range. The transport uses a bounded JSON string. */
export function integer(width: 8 | 16 | 32, signed = false) {
	requireValue([8, 16, 32].includes(width));
	const limit = 2 ** (signed ? width - 1 : width);
	return field((signed ? 'i' : 'u') + width, value => {
		requireValue(typeof value === 'number' && Number.isInteger(value) && value >= (signed ? -limit : 0) && value < limit);
		return value;
	});
}

export const finite = field('number', value => {
	requireValue(typeof value === 'number' && Number.isFinite(value));
	return value;
});

export const boolean = field('bool', value => {
	requireValue(typeof value === 'boolean');
	return value;
});

export function text(max: number) {
	requireValue(Number.isInteger(max) && max > 0 && max <= 512);
	const reader = field('text' + max, value => {
		requireValue(typeof value === 'string' && value.length <= max);
		return value;
	});
	return Object.freeze({ ...reader, maxLength: max });
}

export function list<T>(item: Field<T>, max: number) {
	requireValue(Number.isInteger(max) && max > 0 && max <= 128);
	return field('list' + max + '(' + item.shape + ')', value => {
		requireValue(Array.isArray(value) && value.length <= max);
		return Array.from(value, item.read);
	}, item.depth + 1);
}

/** Byte sequences are arrays of unsigned octets, including in Native promise replies. */
export function bytes(max: number) {
	return list(integer(8), max);
}

export function record<F extends Record<string, Field<unknown>>>(fields: F) {
	const entries = Object.entries(fields);
	requireValue(entries.length <= 16 && entries.every(([key]) => /^[a-z][a-zA-Z0-9]{0,31}$/.test(key) && !(key in Object.prototype)));
	const shape = entries.map(([key, f]) => key + ':' + f.shape).join(',');
	return field('{' + shape + '}', value => {
		requireValue(!!value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === entries.length);
		const result: Record<string, unknown> = {};
		for (const [key, f] of entries) {
			requireValue(Object.hasOwn(value, key));
			result[key] = f.read((value as Record<string, unknown>)[key]);
		}
		return result as { [K in keyof F]: Payload<F[K]> };
	}, 1 + Math.max(0, ...entries.map(([, f]) => f.depth)));
}

type Kind = 'command' | 'event' | 'request' | 'owner' | 'instance';

/** Commands go to the server, events to recipients. Requests return one result. State has a fixed audience. */
export interface Message<K extends Kind = Kind, T = unknown, R = unknown> {
	readonly id: string;
	readonly version: number;
	readonly kind: K;
	readonly data: Field<T>;
	readonly reply?: Field<R>;
}

export function message<K extends Exclude<Kind, 'request'>, T>(
	id: string, version: number, kind: K, data: Field<T>
): Message<K, T> {
	return Object.freeze({ id, version, kind, data });
}

export function request<T, R>(id: string, version: number, data: Field<T>, reply: Field<R>): Message<'request', T, R> {
	return Object.freeze({ id, version, kind: 'request', data, reply });
}

/** Register the same ordered contract on both sides. A different schema cannot open the channel. */
export function contract(mode: string, ...messages: Message[]) {
	const entries = new Map<string, Message>();
	for (const m of messages) {
		if (!/^[a-z][a-z0-9_-]{0,31}:[a-z][a-zA-Z0-9]{0,31}$/.test(m.id) || !m.id.startsWith(mode + ':') ||
			entries.has(m.id) || !Number.isInteger(m.version) || m.version < 1 || m.version > 65535 ||
			(m.kind === 'request') !== !!m.reply) throw new Error('Invalid or duplicate mode message ' + m.id);
		entries.set(m.id, m);
	}
	const signature = JSON.stringify(messages.map(m => [m.id, m.version, m.kind, m.data.shape, m.reply?.shape]));
	requireValue(messages.length > 0 && messages.length <= 24 && signature.length <= 2048);
	return Object.freeze({ mode, signature, find: (id: string) => entries.get(id) });
}

export type Contract = ReturnType<typeof contract>;

/** Match the Native writer. Reject unpaired surrogates before it can skip a code unit. */
export function boundedFrame(data: string) {
	return typeof data === 'string' && data.length <= 1024 && !/[\ud800-\udfff]/u.test(data) && stringLengthInBytes(data) <= 1024;
}

export function frame(data: unknown) {
	const json = JSON.stringify(data);
	requireValue(boundedFrame(json));
	return json;
}

export type ModeReply = { error: 'version' | 'refused' } | { data: string };
