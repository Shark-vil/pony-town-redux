import '../lib';
import { expect } from 'chai';
import { assert, stub } from 'sinon';
import { readFileSync } from 'fs';
import {
	ClientOptions, MethodDef, createBinaryWriter, createClientOptions, getBinary, getMethodMetadata,
	getMethods, getNames, getSocketMetadata, writeObject
} from 'ag-sockets';
import { createHandlers } from 'ag-sockets/dist/packet/binaryHandler';
import { PacketHandler } from 'ag-sockets/dist/packet/packetHandler';
import { decodeSocketOptions, writeBinary } from '../../common/binaryUtils';
import { HASH, STAMP } from '../../generated/hash';
import { hash } from '../../server/requestUtils';
import { rejectStaleSocket } from '../../server/serverUtils';
import { ServerActions } from '../../server/serverActions';
import { AdminServerActions } from '../../server/adminServerActions';
import { AdminServer, GameServer } from '../../common/serverContracts';
import { AdminClient, GameClient } from '../../common/clientContracts';
import { ClientActions } from '../../client/clientActions';
import { ClientAdminActions } from '../../client/clientAdminActions';
import { pathTo } from '../../server/paths';
import { createServerRegion } from '../../server/serverRegion';
import { setEntityName } from '../../server/entityUtils';
import { encodeRegionSimple, encodeUpdateSimple } from '../updatePackets';
import { decodeUpdate } from '../../common/encoders/updateDecoder';
import { encodeMovement, decodeMovement } from '../../common/movementUtils';
import { Action, ChatType, EntityPlayerState, EntityState, MessageType, PlayerStatus, TileType, UpdateFlags } from '../../common/interfaces';
import { mockClient, serverEntity } from '../mocks';

// ag-sockets 4.7.0 on 7d7ced4. Game methods are binary, admin messages and promise replies use JSON.
const game = createClientOptions(GameServer, GameClient, { hash: 1729 });
const admin = createClientOptions(AdminServer, AdminClient, { hash: 1729 });
const hooks = { writing() { }, sending() { }, done() { } };

function endpoint(read: MethodDef[], write: MethodDef[]) {
	return new PacketHandler(getNames(read), getNames(write), createBinaryWriter(), createHandlers(getBinary(write), getBinary(read)), {});
}

function replay(
	options: ClientOptions, to: 'server' | 'client', method: string, args: any[], frame: string, specialId?: number
) {
	const read = options[to];
	const write = options[to === 'server' ? 'client' : 'server'];
	const id = specialId === undefined ? getNames(read).indexOf(method) : specialId;
	const captured = frame[0] === '[' ? frame : new Uint8Array(Buffer.from(frame, 'hex'));
	let encoded: string | Uint8Array | undefined;
	endpoint(write, read).send(data => encoded = data, method, id, args, true, hooks);
	expect(encoded, method).deep.equal(captured);

	let decoded: any[] = [];
	const callbacks = { [method]: (...values: any[]) => decoded.push(values) };
	endpoint(read, write).recv(captured, callbacks, callbacks);
	expect(decoded, method).deep.equal([specialId === undefined ? args : args.slice(1)]);
	return decoded[0];
}

