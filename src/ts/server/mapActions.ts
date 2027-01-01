import { BuildSound, MessageType, UpdateFlags } from '../common/interfaces';
import { isHiddenBy } from './playerVisibility';
import type { EditorLayout, GraphBinding, MapObject, MapOperation, UseBinding, UseValue } from '../common/mapEditor';
import { Offer, validOffer } from '../common/trader';
import { graphError, useSteps, validArgument, validGraph } from '../common/blueprint';
import { filterBadWords } from '../common/swears';
import type { ServerMode } from '../modes/server';
import { filterUrls, sayTo } from './chat';
import { canUseObject, pushUpdateEntity, setEntityName } from './entityUtils';
import type { IClient, ServerEntity, ServerMap } from './serverInterfaces';
import type { World } from './world';

/**
 * Server SDK v1. A mode exposes these operations to authors with Bind on the current map.
 * The server supplies the connected actor and the actual placed target. Check game-specific
 * eligibility and commit synchronously. Return a private reply on success, undefined to decline.
 * A one-use copy stays claimed for this map load, including across publication and rollback.
 * A trade receives an [Offer](/engine/interfaces/common_trader.Offer.html) with dialogue and stock.
 * For a one-use action, onClaim can mark the copy open and play a [BuildSound](/engine/enums/common_interfaces.BuildSound.html).
 * @see [Bind Use to a copy](/actions.html)
 * @see [Build a locked chest](/blueprint.html)
 * @example
 * ```ts
 * const greet: RegisteredOperation = {
 *     id: 'camp.greet', name: 'Greet', field: 'guests', type: 'integer', min: 1, max: 8,
 *     run: (_actor, _target, guests) => 'Welcome, party of ' + guests + '!',
 * };
 * ```
 */
export type RegisteredOperation = MapOperation & {
	onClaim?: { label: string; suffix: string; notice: string; repeat: string; sound: BuildSound };
} & (
	{ type: 'integer'; run(actor: IClient, target: ServerEntity, value: number): string | undefined } |
	{ type: 'text'; run(actor: IClient, target: ServerEntity, value: string): string | undefined } |
	{ type: 'offer'; run(actor: IClient, target: ServerEntity, value: Offer): string | undefined }
);

/** Only authoring metadata crosses the editor socket, even for operations with extra server fields. */
export function describeOperation(op: RegisteredOperation): MapOperation {
	const { id, name, field, help, version, moduleVersion, once } = op;
	const common = { id, name, field, ...(help && { help }), ...(version && { version }),
		...(moduleVersion && { moduleVersion }), ...(once !== undefined && { once }) };
	switch (op.type) {
		case 'integer': return { ...common, type: op.type, min: op.min, max: op.max };
		case 'text': return { ...common, type: op.type, maxLength: op.maxLength };
		case 'offer': return { ...common, type: op.type };
	}
}

export const readSign: RegisteredOperation = {
	id: 'core.readSign', name: 'Read sign', field: 'text', type: 'text', maxLength: 96,
	run: (_actor, _target, text) => 'Sign · ' + filterBadWords(filterUrls(text.trim())),
};

export function validBinding(binding: UseBinding | GraphBinding) {
	if (!binding || typeof binding !== 'object' || Object.getPrototypeOf(binding) !== Object.prototype ||
		!Object.hasOwn(binding, 'event') || binding.event !== 'entity.interact' || !Object.hasOwn(binding, 'args')) return false;
	const fieldsInBinding = Object.keys(binding).length;
	if (Object.hasOwn(binding, 'graph')) {
		if (fieldsInBinding !== 3 || !binding.graph || !validGraph(binding.graph) || Object.hasOwn(binding, 'operation')) return false;
	} else {
		if (!Object.hasOwn(binding, 'operation') || typeof binding.operation !== 'string' || !binding.operation || binding.operation.length > 80) return false;
		if (fieldsInBinding !== 3 && (fieldsInBinding !== 5 || !Object.hasOwn(binding, 'operationVersion') ||
			!Object.hasOwn(binding, 'moduleVersion') || !Number.isSafeInteger(binding.operationVersion) ||
			!Number.isSafeInteger(binding.moduleVersion))) return false;
	}
	const args = binding.args;
	if (!args || typeof args !== 'object' || Object.getPrototypeOf(args) !== Object.prototype) return false;
	const fields = Object.keys(args);
	if (fields.length !== 1 || !/^[a-z][a-zA-Z0-9]{0,31}$/.test(fields[0])) return false;
	const value = args[fields[0]];
	return typeof value === 'string' ? !!value.trim() && value.length <= 96 && !/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(value) :
		Number.isSafeInteger(value) || validOffer(value);
}

