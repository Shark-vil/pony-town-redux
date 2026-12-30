import { stubClass, resetStubMethods } from '../lib';
import { NgZone } from '@angular/core';
import { encodeString } from 'ag-sockets/dist/utf8';
import { BehaviorSubject, Subject } from 'rxjs';
import { expect } from 'chai';
import { stub, assert, SinonStub } from 'sinon';
import {
	MessageType, FriendStatusFlags, PlayerStatus, Action, PartyFlags, NotificationFlags, LeaveReason, TileType, Weather,
	InfoFlags
} from '../../common/interfaces';
import { Pony } from '../../client/interfaces';
import { createPony } from '../../client/pony';
import * as handlers from '../../client/handlers';
import { pony } from '../../common/entities';
import { ClientActions } from '../../client/clientActions';
import { EditorAccess } from '../../common/mapEditor';
import { ScriptReport } from '../../common/scriptReport';
import { ClientSocketService, GameService } from '../../components/services/gameService';
import { PonyTownGame } from '../../client/game';
import { mock, entity, mockSubject, MockSubject } from '../mocks';
import { encodeUpdateSimple } from '../updatePackets';
import { ServerActions } from '../../server/serverActions';
import { PaletteManager } from '../../graphics/paletteManager';
import { createCamera } from '../../common/camera';
import { commonPalettes } from '../../graphics/graphicsUtils';
import { Model } from '../../components/services/model';
import { createRegion } from '../../common/region';
import { addEntity, setRegion, createWorldMap } from '../../client/worldMap';
import { getTile } from '../../common/worldMap';
import { createServerRegion } from '../../server/serverRegion';
import { ServerRegion } from '../../server/serverInterfaces';

