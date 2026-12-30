import '../lib';
import { expect } from 'chai';
import { createSandbox } from 'sinon';
import { getEntityKeys, placeableEntities } from '../../common/entities';
import { MapType, TileType } from '../../common/interfaces';
import { EditorCommand, EditorResult } from '../../common/mapEditor';
import { getTile } from '../../common/worldMap';
import { EDITOR_HISTORY_LIMIT } from '../../server/constants';
import * as db from '../../server/db';
import { editorAccess, editorKey, manageEditor } from '../../server/mapEditor';
import { town } from '../../server/maps/town';
import { IClient, MapUsage, ServerMap } from '../../server/serverInterfaces';
import { createServerMap } from '../../server/serverMap';
import { World } from '../../server/world';
import { mockClient } from '../mocks';

describe('Map editor', () => {
	const sandbox = createSandbox();
	const sprite = getEntityKeys()[placeableEntities[0].type];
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
		return manageEditor(world, client, { ...command, key, revision: 0, token });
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
		expect((await send({ action: 'open' })).layout).eql({ tiles: [], objects: [] });
		expect(getTile(map, paint.x, paint.y)).equal(original);
		expect(map.regions.every(r => r.entities.length === 0)).true;
		expect(player.editorDraft).undefined;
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
