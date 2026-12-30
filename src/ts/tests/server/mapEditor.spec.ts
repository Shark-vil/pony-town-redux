import '../lib';
import { expect } from 'chai';
import { mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join as joinPath } from 'node:path';
import { restoreEditor, saveEditor } from '../../server/editorStorage';
import { createSandbox } from 'sinon';
import { barrel, bat, getEntityKeys, placeableEntities, triggerBoat } from '../../common/entities';
import { tileWidth } from '../../common/constants';
import { EntityFlags, MapType, MessageType, SayData, TileType } from '../../common/interfaces';
import { EditorCommand, EditorEdge, EditorResult, UseBinding } from '../../common/mapEditor';
import { getTile } from '../../common/worldMap';
import { registerModes } from '../../modes/server';
import { expedition } from '../../modes/expedition/server';
import { RegisteredOperation, readSign } from '../../server/mapActions';
import { sayTo, sayToEveryone } from '../../server/chat';
import { interactWith } from '../../server/playerUtils';
import { createCoinAction } from './fixtures/coin';
import { EDITOR_HISTORY_LIMIT } from '../../server/constants';
import * as db from '../../server/db';
import { editorAccess, editorKey, manageEditor } from '../../server/mapEditor';
import { town } from '../../server/maps/town';
import { IClient, MapUsage, ServerMap } from '../../server/serverInterfaces';
import { createHouseMap } from '../../server/maps/houseMap';
import { createIslandMap, defaultIslandSave } from '../../server/maps/islandMap';
import { prepareLayout, published } from '../../server/editorLayout';
import { createServerMap, loadMap } from '../../server/serverMap';
import { World } from '../../server/world';
import { mockClient } from '../mocks';

