import '../lib';
import { expect } from 'chai';
import { createSandbox } from 'sinon';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isStaticCollision } from '../../common/collision';
import { generateRegionCollider } from '../../common/region';
import { barrel, getEntityKeys } from '../../common/entities';
import type { Behavior, LogicContext } from '../../common/logic';
import { createLogicNode } from '../../common/logicCatalog';
import { compileGraph, connectLogic, emptyGraph, getSpec, LogicGraph, logicError, LogicNode, nodeSpecs, valueTypes } from '../../common/logicGraph';
import { MapType, MessageType, SayData, TileType } from '../../common/interfaces';
import { openChest, keyTrader, installRewards } from '../../modes/expedition/server/rewards';
import { createInventory } from '../../modes/expedition/server/inventory';
import { createCoinAction } from './fixtures/coin';
import { sayTo } from '../../server/chat';
import { readSign } from '../../server/mapActions';
import { createInteractions, privateNotice } from '../../server/sdk';
import { mapLogic, MapLogic } from '../../server/logic';
import { logger } from '../../server/consoleLogger';
import { createChannel, disposeChannel, receiveMode, syncChannel } from '../../server/modeNetwork';
import { contract, message, text } from '../../common/modeNetwork';
import { logicUiContract, uiPanelMessage, uiEventMessage } from '../../common/logicUi';
import { createServerMap } from '../../server/serverMap';
import { IClient, ServerMap } from '../../server/serverInterfaces';
import { town } from '../../server/maps/town';
import { createSignWithText } from '../../server/controllerUtils';
import { cancelInteractions, interactWith } from '../../server/playerUtils';
import { World } from '../../server/world';
import { mockClient } from '../mocks';

