import { initialValue, operationHelp } from './blueprint';
import { DELAY_LIMIT, DELAY_MIN, LIST_LIMIT, LOGIC_ITERATIONS, SIGN_LABEL_LIMIT, SPAWN_LIMIT, TEXT_LIMIT } from './logic';
import { availablePort, emptyGraph, getSpec, LogicNode, NodeSpec, nodeSpecs, nodeVersion, operationSpec, panelNameHint } from './logicGraph';
import { panelLimits } from './logicUi';
import type { MapOperation } from './mapEditor';

/** Construct a draft from a registered ID. Supply missing arguments and names before compiling. */
export function createLogicNode(id: string, op: string, operations?: readonly MapOperation[]): LogicNode {
	const spec = getSpec(op, operations);
	if (!spec) throw new Error('Unavailable node ' + op);
	const node: LogicNode = { id, op, version: nodeVersion(spec) };
	if (spec.name === 'element') node.name = 'button';
	if (spec.name === 'name' || spec.name === 'panel') node.name = 'main';
	if (spec.operation) {
		const value = initialValue(spec.operation);
		node.moduleVersion = spec.operation.moduleVersion ?? 1;
		node.values = typeof value === 'object' ? { ...value } : { value };
	} else if (op.startsWith('const.list:')) node.values = { value: [] };
	else if (op === 'const.vector') node.values = { value: [0, 0] };
	else if (op === 'flow.for') node.values = { count: 4 };
	else if (op === 'flow.delay' || op === 'timer.start') node.values = { seconds: 1 };
	else if (op === 'var.take') node.values = { amount: 1 };
	else if (op === 'object.finishUse') node.values = { seconds: 5 };
	else if (op === 'object.spawnSign') node.values = { label: 'Sign' };
	else if (op === 'object.find') node.values = { key: '' };
	else if (op === 'ui.show') node.values = { title: 'Panel' };
	return node;
}

const method: Record<string, string> = {
	'flow.delay': 'after', 'timer.start': 'startTimer', 'timer.cancel': 'cancelTimer',
	'ui.show': 'showUi', 'ui.hide': 'hideUi',
};

function counterpart({ op, category, operation }: NodeSpec) {
	const [group, name] = op.split('.');
	if (operation) return 'LogicContext.run';
	if (category === 'Event') return 'Behavior.' + name;
	if (group === 'var' || group === 'object' || group === 'player') return 'LogicContext.' + name;
	return method[op] ? 'LogicContext.' + method[op] : 'compileGraph';
}

