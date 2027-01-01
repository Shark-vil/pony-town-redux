import '../lib';
import { expect } from 'chai';
import { LogicPreview } from '../../client/logicPreview';
import { createLogicNode } from '../../common/logicCatalog';
import { emptyGraph, LogicGraph, LogicNode } from '../../common/logicGraph';
import type { MapObject } from '../../common/mapEditor';
import { lockedChest } from '../../modes/expedition/shared/reward';

describe('Local Logic preview', () => {
	const copy: MapObject = { id: 'test', label: '', sprite: 'barrel', x: 4, y: 6, range: 3, collision: 'pass' };
	const node = (id: string, op: string, extra?: Partial<LogicNode>) => ({ ...createLogicNode(id, op, [lockedChest]), ...extra });
	const click = node('click', 'event.use');
	const watch = (graph: LogicGraph) => new LogicPreview({ graph }, copy, [], [lockedChest]);

	it('steps a real compiled delay, breaks before an atomic change and replays success and refusal without writing the draft', () => {
		const graph: LogicGraph = {
			...emptyGraph(), variables: [{ scope: 'object', name: 'coins', type: 'int', initial: 2 }],
			nodes: [click, node('wait', 'flow.delay', { values: { seconds: 2 } }), node('pay', 'var.take', { name: 'coins' }),
				node('reward', 'use:' + lockedChest.id, { values: { value: 3 } })],
			execution: [['click.next', 'wait.in'], ['wait.next', 'pay.in'], ['pay.taken', 'reward.in']],
		};
		const before = JSON.stringify(graph);
		const test = watch(graph);
		test.breakpoint = 'pay';
		for (const [index, outcome] of ['4 wood', 'need a key', 'Make room', 'already open'].entries()) {
			test.reset();
			test.example = index;
			expect(test.current).undefined;
			test.advance(true);
			expect(test.current).include({ node: 'pay', time: 2 });
			expect(test.current.variables).eql({ coins: 2 });
			test.advance(false);
			expect(test.current.node).equal('reward');
			expect(test.current.variables).eql({ coins: 1 });
			test.advance(true);
			expect(test.finished).true;
			expect(test.current.result).contain(outcome);
		}
		expect(JSON.stringify(graph)).equal(before);
		expect(copy.logic).undefined;
	});

	it('refuses consecutive Takes without a representable debit and keeps valid fractions for numbers', () => {
		for (const [type, initial, amount, outcome, balance] of [
			['number', 1e16, 1, 'refused', 1e16], ['int', 1, 1e-20, 'refused', 1],
			['int', 1, .5, 'refused', 1], ['number', 1, .5, 'taken', 0],
		] as const) {
			const pay = { name: 'coins', values: { amount } };
			const test = watch({
				...emptyGraph(), variables: [{ name: 'coins', scope: 'map', type, initial }],
				nodes: [click, node('first', 'var.take', pay), node('again', 'var.take', pay), node('report', 'player.say', { values: { text: outcome } })],
				execution: [['click.next', 'first.in'], ['first.' + outcome, 'again.in'], ['again.' + outcome, 'report.in']],
				values: [['click.actor', 'report.player']],
			});
			test.advance(true);
			expect(test.current.error).undefined;
			expect(test.current.result).equal('Private message · ' + outcome);
			expect(test.current.variables.coins).equal(balance);
		}
	});

	it('prints reference kinds in a preview and accepts ordinary text without interpreting it as a player', () => {
		const test = watch({
			...emptyGraph(), nodes: [click, node('format', 'text.format'), node('reply', 'player.say')],
			execution: [['click.next', 'reply.in']],
			values: [['click.actor', 'format.value'], ['click.actor', 'reply.player'], ['format.result', 'reply.text']],
		});
		test.advance(true);
		expect(test.current.result).equal('Private message · player');
		const note = watch({
			...emptyGraph(), nodes: [node('message', 'event.message', { name: 'note' }), node('say', 'player.say', { values: { text: 'Private' } })],
			execution: [['message.next', 'say.in']], values: [['message.value', 'say.player']],
		});
		note.input = 'p@test';
		note.advance(true);
		expect(note.current.result).empty;
	});

	it('models changed and self messages with the real actor and typed values', () => {
		const test = watch({
			...emptyGraph(), variables: [{ name: 'label', scope: 'player', type: 'string', initial: '' }],
			nodes: [click, node('set', 'var.set', { name: 'label', values: { value: 'ready' } }),
				node('changed', 'event.changed', { name: 'label' }), node('self', 'object.self'),
				node('send', 'object.send'), node('receive', 'event.message'), node('say', 'player.say')],
			execution: [['click.next', 'set.in'], ['changed.next', 'send.in'], ['receive.next', 'say.in']],
			values: [['click.actor', 'set.player'], ['changed.value', 'send.value'], ['self.result', 'send.target'],
				['receive.actor', 'say.player'], ['receive.value', 'say.text']],
		});
		test.advance(true);
		expect(test.current.error).undefined;
		expect(test.current.result).contain('ready');
		test.reset();
		test.event = 'receive';
		expect(test.acceptsText).true;
		test.input = 'new';
		test.advance(true);
		expect(test.current.result).contain('new');
	});

	it('bounds timer cascades, cancels named timers and points at failing nodes', () => {
		const graph: LogicGraph = {
			...emptyGraph(), nodes: [node('clock', 'event.timer'), node('again', 'timer.start')],
			execution: [['clock.next', 'again.in']],
		};
		const repeat = watch(graph);
		repeat.advance(true);
		expect(repeat.current.error).contain('limit');
		expect(repeat.step + 1).at.most(512);
		graph.nodes.push(node('cancel', 'timer.cancel'));
		graph.execution.push(['again.next', 'cancel.in']);
		const cancelled = watch(graph);
		cancelled.advance(true);
		expect(cancelled.current.time).equal(0);
		expect(cancelled.current.error).undefined;
		const broken = watch({
			...emptyGraph(), nodes: [click, node('wait', 'flow.delay', { values: { seconds: 3601 } })],
			execution: [['click.next', 'wait.in']],
		});
		broken.advance(true);
		expect(broken.current.node).equal('wait');
		expect(broken.current.error).contain('Delay');
	});

	it('cancels work on a standalone removal and does not invoke that handler twice', () => {
		const removed = node('removed', 'event.destroy');
		const pending = watch({
			...emptyGraph(), variables: [{ name: 'flag', type: 'boolean', scope: 'map', initial: false }],
			nodes: [removed, node('wait', 'flow.delay'), node('set', 'var.set', { name: 'flag', values: { value: true } })],
			execution: [['removed.next', 'wait.in'], ['wait.next', 'set.in']],
		});
		pending.advance(true);
		expect(pending.current.variables.flag).false;
		expect(pending.current.time).equal(0);
		const repeat = watch({
			...emptyGraph(), variables: [{ name: 'coins', type: 'int', scope: 'map', initial: 4 },
				{ name: 'flag', type: 'boolean', scope: 'map', initial: false }],
			nodes: [removed, node('take', 'var.take', { name: 'coins' }), node('self', 'object.self'), node('remove', 'object.remove'),
				node('set', 'var.set', { name: 'flag', values: { value: true } })],
			execution: [['removed.next', 'take.in'], ['take.taken', 'remove.in'], ['remove.done', 'set.in']],
			values: [['self.result', 'remove.target']],
		});
		repeat.advance(true);
		expect(repeat.current.variables.coins).equal(3);
		expect(repeat.current.variables.flag).true;
	});

	it('reports the same pixel position as a live object after a fractional move', () => {
		const test = watch({
			...emptyGraph(), variables: [{ name: 'where', scope: 'object', type: 'vector', initial: null }],
			nodes: [click, node('self', 'object.self'), node('move', 'object.setPosition', { values: { position: [5.9, 5.69] } }),
				node('position', 'object.position'), node('set', 'var.set', { name: 'where' })],
			execution: [['click.next', 'move.in'], ['move.done', 'set.in']],
			values: [['self.result', 'move.target'], ['self.result', 'position.target'], ['position.result', 'set.value']],
		});
		test.advance(true);
		expect(test.current.error).undefined;
		expect(test.current.variables.where).eql([188 / 32, 136 / 24]);
	});

	it('simulates a clear return and refuses a second action during one Use', () => {
		for (const seconds of [1, 2]) {
			const test = watch({
				...emptyGraph(), variables: [{ name: 'where', scope: 'object', type: 'vector', initial: [0, 0] }],
				nodes: [click, node('hide', 'object.finishUse', { values: { message: 'Wait', seconds: 2 } }),
					node('delay', 'flow.delay', { values: { seconds } }), node('self', 'object.self'),
					node('position', 'object.position'), node('set', 'var.set', { name: 'where' }),
					node('second', 'use:' + lockedChest.id, { values: { value: 3 } })],
				execution: [['click.next', 'hide.in'], ['hide.done', 'delay.in'], ['delay.next', 'set.in'], ['set.next', 'second.in']],
				values: [['self.result', 'position.target'], ['position.result', 'set.value']],
			});
			test.breakpoint = 'set';
			test.advance(true);
			expect(test.current.result).contain('Return at 2 s if clear');
			test.advance(true);
			expect(test.current.variables.where).eql(seconds === 1 ? null : [4, 6]);
			expect(test.current.result).contain('Use refused');
		}
	});

	it('uses the created sign reference and declines an oversized wired label', () => {
		for (const length of [48, 49]) {
			const test = watch({
				...emptyGraph(), variables: [{ scope: 'object', name: 'free', type: 'int', initial: 1 }],
				nodes: [click, node('label', 'const.string', { values: { value: 'A'.repeat(length) } }),
					node('sign', 'object.spawnSign', { values: { position: [4, 6], text: 'Next stop' } }),
					node('remove', 'object.remove'), node('take', 'var.take', { name: 'free' })],
				execution: [['click.next', 'sign.in'], ['sign.done', 'remove.in'], ['remove.done', 'take.in']],
				values: [['label.value', 'sign.label'], ['sign.created', 'remove.target']],
			});
			test.advance(true);
			expect(test.current.error).undefined;
			expect(test.current.variables.free).equal(length === 48 ? 0 : 1);
		}
	});

	it('limits simultaneous spawns, distinct panels and active timers per owner', () => {
		const test = watch({
			...emptyGraph(), variables: [{ scope: 'object', name: 'free', type: 'int', initial: 17 }],
			nodes: [click, node('loop', 'flow.for', { values: { count: 17 } }),
				node('spawn', 'object.spawn', { values: { sprite: 'barrel', position: [4, 6] } }),
				node('remove', 'object.remove'), node('take', 'var.take', { name: 'free' })],
			execution: [['click.next', 'loop.in'], ['loop.body', 'spawn.in'], ['spawn.done', 'remove.in'], ['remove.done', 'take.in']],
			values: [['spawn.created', 'remove.target']],
		});
		test.advance(true);
		expect(test.current.error).undefined;
		expect(test.current.variables.free).equal(0);
		const full = watch({
			...emptyGraph(), variables: [{ scope: 'object', name: 'free', type: 'int', initial: 17 }],
			nodes: [click, node('loop', 'flow.for', { values: { count: 17 } }),
				node('spawn', 'object.spawn', { values: { sprite: 'barrel', position: [4, 6] } }),
				node('take', 'var.take', { name: 'free' })],
			execution: [['click.next', 'loop.in'], ['loop.body', 'spawn.in'], ['spawn.done', 'take.in']],
		});
		full.advance(true);
		expect(full.current.error).undefined;
		expect(full.current.variables.free).equal(1);
		const delays = watch({
			...emptyGraph(), nodes: [click, node('loop', 'flow.for', { values: { count: 17 } }),
				node('self', 'object.self'), node('send', 'object.send'), node('receive', 'event.message'), node('wait', 'flow.delay')],
			execution: [['click.next', 'loop.in'], ['loop.body', 'send.in'], ['receive.next', 'wait.in']],
			values: [['self.result', 'send.target']],
		});
		delays.advance(true);
		expect(delays.current.error).contain('Too many pending delays');
		const chain = (panels: boolean) => {
			const graph = emptyGraph();
			graph.nodes.push(click);
			for (let i = 0; i < (panels ? 5 : 17); i++) {
				const id = 'part' + i;
				graph.nodes.push(node(id, panels ? 'ui.show' : 'timer.start', { name: id, values: panels ? { title: id } : { seconds: 1 } }));
				graph.execution.push([i ? 'part' + (i - 1) + (panels ? '.done' : '.next') : 'click.next', id + '.in']);
				if (panels) graph.values.push(['click.actor', id + '.player']);
			}
			const run = watch(graph);
			run.advance(true);
			return run.current;
		};
		expect(chain(true).result).contain('part3');
		expect(chain(false).error).contain('Too many timers');
	});

	it('reports failure at a pure input instead of the consuming action', () => {
		const test = watch({
			...emptyGraph(), nodes: [click, node('divide', 'math.divide', { values: { a: 1, b: 0 } }), node('wait', 'flow.delay')],
			execution: [['click.next', 'wait.in']], values: [['divide.result', 'wait.seconds']],
		});
		test.advance(true);
		expect(test.current.node).equal('divide');
		expect(test.current.error).contain('not finite');
	});

	it('executes a due delay before pumping a simultaneously due named timer', () => {
		const test = watch({
			...emptyGraph(), variables: [{ scope: 'object', name: 'n', type: 'int', initial: 0 }],
			nodes: [click, node('start', 'timer.start'), node('wait', 'flow.delay'), node('timer', 'event.timer'),
				node('one', 'var.set', { name: 'n', values: { value: 1 } }), node('two', 'var.set', { name: 'n', values: { value: 2 } })],
			execution: [['click.next', 'start.in'], ['start.next', 'wait.in'], ['wait.next', 'one.in'], ['timer.next', 'two.in']],
		});
		test.advance(true);
		expect(test.current.time).equal(1);
		expect(test.current.variables.n).equal(2);
	});

	for (const op of ['object.setPosition', 'object.setCollision']) {
		it('refuses a stale Use after ' + op + ' recreates the copy', () => {
			const test = watch({
				...emptyGraph(), nodes: [click, node('self', 'object.self'),
					node('move', op, { values: op === 'object.setPosition' ? { position: [4, 6] } : { solid: true } }),
					node('reward', 'use:' + lockedChest.id, { values: { value: 3 } })],
				execution: [['click.next', 'move.in'], ['move.done', 'reward.in']], values: [['self.result', 'move.target']],
			});
			test.advance(true);
			expect(test.current.error).undefined;
			expect(test.current.result).contain('Use refused');
		});
	}

	it('resolves a local copy by key and leaves the other draft untouched', () => {
		const target = { ...copy, id: 'door', logic: { key: 'door', graph: emptyGraph() } };
		const draft: LogicGraph = {
			...emptyGraph(), nodes: [click, node('find', 'object.find', { values: { key: 'door' } }),
				node('move', 'object.setPosition', { values: { position: [1, 2] } }), node('pos', 'object.position'),
				node('format', 'text.format'), node('say', 'player.say')],
			execution: [['click.next', 'move.in'], ['move.done', 'say.in']],
			values: [['find.result', 'move.target'], ['find.result', 'pos.target'], ['pos.result', 'format.value'],
				['format.result', 'say.text'], ['click.actor', 'say.player']],
		};
		const test = new LogicPreview({ graph: draft }, copy, [target], []);
		test.advance(true);
		expect(test.current.result).contain('[1, 2]');
		expect(target).include({ x: 4, y: 6 });
	});
});