describe('Object logic', () => {
	const sprite = getEntityKeys()[barrel(0, 0).type];
	let world: World;
	let map: ServerMap;
	let logic: MapLogic;
	let first: IClient;
	let second: IClient;
	let directory: string;

	function player(x: number, y: number) {
		const client = mockClient({ map, isConnected: true });
		client.pony.x = x;
		client.pony.y = y;
		client.pony.client = client;
		world.clients.push(client);
		world.clientsByAccount.set(client.accountId, client);
		return client;
	}
	const use = (ref: string, client: IClient) => {
		world.now += 1000;
		const entity = logic.entity(ref)!;
		entity.interact!(entity, client);
	};
	const tick = (seconds = 0) => {
		world.now += seconds * 1000;
		logic.update(0, world.now / 1000);
	};
	const node = (id: string, op: string, extra: Partial<LogicNode> = {}): LogicNode => ({ id, op, version: 1, ...extra });
	const said = (client: IClient) => client.saysQueue.map(s => s[1]);

	const sandbox = createSandbox();
	afterEach(() => sandbox.restore());
	beforeEach(() => {
		directory = mkdtempSync(join(tmpdir(), 'logic-'));
		const unused = {} as any;
		world = new World({ id: 'test', flags: {} } as any, town, { partyChanged: { subscribe() {} } } as any,
			unused, unused, unused, () => ({}), unused, { stats: () => ({}) } as any);
		world.maps.push(map = createServerMap('main', MapType.None, 2, 2, TileType.Grass));
		logic = new MapLogic(world, map, join(directory, 'state.json'));
		first = player(5, 5);
		second = player(5.5, 5);
	});
	afterEach(() => rmSync(directory, { recursive: true, force: true }));

	for (const graph of [false, true]) {
		it('delivers an opted-in text event through ' + (graph ? 'schema 2' : 'the SDK') + ' only to the current user', () => {
			const notice = message('town:notice', 2, 'event', text(32));
			const schema = contract(town.id, notice);
			const op = privateNotice('town.tip', 'Private tip', notice);
			const operations = [op];
			Object.assign(world, { mode: { ...town, operations } });
			const value = 'Visit example.com';
			const action = node('tip', 'use:' + op.id, { version: 2, moduleVersion: 1, values: { value } });
			const source: LogicGraph = {
				...emptyGraph(), nodes: [node('use', 'event.use'), action, node('fail', 'player.say', { values: { text: 'Unavailable' } })],
				execution: [['use.next', 'tip.in'], ['tip.refused', 'fail.in']], values: [['use.actor', 'fail.player']],
			};
			const invalid: Partial<LogicNode>[] = [{ version: 1 }, { values: { value: 'x'.repeat(33) } }, { values: { value, audience: 'world' } }];
			for (const patch of invalid) {
				expect(logicError({ ...source, nodes: [source.nodes[0], { ...action, ...patch }, source.nodes[2]] }, operations)).not.undefined;
			}
			const behavior: Behavior = graph ? compileGraph(source, undefined, operations) : {
				use: (ctx, event) => {
					if (!ctx.run(op.id, 2, 1, { value })) ctx.say(event.actor, 'Unavailable');
				},
			};
			const ref = logic.add({ id: 'tip', sprite, x: 5, y: 5 }, behavior);
			const frames: string[] = [];
			const seen: string[] = [];
			first.modeMessage = (_ticket, _seq, id, data) => {
				if (id === notice.id) frames.push(JSON.parse(data));
			};
			second.modeMessage = (_ticket, _seq, id) => { if (id === notice.id) seen.push(id); };
			const channel = createChannel(world, map, schema);
			use(ref, first);
			expect(said(first)).eql(['Unavailable']);
			syncChannel(world, first);
			syncChannel(world, second);
			use(ref, first);
			expect(frames).eql(['Visit [LINK]']);
			expect(said(first)).eql(['Unavailable']);
			world.now += 1000;
			for (let i = 0; i < 8; i++) channel.send(first, first, notice, 'full');
			const target = logic.entity(ref)!;
			target.interact!(target, first);
			expect(frames).length(9);
			expect(said(first)).length(2);
			channel.dispose();
			use(ref, first);
			expect(said(first)).length(3);
			createChannel(world, map, contract(town.id, { ...notice }));
			syncChannel(world, first);
			use(ref, first);
			expect(frames).length(9);
			expect(said(first)).length(4);
			expect(seen).empty;
			expect(said(second)).empty;
		});

		it('checks one registered call per Use through ' + (graph ? 'schema 2' : 'the SDK'), () => {
			const coin = { ...createCoinAction(), version: 2, moduleVersion: 4 };
			const operations = [coin, readSign];
			Object.assign(world, { mode: { ...town, operations } });
			const action = node('award', 'use:' + coin.id, { version: 2, moduleVersion: 4, values: { value: 1 } });
			const source: LogicGraph = {
				...emptyGraph(), nodes: [node('use', 'event.use'), action, node('sign', 'use:' + readSign.id,
					{ moduleVersion: 1, values: { value: 'extra' } })],
				execution: [['use.next', 'award.in'], ['award.done', 'sign.in']],
			};
			expect(logicError(source, [])).not.undefined;
			const invalid: Partial<LogicNode>[] = [{ values: { value: 2 } }, { version: 3 }, { moduleVersion: 3 }, { values: { actor: 'x', value: 1 } }];
			for (const patch of invalid) {
				expect(logicError({ ...source, nodes: [source.nodes[0], { ...action, ...patch }, source.nodes[2]] }, operations)).not.undefined;
			}
			const replies: (string | null)[] = [];
			const behavior: Behavior = graph ? compileGraph(source, undefined, operations) : {
				use: ctx => {
					replies.push(ctx.run(coin.id, 2, 4, { value: 1 }));
					replies.push(ctx.run(readSign.id, 1, 1, { value: 'extra' }));
				},
			};
			const ref = logic.add({ id: 'reward', sprite, x: 5, y: 5 }, behavior);
			use(ref, first);
			use(ref, second);
			expect(said(first)).eql(['Coin +1 · Your balance is 1.']);
			expect(said(second)).empty;
			if (!graph) expect(replies).eql([said(first)[0], null, null, null]);
		});
	}

	it('does not authorize an operation from an unrelated event or a stale Use continuation', () => {
		const replies: (string | null)[] = [];
		const read = (ctx: LogicContext) => { replies.push(ctx.run(readSign.id, 1, 1, { value: 'Hello' })); };
		let saved!: LogicContext;
		const ref = logic.add({ id: 'sign', sprite, x: 5, y: 5 }, {
			init: read, use: ctx => { saved = ctx; ctx.after(1, () => read(ctx)); },
		});
		logic.start([ref]);
		use(ref, first);
		first.interactionRevision = (first.interactionRevision || 0) + 1;
		tick(1);
		// Travel cancels the callback. Even a retained SDK context must refuse the stale call.
		expect(replies).eql([null]);
		read(saved);
		use(ref, first);
		first.pony.x = 14;
		tick(1);
		expect(said(first)).empty;
		first.pony.x = 5;
		use(ref, first);
		tick(1);
		expect(replies).eql([null, null, null, 'Sign · Hello']);
		expect(said(first)).eql(['Sign · Hello']);
	});

	for (const kind of ['placement', 'handler', 'graph']) {
		it('returns a ' + kind + ' box after the full footprint clears and replies only to the actor', () => {
			const result = { message: 'Taken', respawnSeconds: 5 };
			if (kind === 'placement') {
				createInteractions(world, map)('box', 5, 6, 'Box', () => result);
			} else {
				const behavior: Behavior = kind === 'handler' ? { use: ctx => { ctx.finishUse(result); } } : compileGraph({
					...emptyGraph(), nodes: [node('use', 'event.use'),
						node('answer', 'object.finishUse', { values: { message: result.message, seconds: result.respawnSeconds } })],
					execution: [['use.next', 'answer.in']],
				});
				logic.add({ id: 'box', sprite: 'box', x: 5, y: 6, collision: 'sprite', label: 'Box' }, behavior);
			}
			const visible = () => map.regions.flatMap(r => r.entities).filter(e => e.name === 'Box');
			const update = (seconds: number) => {
				tick(seconds);
				for (const controller of map.controllers) controller.update(1, world.now / 1000);
			};
			const [box] = visible();
			interactWith(first, box);
			box.interact!(box, second);
			expect(said(first)).eql(['Taken']);
			expect(said(second)).empty;
			expect(visible()).empty;
			update(4);
			expect(visible()).empty;
			Object.assign(second.pony, { id: 0, x: 5, y: 5.25 });
			world.addEntity(second.pony, map);
			update(1);
			expect(visible()).empty;
			world.removeEntity(second.pony, map);
			update(1);
			expect(visible()).length(1);
			const [back] = visible();
			expect(back.id).not.equal(box.id);
			expect(back.collidersBounds).eql(box.collidersBounds);
			expect(back.interactRange).equal(box.interactRange);
			box.interact!(box, second);
			expect(said(second)).empty;
			interactWith(second, back);
			expect(said(second)).eql(['Taken']);
			expect(visible()).empty;
		});
	}

	it('rechecks the actor, range and copy on a delayed finish and shares one attempt with registered Use', () => {
		const outcomes: unknown[] = [];
		const result = { message: 'See 127.0.0.1' };
		const read = (ctx: LogicContext) => ctx.run(readSign.id, 1, 1, { value: 'extra' });
		let last!: LogicContext;
		const ref = logic.add({ id: 'pad', sprite, x: 5, y: 6 }, {
			init: ctx => { outcomes.push(ctx.finishUse(result)); },
			use: ctx => {
				last = ctx;
				ctx.after(1, () => outcomes.push(ctx.finishUse(result), read(ctx)));
			},
		});
		logic.start([ref]);
		use(ref, first);
		first.interactionRevision = (first.interactionRevision || 0) + 1;
		tick(1);
		expect(outcomes).eql([false]);
		expect(last.finishUse(result)).false;
		use(ref, first);
		first.pony.x = 14;
		tick(1);
		first.pony.x = 5;
		use(ref, first);
		last.setPosition(ref, [5, 6]);
		tick(1);
		use(ref, first);
		tick(1);
		expect(outcomes).eql([false, false, null, false, null, true, null]);
		expect(said(first)).eql(['See [LINK]']);
		expect(logic.entity(ref)).not.undefined;
		use(ref, first);
		expect(read(last)).equal('Sign · extra');
		tick(1);
		expect(outcomes.slice(-2)).eql([false, null]);
	});

	it('preserves variables and timers during absence, suppresses the area and cancels returns on removal', () => {
		const seen: unknown[] = [];
		let current!: LogicContext;
		const ref = logic.add({ id: 'spot', sprite, x: 5, y: 6, area: { w: 4, h: 4 } }, {
			variables: [{ name: 'left', scope: 'object', type: 'int', initial: 2 }],
			use: ctx => {
				current = ctx;
				if (ctx.finishUse({ message: 'Wait', respawnSeconds: 3 })) ctx.take('left', 1);
				ctx.startTimer('test', 1);
			},
			timer: { test: ctx => { seen.push(ctx.get('left')); } },
			enter: () => { seen.push('enter'); },
		});
		use(ref, first);
		expect(current.exists(ref)).true;
		expect(logic.entity(ref)).undefined;
		expect(current.position(ref)).null;
		expect(current.collision(ref)).null;
		expect(current.setPosition(ref, [7, 7])).false;
		expect(current.setCollision(ref, true)).false;
		tick(1);
		expect(seen).eql([1]);
		map.editorInterrupted = true;
		tick(2);
		expect(logic.entity(ref)).undefined;
		map.editorInterrupted = false;
		tick();
		expect(seen).eql([1, 'enter', 'enter']);
		expect(current.position(ref)).eql([5, 6]);
		use(ref, first);
		expect(current.remove(ref)).true;
		tick(9);
		expect(seen).eql([1, 'enter', 'enter']);
		expect(current.exists(ref)).false;
		expect(map.logicReturns?.size).equal(0);
		expect(map.regions.flatMap(r => r.entities)).empty;
	});

	it('returns before a Delay with the same fractional deadline', () => {
		const seen: unknown[] = [];
		const ref = logic.add({ id: 'supply', sprite, x: 5, y: 6 }, {
			use: ctx => {
				ctx.finishUse({ message: 'Taken', respawnSeconds: 0.2 });
				ctx.after(0.2, () => seen.push(ctx.position(ctx.self)));
			},
		});
		world.now = 1798761600002;
		interactWith(first, logic.entity(ref)!);
		tick(0.2);
		expect(seen).eql([[5, 6]]);
	});

	it('never commits a fallback action after a missing or invalid Finish Use input', () => {
		const log = sandbox.stub(logger, 'warn');
		for (const [field, type, initial] of [['message', 'string', null], ['seconds', 'number', null],
			['message', 'string', ' '], ['seconds', 'number', -1]] as const) {
			const graph: LogicGraph = {
				...emptyGraph(), variables: [{ name: 'input', type, scope: 'object', initial }],
				nodes: [node('use', 'event.use'), node('get', 'var.get', { name: 'input' }),
					node('finish', 'object.finishUse', { values: { message: 'First', seconds: 5 } }),
					node('second', 'object.finishUse', { values: { message: 'Second', seconds: 1 } })],
				execution: [['use.next', 'finish.in'], ['finish.refused', 'second.in']], values: [['get.value', 'finish.' + field]],
			};
			const ref = logic.add({ id: field + initial, sprite, x: 5, y: 6 }, compileGraph(graph));
			use(ref, first);
			expect(said(first)).empty;
			expect(logic.entity(ref)).not.undefined;
		}
		expect(log.calledTwice).true;
	});

	it('confines Finish Use to the real interaction and bounds both arguments', () => {
		const done = node('done', 'object.finishUse', { values: { message: 'Taken', seconds: 1 } });
		const graph: LogicGraph = { ...emptyGraph(), nodes: [node('init', 'event.init'), done] };
		expect(connectLogic(graph, 'init.next', 'done.in')).include({ node: 'done' });
		for (const seconds of [-1, 0.09, 3601, null]) {
			done.values!.seconds = seconds;
			expect(logicError(graph)).include({ node: 'done', port: 'seconds' });
		}
		done.values!.seconds = 0;
		done.values!.message = ' ';
		expect(logicError(graph)).include({ node: 'done', port: 'message' });
		done.values!.message = 'Taken';
		graph.execution = [['init.next', 'done.in']];
		const ref = logic.add({ id: 'pad', sprite, x: 5, y: 6 }, compileGraph(graph));
		logic.start([ref]);
		expect(said(first)).empty;
		expect(logic.entity(ref)).not.undefined;
	});

	it('checks each literal offer field when the other input comes from a wire', () => {
		for (const [field, values] of [['stock', [0, 100, 99]], ['dialogue', ['', 'a'.repeat(65), 'Sale']]] as const) {
			const stock = field === 'stock';
			for (const value of values) {
				const graph: LogicGraph = { ...emptyGraph(), nodes: [
					node('input', stock ? 'const.string' : 'const.int', { values: { value: stock ? 'Sale' : 1 } }),
					node('offer', 'use:' + keyTrader.id, { moduleVersion: 1, values: { [field]: value } }),
				], values: [['input.value', stock ? 'offer.dialogue' : 'offer.stock']] };
				const issue = logicError(graph, [keyTrader]);
				if (value === 99 || value === 'Sale') expect(issue).undefined;
				else expect(issue?.port).equal(field);
			}
		}
	});

	for (const change of ['move', 'collision', 'remove', 'none']) {
		it('delivers private and public claim lines through a live speaker after ' + change, () => {
			Object.assign(world, { mode: { ...town, operations: [openChest] } });
			const inventory = createInventory();
			installRewards(map, inventory);
			inventory.change(first.characterId, 1);
			expect(inventory.cutKey(first.characterId)).true;
			const received = [first, second].map(client => {
				const lines: SayData[] = [];
				client.update = (_removed, _snapshots, _adds, _updates, says) => lines.push(...says);
				world.addEntity(client.pony, map);
				client.regions.push(client.pony.region!);
				client.pony.region!.clients.push(client);
				sayTo(client, first.pony, 'before', MessageType.Chat);
				return lines;
			});
			const ref = logic.add({ id: 'chest', sprite, x: 5, y: 6.5 }, {
				use: ctx => {
					if (!ctx.run(openChest.id, 1, 1, { value: 3 })) return;
					if (change === 'move') ctx.setPosition(ctx.self, [6, 6]);
					if (change === 'collision') ctx.setCollision(ctx.self, true);
					if (change === 'remove') ctx.remove(ctx.self);
				},
			});
			const chest = logic.entity(ref)!;
			use(ref, first);
			expect(!!world.getEntityById(chest.id)).equal(change === 'none');
			world.update(100, world.now + 100);
			for (const [index, client] of [first, second].entries()) {
				const speaker = change === 'none' ? chest : client.pony;
				expect(world.getEntityById(speaker.id)).equal(speaker);
				expect(received[index]).eql([
					[first.pony.id, 'before', MessageType.Chat],
					[speaker.id, index ? 'The chest opened.' : 'Chest opened! +3 wood. Bag: 3.', MessageType.System],
				]);
			}
		});
	}

	it('keeps done and the committed claim label through a viewer failure and entity recreation', () => {
		const other = { ...openChest, id: 'fixture.other', onClaim: { ...openChest.onClaim!, suffix: 'Wrong' } };
		const operations = [other, openChest];
		Object.assign(world, { mode: { ...town, operations } });
		const inventory = createInventory();
		installRewards(map, inventory);
		inventory.change(first.characterId, 1);
		expect(inventory.cutKey(first.characterId)).true;
		const graph: LogicGraph = { ...emptyGraph(), nodes: [
			node('click', 'event.use'), node('claim', 'use:' + openChest.id, { moduleVersion: 1, values: { value: 3 } }),
			node('other', 'use:' + other.id, { moduleVersion: 1, values: { value: 1 } }),
			node('self', 'object.self'), node('move', 'object.setPosition', { values: { position: [5, 6] } }),
			node('fail', 'player.say', { values: { text: 'Refused' } }),
		], execution: [['click.next', 'claim.in'], ['claim.done', 'move.in'], ['claim.refused', 'fail.in']],
		values: [['self.result', 'move.target'], ['click.actor', 'fail.player']] };
		const ref = logic.add({ id: 'chest', sprite, label: 'Loot', x: 5, y: 5 }, compileGraph(graph, undefined, operations));
		const log = sandbox.stub(console, 'error');
		sandbox.stub(second, 'buildSound').throws('offline');
		const sound = sandbox.spy(first, 'buildSound');
		logic.entity(ref)!.region!.clients.push(second, first);
		use(ref, first);
		expect(inventory.count(first.characterId)).equal(3);
		expect(log.calledOnce).true;
		expect(sound.calledOnce).true;
		expect(logic.entity(ref)!.y).equal(6);
		expect(logic.entity(ref)!.name).equal('Loot · Open');
		expect(said(first)).not.include('Refused');
		use(ref, second);
		expect(said(second)).include('Refused');
	});

	// A lever sends the door a message. The door toggles its own flag and collision.
	const lever: LogicGraph = {
		...emptyGraph(),
		nodes: [node('use', 'event.use'), node('door', 'object.find', { values: { key: 'door' } }),
			node('send', 'object.send', { name: 'toggle' })],
		execution: [['use.next', 'send.in']],
		values: [['door.result', 'send.target']],
	};
	const door: LogicGraph = {
		...emptyGraph(),
		variables: [{ name: 'open', type: 'boolean', scope: 'object', initial: false, persist: true }],
		nodes: [node('on', 'event.message', { name: 'toggle' }), node('get', 'var.get', { name: 'open' }), node('not', 'logic.not'),
			node('set', 'var.set', { name: 'open' }), node('self', 'object.self'), node('init', 'event.init'),
			node('closed', 'logic.not'), node('apply', 'object.setCollision')],
		execution: [['on.next', 'set.in'], ['set.next', 'apply.in'], ['init.next', 'apply.in']],
		values: [['get.value', 'not.a'], ['not.result', 'set.value'], ['get.value', 'closed.a'],
			['self.result', 'apply.target'], ['closed.result', 'apply.solid']],
	};
	const sdkLever: Behavior = { use: ctx => { ctx.send(ctx.find('door'), 'toggle'); } };
	const apply = (ctx: LogicContext) => { ctx.setCollision(ctx.self, !ctx.get('open')); };
	const sdkDoor: Behavior = {
		variables: door.variables,
		init: apply,
		message: {
			toggle: ctx => {
				ctx.set('open', !ctx.get('open'));
				apply(ctx);
			},
		},
	};

	for (const name of ['Blueprint', 'SDK']) {
		it('opens a door for both players through ' + name + ' and keeps its state', () => {
			const graph = name === 'Blueprint';
			const l = logic.add({ id: 'lever', sprite, x: 5, y: 6 }, graph ? compileGraph(lever) : sdkLever);
			const d = logic.add({ id: 'door', key: 'door', sprite, x: 8, y: 8, collision: 'block' }, graph ? compileGraph(door) : sdkDoor);
			const before = logic.entity(d)!;
			use(l, first);
			const after = logic.entity(d)!;
			expect(after).not.equal(before);
			expect(after.options!.editor!.collision).equal('pass');
			expect(world.getEntityById(before.id)).undefined;
			use(l, second);
			expect(logic.entity(d)!.options!.editor!.collision).equal('block');
			use(l, first);
			logic.dispose();
			expect(readdirSync(directory)).eql(['state.json']);
			logic = new MapLogic(world, map, join(directory, 'state.json'));
			const restored = logic.add({ id: 'door', sprite, x: 12, y: 12, collision: 'block' }, graph ? compileGraph(door) : sdkDoor);
			logic.start([restored]);
			expect(logic.entity(restored)!.options!.editor!.collision).equal('pass');
		});
	}

	it('refuses to close a door on a player', () => {
		let closed: boolean | undefined;
		const d = logic.add({ id: 'door', sprite, x: 5, y: 5 }, { use: ctx => { closed = ctx.setCollision(ctx.self, true); } });
		use(d, first);
		expect(closed).false;
	});

	it('tests the installed pixel on both axes before moving a solid copy', () => {
		second.pony.x = 10;
		const attempts: boolean[] = [];
		const door = logic.add({ id: 'door', sprite, x: 5, y: 6.5, collision: 'block' }, {
			use: ctx => {
				attempts.push(ctx.setPosition(ctx.self, [5.9, 5]));
				attempts.push(ctx.setPosition(ctx.self, [5, 5.69]));
			},
		});
		const before = logic.entity(door)!;
		use(door, first);
		expect(attempts).eql([false, false]);
		expect(logic.entity(door)).equal(before);
		first.pony.x = 4;
		use(door, first);
		expect(attempts.slice(2)).eql([true, true]);
		expect(logic.entity(door)).include({ x: 5, y: 136 / 24 });
	});

	for (const [at, standing] of [[16.84, 16.125], [15.46, 386 / 24]]) {
		it('keeps a blocker off an occupied region pixel at Y ' + at + ' on move and return', () => {
			const target = createServerMap('edge', MapType.None, 4, 4, TileType.Grass);
			world.maps.push(target);
			const runtime = mapLogic(world, target);
			first.map = second.map = target;
			first.pony.y = standing;
			world.addEntity(first.pony, target);
			second.pony.y = at;
			second.pony.x = 6.5;
			const gate = runtime.add({ id: 'gate', sprite, x: 5, y: at, collision: 'block' }, {
				use: ctx => { ctx.finishUse({ message: 'Hold', respawnSeconds: 1 }); },
			});
			// Prove the region-relative pixel is solid before testing either placement guard.
			generateRegionCollider(first.pony.region!, target);
			expect(isStaticCollision(first.pony, target, true)).true;
			const entity = runtime.entity(gate)!;
			entity.interact!(entity, second);
			expect(runtime.entity(gate)).undefined;
			let moved: boolean | undefined;
			const other = runtime.add({ id: 'other', sprite, x: 8, y: 9, collision: 'block' }, {
				init: ctx => { moved = ctx.setPosition(ctx.self, [5, at]); },
			});
			runtime.start([other]);
			runtime.update(0, world.now / 1000 + 1);
			expect([moved, !!runtime.entity(gate)]).eql([false, false]);
			world.removeEntity(first.pony, target);
			runtime.update(0, world.now / 1000 + 2);
			expect(runtime.entity(gate)).to.exist;
		});
	}

	it('restores a sprite collider after opening', () => {
		const d = logic.add({ id: 'door', sprite, x: 8, y: 8, collision: 'sprite' }, {
			use: ctx => {
				ctx.setCollision(ctx.self, false);
				ctx.setCollision(ctx.self, true);
			},
		});
		use(d, first);
		expect(logic.entity(d)!.options!.editor!.collision).equal('sprite');
	});

	const storage: LogicGraph = {
		...emptyGraph(),
		variables: [{ name: 'stock', type: 'int', scope: 'map', initial: 1 }],
		nodes: [node('use', 'event.use'), node('take', 'var.take', { name: 'stock', values: { amount: 1 } }),
			node('yes', 'player.say', { values: { text: 'Taken' } }), node('no', 'player.say', { values: { text: 'Empty' } })],
		execution: [['use.next', 'take.in'], ['take.taken', 'yes.in'], ['take.refused', 'no.in']],
		values: [['use.actor', 'yes.player'], ['use.actor', 'no.player']],
	};

	it('notifies only the writer and listeners that share the map variable address', () => {
		const seen: string[] = [];
		const shared = { name: 'open', scope: 'map', type: 'boolean', initial: false } as const;
		const add = (id: string, variables: Behavior['variables']) => logic.add({ id, sprite, x: 5, y: 6 }, {
			variables, use: ctx => ctx.set('open', true),
			changed: { open: (_, event) => { seen.push(id + ':' + event.value); } },
		});
		const writer = add('writer', [shared]);
		add('reader', [{ ...shared, persist: false }]);
		add('saved', [{ ...shared, persist: true }]);
		add('other-type', [{ ...shared, type: 'int', initial: 0 }]);
		add('private', [{ ...shared, scope: 'object' }]);
		add('personal', [{ ...shared, scope: 'player' }]);
		add('undeclared', []);
		use(writer, first);
		use(writer, second);
		expect(seen).eql(['writer:true', 'reader:true']);
	});

	for (const [type, initial, amount] of [['number', 1e16, 1], ['int', 1, 1e-20], ['int', 1, .5]] as const) {
		it('refuses both consumers when Take cannot deduct ' + amount + ' from ' + type + ' stock', () => {
			const box = logic.add({ id: 'box', sprite, x: 5, y: 6 }, compileGraph({
				...storage, variables: [{ name: 'stock', type, scope: 'map', initial }],
				nodes: storage.nodes.map(n => n.id === 'take' ? { ...n, values: { amount } } : n),
			}));
			use(box, first);
			use(box, second);
			expect([said(first), said(second)]).eql([['Empty'], ['Empty']]);
		});
	}

	it('gives the last unit to one player', () => {
		const box = logic.add({ id: 'box', sprite, x: 5, y: 6 }, compileGraph(storage));
		use(box, first);
		use(box, second);
		expect(said(first)).eql(['Taken']);
		expect(said(second)).eql(['Empty']);
	});

	for (const graph of [false, true]) {
		it('creates a movable, owned private sign through ' + (graph ? 'schema 2' : 'the SDK'), () => {
			const source: LogicGraph = {
				...emptyGraph(), nodes: [
					node('use', 'event.use'), node('spawn', 'object.spawnSign', { values: { position: [10, 5], label: 'East', text: 'Orchard' } }),
					node('move', 'object.setPosition', { values: { position: [9, 5] } }),
				],
				execution: [['use.next', 'spawn.in'], ['spawn.done', 'move.in']], values: [['spawn.created', 'move.target']],
			};
			const behavior: Behavior = graph ? compileGraph(source) : {
				use: ctx => { ctx.setPosition(ctx.spawnSign([10, 5], 'East', 'Orchard'), [9, 5]); },
			};
			const owner = logic.add({ id: 'pad', sprite, x: 5, y: 5 }, behavior);
			use(owner, first);
			const spawned = map.regions.flatMap(r => r.entities).find(e => e.name === 'East')!;
			const native = world.addEntity(createSignWithText(9, 5, 'East', 'Orchard'), map);
			expect(spawned.type).equal(native.type);
			expect(spawned.x).equal(9);
			expect(spawned.colliders).undefined;
			expect(spawned.interactRange).equal(native.interactRange);
			for (const sign of [spawned, native]) {
				interactWith(second, sign);
				first.pony.x = 4;
				interactWith(first, sign);
			}
			expect(first.saysQueue).empty;
			expect(second.saysQueue.map(s => s.slice(0, 2))).eql([[spawned.id, 'Orchard'], [native.id, 'Orchard']]);
			logic.remove(owner);
			expect(world.getEntityById(spawned.id)).undefined;
			expect(world.getEntityById(native.id)).equal(native);
			world.now += 1000;
			interactWith(second, spawned);
			expect(second.saysQueue).length(2);
		});
	}

	it('keeps reference identities out of public labels and visitor messages', () => {
		const owner = logic.add({ id: 'notice', sprite, x: 5, y: 6 }, compileGraph({
			...emptyGraph(), nodes: [
				node('use', 'event.use'), node('self', 'object.self'), node('fmt', 'text.format'),
				node('list', 'list.append', { values: { list: [] } }), node('message', 'text.format'),
				node('sign', 'object.spawnSign', { values: { position: [5, 6] } }),
			],
			execution: [['use.next', 'sign.in']],
			values: [['use.actor', 'fmt.value'], ['fmt.result', 'sign.label'], ['self.result', 'list.item'],
				['list.result', 'message.value'], ['message.result', 'sign.text']],
		}));
		use(owner, first);
		const spawned = map.regions.flatMap(r => r.entities).find(e => e.name === 'player')!;
		interactWith(second, spawned);
		expect(said(first)).empty;
		expect(said(second)).eql(['[object]']);
	});

	it('rejects missing sign coordinates in the draft and takes refused on a null wire', () => {
		const spawn = node('sign', 'object.spawnSign', { values: { position: null, label: 'Sign', text: 'East' } });
		const graph: LogicGraph = {
			...emptyGraph(), variables: [{ name: 'title', type: 'string', scope: 'object', initial: null }],
			nodes: [node('use', 'event.use'), spawn, node('get', 'var.get', { name: 'title' }),
				node('say', 'player.say', { values: { text: 'Empty' } })],
			execution: [['use.next', 'sign.in'], ['sign.refused', 'say.in']], values: [['get.value', 'sign.label'], ['use.actor', 'say.player']],
		};
		expect(logicError(graph)).include({ node: 'sign', port: 'position' });
		spawn.values!.position = [4, 4];
		use(logic.add({ id: 'owner', x: 4, y: 5, sprite }, compileGraph(graph)), first);
		expect(said(first)).eql(['Empty']);
	});

	it('bounds signs like other spawns and rejects invalid literals and runtime values', () => {
		const spawn = node('sign', 'object.spawnSign', { values: { position: [4, 4], label: 'A'.repeat(49), text: 'East' } });
		const graph: LogicGraph = { ...emptyGraph(), nodes: [node('use', 'event.use'), spawn], execution: [['use.next', 'sign.in']] };
		expect(logicError(graph)).include({ node: 'sign', port: 'label' });
		spawn.values!.label = 'Sign';
		spawn.values!.text = ' ';
		expect(logicError(graph)).include({ node: 'sign', port: 'text' });
		let context!: LogicContext;
		const owner = logic.add({ id: 'owner', x: 4, y: 5, sprite }, { init: ctx => { context = ctx; } });
		logic.start([owner]);
		expect(context.spawnSign([0, -1], 'A', 'B')).null;
		expect(context.spawnSign([6, 6], 'Name ' + owner, 'B')).null;
		expect(context.spawnSign([6, 6], 'A', owner)).null;
		expect(context.spawnSign([6, 6], 'A'.repeat(49), 'B')).null;
		expect(context.spawnSign([6, 6], 'A', 'B'.repeat(97))).null;
		const sign = context.spawnSign([6, 6], 'Sign', 'See 127.0.0.1')!;
		use(sign, first);
		expect(said(first)).eql(['See [LINK]']);
		for (let i = 0; i < 15; i++) expect(context.spawn(sprite, [4, 4])).a('string');
		expect(context.spawnSign([4, 4], 'A', 'B')).null;
		expect(context.remove(sign)).true;
		expect(context.spawnSign([4, 4], 'A', 'B')).a('string');
		logic.remove(owner);
		expect(context.spawnSign([4, 4], 'A', 'B')).null;
	});

	it('fires enter and exit once, spawns for a pad and removes the copy and its timers', () => {
		const log: string[] = [];
		let created: string | null = null;
		const pad = logic.add({ id: 'pad', sprite, x: 10, y: 10, area: { w: 2, h: 2 } }, {
			enter: ctx => {
				log.push('enter');
				created = ctx.spawn(sprite, [12, 10]);
				ctx.startTimer('gone', 2);
			},
			exit: () => { log.push('exit'); },
			timer: { gone: ctx => { ctx.remove(created); } },
		});
		first.pony.x = first.pony.y = 10;
		tick();
		tick();
		expect(log).eql(['enter']);
		const id = logic.entity(created!)!.id;
		tick(3);
		expect(world.getEntityById(id)).undefined;
		world.clients.splice(world.clients.indexOf(first), 1);
		tick();
		expect(log).eql(['enter', 'exit']);
		expect(logic.entity(pad)).not.undefined;
	});

	it('runs a loop with break and resumes after a delay unless removed', () => {
		const graph: LogicGraph = {
			...emptyGraph(),
			variables: [{ name: 'sum', type: 'int', scope: 'object', initial: 0 }],
			nodes: [node('use', 'event.use'), node('for', 'flow.for', { values: { count: 10 } }), node('limit', 'math.less', { values: { a: 3 } }),
				node('if', 'flow.branch'), node('stop', 'flow.break'), node('get', 'var.get', { name: 'sum' }), node('add', 'math.add'),
				node('set', 'var.set', { name: 'sum' }), node('wait', 'flow.delay', { values: { seconds: 2 } }),
				node('say', 'player.say'), node('format', 'text.format')],
			execution: [['use.next', 'for.in'], ['for.body', 'if.in'], ['if.true', 'stop.in'], ['if.false', 'set.in'], ['for.done', 'wait.in'],
				['wait.next', 'say.in']],
			values: [['for.index', 'limit.b'], ['limit.result', 'if.condition'], ['get.value', 'add.a'], ['for.index', 'add.b'],
				['add.result', 'set.value'], ['use.actor', 'say.player'], ['get.value', 'format.value'], ['format.result', 'say.text']],
		};
		// add.result is a number, so round it before storing an int.
		expect(logicError(graph)?.node).equal('set');
		graph.nodes.push(node('round', 'math.round'));
		graph.values = graph.values.filter(([from]) => from !== 'add.result').concat([['add.result', 'round.a'], ['round.result', 'set.value']]);
		const ref = logic.add({ id: 'sum', sprite, x: 5, y: 6 }, compileGraph(graph), true);
		use(ref, first);
		expect(said(first)).eql([]);
		tick(2);
		expect(said(first)).eql(['6']);
		use(ref, first);
		logic.clearAuthored();
		expect(logic.entity(ref)).undefined;
		tick(2);
		expect(said(first)).eql(['6']);
	});

	it('does not recurse when On Removed removes its owner', () => {
		let removed = 0;
		const ref = logic.add({ id: 'once', sprite, x: 5, y: 6 }, {
			use: ctx => { ctx.remove(ctx.self); },
			destroy: ctx => {
				removed++;
				ctx.remove(ctx.self);
			},
		});
		use(ref, first);
		expect(removed).equal(1);
		expect(logic.entity(ref)).undefined;
	});

	it('bounds mutual messages per tick', () => {
		let count = 0;
		const echo: Behavior = { message: { hit: (ctx, e) => { count++; ctx.send(e.source, 'hit'); } } };
		logic.add({ id: 'a', key: 'a', sprite, x: 3, y: 3 }, { ...echo, init: ctx => { ctx.send(ctx.find('b'), 'hit'); } });
		logic.add({ id: 'b', key: 'b', sprite, x: 4, y: 3 }, echo);
		logic.start(['o:a']);
		expect(count).equal(63);
		tick();
		expect(count).equal(127);
	});

	it('shows a personal panel, checks events and drops it with its owner', () => {
		const frames: any[] = [];
		first.modeMessage = (...args) => frames.push(args);
		const others: any[] = [];
		second.modeMessage = (...args) => others.push(args);
		let presses = 0;
		const panel = { title: 'Counter', text: 'Zero', progress: 40, input: 'Name', button: 'Add' };
		const ref = logic.add({ id: 'box', sprite, x: 5, y: 6 }, {
			use: (ctx, event) => { ctx.showUi(event.actor, 'main', panel); },
			ui: { button: (ctx, event) => { presses++; ctx.showUi(event.actor, 'main', { ...panel, text: 'One', progress: 100 }); } },
		});
		use(ref, first);
		syncChannel(world, first);
		expect(others).empty;
		use(ref, second);
		syncChannel(world, second);
		const open = frames.find(f => f[2] === 'town:uiPanel');
		expect(JSON.parse(open![3])).include({ title: 'Counter', text: 'Zero', progress: 40, button: 'Add' });
		const session = frames.find(f => f[1] === 0)!;
		const { generation } = JSON.parse(open![3]);
		const send = (element: string, value: string) => receiveMode(world, first, JSON.stringify([session[0], 1, 'town:uiEvent', 2, { generation, element, value }]), 'command');
		expect(send('button', '')).eql({ data: '' });
		expect(presses).equal(1);
		expect(send('other', '')).eql({ error: 'refused' });
		frames.length = 0;
		syncChannel(world, first);
		expect(JSON.parse(frames.find(f => f[2] === 'town:uiPanel')![3])).include({ text: 'One', progress: 100 });
		syncChannel(world, second);
		expect(others.filter(f => f[2] === 'town:uiPanel')).length(1);
		expect(JSON.parse(others.find(f => f[2] === 'town:uiPanel')[3])).include({ text: 'Zero' });
		// The second player cannot use the first player's session.
		expect(receiveMode(world, second, JSON.stringify([session[0], 2, 'town:uiEvent', 2, { generation, element: 'button', value: '' }]), 'command')).eql({ error: 'refused' });
		logic.remove(ref);
		frames.length = 0;
		syncChannel(world, first);
		expect(frames.some(f => f[2] === 'town:uiPanel' && f[3] === '')).true;
	});

	for (const fail of ['open', 'show', 'clear']) {
		it('isolates a failed panel ' + fail + ' and retries on the next world update', () => {
			const delivered: Parameters<IClient['modeMessage']>[][] = [[], []];
			let rejected: string | undefined;
			const log = sandbox.stub(logger, 'warn');
			for (const [i, client] of [first, second].entries()) {
				client.modeMessage = (...args) => {
					const [ticket, seq, , data] = args;
					const operation = !seq ? 'open' : data ? 'show' : 'clear';
					if (!i && operation === fail && !rejected) {
						rejected = ticket;
						throw new Error('one missed frame');
					}
					delivered[i].push(args);
				};
			}
			let visible = true;
			const box = logic.add({ id: 'panel', sprite, x: 5, y: 6 }, {
				use: (ctx, { actor }) => {
					if (visible) ctx.showUi(actor, 'info', { title: 'Private' });
					else ctx.hideUi(actor, 'info');
				},
			});
			const both = () => {
				use(box, first);
				use(box, second);
				world.update(100, world.now + 100);
			};
			both();
			if (fail === 'clear') {
				visible = false;
				both();
			}
			const frames = (i: number) => delivered[i].map(([, seq, , data]) => !seq ? 'open' : data ? JSON.parse(data).title : 'clear');
			const expected = fail === 'clear' ? ['open', 'Private', 'clear'] : ['open', 'Private'];
			expect(rejected).to.be.a('string');
			expect(frames(1)).eql(expected);
			expect(frames(0)).eql(expected.slice(0, fail === 'open' ? 0 : -1));
			world.update(100, world.now + 100);
			world.update(100, world.now + 100);
			expect(frames(0)).eql(expected);
			expect(frames(1)).eql(expected);
			expect(delivered[0].every(([ticket]) => ticket === delivered[0][0][0])).true;
			if (fail === 'open') expect(delivered[0][0][0]).not.equal(rejected);
			expect(log.calledOnce).true;
		});
	}

	it('binds each submission to the delivered panel even if two owners show the same labels', () => {
		const frames: any[] = [], seen: string[] = [];
		first.modeMessage = (...args) => frames.push(args);
		const show = (id: string) => logic.add({ id, sprite, x: 5, y: 6 }, {
			use: (ctx, { actor }) => { ctx.showUi(actor, 'question', { title: 'Enter', input: 'Word' }); },
			ui: { input: (_, e) => { seen.push(id + ' ' + e.value); } },
		});
		use(show('a'), first);
		syncChannel(world, first);
		const ticket = frames.find(f => f[1] === 0)[0];
		const latest = () => JSON.parse(frames.filter(f => f[2] === 'town:uiPanel').at(-1)![3]).generation;
		const submit = (sequence: number, generation: string) => receiveMode(world, first,
			JSON.stringify([ticket, sequence, 'town:uiEvent', 2, { element: 'input', value: 'answer', generation }]), 'command');
		const old = latest();
		use(show('b'), first);
		syncChannel(world, first);
		submit(1, old);
		expect(seen).empty;
		expect(latest()).not.equal(old);
		submit(2, latest());
		expect(seen).eql(['b answer']);
	});

	it('does not expose new state through a retired context', () => {
		const box = { id: 'box', key: 'box', sprite, x: 5, y: 6 };
		const contexts: LogicContext[] = [];
		const behavior: Behavior = {
			variables: [{ name: 'stock', scope: 'object', type: 'int', initial: 1 }],
			use: ctx => { contexts.push(ctx); },
		};
		const ref = logic.add(box, behavior);
		use(ref, first);
		logic.remove(ref);
		use(logic.add(box, behavior), first);
		const [old, current] = contexts;
		current.set('stock', 3);
		expect(old.get('stock')).null;
		expect(old.take('stock', 1)).false;
		expect(old.compareAndSet('stock', 3, 0)).false;
		expect(old.find('box')).null;
		expect(current.get('stock')).equal(3);
	});

	it('releases all cancelled delay slots at the next tick', () => {
		let calls = 0;
		const owner = logic.add({ id: 'box', sprite, x: 5, y: 6 }, {
			use: ctx => { for (let i = 0; i < 16; i++) ctx.after(3600, () => calls++); },
			message: { wait: ctx => ctx.after(1, () => calls++) },
		});
		use(owner, first);
		cancelInteractions(first);
		tick();
		const sender = logic.add({ id: 'send', sprite, x: 5, y: 6 }, { use: ctx => { ctx.send(owner, 'wait'); } });
		use(sender, second);
		tick(2);
		expect(calls).equal(1);
		use(owner, second);
		tick(3601);
		expect(calls).equal(17);
	});

	it('unregisters a disposed runtime on a live map', () => {
		const before = map.controllers.slice();
		for (let i = 0; i < 3; i++) mapLogic(world, map).dispose();
		expect(map.controllers).eql(before);
	});

	for (const type of ['player', 'object']) {
		it('rejects a wrong-kind dynamic ' + type + ' position input', () => {
			const seen: unknown[] = [];
			const graph = compileGraph({
				...emptyGraph(), nodes: [
					node('event', 'event.message', { name: 'see' }), node('pos', type + '.position'), node('fmt', 'text.format'), node('say', 'player.say'),
				],
				execution: [['event.next', 'say.in']],
				values: [['event.value', 'pos.' + (type === 'player' ? 'player' : 'target')], ['pos.result', 'fmt.value'],
					['fmt.result', 'say.text'], ['event.actor', 'say.player']],
			}, step => { if (step.node === 'pos') seen.push(step.values.result); });
			const ref = logic.add({ id: 'box', sprite, x: 5, y: 6 }, { ...graph, use: (ctx, { actor }) => {
				ctx.send(ctx.self, 'see', type === 'player' ? ctx.self : actor);
			} });
			const log = sandbox.stub(logger, 'warn');
			use(ref, first);
			expect(seen).empty;
			expect(log.calledOnce).true;
		});
	}

	for (const type of ['player', 'list:player', 'object', 'list:object'] as const) {
		it('rejects wrong handles in ' + type + ' variable writes through messages and SDK', () => {
			const seen: unknown[] = [];
			const graph = compileGraph({
				...emptyGraph(), variables: [{ name: 'ref', type, scope: 'object', initial: null }],
				nodes: [node('event', 'event.message', { name: 'store' }), node('set', 'var.set', { name: 'ref' })],
				execution: [['event.next', 'set.in']], values: [['event.value', 'set.value']],
			});
			let retained: LogicContext;
			const ref = logic.add({ id: 'box', sprite, x: 5, y: 6 }, {
				...graph, changed: { ref: (_, event) => { seen.push(event.value); } },
				use: (ctx, { actor }) => {
					retained = ctx;
					const wrong = type.endsWith('player') ? ctx.self : actor;
					const value = type.startsWith('list:') ? [wrong] : wrong;
					ctx.send(ctx.self, 'store', value);
					ctx.set('ref', value);
				},
			});
			const log = sandbox.stub(logger, 'warn');
			use(ref, first);
			expect(seen).empty;
			expect(retained!.get('ref')).null;
			expect(log.calledTwice).true;
		});
	}

	for (const type of ['object', 'player'] as const) {
		it('keeps an inert legacy ' + type + ' value for Set and Compare and set', () => {
			const seen: unknown[] = [];
			const old = type === 'object' ? 'o:old' : 'p:old';
			const graph = compileGraph({
				schema: 2, variables: [{ name: 'ref', type, scope: 'object', initial: null }],
				nodes: [node('use', 'event.use'), node('cas', 'var.compareAndSet', { name: 'ref', values: { expected: old, value: 'other' } }),
					node('set', 'var.set', { name: 'ref', values: { value: old } })],
				execution: [['use.next', 'cas.in'], ['cas.refused', 'set.in']], values: [],
			});
			const ref = logic.add({ id: 'notice', sprite, x: 5, y: 6 }, {
				...graph, changed: { ref: (_, event) => { seen.push(event.value); } },
			});
			use(ref, first);
			use(ref, second);
			expect(seen).eql([old, 'other']);
		});
	}

	it('preserves legacy declarations while denying opposite-kind initial references on Get and Reset', () => {
		const target = logic.add({ id: 'target', sprite, x: 7, y: 6 });
		const seen: unknown[] = [];
		const ref = logic.add({ id: 'box', sprite, x: 5, y: 6 }, {
			variables: [
				{ name: 'ref', type: 'player', scope: 'object', initial: target },
				{ name: 'refs', type: 'list:player', scope: 'object', initial: [target] },
			],
			use: (ctx, { actor }) => {
				seen.push(ctx.get('ref'), ctx.get('refs'));
				ctx.set('ref', actor);
				ctx.set('refs', [actor]);
				ctx.reset('ref');
				ctx.reset('refs');
				seen.push(ctx.get('ref'), ctx.get('refs'));
			},
		});
		use(ref, first);
		expect(seen).eql([null, null, null, null]);
	});

	it('checks panel names against the SDK and keeps legacy refusals readable', () => {
		const panel = (op: string, name: string): LogicGraph => ({
			...emptyGraph(), nodes: [node('use', 'event.use'), { ...createLogicNode('panel', op), name }],
			execution: [['use.next', 'panel.in']], values: [['use.actor', 'panel.player']],
		});
		for (const op of ['ui.show', 'ui.hide']) {
			for (const bad of ['Counter', '0', '-a', 'test panel', 'm'.repeat(33)]) {
				expect(logicError(panel(op, bad))?.message).contain('lowercase');
			}
			expect(logicError(panel(op, 'a-B_9' + 'x'.repeat(27)))).undefined;
			const old = panel(op, 'Counter');
			for (const version of op === 'ui.show' ? [1, 2] : [1]) {
				old.nodes[1].version = version;
				expect(logicError(old)).undefined;
				const ref = logic.add({ id: op + version, sprite, x: 5, y: 6 }, compileGraph(old));
				use(ref, first);
				expect(logic.panelsSize()).equal(0);
			}
			const fresh = panel(op, 'test-panel');
			expect(logicError(fresh)).undefined;
			const apply = compileGraph(fresh).use!;
			let prepared = false;
			const ref = logic.add({ id: op, sprite, x: 5, y: 6 }, { use: (ctx, event) => {
				if (op === 'ui.hide') prepared = ctx.showUi(event.actor, 'test-panel', { title: 'Ready' });
				apply(ctx, event);
			} });
			use(ref, first);
			expect(prepared).equal(op === 'ui.hide');
			expect(logic.panelsSize()).equal(op === 'ui.show' ? 1 : 0);
			logic.remove(ref);
		}
	});

	it('checks panel literals before publication and refuses invalid dynamic fields without a partial panel', () => {
		for (const [field, size] of [['input', 48], ['button', 24], ['title', 48]] as const) {
			const graph = (n: number) => ({
				...emptyGraph(), nodes: [node('use', 'event.use'), node('show', 'ui.show', { version: 2, name: 'main', values: { title: 'OK', [field]: 'x'.repeat(n) } })],
				execution: [['use.next', 'show.in']], values: [['use.actor', 'show.player']],
			} as LogicGraph);
			expect(logicError(graph(size))).undefined;
			expect(logicError(graph(size + 1))?.port).equal(field);
			const legacy = graph(size + 1);
			legacy.nodes[1].version = 1;
			if (field !== 'input') expect(logicError(legacy)).undefined;
		}
		const shown: boolean[] = [];
		const ref = logic.add({ id: 'question', sprite, x: 5, y: 6 }, {
			use: (ctx, { actor }) => {
				shown.push(ctx.showUi(actor, 'main', { title: 'Hello', input: 'x'.repeat(49) }));
				shown.push(ctx.showUi(actor, 'main', { title: '\n'.repeat(48), text: '\0'.repeat(96), input: '\0'.repeat(48) }));
			},
		});
		use(ref, first);
		expect(shown).eql([false, false]);
		expect(logic.panelsSize()).equal(0);
	});

	it('never retargets a stale or cross-instance reference to the same permanent object ID', () => {
		const other = createServerMap('main', MapType.None, 2, 2, TileType.Grass);
		other.instance = 'other';
		world.maps.push(other);
		const different = new MapLogic(world, other);
		const target = { id: 'target', key: 'target', sprite, x: 8, y: 6 };
		const foreign = different.add(target);
		const old = logic.add(target, {}, true);
		const seen: boolean[] = [];
		const lever = logic.add({ id: 'lever', sprite, x: 5, y: 6 }, {
			use: ctx => {
				seen.push(ctx.exists(foreign), ctx.exists(old), ctx.exists(ctx.find('target')));
				ctx.after(1, () => seen.push(ctx.setPosition(old, [9, 6])));
			},
		});
		use(lever, first);
		logic.clearAuthored();
		const fresh = logic.add(target, {}, true);
		tick(2);
		expect(seen).eql([false, true, true, false]);
		expect(logic.entity(old)).undefined;
		expect(logic.entity(fresh)!.x).equal(8);
	});

	it('drops private panels and delayed callbacks across a same-character reconnect before the next tick', () => {
		const frames: any[] = [];
		let resumed = false;
		const ref = logic.add({ id: 'box', sprite, x: 5, y: 6 }, {
			use: (ctx, { actor }) => {
				ctx.showUi(actor, 'main', { title: 'Private' });
				ctx.after(1, () => { resumed = true; ctx.say(actor, 'Late'); });
			},
		});
		use(ref, first);
		first.isConnected = false;
		const replacement = player(5, 5);
		world.clientsByAccount.delete(replacement.accountId);
		Object.assign(replacement, { accountId: first.accountId, characterId: first.characterId });
		world.clientsByAccount.set(first.accountId, replacement);
		replacement.modeMessage = (...args) => frames.push(args);
		syncChannel(world, replacement);
		tick(2);
		expect(frames.filter(f => f[2] === 'town:uiPanel' && f[3])).empty;
		expect(said(replacement)).empty;
		expect(logic.panelsSize()).equal(0);
		expect(resumed).false;
	});

	it('clears viewer state on travel back to the same map, channel replacement and disposal', () => {
		const frames: any[] = [];
		first.modeMessage = (...args) => frames.push(args);
		const ref = logic.add({ id: 'panel', sprite, x: 5, y: 6 }, {
			use: (ctx, { actor }) => { ctx.showUi(actor, 'main', { title: 'Visible' }); },
		});
		use(ref, first);
		syncChannel(world, first);
		cancelInteractions(first);
		frames.length = 0;
		syncChannel(world, first);
		expect(frames.filter(f => f[2] === 'town:uiPanel' && f[3])).empty;
		disposeChannel(map);
		use(ref, first);
		frames.length = 0;
		syncChannel(world, first);
		expect(frames.filter(f => f[2] === 'town:uiPanel' && f[3])).length(1);
		logic.dispose();
		syncChannel(world, first);
		expect(frames.some(f => f[3] === '')).true;
		expect(logic.panelsSize()).equal(0);
	});

	it('formats a reference by kind without putting its live identity in messages or a list', () => {
		const actor = logic.add({ id: 'notice', sprite, x: 5, y: 6 }, compileGraph({
			...emptyGraph(), nodes: [
				node('use', 'event.use'), node('self', 'object.self'), node('add', 'list.append', { values: { list: [] } }),
				node('one', 'text.format'), node('two', 'text.format'), node('join', 'text.join'), node('say', 'player.say'),
			],
			execution: [['use.next', 'say.in']],
			values: [['use.actor', 'one.value'], ['self.result', 'add.item'], ['add.result', 'two.value'],
				['one.result', 'join.a'], ['two.result', 'join.b'], ['join.result', 'say.text'], ['use.actor', 'say.player']],
		}));
		use(actor, first);
		const replies = said(first);
		expect(replies).eql(['player[object]']);
		expect(said(second)).empty;
	});

	it('keeps text from panels, literals and generic messages separate from references', () => {
		const frames: any[] = [];
		second.modeMessage = (...args) => frames.push(args);
		let active = '';
		const owner = logic.add({ id: 'source', sprite, x: 5, y: 6 }, { use: (_, { actor }) => { active = actor!; } });
		use(owner, first);
		const prompt = logic.add({ id: 'prompt', sprite, x: 5, y: 6 }, compileGraph({
			...emptyGraph(), nodes: [
				node('use', 'event.use'), node('dialog', 'ui.show', { version: 2, name: 'main', values: { title: 'Reply', input: 'Text' } }),
				node('entry', 'event.ui', { name: 'input' }), node('self', 'object.self'), node('send', 'object.send', { name: 'answer' }),
				node('receive', 'event.message', { name: 'answer' }), node('say', 'player.say', { values: { text: 'Received' } }),
			],
			execution: [['use.next', 'dialog.in'], ['entry.next', 'send.in'], ['receive.next', 'say.in']],
			values: [['use.actor', 'dialog.player'], ['entry.value', 'send.value'], ['self.result', 'send.target'], ['receive.value', 'say.player']],
		}));
		use(prompt, second);
		syncChannel(world, second);
		const ticket = frames.find(f => f[1] === 0)[0];
		const { generation } = JSON.parse(frames.at(-1)[3]);
		for (const [i, value] of [active, second.characterId, 'ordinary text'].entries()) {
			receiveMode(world, second, JSON.stringify([ticket, i + 1, 'town:uiEvent', 2, { generation, element: 'input', value }]), 'command');
		}
		expect(said(first)).empty;
		expect(said(second)).empty;
		const literal = { ...emptyGraph(), nodes: [node('use', 'event.use'),
			node('say', 'player.say', { values: { player: active, text: 'Hello' } })], execution: [['use.next', 'say.in']] as [string, string][] };
		expect(logicError(literal)).include({ node: 'say', port: 'player' });
		expect(logicError({ ...emptyGraph(), variables: [{ name: 'ids', scope: 'object', type: 'list:object', initial: [owner] }] })).not.undefined;
	});

	it('keeps genuine references in messages and refuses their use as text or persisted strings', () => {
		const seen: boolean[] = [];
		const receiver = logic.add({ id: 'receiver', sprite, x: 5, y: 6 }, compileGraph({
			...emptyGraph(), nodes: [node('inbox', 'event.message', { name: 'note' }), node('reply', 'player.say', { values: { text: 'OK' } })],
			execution: [['inbox.next', 'reply.in']], values: [['inbox.value', 'reply.player']],
		}));
		const source = logic.add({ id: 'source', sprite, x: 5, y: 6 }, {
			variables: [{ name: 'saved', type: 'string', scope: 'object', initial: '', persist: true }],
			use: (ctx, { actor }) => {
				seen.push(ctx.send(receiver, 'note', actor));
				seen.push(ctx.say(actor, 'Name ' + ctx.self), ctx.showUi(actor, 'main', { title: actor! }));
				try { ctx.set('saved', actor); } catch { seen.push(true); }
			},
		});
		use(source, first);
		expect(seen).eql([true, false, false, true]);
		expect(said(first)).eql(['OK']);
		expect(said(second)).empty;
	});

	it('keeps player variables by character while typed references retire with the session', () => {
		const seen: unknown[] = [];
		let previous: string | null = null;
		const ref = logic.add({ id: 'vault', sprite, x: 5, y: 6 }, {
			variables: [{ name: 'access', scope: 'player', type: 'int', initial: 0, persist: true }],
			use: (ctx, { actor }) => {
				seen.push(ctx.get('access', actor), ctx.position(actor), ctx.position(previous));
				ctx.set('access', 2, actor);
				previous = actor;
			},
		});
		use(ref, first);
		expect(previous).not.equal(first.characterId);
		cancelInteractions(first);
		use(ref, first);
		cancelInteractions(first);
		use(ref, second);
		expect(seen).eql([0, [5, 5], null, 2, [5, 5], null, 0, [5.5, 5], null]);
		logic.flush();
		const data = JSON.parse(readFileSync(join(directory, 'state.json'), 'utf8'));
		expect(data.values['p:' + first.characterId + ':access:int']).equal(2);
	});

	for (const graph of [false, true]) {
		it('delivers enabled input and player coordinates only to the viewer through ' + (graph ? 'Logic' : 'SDK'), () => {
			const frames: any[] = [], observers: any[] = [];
			first.modeMessage = (...args) => frames.push(args);
			second.modeMessage = (...args) => observers.push(args);
			for (const enabled of [false, true]) {
				const panel = { title: 'Input', button: 'OK', input: 'Text', enabled };
				const behavior: Behavior = graph ? compileGraph({
					...emptyGraph(), nodes: [
						node('use', 'event.use'), node('show', 'ui.show', { version: 2, name: 'main', values: panel }),
						node('pos', 'player.position'), node('text', 'text.format'), node('event', 'event.ui', { name: 'input' }), node('say', 'player.say'),
					],
					execution: [['use.next', 'show.in'], ['event.next', 'say.in']],
					values: [['use.actor', 'show.player'], ['use.actor', 'pos.player'], ['pos.result', 'text.value'], ['text.result', 'show.text'],
						['event.actor', 'say.player'], ['event.value', 'say.text']],
				}) : {
					use: (ctx, { actor }) => { ctx.showUi(actor, 'main', { ...panel, text: '[' + ctx.position(actor)!.join(', ') + ']' }); },
					ui: { input: (ctx, { actor, value }) => ctx.say(actor, value as string) },
				};
				const ref = logic.add({ id: 'panel', sprite, x: 5, y: 6 }, behavior);
				use(ref, first);
				syncChannel(world, first);
				syncChannel(world, second);
				expect(JSON.parse(frames.filter(f => f[2] === 'town:uiPanel' && f[3]).at(-1)![3])).include({ ...panel, text: '[5, 5]' });
				expect(observers.some(f => f[2] === 'town:uiPanel' && f[3])).false;
				const ticket = frames.find(f => f[1] === 0)[0];
				const { generation } = JSON.parse(frames.at(-1)[3]);
				receiveMode(world, first, JSON.stringify([ticket, enabled ? 2 : 1, 'town:uiEvent', 2, { generation, element: 'input', value: 'Hello' }]), 'command');
				expect(said(first)).eql(enabled ? ['Hello'] : []);
				expect(said(second)).empty;
				logic.remove(ref);
				syncChannel(world, first);
			}
		});
	}

	it('adds only compatible owner panels to a custom channel and releases just its own handlers', () => {
		const note = message('town:note', 1, 'instance', text(12));
		const panel = uiPanelMessage('town'), event = uiEventMessage('town');
		createChannel(world, map, contract('town', note, { ...panel, kind: 'instance' }, event));
		const shown: boolean[] = [];
		const ref = logic.add({ id: 'notice', sprite, x: 5, y: 6 }, {
			use: (ctx, { actor }) => { shown.push(ctx.showUi(actor, 'main', { title: 'Private' })); },
		});
		use(ref, first);
		disposeChannel(map);
		const channel = createChannel(world, map, contract('town', note, panel, event));
		let title = 'Before';
		channel.state(note, () => title);
		const frames: any[] = [];
		first.modeMessage = (...args) => frames.push(args);
		use(ref, first);
		expect(shown).eql([false, true]);
		syncChannel(world, first);
		expect(frames.some(f => f[2] === panel.id && f[3])).true;
		logic.dispose();
		title = 'After';
		syncChannel(world, first);
		expect(frames.some(f => f[2] === panel.id && f[3] === '')).true;
		expect(frames.some(f => f[2] === note.id && JSON.parse(f[3]) === title)).true;
	});

	it('uses a preinstalled compatible panel channel', () => {
		createChannel(world, map, logicUiContract(world.mode.id));
		let shown = false;
		const ref = logic.add({ id: 'panel', sprite, x: 5, y: 6 }, {
			use: (ctx, event) => { shown = ctx.showUi(event.actor, 'main', { title: 'Ready' }); },
		});
		use(ref, first);
		expect(shown).true;
		expect(logic.panelsSize()).equal(1);
	});

	const counter: Behavior = {
		variables: [{ name: 'count', type: 'int', scope: 'object', initial: 0, persist: true }],
		use: ctx => { ctx.set('count', 1); },
	};
	const saveCounter = () => {
		const ref = logic.add({ id: 'authored', sprite, x: 5, y: 6 }, counter, true);
		use(ref, first);
		logic.flush();
	};

	for (const [label, raw] of [
		['an array', '{"schema":1,"values":[]}'],
		['a foreign version', '{"schema":2,"values":{}}'],
		['unknown fields', '{"schema":1,"values":{},"backup":true}'],
		['an empty player list address', '{"schema":1,"values":{"p::score:list:int":null}}'],
		['an empty player address', '{"schema":1,"values":{"p::score:int":4}}'],
		['a malformed address', '{"schema":1,"values":{"x:oops:int":4}}'],
		['an invalid value', '{"schema":1,"values":{"m:score:int":"bad"}}'],
		['a reference', '{"schema":1,"values":{"m:last:player":"old"}}'],
		['too many addresses', JSON.stringify({ schema: 1, values: Object.fromEntries(Array.from({ length: 4097 }, (_, i) => ['m:n' + i + ':int', 1])) })],
	]) {
		it('preserves the original state file on ' + label, () => {
			const file = join(directory, 'state.json');
			writeFileSync(file, raw);
			const log = sandbox.stub(logger, 'error');
			logic = new MapLogic(world, map, file);
			saveCounter();
			expect(readFileSync(file, 'utf8')).equal(raw);
			expect(log.calledOnce).true;
		});
	}

	it('keeps old object keys, list values and changing variable types across a state save', () => {
		const file = join(directory, 'state.json');
		const values = { 'o:mod:door:raised:boolean': true, 'm:goals:list:vector': [[1, 2]], 'p:old:read:int': 1, 'o:authored:count:string': null };
		writeFileSync(file, JSON.stringify({ schema: 1, values }));
		logic = new MapLogic(world, map, file);
		saveCounter();
		expect(JSON.parse(readFileSync(file, 'utf8')).values).eql({ ...values, 'o:authored:count:int': 1 });
	});

	it('preserves a concurrently changed record and an unfinished staging file', () => {
		const file = join(directory, 'state.json');
		const other = '{"schema":1,"values":{"m:score:int":4}}';
		sandbox.stub(logger, 'error');
		writeFileSync(file, other);
		saveCounter();
		expect(readFileSync(file, 'utf8')).equal(other);
		logic.clearAuthored();
		logic = new MapLogic(world, map, file);
		writeFileSync(file + '.tmp', 'unfinished');
		saveCounter();
		expect(readFileSync(file, 'utf8')).equal(other);
		expect(readFileSync(file + '.tmp', 'utf8')).equal('unfinished');
		rmSync(file + '.tmp');
		logic.flush();
		expect(JSON.parse(readFileSync(file, 'utf8')).values).eql({ 'm:score:int': 4, 'o:authored:count:int': 1 });
	});

	it('removes exact object addresses when another mode placement extends the same name', () => {
		const short = logic.add({ id: 'mod', sprite, x: 5, y: 6 }, counter);
		const child = logic.add({ id: 'mod:door', sprite, x: 5, y: 6 }, counter);
		use(short, first);
		use(child, first);
		logic.remove(short);
		logic.flush();
		expect(JSON.parse(readFileSync(join(directory, 'state.json'), 'utf8')).values).eql({ 'o:mod:door:count:int': 1 });
	});

	it('stores list and vector snapshots independent of a later SDK input edit', () => {
		const points: [number, number][] = [[4, 2]];
		const ref = logic.add({ id: 'path', sprite, x: 5, y: 6 }, {
			variables: [{ name: 'points', type: 'list:vector', scope: 'object', initial: [], persist: true }],
			use: ctx => {
				ctx.set('points', points);
				points[0][0] = 9;
				points.push([1, 2]);
			},
		});
		use(ref, first);
		logic.flush();
		expect(JSON.parse(readFileSync(join(directory, 'state.json'), 'utf8')).values).eql({ 'o:path:points:list:vector': [[4, 2]] });
	});

	it('refuses sparse SDK arrays that could not be decoded after a save', () => {
		const accepted: string[] = [];
		const ref = logic.add({ id: 'sparse', sprite, x: 5, y: 6 }, {
			variables: [{ name: 'points', type: 'list:int', scope: 'object', initial: [], persist: true },
				{ name: 'pos', type: 'vector', scope: 'object', initial: [0, 0], persist: true }],
			use: ctx => {
				for (const name of ['points', 'pos']) {
					try {
						ctx.set(name, new Array(2));
						accepted.push(name);
					} catch { /* Invalid assignments are rejected. */ }
				}
			},
		});
		use(ref, first);
		expect(accepted).empty;
		saveCounter();
		logic.dispose();
		const log = sandbox.stub(logger, 'error');
		logic = new MapLogic(world, map, join(directory, 'state.json'));
		const seen: unknown[] = [];
		use(logic.add({ id: 'authored', sprite, x: 5, y: 6 }, {
			...counter, use: ctx => { seen.push(ctx.get('count')); },
		}, true), first);
		expect(seen).eql([1]);
		expect(log.called).false;
	});

	it('preserves invalid UTF-8 and enforces the byte limit before decoding values', () => {
		const file = join(directory, 'state.json');
		const values = Object.fromEntries(Array.from({ length: 60 }, (_, i) => ['m:n' + i + ':list:string', Array(32).fill('é'.repeat(82))]));
		const large = JSON.stringify({ schema: 1, values });
		expect(large.length).lessThan(256 * 1024);
		expect(Buffer.byteLength(large)).greaterThan(256 * 1024);
		const log = sandbox.stub(logger, 'error');
		for (const bytes of [Buffer.from(large), Buffer.from('{"schema":1,"values":{"m:n:string":"\xff"}}', 'latin1')]) {
			writeFileSync(file, bytes);
			logic = new MapLogic(world, map, file);
			saveCounter();
			logic.clearAuthored();
			expect(readFileSync(file).equals(bytes)).true;
		}
		expect(log.calledTwice).true;
	});

	it('preserves prototype callbacks when taking a snapshot of a class-based declaration', () => {
		class Door implements Behavior {
			variables = counter.variables;
			use(ctx: LogicContext) { ctx.set('count', 1); }
		}
		const ref = logic.add({ id: 'class', sprite, x: 5, y: 6 }, new Door());
		use(ref, first);
		logic.flush();
		expect(JSON.parse(readFileSync(join(directory, 'state.json'), 'utf8')).values).eql({ 'o:class:count:int': 1 });
	});

	it('rejects ambiguous colon-delimited ownership before use, deletion or a restored value overwrite', () => {
		const single: Behavior = { variables: [{ name: 'list', scope: 'object', type: 'int', initial: 0, persist: true }] };
		const list: Behavior = { variables: [{ name: 'door', scope: 'object', type: 'list:int', initial: [], persist: true }],
			use: ctx => { ctx.set('door', [7]); } };
		const parent = { id: 'mod', sprite, x: 5, y: 6 }, child = { ...parent, id: 'mod:door' };
		const file = join(directory, 'state.json');
		use(logic.add(parent, list), first);
		expect(logic.conflict([undefined], ['mod'])).to.match(/ID.*mode/);
		expect(() => logic.add(child, single)).throw(/address/);
		logic.flush();
		expect(JSON.parse(readFileSync(file, 'utf8')).values).eql({ 'o:mod:door:list:int': [7] });
		logic.dispose();
		const original = '{"schema":1,"values":{"o:mod:door:list:int":7}}';
		writeFileSync(file, original);
		logic = new MapLogic(world, map, file);
		expect(() => logic.add(parent, list)).throw(/address/);
		logic.add(child, single);
		logic.flush();
		expect(readFileSync(file, 'utf8')).equal(original);
	});

	it('retains the declared owner of a published null across replacement and rollback', () => {
		const seen: unknown[] = [];
		const list: Behavior = { variables: [{ name: 'door', scope: 'object', type: 'list:int', initial: [], persist: true }],
			use: ctx => { seen.push(ctx.get('door')); ctx.set('door', null); } };
		const box = { id: 'mod', sprite, x: 5, y: 6 };
		use(logic.add(box, list, true), first);
		logic.clearAuthored();
		expect(() => logic.add({ ...box, id: 'mod:door' }, {
			variables: [{ name: 'list', scope: 'object', type: 'int', initial: 1, persist: true }],
		})).throw(/address/);
		use(logic.add(box, list, true), first);
		expect(seen).eql([[], null]);
	});

	it('flushes removed runtime object values without discarding authored state', () => {
		const runtime = logic.add({ id: 'runtime', sprite, x: 5, y: 6 }, counter);
		const authored = logic.add({ id: 'authored', sprite, x: 5, y: 6 }, counter, true);
		use(runtime, first);
		use(authored, first);
		logic.flush();
		logic.remove(runtime);
		logic.clearAuthored();
		logic.flush();
		const values = JSON.parse(readFileSync(join(directory, 'state.json'), 'utf8')).values;
		expect(values).eql({ 'o:authored:count:int': 1 });
	});

	it('drops a panel when the viewer disconnects or swaps character and when a runtime owner is removed', () => {
		const character = first.characterId;
		const ref = logic.add({ id: 'box', sprite, x: 5, y: 6 }, {
			use: (ctx, event) => { ctx.showUi(event.actor, 'main', { title: 'T' }); },
		});
		use(ref, first);
		expect(logic.panelsSize()).equal(1);
		first.characterId = 'other-character';
		tick();
		expect(logic.panelsSize()).equal(0);
		first.characterId = character;
		use(ref, first);
		first.isConnected = false;
		tick();
		expect(logic.panelsSize()).equal(0);
		first.isConnected = true;
		use(ref, first);
		logic.remove(ref);
		expect(logic.panelsSize()).equal(0);
		// An owner shows at most 4 panel names; a fifth is refused.
		let shown: boolean[] = [];
		const multi = logic.add({ id: 'multi', sprite, x: 7, y: 6 }, {
			use: ctx => {
				shown = ['a', 'b', 'c', 'd', 'e'].map(name => ctx.showUi(first.characterId, name, { title: name }));
			},
		});
		use(multi, first);
		expect(shown).eql([true, true, true, true, false]);
	});

	it('shows and hides a panel from a graph and validates the element', () => {
		const frames: any[] = [];
		first.modeMessage = (...args) => frames.push(args);
		// A panel without text, progress or a button label is still valid.
		const bare = compileGraph({
			...emptyGraph(),
			nodes: [node('use', 'event.use'), node('show', 'ui.show', { name: 'main', values: { title: 'Bare' } })],
			execution: [['use.next', 'show.in']], values: [['use.actor', 'show.player']],
		});
		const bareRef = logic.add({ id: 'bare', sprite, x: 6, y: 6 }, bare);
		use(bareRef, first);
		frames.length = 0;
		syncChannel(world, first);
		expect(JSON.parse(frames.find(f => f[2] === 'town:uiPanel' && f[3])![3])).include({
			title: 'Bare', text: '', input: '', button: '', progress: -1, enabled: true,
		});
		// A panel without a title is refused and leaves no panel.
		const broken = logic.add({ id: 'broken', sprite, x: 7, y: 7 }, {
			use: (ctx, event) => { ctx.showUi(event.actor, 'main', {} as any); },
		});
		use(broken, first);
		expect(logic.panelsSize()).equal(1);
		const graph: LogicGraph = {
			...emptyGraph(),
			nodes: [node('use', 'event.use'), node('show', 'ui.show', { name: 'main', values: {
				title: 'Counter', text: 'Zero', progress: 40, button: 'Add' } }), node('press', 'event.ui', { name: 'button' }),
			node('hide', 'ui.hide', { name: 'main' })],
			execution: [['use.next', 'show.in'], ['press.next', 'hide.in']],
			values: [['use.actor', 'show.player'], ['press.actor', 'hide.player']],
		};
		logic.remove(bareRef);
		const ref = logic.add({ id: 'box', sprite, x: 5, y: 6 }, compileGraph(graph));
		use(ref, first);
		syncChannel(world, first);
		const session = frames.find(f => f[1] === 0)!;
		expect(frames.some(f => f[2] === 'town:uiPanel' && f[3])).true;
		const { generation } = JSON.parse(frames.at(-1)[3]);
		frames.length = 0;
		receiveMode(world, first, JSON.stringify([session[0], 1, 'town:uiEvent', 2, { generation, element: 'button', value: '' }]), 'command');
		syncChannel(world, first);
		expect(frames.some(f => f[2] === 'town:uiPanel' && f[3] === '')).true;
		expect(logicError({ ...emptyGraph(), nodes: [node('u', 'event.ui', { name: 'other' })] })?.message).match(/button or input/);
	});

	it('keeps the JSON graphs in the guide valid', () => {
		const blocks = readFileSync('docs/guide/logic.md', 'utf8').match(/```json[\s\S]*?```/g)!;
		expect(blocks).length(2);
		for (const block of blocks) expect(logicError(JSON.parse(block.slice(7, -3)).graph)).undefined;
	});

	it('declares named, typed ports for every catalog node', () => {
		for (const spec of nodeSpecs) {
			for (const port of [...spec.inputs, ...spec.outputs]) {
				expect(port.name, spec.op).match(/^[a-zA-Z][a-zA-Z0-9_]*$/);
				expect(['any', ...valueTypes], spec.op + '.' + port.name).include(port.type);
			}
		}
	});

	it('runs every list operation and For each using the declared list input', () => {
		for (const [op, values, expected] of [
			['list.length', { list: [1, 2] }, '2'],
			['list.get', { list: [1, 2], index: 1 }, '2'],
			['list.contains', { list: [1, 2], item: 2 }, 'true'],
			['list.append', { list: [1], item: 2 }, '[1, 2]'],
			['list.replace', { list: [1, 2], index: 1, item: 3 }, '[1, 3]'],
			['list.remove', { list: [1, 2], index: 0 }, '[2]'],
		] as const) {
			const graph: LogicGraph = {
				...emptyGraph(),
				nodes: [node('use', 'event.use'), node('list', op, { values }), node('format', 'text.format'), node('say', 'player.say')],
				execution: [['use.next', 'say.in']],
				values: [['list.result', 'format.value'], ['format.result', 'say.text'], ['use.actor', 'say.player']],
			};
			expect(logicError(graph), op).undefined;
			const ref = logic.add({ id: op, sprite, x: 5, y: 6 }, compileGraph(graph));
			first.saysQueue.length = 0;
			use(ref, first);
			expect(said(first), op).eql([expected]);
		}
		const graph: LogicGraph = {
			...emptyGraph(),
			nodes: [node('use', 'event.use'), node('loop', 'flow.forEach', { values: { list: ['a', 'b'] } }),
				node('say', 'player.say')],
			execution: [['use.next', 'loop.in'], ['loop.body', 'say.in']],
			values: [['loop.item', 'say.text'], ['use.actor', 'say.player']],
		};
		expect(getSpec('flow.forEach')!.inputs).eql([{ name: 'list', type: 'any' }]);
		first.saysQueue.length = 0;
		use(logic.add({ id: 'each', sprite, x: 5, y: 6 }, compileGraph(graph)), first);
		expect(said(first)).eql(['a', 'b']);
	});

	it('checks list inputs, items and inferred output types along the entire wire chain', () => {
		const chain: LogicGraph = {
			...emptyGraph(), variables: [{ scope: 'player', name: 'bag', type: 'list:boolean', initial: [] }],
			nodes: [node('use', 'event.use'), node('bag', 'var.get', { name: 'bag' }),
				node('more', 'list.append', { values: { item: true } }), node('each', 'flow.forEach'),
				node('branch', 'flow.branch'), node('ref', 'object.self')],
			values: [['use.actor', 'bag.player'], ['bag.value', 'more.list'], ['more.result', 'each.list'], ['each.item', 'branch.condition']],
		};
		expect(logicError(chain)).undefined;
		chain.nodes[2].values!.item = 5;
		expect(logicError(chain)).include({ node: 'more', port: 'item' });
		chain.nodes[2].values!.item = true;
		chain.values[1][0] = 'ref.result';
		expect(logicError(chain)?.message).match(/Expected list:any, got object/);
		chain.values[1][0] = 'bag.value';
		chain.values.push(['bag.value', 'more.item']);
		expect(logicError(chain)?.message).match(/Expected boolean/);
		expect(logicError({ ...emptyGraph(), nodes: [node('n', 'list.length', { values: { list: 1 } })] })?.port).equal('list');
	});

	it('keeps mixed numeric list saves executable and checks existing items before replacing a wire', () => {
		const graph: LogicGraph = {
			...emptyGraph(), variables: [{ name: 'bag', type: 'list:number', scope: 'object', initial: [] }],
			nodes: [node('use', 'event.use'), node('n', 'const.number', { values: { value: 1.5 } }),
				node('more', 'list.append', { values: { list: [1, 2] } }), node('set', 'var.set', { name: 'bag' }),
				node('get', 'var.get', { name: 'bag' }), node('print', 'text.format'), node('say', 'player.say')],
			execution: [['use.next', 'set.in'], ['set.next', 'say.in']],
			values: [['n.value', 'more.item'], ['more.result', 'set.value'], ['get.value', 'print.value'],
				['print.result', 'say.text'], ['use.actor', 'say.player']],
		};
		use(logic.add({ id: 'list', sprite, x: 5, y: 6 }, compileGraph(JSON.parse(JSON.stringify(graph)))), first);
		expect(said(first)).eql(['[1, 2, 1.5]']);

		const draft: LogicGraph = {
			...emptyGraph(), variables: [{ name: 'flags', type: 'list:boolean', scope: 'object', initial: [] },
				{ name: 'texts', type: 'list:string', scope: 'object', initial: [] }],
			nodes: [node('flags', 'var.get', { name: 'flags' }), node('texts', 'var.get', { name: 'texts' }),
				node('more', 'list.append', { values: { item: true } })],
			values: [['flags.value', 'more.list']],
		};
		expect(logicError(draft)).undefined;
		expect(connectLogic(draft, 'texts.value', 'more.list')).include({ node: 'more', port: 'item' });
		expect(draft.values).eql([['flags.value', 'more.list']]);
		delete draft.nodes[2].values;
		expect(connectLogic(draft, 'texts.value', 'more.list')).include({ schema: 2 });
	});

	it('rejects incompatible Select arms without replacing a working wire', () => {
		const graph: LogicGraph = { ...emptyGraph(), nodes: [
			node('pick', 'logic.select', { values: { condition: true, then: 'yes', else: false } }),
			node('n', 'const.int', { values: { value: 1 } }), node('add', 'math.add', { values: { b: 2 } }),
		], values: [['n.value', 'add.a']] };
		expect(connectLogic(graph, 'pick.result', 'add.a')).include({ node: 'add', port: 'a' });
		graph.nodes[0].values = { condition: true, then: [1, 2], else: [3, 4] };
		graph.nodes.push(node('split', 'vector.split'), node('each', 'flow.forEach'));
		for (const types of [1, undefined] as const) {
			graph.types = types;
			expect(connectLogic(graph, 'pick.result', 'add.a')).include({ node: 'add', port: 'a' });
			expect(connectLogic(graph, 'pick.result', 'split.value')).include({ schema: 2 });
			expect(connectLogic(graph, 'pick.result', 'each.list')).include({ schema: 2 });
		}
		expect(graph.values).eql([['n.value', 'add.a']]);
	});

	it('reads original nested temporary lists with a bounded expansion before formatting', () => {
		const graph: LogicGraph = {
			schema: 2, variables: [{ name: 'bag', type: 'list:string', scope: 'object', initial: [] }],
			nodes: [node('use', 'event.use'), node('add', 'list.append', { values: { list: [], item: ['one', 'two'] } }),
				node('get', 'list.get', { values: { index: 0 } }), node('set', 'var.set', { name: 'bag' }),
				node('bag', 'var.get', { name: 'bag' }), node('print', 'text.format'), node('say', 'player.say')],
			execution: [['use.next', 'set.in'], ['set.next', 'say.in']],
			values: [['add.result', 'get.list'], ['get.result', 'set.value'], ['bag.value', 'print.value'],
				['print.result', 'say.text'], ['use.actor', 'say.player']],
		};
		use(logic.add({ id: 'legacy', sprite, x: 5, y: 6 }, compileGraph(graph)), first);
		expect(said(first)).eql(['[one, two]']);
		expect(logicError({ ...graph, types: 1 })).include({ node: 'add', port: 'item' });

		const many: LogicGraph = {
			schema: 2, variables: [], nodes: [node('use', 'event.use'), node('print', 'text.format'), node('say', 'player.say')],
			execution: [['use.next', 'say.in']], values: [['print.result', 'say.text'], ['use.actor', 'say.player']],
		};
		for (let i = 0; i < 16; i++) {
			many.nodes.push(node('n' + i, 'list.append', { values: { list: [], item: Array(32).fill('x') } }));
			many.values.push(['n' + i + '.result', i === 15 ? 'print.value' : 'n' + (i + 1) + '.list']);
		}
		expect(() => compileGraph(many).use!({} as LogicContext, { actor: 'a', source: null, value: null })).throw('Nested list limit');
	});

	it('runs a typed vector list literal through For each and split with a private result', () => {
		const graph: LogicGraph = {
			...emptyGraph(), nodes: [
				node('use', 'event.use'), node('points', 'const.list:vector', { values: { value: [[1, 2], [3, 4]] } }),
				node('each', 'flow.forEach'), node('split', 'vector.split'), node('print', 'text.format'), node('say', 'player.say'),
			],
			execution: [['use.next', 'each.in'], ['each.body', 'say.in']],
			values: [['points.value', 'each.list'], ['each.item', 'split.value'], ['split.y', 'print.value'],
				['print.result', 'say.text'], ['use.actor', 'say.player']],
		};
		use(logic.add({ id: 'points', sprite, x: 5, y: 6 }, compileGraph(graph)), first);
		expect(said(first)).eql(['2', '4']);
		expect(said(second)).empty;
		graph.nodes[1].values!.value = [[1, 2], 'bad'];
		expect(logicError(graph)).include({ node: 'points', port: 'value' });
	});

	it('rejects port suffixes and names on unnamed events before compilation', () => {
		const graph: LogicGraph = {
			...emptyGraph(),
			nodes: [node('use', 'event.use'), node('say', 'player.say', { values: { text: 'Hello' } })],
			execution: [['use.next.extra', 'say.in']],
			values: [['use.actor', 'say.player']],
		};
		expect(logicError(graph)?.message).match(/wire/i);
		graph.execution = [['use.next', 'say.in']];
		graph.nodes[0].name = 'unexpected';
		expect(logicError(graph)?.message).match(/name/i);
	});

	it('reports unfinished, cyclic, unknown and looping-delay graphs', () => {
		const bad = (nodes: LogicNode[], execution: [string, string][] = []) => logicError({ ...emptyGraph(), nodes, execution })?.message;
		expect(bad([node('b', 'flow.branch')])).equal('Connect or enter condition.');
		expect(bad([node('a', 'flow.sequence'), node('b', 'flow.sequence')], [['a.first', 'b.in'], ['b.first', 'a.in']])).match(/cycle/);
		expect(bad([node('a', 'eval.js')])).match(/Unknown node/);
		expect(bad([node('f', 'flow.for', { values: { count: 2 } }), node('d', 'flow.delay', { values: { seconds: 1 } })], [['f.body', 'd.in']]))
			.match(/inside a loop/);
		expect(() => compileGraph({ ...emptyGraph(), nodes: [node('b', 'flow.branch')] })).throw('b · ');
	});
});
