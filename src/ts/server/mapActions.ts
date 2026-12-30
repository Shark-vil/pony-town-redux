import { MessageType } from '../common/interfaces';
import type { EditorLayout, MapObject, MapOperation, UseBinding } from '../common/mapEditor';
import { filterBadWords } from '../common/swears';
import type { ServerMode } from '../modes/server';
import { filterUrls, sayTo } from './chat';
import { canUseObject } from './entityUtils';
import type { IClient, ServerEntity, ServerMap } from './serverInterfaces';
import type { World } from './world';

/**
 * Server SDK v1. A mode exposes these operations to authors with Bind on the current map.
 * The server supplies the connected actor and the actual placed target. Check game-specific
 * eligibility and commit synchronously. Return a private reply on success, undefined to decline.
 * A one-use copy stays claimed for this map load, including across publication and rollback.
 * @example
 * ```ts
 * const greet: RegisteredOperation = {
 *     id: 'camp.greet', name: 'Greet', field: 'guests', type: 'integer', min: 1, max: 8,
 *     run: (_actor, _target, guests) => 'Welcome, party of ' + guests + '!',
 * };
 * ```
 */
export type RegisteredOperation = MapOperation & (
	{ type: 'integer'; run(actor: IClient, target: ServerEntity, value: number): string | undefined } |
	{ type: 'text'; run(actor: IClient, target: ServerEntity, value: string): string | undefined }
);

export const readSign: RegisteredOperation = {
	id: 'core.readSign', name: 'Read sign', field: 'text', type: 'text', maxLength: 96,
	run: (_actor, _target, text) => 'Sign · ' + filterBadWords(filterUrls(text.trim())),
};

export function validBinding(binding: UseBinding) {
	if (!binding || binding.event !== 'entity.interact' || typeof binding.operation !== 'string' ||
		!binding.operation || binding.operation.length > 80 || Object.keys(binding).length !== 3) return false;
	const args = binding.args;
	if (!args || typeof args !== 'object' || Array.isArray(args)) return false;
	const fields = Object.keys(args);
	if (fields.length !== 1 || !/^[a-z][a-zA-Z0-9]{0,31}$/.test(fields[0])) return false;
	const value = args[fields[0]];
	return typeof value === 'string' ? !!value.trim() && value.length <= 96 && !/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(value) :
		Number.isSafeInteger(value);
}

export function resolveBinding(mode: ServerMode, item: MapObject): RegisteredOperation | string | undefined {
	const { binding } = item;
	if (binding === undefined) return;
	const prefix = 'Copy ' + item.id.slice(0, 6) + ' · Use · ';
	const op = mode.operations?.find(o => o.id === binding?.operation);
	if (!validBinding(binding)) return prefix + (op ? 'Check the ' + op.field + ' argument and event.' : 'Choose one operation and enter its argument.');
	if (!op) return prefix + 'Operation unavailable. Choose a registered operation.';
	const value = binding.args[op.field];
	if (op.type === 'integer') {
		if (typeof value !== 'number' || value < op.min || value > op.max) {
			const allowed = op.min === op.max ? String(op.min) : 'an integer from ' + op.min + ' to ' + op.max;
			return prefix + op.field + ' must be ' + allowed + '.';
		}
	} else if (typeof value !== 'string' || value.length > op.maxLength) {
		return prefix + op.field + ' must contain 1–' + op.maxLength + ' characters.';
	}
	return op;
}

export function bindObject(world: World, map: ServerMap, layout: EditorLayout, item: MapObject, entity: ServerEntity) {
	entity.interact = (target, actor) => {
		const live = map.editor;
		if (!live || live.layout !== layout || target !== entity || entity.editorId !== item.id ||
			!canUseObject(world, map, actor, entity) || (actor.nextMapAction || 0) > world.now) return;
		const binding = item.binding;
		const op = resolveBinding(world.mode, item);
		if (!binding || !op || typeof op === 'string') return;
		if (op.once && live.claimed.has(item.id)) return;
		const value = binding.args[op.field];
		const reply = op.type === 'integer' ? op.run(actor, target, value as number) : op.run(actor, target, value as string);
		if (reply === undefined) return;
		if (op.once) live.claimed.add(item.id);
		actor.nextMapAction = world.now + 500;
		sayTo(actor, target, reply, MessageType.System);
	};
}