describe('ClientActions', () => {
	let zone: NgZone;
	let model = stubClass(Model);
	let gameService = stubClass(GameService);
	let server = stubClass(ServerActions);
	let game: PonyTownGame;
	let clientActions: ClientActions;
	let onMessage: MockSubject;
	let onPonyAddOrUpdate: MockSubject;

	beforeEach(() => {
		zone = { run: (f: any) => f() } as any;
		resetStubMethods(gameService, 'left', 'joined', 'disconnected', 'invalidVersion');
		resetStubMethods(server, 'action', 'getPonies', 'fixedPosition', 'actionParam2');
		resetStubMethods(model);
		onMessage = mockSubject();
		onPonyAddOrUpdate = mockSubject();
		game = mock(PonyTownGame);
		game.fallbackPonies = new Map();
		game.map = createWorldMap({ type: 0, flags: 0, regionsX: 2, regionsY: 2, defaultTile: TileType.None });
		setRegion(game.map, 0, 0, createRegion(0, 0));
		game.camera = createCamera();
		game.notifications = [];
		game.send = f => f(server);
		game.apply = f => f();
		game.onMessage = onMessage as any;
		game.onPonyAddOrUpdate = onPonyAddOrUpdate as any;
		game.onPartyUpdate = new Subject();
		game.chatCommands = new BehaviorSubject<string[]>([]);
		game.mapEditorAccess = new BehaviorSubject<EditorAccess | null>(null);
		game.paletteManager = new PaletteManager();
		game.onActionsUpdate = new Subject();
		game.webgl = { palettes: commonPalettes } as any;
		game.settings = {
			account: {},
		} as any;
		model.ponies = [];
		clientActions = new ClientActions(gameService as any, game, model as any, zone as any);
		game.socket = { client: clientActions } as ClientSocketService;
	});

	it('updates one script report and ignores feedback from a previous connection', () => {
		const dev = DEVELOPMENT;
		const info = stub(console, 'info');
		const warn = stub(console, 'warn');
		const error = stub(console, 'error');
		try {
			(global as any).DEVELOPMENT = true;
			const report: ScriptReport = {
				mode: 'expedition', revision: 2, active: 1, status: 'Compiling',
				diagnostics: [{ file: 'pine.ts', line: 4, column: 5, message: 'Review this rule.' }],
			};
			clientActions.scriptReport(report);
			expect(game.scriptReport).equal(report);
			expect(info.firstCall.args[0]).include('expedition #2 Compiling (active #1) src/ts/modes/expedition/server/rules/pine.ts:4:5');
			clientActions.scriptReport({ ...report, status: 'Warning', active: 2 });
			expect(game.scriptReport).include({ status: 'Warning', active: 2 });
			assert.calledOnce(warn);
			clientActions.scriptReport({ ...report, status: 'Error' });
			expect(game.scriptReport).include({ status: 'Error', active: 1 });
			expect(game.notifications).empty;
			clientActions.disconnected();
			game.socket = undefined;
			clientActions.scriptReport(report);
			assert.calledOnce(error);
			assert.calledOnce(info);
			expect(game.scriptReport).undefined;
		} finally {
			info.restore();
			warn.restore();
			error.restore();
			(global as any).DEVELOPMENT = dev;
		}
	});

	it('clears command access on disconnect', () => {
		clientActions.chatCommands(['help', 'map']);
		expect(game.chatCommands.value).eql(['help', 'map']);
		clientActions.disconnected();
		expect(game.chatCommands.value).eql([]);
	});

	it('can be created with defaults', () => {
		clientActions = new ClientActions(gameService as any, game, model as any, zone as any);
	});

	it('clears remote profiles on invisible presence and never reassigns zero chat IDs', () => {
		const changes = stub();
		game.onEntityIdUpdate = new Subject();
		game.onEntityIdUpdate.subscribe(changes);
		game.model = { friends: [], friends$: new Subject() } as any;
		game.select = stub();
		const online = {
			accountId: 'someone', status: FriendStatusFlags.Online, entityId: 3,
			location: 'House', presence: PlayerStatus.Busy,
		};
		clientActions.updateFriends([online], false);
		assert.notCalled(changes);
		game.selected = { fake: true, id: 3 } as Pony;
		clientActions.updateFriends([{
			accountId: online.accountId, status: FriendStatusFlags.None, entityId: 0,
			lastSeenAt: 1234, lastServer: 'Test',
		}], false);
		assert.calledWith(game.select as SinonStub, undefined);
		assert.calledWith(changes, { old: 3, new: 0 });
		expect(game.model.friends![0]).include({ location: undefined, presence: undefined, lastSeenAt: 1234, lastServer: 'Test' });
		clientActions.updateFriends([{ ...online, entityId: 5 }], false);
		assert.calledOnce(changes);
	});

	describe('connected()', () => {
		it('resets game player', () => {
			game.player = {} as any;

			clientActions.connected();

			expect(game.player).undefined;
		});

		it('resets game map', () => {
			game.map = {} as any;

			clientActions.connected();

			expect(game.map).not.undefined;
		});

		it('notifies game service', () => {
			clientActions.connected();

			assert.calledOnce(gameService.joined);
		});

		it('notifies game', () => {
			const joined = stub(game, 'joined');

			clientActions.connected();

			assert.calledOnce(joined);
		});

		it('sends info', () => {
			clientActions.connected();

			assert.calledWith(
				server.actionParam2, Action.Info, InfoFlags.SupportsWASM | InfoFlags.SupportsLetAndConst);
		});
	});

	it('reports a socket version mismatch without entering the world', () => {
		clientActions.invalidVersion();
		assert.calledOnce(gameService.invalidVersion);
		assert.notCalled(gameService.joined);
		assert.notCalled(server.actionParam2);
	});

	describe('disconnected()', () => {
		it('ignores a late close from the previous Play session', () => {
			const current = new ClientActions(gameService as any, game, model as any, zone as any);
			game.socket = { client: current } as ClientSocketService;
			game.loaded = true;
			game.playerId = 42;
			current.chatCommands(['help']);
			current.editorAccess({
				server: 'demo', map: 'main', instance: 'public', key: 'target', revision: 2,
				manage: false, edit: true, bind: false, publish: false, rollback: false,
			});
			clientActions.editorAccess(null);
			const { width, height } = game.map;
			current.mapTest(width, height, new Uint8Array(width * height * 4));

			clientActions.disconnected();

			assert.notCalled(gameService.disconnected);
			expect(game.loaded).true;
			expect(game.playerId).equal(42);
			expect(game.minimap).not.undefined;
			expect(game.chatCommands.value).eql(['help']);
			expect(game.mapEditorAccess.value?.key).equal('target');
			current.disconnected();
			expect(game.mapEditorAccess.value).null;
			assert.calledOnce(gameService.disconnected);
			expect(game.minimap).undefined;
		});

		it('clears session state on release before the transport closes', () => {
			const disconnect = stub();
			game.socket!.disconnect = disconnect;
			game.settings.saving = stub();
			const stopHooves = stub();
			Object.assign(game, { input: { release: stub() }, audio: { stop: stub(), hooves: { stop: stopHooves } } });
			clientActions.chatCommands(['map']);
			game.playerId = 42;

			PonyTownGame.prototype.release.call(game);

			assert.calledOnce(disconnect);
			assert.calledOnce(stopHooves);
			expect(game.socket).undefined;
			expect(game.chatCommands.value).eql([]);
			expect(game.playerId).undefined;
			clientActions.disconnected();
			assert.notCalled(gameService.disconnected);
		});

		it('notifies game service', () => {
			clientActions.disconnected();

			assert.calledOnce(gameService.disconnected);
		});
	});

	describe('worldState()', () => {
		it('sets game state', () => {
			const state = {} as any;
			const setWorldState = stub(game, 'setWorldState');

			clientActions.worldState(state, true);

			assert.calledWith(setWorldState, state, true);
		});
	});

	describe('mapState()', () => {
		it('initializes game map', () => {
			game.map = undefined as any;

			clientActions.mapState(
				{ type: 0, flags: 0, regionsX: 1, regionsY: 2, defaultTile: TileType.Water },
				{ weather: Weather.None });

			expect(game.map).not.undefined;
			expect(game.map.regionsX).equal(1);
			expect(game.map.regionsY).equal(2);
			expect(game.map.defaultTile).equal(TileType.Water);
		});
	});

	it('accepts only complete minimaps of the current size and clears them on transition', () => {
		const { width, height } = game.map;
		const data = new Uint8Array(width * height * 4);
		clientActions.mapTest(width / 2, height * 2, data);
		clientActions.mapTest(width, height, data.subarray(1));
		expect(game.minimap).undefined;

		clientActions.mapTest(width, height, data);
		expect(game.minimap!.visible).false;
		game.minimap!.visible = true;
		clientActions.mapTest(width, height, data);
		expect(game.minimap!.visible).true;
		clientActions.mapSwitching();
		expect(game.minimap).undefined;
		clientActions.mapTest(width, height, data);
		clientActions.disconnected();
		expect(game.minimap).undefined;
	});

	describe('myEntity()', () => {
		it('sets player fields', () => {
			clientActions.myEntity(123, 'name', 'info', 'charid', 456);

			expect(game.playerId).equal(123);
			expect(game.playerName).equal('name');
			expect(game.playerInfo).equal('info');
			expect(game.playerCRC).equal(456);
		});

		it('updates self flag for party members', () => {
			game.party = {
				leaderId: 0,
				members: [
					{ id: 321, leader: false, offline: false, pending: false, pony: {} as any, self: true },
					{ id: 123, leader: false, offline: false, pending: false, pony: {} as any, self: false },
				],
			};

			clientActions.myEntity(123, '', '', '', 0);

			expect(game.party.members[0].self).false;
			expect(game.party.members[1].self).true;
		});
	});

	it('uses the new camera for nearby chat before the first frame after a north crop', () => {
		game.messageQueue = [];
		Object.assign(game.camera, { w: 320, h: 220, y: 192, actualY: 192 });
		const neighbor = createPony(456, 0, undefined, commonPalettes.defaultPalette, game.paletteManager);
		Object.assign(neighbor, { x: 4, y: 5, name: 'Neighbor' });
		addEntity(game.map, neighbor);
		PonyTownGame.prototype.setPlayer.call(game, entity(123, 3, 5, pony.type) as Pony);
		clientActions.update([], [], null, [], [[456, 'Hello', MessageType.Chat]]);
		expect(game.messageQueue.map(m => m.message)).eql(['Hello']);
	});

	describe('updateRegions()', () => {
		let handleUpdateEntity: SinonStub<any>;
		let handleSays: SinonStub<any>;
		let region: ServerRegion;

		beforeEach(() => {
			region = createServerRegion(1, 2);
			handleSays = stub(handlers, 'handleSays');
			handleUpdateEntity = stub(handlers, 'handleUpdateEntity');
		});

		afterEach(() => {
			handleSays.restore();
			handleUpdateEntity.restore();
		});

		it('does nothing for empty update list', () => {
			const emptyUpdate = encodeUpdateSimple(region);

			clientActions.update([], [], null, [emptyUpdate], []);
		});

		it('dispatches a region delta in wire order and rejects truncation before applying it', () => {
			// The 7d7ced4 update fixture addressed to the loaded region at (0, 0).
			const data = Buffer.from('000000000c87102030400164021c0800ec00300504000002fedcba98000002fd0101020a8000', 'hex');
			const remove = stub(handlers, 'handleRemoveEntity');
			try {
				expect(() => clientActions.update([], [], null, [data.slice(0, 26)], [])).to.throw();
				assert.notCalled(handleUpdateEntity);
				assert.notCalled(remove);
				expect(getTile(game.map, 1, 2)).equal(TileType.Dirt);

				clientActions.update([], [], null, [data], [[765, 'OK', MessageType.Chat]]);
				assert.calledOnce(handleUpdateEntity);
				expect(handleUpdateEntity.firstCall.args[1]).include({
					id: 0x10203040, x: 11.125, y: 22.5, vx: 1, vy: -2.5, switchRegion: true, playerState: 4,
				});
				assert.calledTwice(remove);
				expect(remove.firstCall.args[1]).equal(0xfedcba98);
				expect(remove.secondCall.args[1]).equal(765);
				expect(getTile(game.map, 1, 2)).equal(TileType.Stone);
				assert.callOrder(handleUpdateEntity, remove, handleSays);
			} finally {
				remove.restore();
			}
		});

		it('updates map tiles', () => {
			region.x = region.y = 0;
			region.tileUpdates.push({ x: 1, y: 2, type: 3 }, { x: 3, y: 2, type: 1 });
			const data = encodeUpdateSimple(region);

			clientActions.update([], [], null, [data], []);

			expect(getTile(game.map, 1, 2)).equal(3);
			expect(getTile(game.map, 3, 2)).equal(1);
		});

		it('calls handleSays for each entry', () => {
			clientActions.update([], [], null, [], [[1, 'foo', MessageType.Chat], [2, 'var', MessageType.Party]]);

			assert.calledTwice(handleSays);
			assert.calledWith(handleSays, game, 1, 'foo', MessageType.Chat);
			assert.calledWith(handleSays, game, 2, 'var', MessageType.Party);
		});
	});

	describe('fixPosition()', () => {
		it('updates player position', () => {
			game.player = {} as any;

			clientActions.fixPosition(123, 456, true);

			expect(game.player!.x).equal(123);
			expect(game.player!.y).equal(456);
		});

		it('sends fixed position message back to server', () => {
			clientActions.fixPosition(123, 456, true);

			assert.calledOnce(server.fixedPosition);
		});

		it('does nothing if no player', () => {
			game.player = undefined;

			clientActions.fixPosition(123, 456, true);
		});
	});

	describe('left()', () => {
		it('resets game player', () => {
			game.player = {} as any;

			clientActions.left(LeaveReason.None);

			expect(game.player).undefined;
		});

		it('resets game map', () => {
			game.map = {} as any;

			clientActions.left(LeaveReason.None);

			expect(game.map).not.undefined;
		});

		it('notifies game service', () => {
			clientActions.left(LeaveReason.Swearing);

			assert.calledWith(gameService.left, 'clientActions.left', LeaveReason.Swearing);
		});
	});

	describe('addNotification()', () => {
		it('adds notification to game', () => {
			const e = entity(456, 0, 0, pony.type, { ponyState: {} } as any);
			addEntity(game.map, e);

			clientActions.addNotification(123, 456, 'name', 'test', 'note', NotificationFlags.Ok);

			expect(game.notifications).eql([
				{ id: 123, message: 'test', note: 'note', flags: NotificationFlags.Ok, entityId: 456, pony: e }
			]);
		});

		it('sets pony to offline pony if no pony is provided', () => {
			const pony = game.offlinePony = { offlinePony: true } as any;

			clientActions.addNotification(123, 0, 'name', 'test', 'note', NotificationFlags.Ok);

			expect(game.notifications).eql([
				{ id: 123, message: 'test', note: 'note', flags: NotificationFlags.Ok, entityId: 0, pony }
			]);
		});

		it('sets pony to supporter pony if supporter pony flag is set', () => {
			const pony = game.supporterPony = { supporterPony: true } as any;

			clientActions.addNotification(123, 0, 'name', 'test', 'note', NotificationFlags.Supporter);

			expect(game.notifications).eql([
				{ id: 123, message: 'test', note: 'note', flags: NotificationFlags.Supporter, entityId: 0, pony }
			]);
		});
	});

	describe('removeNotification()', () => {
		it('removes notification with given id', () => {
			game.notifications.push({ id: 123 } as any);

			clientActions.removeNotification(123);

			expect(game.notifications).eql([]);
		});

		it('removes notification in digest cycle', () => {
			const run = stub(zone, 'run');

			clientActions.removeNotification(123);

			assert.calledOnce(run);
		});
	});

	describe('updateSelection()', () => {
		it('selects new entity', () => {
			const newPony = entity(456, 0, 0, pony.type, { ponyState: {} } as any);
			game.selected = entity(123) as Pony;
			addEntity(game.map, newPony);
			const select = stub(game, 'select');

			clientActions.updateSelection(123, 456);

			assert.calledWith(select, newPony as any);
		});

		it('does nothing if selected ID is not current ID', () => {
			const select = stub(game, 'select');

			clientActions.updateSelection(123, 456);

			assert.notCalled(select);
		});
	});

	describe('updateParty()', () => {
		it('clears party if passed undefined', () => {
			game.party = {} as any;

			clientActions.updateParty(undefined);

			expect(game.party).undefined;
		});

		it('clears party if passed empty list', () => {
			game.party = {} as any;

			clientActions.updateParty([]);

			expect(game.party).undefined;
		});

		it('updates party', () => {
			clientActions.updateParty([
				[123, PartyFlags.Leader],
			]);

			expect(game.party).eql({
				leaderId: 123,
				members: [
					{ id: 123, leader: true, offline: false, pending: false, pony: undefined, self: false },
				],
			});
		});

		it('gets missing pony info from server', () => {
			clientActions.updateParty([
				[123, PartyFlags.Leader],
			]);

			assert.calledWithMatch(server.getPonies, [123]);
		});
	});

	describe('ponies()', () => {
		it('does nothing for empty list', () => {
			clientActions.updatePonies([]);
		});

		it('updates party pony', () => {
			game.party = {
				leaderId: 0,
				members: [
					{ id: 123, pony: undefined, leader: true, pending: false, offline: false, self: false },
				],
			};

			clientActions.updatePonies([
				[123, {}, encodeString('foo')!, new Uint8Array([1, 2, 3]), 0, false],
			]);

			expect(game.party.members[0].pony).not.undefined;
		});
	});
});