describe('Map editor', () => {
	const sandbox = createSandbox();
	const sprite = getEntityKeys()[placeableEntities[0].type];
	const coin: UseBinding = { event: 'entity.interact', operation: 'fixture.addCoinToPlayer', args: { amount: 1 } };
	const paint = { action: 'paint', x: 1, y: 2, tile: TileType.Wood, w: 2, h: 1 } as const;
	let world: World;
	let map: ServerMap;
	let admin: IClient;
	let player: IClient;
	let key: string;
	function join(name: string) {
		const client = mockClient({ map, characterName: name, isConnected: true });
		world.clients.push(client);
		world.clientsByAccount.set(client.accountId, client);
		return client;
	}
	function send(command: EditorCommand, client = admin, token = client.editorDraft?.token): Promise<EditorResult> {
		return manageEditor(world, client, { ...command, key, revision: map.editor?.revision || 0, token });
	}
	beforeEach(() => {
		const unused = {} as any;
		world = new World({ id: 'test', flags: {} } as any, town, { partyChanged: { subscribe() {} } } as any,
			unused, unused, unused, () => ({}), unused, unused);
		world.maps.push(map = createServerMap('main', MapType.None, 2, 1, TileType.Grass));
		admin = join('Map owner');
		admin.account.roles = ['admin'];
		player = join('Visiting player');
		key = editorKey(world, map);
		sandbox.stub(db, 'findAccount').resolves(admin.account);
	});
	afterEach(() => sandbox.restore());

	it('separates admin rights from developer, moderator, building, party and tools privileges', async () => {
		expect(editorAccess(world, map, admin)).include({ key, edit: true, bind: true, publish: true, manage: true });
		admin.account.roles = ['owner'];
		expect(editorAccess(world, map, admin)?.manage).true;
		admin.playerView = true;
		expect(editorAccess(world, map, admin)).null;
		player.isMod = true;
		player.account.roles = ['dev', 'mod'];
		map.usage = MapUsage.Party;
		map.instance = player.accountId;
		expect(editorAccess(world, map, player)).null;
		expect((await send({ action: 'open' }, player)).error).match(/access/);
		const privateKey = editorKey(world, map);
		admin.playerView = false;
		expect(editorAccess(world, map, admin)?.manage, 'admin visiting another private instance').true;
		map.instance = admin.accountId;
		expect(editorKey(world, map)).not.equal(privateKey).and.not.equal(key);
		expect(editorAccess(world, map, admin)?.manage).true;
	});
	it('updates a single grant, rejects other instances and drops the draft on revocation', async () => {
		const refresh = sandbox.spy(player, 'editorAccess');
		await send({ action: 'open' });
		const [{ id, name }] = (await send({ action: 'people' })).people!;
		expect(name).equal(player.characterName);
		expect(id).not.equal(player.accountId);
		const rights = { edit: true, bind: false, publish: false };
		expect((await send({ action: 'grant', id: admin.accountId, rights })).error).to.be.a('string');
		await send({ action: 'grant', id, rights });
		expect(refresh.firstCall.args[0]).include({ ...rights, manage: false });
		const grant = editorAccess(world, map, player)!;
		await send({ action: 'open' }, player);
		expect((await send({ action: 'people' }, player)).error).match(/access/);
		expect((await send({ action: 'grant', id, rights: { ...rights, bind: true } }, player)).error).match(/access/);
		const token = (await send(paint, player)).token!;
		expect(token).to.be.a('string');
		expect((await manageEditor(world, player, { ...grant, ...paint, token, key: 'different' })).error).match(/changed/);
		expect((await manageEditor(world, player, { ...grant, ...paint, token, revision: 1 })).error).match(/changed/);
		map.instance = 'different';
		expect(editorAccess(world, map, player)).null;
		map.instance = undefined;
		await send({ action: 'grant', id, rights: { ...rights, edit: false } });
		expect(player.editorDraft).undefined;
		expect(refresh.lastCall.args[0]).null;
		expect((await send(paint, player, token)).error).match(/access/);
		await send({ action: 'grant', id, rights: { ...rights, publish: true } });
		expect((await send(paint, player, token)).error).match(/changed/);
	});
	it('rejects a stale admin list after another admin revoked the grant', async () => {
		const peer = join('Second administrator');
		peer.account.roles = ['admin'];
		await send({ action: 'open' });
		await send({ action: 'open' }, peer);
		const [{ id }] = (await send({ action: 'people' })).people!;
		const rights = { edit: true, bind: false, publish: true };
		await send({ action: 'grant', id, rights });
		await send({ action: 'people' }, peer);
		await send({ action: 'grant', id, rights: { edit: false, bind: false, publish: false } });
		const stale = await send({ action: 'grant', id, rights: { ...rights, bind: true } }, peer);
		expect(stale.error).match(/Refresh players/);
		expect(editorAccess(world, map, player)).null;
		expect((await send({ action: 'people' }, peer)).people![0].edit).false;
	});

	it('remembers an unpublished draft after undo history drops the opening layout', async () => {
		await send({ action: 'open' });
		const place = { action: 'place', sprite, x: 1, y: 2 } as const;
		await send(place);
		expect((await send({ action: 'undo' })).dirty).false;
		for (let i = 0; i <= EDITOR_HISTORY_LIMIT; i++) await send(place);
		let result: EditorResult = {};
		for (let i = 0; i < EDITOR_HISTORY_LIMIT; i++) result = await send({ action: 'undo' });
		expect(result.layout!.objects).length(1);
		expect(result.undo).false;
		expect(result.dirty).true;
	});

	it('rechecks identity, connection and admin role after the account read', async () => {
		const pending = send({ action: 'open' });
		admin.isConnected = false;
		expect((await pending).error).match(/changed/);
		admin.isConnected = true;
		const next = send({ action: 'open' });
		world.clientsByAccount.set(admin.accountId, player);
		expect((await next).error).match(/changed/);
		world.clientsByAccount.set(admin.accountId, admin);
		const valid = await send({ action: 'open' });
		expect(valid.token).to.be.a('string');
		(db.findAccount as any).resolves({ roles: [] });
		expect((await send(paint)).error).match(/access/);
		expect(admin.editorDraft).undefined;
	});
	it('keeps undo, redo, an isolated playtest and cancellation private to the session', async () => {
		const first = await send({ action: 'open' });
		expect(first.scene).include({ width: 16, height: 8 });
		const original = getTile(map, paint.x, paint.y);
		const second = await send(paint);
		expect(second.layout!.tiles).eql([[1, 2, paint.tile], [2, 2, paint.tile]]);
		expect((await send(paint, admin, first.token)).error).match(/changed/);
		const placed = await send({ action: 'place', sprite, x: 3.5, y: 4.5 });
		const object = placed.layout!.objects[0];
		expect(object.id).equal(placed.selected);
		const edited = { ...object, x: 5, label: 'Desk', range: 3, collision: 'pass' as const };
		await send({ action: 'change', object: edited });
		expect((await send({ action: 'undo' })).layout!.objects).eql([object]);
		expect((await send({ action: 'redo' })).layout!.objects).eql([edited]);
		expect((await send({ action: 'playtest' })).scene).eql(first.scene);
		expect((await send({ action: 'remove', id: object.id })).layout!.objects).empty;
		await send({ action: 'undo' });
		expect((await send(paint)).redo).false;
		await send({ action: 'close' });
		expect((await send({ action: 'open' })).layout).eql({ width: 16, height: 8, offsetX: 0, offsetY: 0, tiles: [], objects: [] });
		expect(getTile(map, paint.x, paint.y)).equal(original);
		expect(map.regions.every(r => r.entities.length === 0)).true;
		expect(player.editorDraft).undefined;
	});
	const publish = { action: 'publish', confirm: true } as const;
	const rollback = { action: 'rollback', confirm: true } as const;
	function populate() {
		for (const c of [admin, player]) {
			Object.assign(c.pony, { x: 3, y: 5 });
			world.addEntity(c.pony, map);
			c.regions.push(c.pony.region!);
			c.pony.region!.clients.push(c);
		}
	}
	async function expand(edge: EditorEdge, regions = 1) {
		const preview = await send({ action: 'previewResize', edge, regions });
		expect(preview.impact?.blocked).eql([]);
		return send({ action: 'resize', edge, regions, confirm: true });
	}

	it('previews removals, requires the matching confirmation and checks players again at publication', async () => {
		populate();
		await send({ action: 'open' });
		await send({ ...paint, x: 10 });
		const item = await send({ action: 'place', x: 13, y: 3, sprite });
		const crop = { action: 'resize', regions: -1, edge: 'east', confirm: true } as const;
		expect((await send(crop)).error).match(/Preview/);
		const preview = await send({ ...crop, action: 'previewResize' });
		expect(preview.impact).include({ removedTiles: 64, removedPaint: 2 });
		expect(preview.impact!.removedObjects[0]).contain(item.selected!.slice(0, 6));
		expect((await send({ ...crop, confirm: false })).error).match(/confirm/);
		expect((await send({ ...crop, edge: 'west' })).error).match(/Preview/);
		expect((await send(crop)).layout).include({ width: 8, height: 8 });
		expect((await send({ action: 'undo' })).layout).eql(item.layout);
		expect((await send({ action: 'redo' })).layout!.tiles).empty;
		player.pony.x = 12;
		const original = map.regions;
		expect((await send(publish)).error).contain('player');
		expect(map.regions).equal(original);
		player.pony.x = 3;
		expect((await send({ ...publish, confirm: false })).error).to.be.a('string');
		world.mapSwitchQueue.push({ map, x: 10, y: 4, client: player });
		expect((await send(publish)).error).contain('changing maps');
		world.mapSwitchQueue.length = 0;
		expect(await send(publish)).eql({});
		expect(map.width).equal(8);
		expect(admin.editorDraft).undefined;
		expect(player.regions).eql([map.regions[0]]);
		expect(original[0].clients).empty;
	});

	it('moves from all four edges in region steps and keeps terrain and object IDs attached to the original coordinates', async () => {
		populate();
		await send({ action: 'open' });
		await send(paint);
		const { selected } = await send({ action: 'place', sprite, x: 6, y: 3 });
		for (const edge of ['north', 'east', 'south', 'west'] as const) await expand(edge);
		const layout = (await send({ action: 'playtest' })).layout!;
		expect(layout).include({ width: 32, height: 24, offsetX: 8, offsetY: 8 });
		expect(layout.tiles).eql([[9, 10, paint.tile], [10, 10, paint.tile]]);
		expect(layout.objects[0]).include({ id: selected, x: 14, y: 11 });
		expect(map.width).equal(16);
		const mini = sandbox.spy(player, 'mapTest');
		expect(await send(publish)).eql({});
		expect(map.spawnArea).include({ x: 8, y: 8 });
		expect(player.pony).include({ x: 11, y: 13 });
		expect(player.pony.region).equal(map.regions[5]);
		expect(mini.firstCall.args.slice(0, 2)).eql([32, 24]);
		expect(mini.firstCall.args[2]).length(32 * 24 * 4);
		expect(getTile(map, 9, 10)).equal(paint.tile);
		const copy = map.regions[5].entities.find(e => e.editorId === selected)!;
		expect(world.getEntityById(copy.id)).equal(copy);
		admin.loading = player.loading = false;
		await send({ action: 'open' });
		expect(await send(rollback)).eql({});
		expect(world.getEntityById(copy.id)).undefined;
		expect(player.pony).include({ x: 3, y: 5 });
		expect(map).include({ width: 16, height: 8 });
		expect(map.editor?.revision).equal(2);
		expect(getTile(map, 1, 2)).equal(TileType.Grass);
	});

	it('allows off-map bats and limits expensive publication checks to one per tick', async () => {
		populate();
		world.now = 1000;
		world.addEntity(bat(-1, 2), map);
		await send({ action: 'open' });
		await expand('north');
		const { layout } = await send({ action: 'place', sprite, x: .5, y: 8.5 });
		await send({ action: 'change', object: { ...layout!.objects[0], collision: 'block' } });
		expect((await send(publish)).error).contain('spawn');
		await send({ action: 'undo' });
		await send({ action: 'undo' });
		expect((await send(publish)).error).contain('tick');
		world.now += 100;
		expect(await send(publish)).eql({});
		expect(map.height).equal(16);
	});

	it('rejects crops of exits and new collisions at a spawn, trigger or occupied tile', async () => {
		populate();
		map.spawns.set('east', { x: 14, y: 5, w: 1, h: 1 });
		world.addEntity(triggerBoat(12, 3), map);
		await send({ action: 'open' });
		const crop = await send({ action: 'previewResize', edge: 'east', regions: -1 });
		expect(crop.impact?.blocked.join(',')).match(/Spawn east.*trigger/);
		const { layout } = await send({ action: 'place', x: 0, y: 0, sprite });
		for (const [x, y, reason] of [[0, 0, 'spawn'], [14, 5, 'east'], [12, 3, 'trigger'], [3, 5, 'player']] as const) {
			await send({ action: 'change', object: { ...layout!.objects[0], x, y, collision: 'block' } });
			expect((await send(publish)).error).contain(reason);
			expect(map.editor).undefined;
		}
		for (const n of [0, -2, 0.5, 130, NaN, Infinity]) {
			expect((await send({ action: 'previewResize', edge: 'east', regions: n })).error).to.be.a('string');
		}
	});

	it('protects spawns under furniture and doors hidden in an empty island slot across reloads', () => {
		function check(target: ServerMap, x: number, y: number, reason: string) {
			const item = {
				id: '11111111-1111-1111-1111-111111111111', sprite: 'barrel', x, y, label: '', collision: 'sprite' as const, range: 2,
			};
			expect(prepareLayout(world, target, { ...published(target), objects: [item] }, 1)).to.contain(reason);
		}
		const house = createHouseMap(world, true);
		world.addEntity(barrel(4.5, 14.5), house);
		check(house, 4.5, 14.5, 'spawn');
		check(createHouseMap(world, true), 4.5, 14.5, 'spawn');
		const island = createIslandMap(world, true);
		loadMap(world, island, {
			...defaultIslandSave!, entities: [], removedIslandScenery: [...island.islandScenery!.groups.keys()],
		}, { loadEntities: true, loadWalls: true, loadEntitiesAsEditable: true });
		check(island, 27.5, 22.5, 'trigger');
		check(createIslandMap(world, true), 27.5, 22.5, 'trigger');
	});

	it('requires publish grants for both writes and rollback, closing concurrent drafts and rejecting their stale packets', async () => {
		populate();
		await send({ action: 'open' });
		const [{ id }] = (await send({ action: 'people' })).people!;
		const rights = { edit: true, bind: true, publish: false };
		await send({ action: 'grant', id, rights });
		await send({ action: 'open' }, player);
		await send(paint, player);
		expect((await send(publish, player)).error).match(/access/);
		expect((await send(rollback, player)).error).match(/access/);
		await send({ action: 'grant', id, rights: { ...rights, publish: true } });
		await send({ action: 'open' }, player);
		await send(paint, player);
		const token = (await send(paint)).token;
		expect(await send(publish, player)).eql({});
		expect(admin.editorDraft).undefined;
		admin.loading = player.loading = false;
		expect((await manageEditor(world, admin, { key, revision: 0, token, ...publish })).error).match(/changed/);
		expect(map.editor?.revision).equal(1);
	});

	describe('Use bindings', () => {
		const sign: UseBinding = { event: 'entity.interact', operation: 'core.readSign', args: { text: 'Trail ahead' } };
		let operations: RegisteredOperation[];
		beforeEach(() => {
			populate();
			operations = [readSign, createCoinAction()];
			Object.assign(world, { mode: { ...town, operations } });
		});

		function ready() {
			admin.loading = player.loading = false;
			world.now += 100;
		}
		function copies() {
			return map.regions.flatMap(r => r.entities).filter(e => e.editorId);
		}
		function captureChat(client: IClient) {
			const received: SayData[] = [];
			client.update = (_removed, _snapshots, _adds, _updates, says) => received.push(...says);
			return received;
		}
		async function place(binding: UseBinding = coin, x = 4.5) {
			const placed = await send({ action: 'place', sprite: 'barrel', x, y: 5.5 });
			const object = { ...placed.layout!.objects.find(o => o.id === placed.selected)!, binding };
			const result = await send({ action: 'change', object });
			expect(result.error).undefined;
			return object;
		}

		it('checks the operation catalog and sends typed fields only to binders', async () => {
			expect(town.operations.map(op => op.id)).eql(['core.readSign']);
			expect(expedition.operations.map(op => op.id)).eql(['core.readSign']);
			for (const bad of [readSign, { ...readSign, field: 'actor', id: 'bad.actor' }, { ...readSign, id: 'bad id' },
				{ ...readSign, maxLength: 2048, id: 'bad.limit' }, { ...readSign, id: 'bad.name', name: ' ' }]) {
				expect(() => registerModes([{ ...town, operations: [readSign, bad] }])).to.throw('operation');
			}
			const opened = await send({ action: 'open' });
			expect(opened.operations![1]).eql({
				id: coin.operation, name: 'AddCoinToPlayer', type: 'integer', field: 'amount', min: 1, max: 1, once: true,
			});
			expect((await send({ action: 'open' }, player)).operations).undefined;
			const [{ id }] = (await send({ action: 'people' })).people!;
			const rights = { edit: true, bind: true, publish: false };
			await send({ action: 'grant', id, rights });
			expect((await send({ action: 'open' }, player)).operations).eql(opened.operations);
			const placed = await send({ action: 'place', sprite: 'barrel', x: 5, y: 5 }, player);
			const object = { ...placed.layout!.objects[0], binding: coin };
			const bound = await send({ action: 'change', object }, player);
			expect(bound.layout!.objects[0]).eql(object);
			expect((await send(publish, player)).error).contain('access');
			await send({ action: 'grant', id, rights: { ...rights, bind: false, publish: true } });
			expect((await send(publish, player, bound.token)).error).contain('changed');
			expect((await send({ action: 'open' }, player)).operations).undefined;
			expect(map.editor).undefined;
		});

		it('checks fields and rejects arbitrary methods, code, actors, targets and amounts without losing the draft', async () => {
			await send({ action: 'open' });
			const object = await place();
			const token = admin.editorDraft!.token;
			for (const bad of [
				{ operation: 'missing' }, { operation: 'constructor' }, { event: 'click' }, { code: 'return 1' },
				{ args: { actor: 'another', amount: 1 } }, { args: { target: 'other' } }, { args: { text: '1' } },
				{ args: [] }, { args: null },
				...[0, 2, -1, 1.5, '1', true, null, {}, [1], NaN, Infinity].map(amount => ({ args: { amount } })),
			]) {
				const result = await send({ action: 'change', object: { ...object, binding: { ...coin, ...bad } } } as EditorCommand);
				expect(result.error).contain(object.id.slice(0, 6)).and.match(/Use/);
				expect(admin.editorDraft!.token).equal(token);
			}
			for (const text of [1, '', '  ', 'bad\ntext', 'x'.repeat(97)]) {
				const result = await send({ action: 'change', object: { ...object, binding: { ...sign, args: { text } } } });
				expect(result.error).contain('text');
			}
			expect(await send(publish)).eql({});
			expect(map.editor!.layout.objects[0].binding).eql(coin);
		});

		it('protects bound copies from removal, crop and rollback by an editor with Publish only', async () => {
			await send({ action: 'open' });
			const [{ id }] = (await send({ action: 'people' })).people!;
			const rights = { edit: true, bind: false, publish: true };
			await send({ action: 'grant', id, rights });
			const bound = await place(coin, 13.5);
			await send(publish);
			ready();
			await send({ action: 'open' }, player);
			for (const edit of [{ action: 'remove', id: bound.id }, { action: 'change', object: { ...bound, range: 5 } },
				{ action: 'change', object: { ...bound, binding: undefined } }, rollback] as const) {
				expect((await send(edit, player)).error).contain('Bind');
			}
			const crop = { action: 'resize', edge: 'east', regions: -1, confirm: true } as const;
			await send({ ...crop, action: 'previewResize' }, player);
			expect((await send(crop, player)).error).contain('Bind');
			const shifted = { ...crop, edge: 'north', regions: 1 } as const;
			await send({ ...shifted, action: 'previewResize' }, player);
			expect((await send(shifted, player)).error).undefined;
			await send({ action: 'undo' }, player);
			await send({ action: 'redo' }, player);
			const placed = await send({ action: 'place', sprite: 'barrel', x: 10, y: 2 }, player);
			const object = { ...placed.layout!.objects[1], binding: coin };
			expect((await send({ action: 'change', object }, player)).error).contain('Bind');
			expect(await send(publish, player)).eql({});
			expect(map.editor!.layout.objects[0]).eql({ ...bound, y: 13.5 });
			expect(map.editor!.layout.objects[1].binding).undefined;
		});

		it('allows origin-only rollback for fractional copies but requires Bind for a one-pixel move', async () => {
			await send({ action: 'open' });
			const [{ id }] = (await send({ action: 'people' })).people!;
			await send({ action: 'grant', id, rights: { edit: true, bind: false, publish: true } });
			const object = { ...await place(coin, 5.1), y: 5.1 };
			expect((await send({ action: 'change', object })).error).undefined;
			expect(await send(publish)).eql({});
			ready();
			await send({ action: 'open' }, player);
			for (const edge of ['north', 'west'] as const) {
				await send({ action: 'previewResize', edge, regions: 1 }, player);
				expect((await send({ action: 'resize', edge, regions: 1, confirm: true }, player)).error).undefined;
			}
			expect(await send(publish, player)).eql({});
			ready();
			await send({ action: 'open' }, player);
			expect(await send(rollback, player)).eql({});
			expect(map.editor!.layout.objects[0]).eql(object);
			ready();
			await send({ action: 'open' });
			await send({ action: 'change', object: { ...object, x: object.x + 1 / tileWidth } });
			expect(await send(publish)).eql({});
			ready();
			await send({ action: 'open' }, player);
			expect((await send(rollback, player)).error).contain('Bind');
		});

		it('delivers local chat immediately after publishing to visible neighbors only', async () => {
			const hidden = join('Hidden');
			hidden.hides.add(player.accountId);
			Object.assign(hidden.pony, { x: 3, y: 5 });
			world.addEntity(hidden.pony, map);
			await send({ action: 'open' });
			await send(paint);
			expect(await send(publish)).eql({});
			sayToEveryone(player, 'after', 'after', MessageType.Chat, {});
			const chat = (c: IClient) => c.saysQueue.filter(([, , type]) => type === MessageType.Chat);
			const line = [player.pony.id, 'after', MessageType.Chat];
			expect(chat(player)).eql([line]);
			expect(chat(admin)).eql([line]);
			expect(chat(hidden)).empty;
		});

		it('preserves chat order, channels and speakers through publication and rollback in the same tick', async () => {
			const otherMap = createServerMap('other', MapType.None, 1, 1);
			world.maps.push(otherMap);
			const remote = join('Remote');
			remote.map = otherMap;
			world.addEntity(remote.pony, otherMap);
			const signpost = world.addEntity(barrel(8, 6), map);
			for (const change of [publish, rollback]) {
				const received = captureChat(player);
				const own = captureChat(admin);
				await send({ action: 'open' });
				if (change === publish) await send(paint);
				sayTo(player, remote.pony, 'ping', MessageType.Whisper);
				sayTo(remote, player.pony, 'ping', MessageType.WhisperTo);
				sayTo(player, admin.pony, 'party', MessageType.Party);
				sayTo(player, player.pony, 'local', MessageType.Chat);
				sayTo(player, signpost, 'still here', MessageType.System);
				expect(await send(change)).eql({});
				const notice = [player.pony.id, 'Published map revision ' + map.editor!.revision + '.', MessageType.System];
				expect(received).eql([
					[remote.pony.id, 'ping', MessageType.Whisper],
					[admin.pony.id, 'party', MessageType.Party],
					[player.pony.id, 'local', MessageType.Chat],
					[signpost.id, 'still here', MessageType.System], notice,
				]);
				expect(remote.saysQueue).eql([[player.pony.id, 'ping', MessageType.WhisperTo]]);
				expect(own).eql([[admin.pony.id, notice[1], MessageType.System]]);
				expect(player.saysQueue).empty;
				expect(admin.saysQueue).empty;
				remote.saysQueue.length = 0;
				ready();
			}
		});

		it('checks actor, exact target, range and live instance before paying once, even across revisions', async () => {
			await send({ action: 'open' });
			const object = await place();
			await send({ action: 'place', sprite: 'barrel', x: 1.5, y: 5.5 });
			expect((await send({ action: 'playtest' })).error).undefined;
			expect(copies()).empty;
			expect(await send(publish)).eql({});
			const [one, two] = copies();
			expect(one.editorId).equal(object.id);
			expect(one.type).equal(two.type);
			expect(one.flags & EntityFlags.Interactive).not.equal(0);
			expect(two.flags & EntityFlags.Interactive).equal(0);
			expect(two.interact).undefined;
			expect(one.options!.editor).eql({ collision: 'sprite', range: 4, use: true });
			interactWith(player, one);
			ready();
			one.interact!(two, player);
			interactWith(player, two);
			one.interact!(one, { ...player });
			for (const key of ['shadowed', 'offline', 'isSwitchingMap', 'loading', 'isConnected'] as const) {
				const previous = player[key];
				Object.assign(player, { [key]: !previous });
				one.interact!(one, player);
				Object.assign(player, { [key]: previous });
			}
			player.map = createServerMap('main', MapType.None, 2, 1);
			one.interact!(one, player);
			player.map = map;
			player.pony.x = 12;
			one.interact!(one, player);
			player.pony.x = 3;
			const sent = new Map([[admin, captureChat(admin)], [player, captureChat(player)]]);
			const rewards = (c: IClient) => sent.get(c)!.concat(c.saysQueue).filter(([, line]) => line.startsWith('Coin +'));
			expect(rewards(player)).empty;
			await Promise.all([player, admin].map(actor => Promise.resolve().then(() => interactWith(actor, one))));
			expect(rewards(player)).length(1);
			expect(rewards(admin)).empty;
			await send({ action: 'open' });
			await send(paint);
			expect(await send(publish)).eql({});
			expect(rewards(player)).length(1);
			expect(sent.get(player)![0]).eql([player.pony.id, 'Coin +1 · Your balance is 1.', MessageType.System]);
			expect(player.saysQueue).empty;
			expect(rewards(admin)).empty;
			ready();
			one.interact!(one, admin);
			interactWith(admin, copies()[0]);
			expect(rewards(admin)).empty;
			await send({ action: 'open' });
			await send({ action: 'remove', id: object.id });
			expect(await send(publish)).eql({});
			ready();
			await send({ action: 'open' });
			expect(await send(rollback)).eql({});
			ready();
			interactWith(admin, copies()[0]);
			expect(rewards(admin)).empty;
		});

		it('keeps replies private, enforces cooldown and leaves an unbound copy decorative', async () => {
			await send({ action: 'open' });
			const object = await place(sign);
			expect(await send(publish)).eql({});
			ready();
			const [signpost] = copies();
			const count = (c: IClient) => c.saysQueue.filter(([, text]) => text === 'Sign · Trail ahead').length;
			interactWith(player, signpost);
			interactWith(player, signpost);
			expect(count(player)).equal(1);
			expect(count(admin)).equal(0);
			world.now += 500;
			interactWith(player, signpost);
			expect(count(player)).equal(2);
			await send({ action: 'open' });
			await send({ action: 'change', object: { ...object, binding: undefined } });
			expect(await send(publish)).eql({});
			ready();
			interactWith(admin, signpost);
			interactWith(admin, copies()[0]);
			expect(count(admin)).equal(0);
			expect(copies()[0].flags & EntityFlags.Interactive).equal(0);
		});

		it('rejects an operation removed between change and publication, keeping the working sign', async () => {
			await send({ action: 'open' });
			const object = await place(sign);
			expect(await send(publish)).eql({});
			ready();
			const [original] = copies();
			await send({ action: 'open' });
			await send({ action: 'change', object: { ...object, binding: coin } });
			operations.pop();
			expect((await send(publish)).error).contain(object.id.slice(0, 6)).and.contain('unavailable');
			expect(copies()[0]).equal(original);
			interactWith(player, original);
			expect(player.saysQueue.some(([, line]) => line.includes('Trail ahead'))).true;
			expect(map.editor!.revision).equal(1);
		});
	});

	describe('saved revisions', () => {
		let directory: string;
		let file: string;
		beforeEach(() => {
			populate();
			world.editorDirectory = directory = mkdtempSync(joinPath(tmpdir(), 'redux-maps-'));
			file = joinPath(directory, key + '.json');
		});
		afterEach(() => rmSync(directory, { recursive: true, force: true }));

		it('round-trips a named object, grants and the last good revision without touching a neighbor', async () => {
			await send({ action: 'open' });
			const [{ id }] = (await send({ action: 'people' })).people!;
			const rights = { edit: true, bind: false, publish: true };
			await send({ action: 'grant', id, rights });
			await expand('west');
			const placed = await send({ action: 'place', sprite, x: 1.5, y: 3.5 });
			const object = { ...placed.layout!.objects[0], label: 'Named place', collision: 'pass' as const, range: 2 };
			await send({ action: 'change', object });
			await send(paint);
			expect(await send(publish)).eql({});
			const fresh = createServerMap('main', MapType.None, 2, 1, TileType.Grass);
			restoreEditor(world, fresh);
			expect(fresh.editorIssue).undefined;
			expect(fresh.editor!.layout.objects).eql([object]);
			expect(fresh.editor!.previous).include({ width: 16, height: 8, offsetX: 0 });
			expect(fresh.regions[0].entities[0]).include({ name: object.label, editorId: object.id, interactRange: object.range });
			expect(getTile(fresh, 1, 2)).equal(TileType.Wood);
			expect(editorAccess(world, fresh, player)).include({ revision: 1, ...rights });
			const other = createServerMap('main', MapType.None, 2, 1, TileType.Grass);
			other.instance = 'other';
			restoreEditor(world, other);
			expect(other.width).equal(16);
			expect(editorAccess(world, other, player)).null;
		});

		it('resolves the saved copy against the installed operations without losing an unavailable revision', async () => {
			const operations = [readSign, createCoinAction()];
			Object.assign(world, { mode: { ...town, operations } });
			await send({ action: 'open' });
			const placed = await send({ action: 'place', sprite: 'barrel', x: 4.5, y: 5.5 });
			const object = { ...placed.layout!.objects[0], binding: coin };
			await send({ action: 'change', object });
			expect(await send(publish)).eql({});
			const raw = readFileSync(file, 'utf8');
			expect(JSON.parse(raw).current.objects).eql([object]);
			function restore() {
				const fresh = createServerMap('main', MapType.None, 2, 1, TileType.Grass);
				restoreEditor(world, fresh);
				return fresh;
			}
			operations.pop();
			for (const problem of ['unavailable', 'amount']) {
				const fresh = restore();
				expect(fresh.editorIssue).contain(object.id.slice(0, 6)).and.contain(problem);
				expect(fresh.editor).undefined;
				expect(saveEditor(world, fresh, key)).equal(fresh.editorIssue);
				expect(readFileSync(file, 'utf8')).equal(raw);
				const action = createCoinAction();
				if (action.type === 'integer') action.min = action.max = 2;
				operations[1] = action;
			}
			operations[1] = createCoinAction();
			const fresh = restore();
			expect(fresh.editorIssue).undefined;
			expect(fresh.editor!.layout.objects).eql([object]);
			const copy = fresh.regions[0].entities[0];
			expect(copy.editorId).equal(object.id);
			world.maps.push(fresh);
			player.loading = false;
			player.map = fresh;
			interactWith(player, copy);
			expect(player.saysQueue.filter(([, line]) => line.startsWith('Coin +'))).length(1);

			admin.loading = false;
			await send({ action: 'open' });
			await send({ action: 'change', object: { ...object, binding: undefined } });
			expect(await send(publish)).eql({});
			operations.pop();
			const decorative = restore();
			expect(decorative.editorIssue).undefined;
			expect(decorative.regions[0].entities[0].interact).undefined;
			expect(prepareLayout(world, decorative, decorative.editor!.previous!, 3)).contain('unavailable');
		});

		it('keeps the file, live region objects and draft intact on lock, conflicting write or malformed load', async () => {
			await send({ action: 'open' });
			await send(paint);
			writeFileSync(file + '.tmp', 'another writer');
			const regions = map.regions;
			expect((await send(publish)).error).contain('storage');
			expect(readFileSync(file + '.tmp', 'utf8')).equal('another writer');
			unlinkSync(file + '.tmp');
			writeFileSync(file, 'broken');
			expect((await send(publish)).error).contain('changed on disk');
			expect(readFileSync(file, 'utf8')).equal('broken');
			expect(map.regions).equal(regions);
			expect(map.editor).undefined;
			unlinkSync(file);
			expect(await send(publish)).eql({});
			const valid = JSON.parse(readFileSync(file, 'utf8'));
			for (const patch of [
				{ version: 2 }, { key: 'other' }, { baseWidth: 24 }, { revision: -1 }, { grants: [{ edit: true, id: 'bad' }] },
				{ current: { ...valid.current, width: 1e9 } }, { current: { ...valid.current, tiles: [[0, 0, 9], [0, 0, 9]] } },
				{ current: { ...valid.current, objects: [{ sprite: 'missing' }] } }, { previous: { ...valid.previous, offsetY: 7 } },
			]) {
				const invalid = JSON.stringify({ ...valid, ...patch });
				writeFileSync(file, invalid);
				const fresh = createServerMap('main', MapType.None, 2, 1, TileType.Grass);
				restoreEditor(world, fresh);
				expect(fresh.editorIssue).to.be.a('string');
				expect(fresh.editor).undefined;
				expect(fresh.editorGrants).undefined;
				expect(getTile(fresh, 1, 2)).equal(TileType.Grass);
				expect(saveEditor(world, fresh, key)).equal(fresh.editorIssue);
				expect(readFileSync(file, 'utf8')).equal(invalid);
			}
		});
	});

	it('validates untrusted command fields and bounds the draft history', async () => {
		await send({ action: 'open' });
		for (const command of [{ ...paint, x: -.1 }, { ...paint, h: 9 }, { ...paint, tile: 999 },
			{ action: 'place', sprite: 'pony', x: 1, y: 1 }, { action: 'place', sprite, x: NaN, y: 0 },
			{ action: 'place', sprite, x: 16, y: 0 }, { action: 'eval' }]) {
			expect((await send(command as EditorCommand)).error).to.be.a('string');
		}
		const result = await send({ action: 'place', sprite, x: 1, y: 1 });
		const item = result.layout!.objects[0];
		for (const bad of [{ range: Infinity }, { range: 0 }, { collision: 'other' }, { label: 'a'.repeat(49) },
			{ id: 'another' }, { code: 'unregistered' }]) {
			expect((await send({ action: 'change', object: { ...item, ...bad } } as EditorCommand)).error).to.be.a('string');
		}
		for (let i = 0; i < EDITOR_HISTORY_LIMIT + 2; i++) await send(paint);
		expect(admin.editorDraft!.history).length(EDITOR_HISTORY_LIMIT + 1);
	});
});
