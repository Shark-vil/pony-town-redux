import { stringLengthInBytes } from 'ag-sockets/dist/utf8';
import type { MapOperation } from './mapEditor';

/** One concrete offer per placed copy. Stock is a limit for this map load. */
export interface Offer {
	stock: number;
	dialogue: string;
}

/** File data only. The destination map supplies the registered trade operation. */
export interface TraderPrefab {
	version: 1;
	kind: 'trader';
	pack: string;
	operation: string;
	operationVersion: number;
	moduleVersion: number;
	id: string;
	label: string;
	sprite: string;
	range: number;
	offer: Offer;
}

export const TRADER_FILE_BYTES = 4096;

function plain(value: unknown, fields: string[]): boolean {
	return !!value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype &&
		Object.keys(value).length === fields.length && fields.every(key => Object.hasOwn(value, key));
}

function line(value: string, limit: number) {
	return typeof value === 'string' && !!value.trim() && value.length <= limit &&
		!/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069\ud800-\udfff]/u.test(value);
}

export const DIALOGUE_LIMIT = 64, STOCK_LIMIT = 99;
/** Require a nonblank single line of up to 64 UTF-16 units. */
export const validDialogue = (value: string) => line(value, DIALOGUE_LIMIT);
/** Accept whole quantities from 1 to 99. */
export const validStock = (value: number) => Number.isInteger(value) && value >= 1 && value <= STOCK_LIMIT;

/** Check the offer shape, stock from 1 to 99 and a nonblank dialogue of at most 64 UTF-16 units. */
export function validOffer(value: unknown): value is Offer {
	if (!plain(value, ['dialogue', 'stock'])) return false;
	const { dialogue, stock } = value as Offer;
	return validDialogue(dialogue) && validStock(stock);
}

/** A matching field type alone cannot distinguish two different exchanges. */
export function traderOperation(data: TraderPrefab, operations: readonly MapOperation[]) {
	return operations.find(op => op.type === 'offer' && op.id === data.operation &&
		(op.version ?? 1) === data.operationVersion && (op.moduleVersion ?? 1) === data.moduleVersion);
}

/** Parse a trader export of at most 4 KiB. Throws on an incompatible pack, operation version, sprite or offer. */
export function readTrader(text: string, fingerprint: string, available: (sprite: string) => boolean,
	operations: readonly MapOperation[]): TraderPrefab {
	if (text.length > TRADER_FILE_BYTES || stringLengthInBytes(text) > TRADER_FILE_BYTES)
		throw new Error('Trader file exceeds 4 KiB.');
	let data: TraderPrefab;
	try {
		data = JSON.parse(text);
	} catch {
		throw new Error('Invalid trader JSON.');
	}
	if (!plain(data, ['version', 'kind', 'pack', 'id', 'sprite', 'label', 'range', 'offer',
		'operation', 'operationVersion', 'moduleVersion']) ||
		data.version !== 1 || data.kind !== 'trader' || typeof data.id !== 'string' || !/^[a-z][a-z0-9_-]{0,47}$/.test(data.id))
		throw new Error('Expected a version 1 trader with a stable ID.');
	if (data.pack !== fingerprint) throw new Error('This trader uses another pack. Check the selected build in Studio.');
	if (!traderOperation(data, operations)) throw new Error('This trade or its version is unavailable.');
	if (typeof data.sprite !== 'string' || !available(data.sprite)) throw new Error('Choose an available trader sprite.');
	if (!line(data.label, 48) || !Number.isInteger(data.range) || data.range < 1 || data.range > 5 || !validOffer(data.offer))
		throw new Error('Check the label, range (1–5), dialogue (1–64) and stock (1–99).');
	return data;
}