export function resolveBinding(mode: ServerMode, item: MapObject): RegisteredOperation | string | undefined {
	const { binding } = item;
	if (binding === undefined) return;
	const prefix = 'Copy ' + item.id.slice(0, 6) + ' · Use · ';
	const id = binding?.graph && validGraph(binding.graph) ? binding.graph.nodes.find(n => n.id === 'action')?.op : binding?.operation;
	const op = mode.operations?.find(o => o.id === id);
	if (!validBinding(binding)) return prefix + (op ? 'Check the ' + op.field + ' argument and event.' : 'Choose one operation and enter its argument.');
	if (!op) return prefix + 'Operation unavailable. Choose a registered operation.';
	if (binding.graph) {
		const error = graphError(binding, op);
		if (error) return prefix + error;
	} else if ((binding.operationVersion ?? 1) !== (op.version ?? 1) || (binding.moduleVersion ?? 1) !== (op.moduleVersion ?? 1)) {
		return prefix + 'Incompatible operation or module version.';
	}
	if (!validArgument(op, binding.args)) {
		if (op.type === 'integer') {
			const allowed = op.min === op.max ? String(op.min) : 'an integer from ' + op.min + ' to ' + op.max;
			return prefix + op.field + ' must be ' + allowed + '.';
		}
		if (op.type === 'offer') return prefix + 'Check stock (1–99) and dialogue (1–64 characters).';
		return prefix + op.field + ' must contain 1–' + op.maxLength + ' characters.';
	}
	return op;
}

type UseLedger = Pick<NonNullable<ServerMap['editor']>, 'claimed' | 'exchanges'>;

export function markClaimed(entity: ServerEntity, label: string | undefined, effect: NonNullable<RegisteredOperation['onClaim']>) {
	setEntityName(entity, label ? label + ' · ' + effect.suffix : effect.label);
}

/** The caller pins the original session and placement before entering this synchronous commit. */
export function executeUse(world: World, map: ServerMap, live: UseLedger, item: { id: string; label?: string },
	target: ServerEntity, actor: IClient, op: RegisteredOperation, value: UseValue) {
	if (!canUseObject(world, map, actor, target) || map.editorIssue || actor.pendingMapAction ||
		!world.mode.operations?.includes(op) || !validArgument(op, { [op.field]: value })) return null;
	if (op.once && live.claimed.has(item.id)) {
		if (op.onClaim) sayTo(actor, target, op.onClaim.repeat, MessageType.System);
		return null;
	}
	let reply: string | undefined;
	try {
		if (op.type === 'offer') {
			const sold = live.exchanges.get(item.id) || 0;
			const offer = value as Offer;
			if (sold >= offer.stock) {
				sayTo(actor, target, 'Sold out.', MessageType.System);
				return null;
			}
			reply = op.run(actor, target, offer);
			if (reply !== undefined) live.exchanges.set(item.id, sold + 1);
		} else {
			reply = op.type === 'integer' ? op.run(actor, target, value as number) : op.run(actor, target, value as string);
		}
	} catch (error) {
		console.error('Use · action · ' + op.id, error);
		return null;
	}
	if (reply === undefined) return null;
	if (op.once) live.claimed.set(item.id, op.id);
	actor.nextMapAction = world.now + 500;
	// A delivery error cannot change a committed result into a refusal.
	try {
		if (op.onClaim) {
			markClaimed(target, item.label, op.onClaim);
			pushUpdateEntity({ entity: target, flags: UpdateFlags.Name });
		}
		sayTo(actor, target, reply, MessageType.System);
		if (op.onClaim) {
			for (const viewer of target.region!.clients) {
				if (viewer.map !== map || viewer.offline || viewer.loading || viewer.isSwitchingMap || !viewer.isConnected ||
					world.clientsByAccount.get(viewer.accountId) !== viewer || isHiddenBy(viewer, actor)) continue;
				try {
					viewer.buildSound(op.onClaim.sound);
					if (viewer !== actor) sayTo(viewer, target, op.onClaim.notice, MessageType.System);
				} catch (error) {
					console.error('Use · observer · ' + op.id, error);
				}
			}
		}
	} catch (error) {
		console.error('Use · delivery · ' + op.id, error);
	}
	return reply;
}

export function bindObject(world: World, map: ServerMap, layout: EditorLayout, item: MapObject, entity: ServerEntity) {
	if (map.editor?.claimed.has(item.id)) {
		const op = resolveBinding(world.mode, item);
		if (op && typeof op !== 'string' && map.editor.claimed.get(item.id) === op.id && op.onClaim) markClaimed(entity, item.label, op.onClaim);
	}
	entity.interact = (target, actor) => {
		const live = map.editor;
		const { pony, characterId, accountId, interactionRevision } = actor;
		const current = () => !map.editorIssue && map.editor === live && live?.layout === layout && target === entity && entity.editorId === item.id &&
			actor.interactionRevision === interactionRevision && actor.pony === pony && actor.characterId === characterId && actor.accountId === accountId &&
			canUseObject(world, map, actor, entity) && (actor.nextMapAction || 0) <= world.now;
		if (!live || actor.pendingMapAction || !current()) return;
		const binding = item.binding;
		const op = resolveBinding(world.mode, item);
		if (!binding || !op || typeof op === 'string') return;
		const execute = (value: UseValue) => executeUse(world, map, live, item, target, actor, op, value);
		const graph = binding.graph;
		if (!graph) return void execute(binding.args[op.field]);

		const steps = useSteps(graph);
		// Use is the current server event. Each later step can run at most once.
		let index = 1;
		const resume = () => {
			let input: UseValue | undefined;
			while (index < steps.length) {
				switch (steps[index++]) {
					case 'wait':
						actor.pendingMapAction = {
							due: world.now + graph.delay * 1000,
							run() {
								if (current() && item.binding === binding && resolveBinding(world.mode, item) === op) resume();
							},
						};
						return;
					case 'input':
						input = binding.args[op.field];
						break;
					case 'action':
						if (input !== undefined) execute(input);
						return;
				}
			}
		};
		resume();
	};
}