const delays = DELAY_MIN + ' to ' + DELAY_LIMIT + ' seconds.';
const hints: Record<string, string> = {
	'event.use': 'A connected player uses this copy in range. Only this event can call a registered Use action.',
	'event.init': 'Runs after all placements in this load can be found.',
	'event.destroy': 'Runs before explicit removal. Replacing a layout skips this event.',
	'event.enter': 'Runs once on entry into the configured rectangle.',
	'event.exit': 'Runs on departure. A disconnected player can no longer be addressed.',
	'event.death': 'Once at zero health. Actor is the participant. Source is the defeated NPC or null for a player death.',
	'event.message': 'Receives a named message with an optional value and a sender.',
	'event.changed': 'Runs after this variable changes. Map listeners match name, type and persistence. Player variables supply their owner.',
	'event.ui': 'Only a live button or input on this viewer’s current panel may submit.',
	'flow.branch': 'Run only the selected execution path.',
	'flow.sequence': 'Run first, second and third in order.',
	'flow.for': 'Start at zero. At most ' + LOGIC_ITERATIONS + ' iterations.',
	'flow.forEach': 'Visit each item and index from a snapshot. Delay cannot resume a loop.',
	'flow.break': 'Finish the closest loop and follow done.',
	'flow.return': 'End the whole handler including enclosing loops.',
	'flow.delay': 'Continue once after ' + delays + ' Requires the same live owner, sender and actor.',
	'timer.start': 'Replace this owner’s named one-shot timer. ' + delays,
	'timer.cancel': 'Cancel this owner’s named timer.',
	'var.take': 'Subtract a positive amount in one step. Integers need whole amounts. Refused if insufficient or unchanged by rounding.',
	'var.compareAndSet': 'Replace only when the old value matches. One atomic update.',
	'var.reset': 'Restore the initial value for this scope.',
	'object.find': 'Find a live Logic object by key on this map. Use Exists to test for a missing target.',
	'object.read': 'Read a public object variable by name. A missing or private value returns null.',
	'object.spawn': 'Create an unsaved decoration with no behavior. Up to ' + SPAWN_LIMIT + ' at a time per owner. It leaves with the owner.',
	'object.finishUse': 'On Use only. Reply privately and hide this copy until the spot is clear. Use zero to keep it or ' + delays + ' Shares the attempt with registered actions.',
	'object.spawnSign': 'Create a walk-through sign. Public label up to ' + SIGN_LABEL_LIMIT + ' characters, message up to ' + TEXT_LIMIT + '. Click from less than five tiles away. Shares the Spawn limit and lifetime.',
	'object.send': 'Queue a named message for a live target. The message carries no Use authority.',
	'object.remove': 'Retire a live Logic object and its owned copies, timers and delays.',
	'object.setCollision': 'Keep solid shapes clear of players, spawns and triggers.',
	'object.setPosition': 'Move to the map pixel at these coordinates. Keep solid shapes clear of players, spawns and triggers.',
	'player.position': 'Current tile coordinates or null after travel or disconnect.',
	'player.say': 'Send filtered text privately to a live player.',
	'player.enterCombat': 'Start this player’s session on a combat map. Shares the single Use attempt with Finish Use and registered actions.',
	'player.leaveCombat': 'End the actor’s session with this object. Remove its NPCs and equipment.',
	'player.health': 'Current hit points of this participant. Zero means dead. A missing participant returns null.',
	'object.health': 'Hit points of a live NPC owned by this player and object, or null.',
	'player.damage': 'Apply 1 to 10000 damage to the participating actor. A dead player refuses further damage.',
	'object.damage': 'Apply 1 to 10000 damage to an owned NPC. Death removes it immediately.',
	'player.respawn': 'Restore a dead participant at a free point in the registered spawn group. Refused if all are blocked.',
	'object.spawnNpc': 'Create a registered NPC on vacant ground. Up to ' + SPAWN_LIMIT + ' per object for up to 120 seconds.',
	'object.moveNpc': 'Start a clear straight leg of up to 8 tiles. The NPC stops if blocked.',
	'player.equip': 'Equip a different registered weapon with its starting ammunition. Keeps the firing cooldown.',
	'player.ammo': 'Current rounds for this participant, or null.',
	'player.refill': 'Add whole rounds to the equipped weapon, up to 10000 total.',
	'player.shoot': 'Aim in tile coordinates at an owned NPC. Spend one round only on a clear, in-range hit.',
	'ui.show': 'One panel per viewer. Title and placeholder up to ' + panelLimits.title + ', button up to ' + panelLimits.button + '. Enabled by default.',
	'ui.hide': 'Close this owner’s named panel for the chosen player.',
	'text.format': 'Format a value or list. A live reference shows only its kind, player or object.',
	'list.get': 'Zero-based. A missing item returns null.',
	'list.replace': 'Return a new list. An invalid index stops this handler.',
	'list.remove': 'Return a new list without this index. A missing index leaves the items unchanged.',
};

function help(spec: NodeSpec) {
	if (spec.operation) return operationHelp(spec.operation);
	if (spec.name === 'panel') return hints[spec.op] + ' ' + panelNameHint;
	if (hints[spec.op]) return hints[spec.op];
	switch (spec.category) {
		case 'List': return 'Lists contain up to ' + LIST_LIMIT + ' items. Updates return a copy.';
		case 'Text': return 'Text is limited to ' + TEXT_LIMIT + ' characters.';
		case 'Variable': return 'Use the declared type and scope. Player state needs a live player.';
		case 'Object': return 'A live object on this map is required. Missing targets return null or false.';
		default: return spec.inputs.map(p => p.name + ' (' + p.type + ')').join(', ') || spec.title;
	}
}

/** Copy only public metadata. Server handlers and private claim details stay out of the result. */
export function describeNode(spec: NodeSpec) {
	const ports = (items: NodeSpec['inputs']) => items.map(({ name, type }) => ({ name, type }));
	const kind = spec.category === 'Event' ? 'Event' : spec.execIn ? 'Action' : 'Pure value';
	return {
		id: spec.op, version: nodeVersion(spec), moduleVersion: spec.operation ? spec.operation.moduleVersion ?? 1 : undefined,
		title: spec.title, category: spec.category, kind, member: counterpart(spec), name: spec.name,
		inputs: ports(spec.inputs), outputs: ports(spec.outputs), execution: spec.exec.slice(), help: help(spec),
	};
}

/** Server-side schema 2 catalog for this mode, including behavior callbacks and typed value ports. */
export function logicCatalog(operations: readonly MapOperation[] = []) {
	const graph = emptyGraph();
	return [...nodeSpecs, ...operations.map(operationSpec)].map(spec => {
		const draft = createLogicNode('draft', spec.op, operations);
		const entry = describeNode(spec);
		if (entry.kind === 'Event') {
			// Include the input event's value, even though a new UI handler starts on the button.
			if (draft.op === 'event.ui') draft.name = 'input';
			entry.outputs = entry.outputs.filter(port => availablePort(graph, draft, port.name));
		}
		return { ...entry, defaults: draft.values };
	});
}
