import type { LogicGraph } from '../../../server/sdk';

/** The west stand uses this graph unchanged. The guide exports the same graph as a Blueprint binding. */
export const practiceBlueprint: LogicGraph = {
	schema: 2, types: 1, variables: [],
	nodes: [
		{ id: 'use', op: 'event.use', version: 1 },
		{ id: 'enter', op: 'player.enterCombat', version: 1 },
		{ id: 'arm', op: 'player.equip', version: 1, values: { weapon: 'pistol' } },
		{ id: 'busy', op: 'player.say', version: 1, values: { text: 'Finish your current practice first.' } },
		{ id: 'spawn', op: 'object.spawnNpc', version: 1, values: { kind: 'target', position: [11, 15] } },
		{ id: 'walk', op: 'object.moveNpc', version: 1, values: { position: [11, 16] } },
		{ id: 'show', op: 'ui.show', version: 3, name: 'practice', values: {
			title: 'Blueprint practice', text: 'Stay near the stand. Firing in 3 seconds.', button: 'Cancel',
		} },
		{ id: 'wait', op: 'flow.delay', version: 1, values: { seconds: 3 } },
		{ id: 'live', op: 'object.exists', version: 1 },
		{ id: 'check', op: 'flow.branch', version: 1 },
		{ id: 'aim', op: 'object.position', version: 1 },
		{ id: 'fire', op: 'player.shoot', version: 1, values: { weapon: 'pistol' } },
		{ id: 'blocked', op: 'player.say', version: 1, values: { text: 'No clear shot. Try again near the stand.' } },
		{ id: 'abort', op: 'ui.hide', version: 2, name: 'practice' },
		{ id: 'leave', op: 'player.leaveCombat', version: 1 },
		{ id: 'cancel', op: 'event.ui', version: 1, name: 'button' },
		{ id: 'hide', op: 'ui.hide', version: 2, name: 'practice' },
		{ id: 'stop', op: 'player.leaveCombat', version: 1 },
		{ id: 'death', op: 'event.death', version: 1 },
		{ id: 'hit', op: 'player.say', version: 1, values: { text: 'Target down!' } },
		{ id: 'close', op: 'ui.hide', version: 2, name: 'practice' },
		{ id: 'end', op: 'player.leaveCombat', version: 1 },
	],
	execution: [
		['use.next', 'enter.in'], ['enter.done', 'arm.in'], ['enter.refused', 'busy.in'], ['arm.refused', 'busy.in'],
		['arm.done', 'spawn.in'], ['spawn.done', 'walk.in'], ['walk.done', 'show.in'], ['show.done', 'wait.in'],
		['wait.next', 'check.in'], ['check.true', 'fire.in'],
		['spawn.refused', 'blocked.in'], ['walk.refused', 'blocked.in'], ['show.refused', 'blocked.in'], ['fire.refused', 'blocked.in'],
		['blocked.done', 'abort.in'], ['abort.done', 'leave.in'], ['abort.refused', 'leave.in'],
		['cancel.next', 'hide.in'], ['hide.done', 'stop.in'],
		['death.next', 'hit.in'], ['hit.done', 'close.in'], ['close.done', 'end.in'], ['close.refused', 'end.in'],
	],
	values: [
		['use.actor', 'enter.player'], ['use.actor', 'arm.player'], ['use.actor', 'busy.player'], ['use.actor', 'show.player'],
		['spawn.created', 'walk.target'], ['spawn.created', 'live.target'], ['live.result', 'check.condition'],
		['spawn.created', 'aim.target'], ['aim.result', 'fire.aim'], ['spawn.created', 'fire.target'], ['use.actor', 'fire.player'],
		['use.actor', 'blocked.player'], ['use.actor', 'abort.player'], ['use.actor', 'leave.player'],
		['cancel.actor', 'hide.player'], ['cancel.actor', 'stop.player'],
		['death.actor', 'hit.player'], ['death.actor', 'close.player'], ['death.actor', 'end.player'],
	],
};