describe('Socket compatibility with 7d7ced4', () => {
	it('keeps method IDs, field widths, options and server-only limits', () => {
		const expected = JSON.parse(readFileSync(pathTo('src', 'tests', 'compatibility', 'socket-methods.json'), 'utf8'));
		// Preserve the historical fixture and verify the append-only editor contract separately.
		expected.ServerActions.methods.push(['mapEditor', { promise: true, rateLimit: '6/s', serverRateLimit: '8/s', binary: [10] }]);
		expected.ClientActions.methods.push(['editorAccess', { binary: [10] }]);
		expected.ServerActions.methods.push(['modeCommand', { rateLimit: '8/s', serverRateLimit: '10/s', binary: [9] }]);
		expected.ServerActions.methods.push(['modeRequest', { promise: true, rateLimit: '8/s', serverRateLimit: '10/s', binary: [9] }]);
		if (DEVELOPMENT) {
			expected.ClientActions.methods.push(['scriptReport', { binary: [10] }]);
			const tile = expected.ServerActions.methods[22];
			expect(tile[0]).equal('changeTile');
			tile[1].rateLimit = tile[1].serverRateLimit = '1000/s';
		}
		expected.ClientActions.methods.push(['modeMessage', { binary: [9, 5, 9, 9] }]);
		function check(label: string, ctor: Function, handler: Function) {
			const methods = getMethods(ctor);
			expect(getMethodMetadata(handler)).undefined;
			expect(getSocketMetadata(handler)).undefined;
			expect(getSocketMetadata(ctor)).deep.equal(expected[label].socket);
			expect(methods.map(m => [m.name, m.options])).deep.equal(expected[label].methods);
			for (const method of methods) expect(handler.prototype[method.name], method.name).a('function');
		}
		check('ServerActions', GameServer, ServerActions);
		check('ClientActions', GameClient, ClientActions);
		check('AdminServerActions', AdminServer, AdminServerActions);
		check('ClientAdminActions', AdminClient, ClientAdminActions);
		for (const method of game.server) {
			if (typeof method !== 'string') expect(method[1]).not.have.property('serverRateLimit');
		}
	});

	it('rejects missing and stale API headers before running the account or join handler', () => {
		const next = stub();
		const json = stub();
		const status = stub().returns({ json });
		const send = (value?: string) => {
			const get = stub();
			get.withArgs('api-version').returns(value);
			hash({ get } as any, { status } as any, next);
		};
		send();
		send(HASH + '-stale');
		assert.notCalled(next);
		assert.calledTwice(status);
		assert.alwaysCalledWithExactly(status, 400);
		assert.alwaysCalledWithExactly(json, { error: 'Invalid version' });
		send(HASH);
		assert.calledOnce(next);
	});

	it('echoes the socket version from the page while preserving other request parameters', () => {
		for (const options of [game, admin]) {
			const encoded = writeBinary(writer => writeObject(writer, { ...options, requestParams: { test: '1' } }));
			const decoded = decodeSocketOptions(encoded);
			expect(decoded.hash).equal(1729);
			expect(decoded.requestParams).deep.equal({ test: '1', stamp: 1729 });
		}
	});

	it('offers only a closing hook for a stale or ambiguous stamp and invalidates the token', () => {
		const disconnect = stub();
		const client = { id: 1, isConnected: true, disconnect };
		const check = (url: string) => rejectStaleSocket({ ...client, originalRequest: { url, headers: {} } });
		expect(STAMP).a('number');
		expect(check('/ws?stamp=' + STAMP)).undefined;
		assert.notCalled(disconnect);
		for (const url of ['/ws', '/ws?stamp=old', '/ws?stamp=' + (STAMP + 1), '/ws?stamp=' + STAMP + '&stamp=old']) {
			const rejected = check(url)!;
			expect(Object.keys(rejected)).deep.equal(['connected']);
			rejected.connected();
			assert.calledOnce(disconnect);
			assert.calledWithExactly(disconnect, false, true);
			disconnect.resetHistory();
		}
	});

	it('replays camera, movement and UTF-8 whisper frames', () => {
		const camera = { x: 400, y: 260, w: 641, h: 360 };
		replay(game, 'server', 'updateCamera', [400, 260, 641, 360], '14000001900000010402810168');
		const movement = encodeMovement(23.125, 18.5, 4, EntityState.FacingRight, 123456, camera);
		const [a, b, c, d, e] = replay(game, 'server', 'move', movement, '15c930012e59903bde1c279c160c610247ad66');
		expect(decodeMovement(a, b, c, d, e)).deep.equal({ x: 23.140625, y: 18.520833333333332, dir: 4, flags: 2, time: 123456, camera });
		replay(game, 'server', 'say', [0x10203040, 'Ping: привет!', ChatType.Whisper], '00102030401350696e673a20d0bfd180d0b8d0b2d0b5d182210a');
	});

	it('replays a subscription, filtered presence, movement, removals, tiles, and chat together', () => {
		const region = createServerRegion(1, 2);
		const owner = mockClient({ accountSettings: { status: PlayerStatus.Roleplay }, afk: true });
		const viewer = mockClient();
		const id = 0x10203040;
		const entity = serverEntity(id, 10.125, 20.5, 32, {
			vx: -0.125, vy: 2.5, state: EntityState.PonySitting, options: { toy: 5, expr: 123 }, client: owner,
			encryptedInfoSafe: Uint8Array.of(1, 2, 3), crc: 0xbaa8,
		});
		setEntityName(entity, 'Mira');
		entity.nameBad = true;
		region.entities.push(entity, serverEntity(9, 10, 20, 8, { client: mockClient({ shadowed: true }) }));
		const visible = encodeRegionSimple(region, viewer);
		viewer.hides.add(owner.accountId);
		const hidden = encodeRegionSimple(region, viewer);
		const prefix = '00010002077710203040014401ecff0014003000208203746f79a50465787072217bbaa803010203044d697261';
		const suffix = '00000000020101';
		expect(Buffer.from(hidden).toString('hex')).equal(prefix + '02' + suffix);
		expect(decodeUpdate(hidden).updates[0].playerState).equal(EntityPlayerState.Hidden);

		region.entityUpdates.push({
			entity, flags: UpdateFlags.Position | UpdateFlags.SwitchRegion | UpdateFlags.Action | UpdateFlags.PlayerState,
			x: 11.125, y: 22.5, vx: 1, vy: -2.5, options: undefined, action: Action.Sneeze, playerState: EntityPlayerState.Friend,
		});
		region.entityRemoves.push(0xfedcba98, 765);
		region.tileUpdates.push({ x: 1, y: 2, type: TileType.Stone });
		const delta = encodeUpdateSimple(region);
		const frame = '070203040135' + prefix + '28' + suffix + '80000126' +
			'000100020c87102030400164021c0800ec00300504000002fedcba98000002fd0101020a80000110203040024f4b00';
		const args = replay(game, 'client', 'update', [[3, 4], [visible], null, [delta], [[id, 'OK', MessageType.Chat]]], frame);
		const snapshot = decodeUpdate(args[1][0]);
		expect(snapshot.updates).length(1);
		expect(snapshot.updates[0]).include({ id, name: 'Mira', filterName: true, crc: 0xbaa8, playerState: 40, type: 32 });
		expect(snapshot.updates[0].info).deep.equal(Uint8Array.of(1, 2, 3));
		expect(snapshot.tileData).deep.equal(Uint8Array.of(1, 1));
		const changes = decodeUpdate(args[3][0]);
		expect(changes.updates[0]).include({ id, x: 11.125, y: 22.5, vx: 1, vy: -2.5, action: 5, playerState: 4, switchRegion: true });
		expect(changes.removes).deep.equal([0xfedcba98, 765]);
		expect(changes.tiles).deep.equal([{ x: 1, y: 2, type: 10 }]);
	});

	it('preserves request and reply IDs and both admin directions', () => {
		replay(game, 'server', 'getInvites', [], '08');
		replay(game, 'client', '*resolve:getInvites', [8, 1, []], '[254,8,1,[]]', 254);
		replay(game, 'client', '*reject:getInvites', [8, 1, 'rate limit exceeded'], '[253,8,1,"rate limit exceeded"]', 253);
		replay(admin, 'server', 'subscribe', ['accounts', 'example-id'], '[3,"accounts","example-id"]');
		replay(admin, 'client', 'updates', [[{ type: 'accounts', id: 'example-id', update: { name: 'Mira' } }]],
			'[0,[{"type":"accounts","id":"example-id","update":{"name":"Mira"}}]]');
	});

	it('rejects truncated movement and unknown binary methods before dispatch', () => {
		const server = endpoint(game.server, game.client);
		let calls = 0;
		const callbacks = { move() { calls++; } };
		expect(() => server.recv(Uint8Array.of(21, 0), callbacks, {})).to.throw();
		expect(() => server.recv(Uint8Array.of(252), callbacks, {})).to.throw();
		expect(calls).equal(0);
		expect(() => decodeUpdate(Uint8Array.of(0, 1, 0, 2, 0, 1))).to.throw();
	});
});
