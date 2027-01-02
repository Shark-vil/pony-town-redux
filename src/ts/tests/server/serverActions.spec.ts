import { stubClass, stubFromInstance, resetStubMethods } from '../lib';
import { createIslandMap } from '../../server/maps/islandMap';
import { town } from '../../server/maps/town';
import { expect } from 'chai';
import { stub, assert, spy, SinonSpy, SinonFakeTimers, useFakeTimers, SinonStub } from 'sinon';
import { range } from 'lodash';
import { getWriterBuffer } from 'ag-sockets';
import { encodeString } from 'ag-sockets/dist/utf8';
import {
	ChatType, TileType, Action, FriendStatusFlags, PlayerAction, ModAction, Eye, Muzzle, SelectFlags, InfoFlags,
	typingIndicatorMessage, MessageType, MapFlags, EntityState
} from '../../common/interfaces';
import { createBoxOfLanterns } from '../../server/controllerUtils';
import { boxFruits, hammer, lanternOn, placeableEntities, triggerBoat } from '../../common/entities';
import { CharacterState, GameServerSettings } from '../../common/adminInterfaces';
import { ServerConfig } from '../../server/adminInterfaces';
import { IClient, AccountService, MapUsage } from '../../server/serverInterfaces';
import { ServerActions } from '../../server/serverActions';
import { World } from '../../server/world';
import { setTile, createServerMap, refreshBuilding } from '../../server/serverMap';
import { PartyService } from '../../server/services/party';
import { NotificationService } from '../../server/services/notification';
import { HidingService } from '../../server/services/hiding';
import { mockClient, serverEntity } from '../mocks';
import { createCharacterState } from '../../server/playerUtils';
import { CounterService } from '../../server/services/counter';
import { createExpression } from '../../client/clientUtils';
import { encodeExpression } from '../../common/encoders/expressionEncoder';
import { SupporterInvitesService } from '../../server/services/supporterInvites';
import { createCamera } from '../../common/camera';
import { FriendsService } from '../../server/services/friends';
import * as db from '../../server/db';
import { computeFriendsCRC } from '../../common/utils';
import * as playerUtils from '../../server/playerUtils';

describe('ServerActions', () => {
	let accountService = stubFromInstance<AccountService>({
		update() { },
		updateAccount() { },
		updateSettings() { },
		updateCharacterState() { }
	});
	let notifications = stubClass(NotificationService);
	let partyService = stubClass(PartyService);
	let hiding = stubClass(HidingService);
	let friends = stubClass(FriendsService);
	let states = stubClass<CounterService<CharacterState>>(CounterService);
	let teleports = stubClass<CounterService<void>>(CounterService);
	let supporterInvites = stubClass(SupporterInvitesService);
	let client: IClient;
	let world: World;
	let serverActions: ServerActions;
	let settings: GameServerSettings;
	let server: ServerConfig;
	let ignorePlayer: SinonSpy;
	let findClientByEntityId: SinonStub;
	let say: SinonSpy;
	let move: SinonSpy;
	let execAction: SinonStub;

	beforeEach(() => {
		resetStubMethods(accountService, 'update', 'updateSettings');
		resetStubMethods(notifications, 'acceptNotification', 'rejectNotification');
		resetStubMethods(partyService, 'invite', 'remove', 'promoteLeader');
		resetStubMethods(hiding, 'requestUnhideAll', 'requestHide');
		resetStubMethods(friends, 'add', 'remove', 'removeByAccountId');
		resetStubMethods(teleports);

		execAction = stub(playerUtils, 'execAction');
		client = mockClient();
		world = new World(
			{ flags: { friends: true } } as any, town, { partyChanged: { subscribe() { } } } as any, {} as any, {} as any,
			{} as any, () => ({}), {} as any, {} as any);
		const map = createServerMap('', 0, 1, 1);
		client.map = map;
		world.maps.push(map);
		settings = {};
		server = { flags: {} } as any;
		ignorePlayer = spy();
		findClientByEntityId = stub();
		say = spy();
		move = spy();

		serverActions = new ServerActions(
			client, world, notifications, partyService as any, supporterInvites as any, () => settings, server, say,
			move, hiding as any, states as any, accountService, ignorePlayer,
			findClientByEntityId, friends as any);
	});

	afterEach(() => {
		execAction.restore();
	});

	describe('connected()', () => {
		// TODO: ...
	});

	describe('disconnected()', () => {
		let clock: SinonFakeTimers;
		let playtime: SinonStub;

		beforeEach(() => {
			resetStubMethods(accountService, 'updateAccount', 'updateCharacterState');
			resetStubMethods(states, 'add');
			resetStubMethods(partyService, 'clientDisconnected');
			resetStubMethods(friends, 'clientDisconnected');
			playtime = stub(db, 'updateAccount').resolves();
			clock = useFakeTimers();
		});

		afterEach(() => {
			playtime.restore();
			clock.restore();
		});

		it('preserves a saved island and active account when a queued connection closes', async () => {
			client.pony.id = 0;
			client.characterState = { map: 'island', x: 5, y: 6 };
			client.map = createServerMap('main', 0, 1, 1);
			serverActions.connected();
			expect(world.joinQueue).to.include(client);
			await serverActions.disconnected();
			expect(world.joinQueue).empty;
			expect(client.offline).true;
			assert.notCalled(states.add);
			assert.notCalled(accountService.updateCharacterState);
			assert.notCalled(accountService.updateAccount);
			assert.notCalled(playtime);
			assert.notCalled(partyService.clientDisconnected);
			assert.notCalled(friends.clientDisconnected);
			world.joinClientToQueue(client);
			expect(world.joinQueue).empty;
		});

		it('sets client offline flag to true', () => {
			serverActions.disconnected();

			expect(client.offline).true;
		});

		it('leaves client from world', () => {
			const leaveClient = stub(world, 'leaveClient');

			serverActions.disconnected();

			assert.calledWith(leaveClient, client);
		});

		it('notifies party service', () => {
			serverActions.disconnected();

			assert.calledWith(partyService.clientDisconnected, client);
		});

		it('keeps the previous public timestamp and server on a hidden disconnect', () => {
			client.accountSettings.hidden = true;
			serverActions.disconnected();
			assert.calledWith(accountService.updateAccount, client.accountId, { lastVisit: new Date(0), state: undefined });
		});

		it('updates last visit', () => {
			clock.setSystemTime(1234);

			serverActions.disconnected();

			assert.calledWith(accountService.updateAccount, client.accountId, {
				lastVisit: new Date(1234), state: undefined, lastOnline: new Date(1234), lastVisibleServer: server.name,
			});
		});

		it('updates character state', () => {
			client.pony.x = 123;
			client.pony.y = 321;

			serverActions.disconnected();

			assert.calledWith(
				accountService.updateCharacterState, client.characterId, createCharacterState(client.pony, client.map));
		});

		it('adds state to counter service', () => {
			client.pony.x = 123;
			client.pony.y = 321;

			serverActions.disconnected();

			assert.calledWithMatch(states.add, client.characterId, { x: 123, y: 321 });
		});

		it('logs client leaving', () => {
			const systemLog = stub(client.reporter, 'systemLog');
			server.id = 'server_id';
			clock.setSystemTime(12 * 1000);
			client.connectedTime = 0;

			serverActions.disconnected();

			assert.calledWith(systemLog, 'left [server_id] (disconnected) (12s)');
		});
	});

	describe('say()', () => {
		it('calls chatSay', async () => {
			serverActions.say(0, 'hello', ChatType.Say);

			assert.calledWith(say, client, 'hello', ChatType.Say, undefined, settings);
		});

		it('sends typing indicator start using message type', () => {
			serverActions.typing(0, MessageType.Chat, true);

			assert.calledWith(say, client, typingIndicatorMessage, ChatType.Say, undefined, settings);
		});

		it('sends typing indicator dismiss using message type', () => {
			serverActions.typing(0, MessageType.Chat, false);

			assert.calledWith(say, client, '.', ChatType.Say, undefined, settings);
		});

		it('throws if message is not a string', () => {
			expect(() => serverActions.say(0, {} as any, ChatType.Say)).throw('Not a string (text)');
			expect(() => serverActions.say(0, 123 as any, ChatType.Say)).throw('Not a string (text)');
			expect(() => serverActions.say(0, null as any, ChatType.Say)).throw('Not a string (text)');
		});

		it('throws if type is not a number', () => {
			expect(() => serverActions.say(0, 'test', {} as any)).throw('Not a number (chatType)');
			expect(() => serverActions.say(0, 'test', '1' as any)).throw('Not a number (chatType)');
			expect(() => serverActions.say(0, 'test', null as any)).throw('Not a number (chatType)');
		});
	});

	describe('select()', () => {
		it('does not retain another instance through a rejected prop selection', () => {
			const other = createServerMap('', 0, 1, 1);
			world.maps.push(other);
			const prop = world.addEntity(serverEntity(0, 1, 1, 2), other);
			serverActions.select(prop.id, SelectFlags.FetchInfo);
			expect(client.selected).undefined;
		});

		it('sets selected entity', () => {
			const entity = serverEntity(1);
			stub(world, 'getEntityById').withArgs(123).returns(entity);

			serverActions.select(123, SelectFlags.FetchEx);

			expect(client.selected).equal(entity);
		});

		it('sets selected entity from other sources', () => {
			const entity = { id: 123 };
			findClientByEntityId.withArgs(client, 123).returns({ pony: entity });
			stub(world, 'getEntityById').returns(undefined);

			serverActions.select(123, SelectFlags.FetchEx);

			expect(client.selected).equal(entity);
		});

		it('sends extra data for selected entity', () => {
			const entity = serverEntity(1, 0, 0, 0, { client: {} as any, extraOptions: { foo: 5 } });
			stub(world, 'getEntityById').withArgs(123).returns(entity);

			serverActions.select(123, SelectFlags.FetchEx);

			expect(Array.from(getWriterBuffer(client.updateQueue)))
				.eql([2, 0, 32, 0, 0, 0, 1, 129, 3, 102, 111, 111, 165]);
		});

		it('does not send extra data for selected entity if fetch flag is false', () => {
			const entity = serverEntity(1, 0, 0, 0, { client: {} as any, extraOptions: { foo: 5 } });
			stub(world, 'getEntityById').withArgs(123).returns(entity);

			serverActions.select(123, SelectFlags.None);

			expect(Array.from(getWriterBuffer(client.updateQueue))).eql([]);
		});

		it('sends extra mod data for selected entity', () => {
			const entity = serverEntity(1, 0, 0, 0, {
				client: {
					accountId: '12345678901234567890aa',
					account: {
						name: 'foobar',
						shadow: 0,
						mute: -1,
						note: 'bar'
					}
				} as any
			});
			stub(world, 'getEntityById').withArgs(123).returns(entity);
			client.isMod = true;

			serverActions.select(123, SelectFlags.FetchEx);

			expect(Array.from(getWriterBuffer(client.updateQueue))).eql([
				2, 0, 32, 0, 0, 0, 1, 129, 7, 109, 111, 100, 73, 110, 102, 111, 134, 6, 115, 104, 97, 100, 111,
				119, 0, 4, 109, 117, 116, 101, 69, 112, 101, 114, 109, 97, 4, 110, 111, 116, 101, 67, 98, 97,
				114, 8, 99, 111, 117, 110, 116, 101, 114, 115, 128, 7, 99, 111, 117, 110, 116, 114, 121, 0, 7,
				97, 99, 99, 111, 117, 110, 116, 76, 102, 111, 111, 98, 97, 114, 32, 91, 48, 97, 97, 93
			]);
		});
	});

	describe('interact()', () => {
		beforeEach(() => {
			client.isConnected = true;
			world.clientsByAccount.set(client.accountId, client);
		});

		it('ignores a stale click after travel between two instances of the same map', () => {
			const first = createServerMap('island', 0, 1, 1);
			const second = createServerMap('island', 0, 1, 1);
			world.maps.push(first, second);
			client.map = first;
			const interact = stub();
			const target = world.addEntity(serverEntity(0, 1, 1, 2, { interact, interactRange: 4 }), first);
			serverActions.interact(target.id);
			client.map = second;
			serverActions.interact(target.id);
			assert.calledOnce(interact);
		});

		it('checks range before native item callbacks and built-in actions', () => {
			client.map = createServerMap('main', 0, 3, 1);
			world.maps.push(client.map);
			Object.assign(client.pony, { x: 1, y: 1, options: {} });
			const fruits = world.addEntity(boxFruits(16, 1), client.map);
			const box = world.addEntity(createBoxOfLanterns(18, 1), client.map);
			serverActions.interact(fruits.id);
			const fruit = client.pony.options!.hold;
			serverActions.interact(box.id);
			expect([fruit, client.pony.options!.hold]).eql([undefined, undefined]);
			client.pony.x = 14;
			serverActions.interact(box.id);
			expect(client.pony.options!.hold).undefined;
			client.pony.x = 14.03125;
			serverActions.interact(box.id);
			expect(client.pony.options!.hold).equal(lanternOn.type);
			client.pony.x = 1;
			serverActions.interact(box.id);
			expect(client.pony.options!.hold).equal(lanternOn.type);
			client.pony.x = 17;
			serverActions.interact(box.id);
			expect(client.pony.options!.hold).undefined;
			serverActions.interact(fruits.id);
			expect(client.pony.options!.hold).a('number');
		});

		it('uses the island return trigger only from the boat, even with its current entity ID', () => {
			const mainland = createServerMap('main', 0, 2, 1);
			client.map = createIslandMap(world, false);
			world.maps.push(mainland, client.map);
			const trigger = client.map.regions.flatMap(r => r.entities).find(e => e.type === triggerBoat.type)!;
			const travel = stub(world, 'switchToMap');
			Object.assign(client.pony, { x: 27, y: 25 });
			serverActions.interact(trigger.id);
			assert.notCalled(travel);
			Object.assign(client.pony, { x: trigger.x, y: trigger.y });
			serverActions.interact(trigger.id);
			assert.calledOnce(travel);
			expect(travel.firstCall.args[1]).equal(mainland);
		});

		it('only routes a click from the active session after the map loads', () => {
			const interact = stub();
			const entity = world.addEntity(serverEntity(0, 1, 1, 2, { interact }), client.map);
			client.loading = true;
			serverActions.interact(entity.id);
			client.loading = false;
			serverActions.interact(entity.id);
			assert.calledOnceWithExactly(interact, entity, client);

			world.clientsByAccount.set(client.accountId, mockClient({ accountId: client.accountId }));
			serverActions.interact(entity.id);
			assert.calledOnce(interact);
		});

		it('updates last action', () => {
			client.lastPacket = 0;

			serverActions.interact(123);

			expect(client.lastPacket).not.equal(0);
		});

		it('throws on not a number', () => {
			expect(() => serverActions.interact('foo' as any)).throw('Not a number (entityId)');
		});
	});

	describe('use()', () => {
		// TODO: ...
	});

	describe('action()', () => {
		it('calls unhideAll on hiding service', () => {
			serverActions.action(Action.UnhideAllHiddenPlayers);

			assert.calledWith(hiding.requestUnhideAll, client);
		});

		it('does nothing for KeepAlive action', () => {
			serverActions.action(Action.KeepAlive);

			assert.notCalled(execAction);
		});

		it('executes player action', () => {
			serverActions.action(Action.TurnHead);

			assert.calledWith(execAction, client, Action.TurnHead);
		});

		it('updates last action', () => {
			client.lastPacket = 0;

			serverActions.action(Action.Boop);

			expect(client.lastPacket).not.equal(0);
		});

		it('throws on not a number', () => {
			expect(() => serverActions.action('foo' as any)).throw('Not a number (action)');
		});
	});

	describe('actionParam()', () => {
		it('refreshes offline history on rejoin without revealing a hidden connection with the same roster', async () => {
			const friend = mockClient({ accountSettings: { hidden: true } });
			const accountId = friend.accountId;
			const record = {
				accountId, accountName: 'Friend', name: 'Last visible', nameBad: false, pony: undefined,
				lastSeenAt: 1234, lastServer: 'Test',
			};
			client.friends.add(accountId);
			world.clientsByAccount.set(accountId, friend);
			const first = stub(db, 'findFriends').resolves([record]);
			const update = stub(client, 'updateFriends');
			try {
				const crc = computeFriendsCRC([accountId]);
				serverActions.actionParam(Action.FriendsCRC, crc);
				await Promise.resolve();
				assert.calledOnce(update);
				expect(update.args[0][0][0]).include({
					accountId, entityId: 0, status: FriendStatusFlags.None, lastSeenAt: 1234, lastServer: 'Test',
				});
				expect(update.args[0][0][0]).not.have.property('location');
				serverActions.actionParam(Action.FriendsCRC, crc);
				assert.calledOnce(first);
			} finally {
				first.restore();
			}
		});

		it('equips only the requested unlocked toy, including the high bit', () => {
			client.account.state = { toys: 1 << 31 };
			client.pony.options = {};
			for (const id of [0, 1, 32.5, 64]) serverActions.actionParam(Action.DropToy, id);
			expect(client.pony.options.toy).undefined;
			serverActions.actionParam(Action.DropToy, 32);
			expect(client.pony.options.toy).equal(32);
		});

		it('places the selected furniture only with a hammer in the editable area', () => {
			const add = stub(world, 'addEntity');
			const item = { x: 2, y: 5, type: placeableEntities[3].type };
			const place = (params = item) => serverActions.actionParam(Action.PlaceEntity, params);
			client.map.editableArea = { x: 0, y: 3, w: 6, h: 4 };
			client.map.editableEntityLimit = 1;
			client.pony.options!.hold = hammer.type;
			place();
			client.map.flags = MapFlags.EditableEntities;
			client.map.usage = MapUsage.Party;
			client.map.instance = client.accountId;
			refreshBuilding(client.map);
			client.pony.options!.hold = 0;
			place();
			client.pony.options!.hold = hammer.type;
			place({ ...item, type: hammer.type });
			place({ ...item, x: NaN });
			place({ ...item, y: 2 });
			client.isSwitchingMap = true;
			place();
			assert.notCalled(add);

			client.isSwitchingMap = false;
			place();
			assert.calledOnce(add);
			expect(add.firstCall.args[0]).to.include(item);
			expect(add.firstCall.args[0].state & EntityState.Editable).to.equal(EntityState.Editable);
		});

		it('on RemoveFriend: calls friends.remove()', () => {
			const friend = mockClient();
			world.clientsByAccount.set('some_account_id', friend);

			serverActions.actionParam(Action.RemoveFriend, 'some_account_id');

			assert.calledWith(friends.remove, client, friend);
		});

		it('on RemoveFriend: calls friends.removeByAccountId() if cannot find client', () => {
			serverActions.actionParam(Action.RemoveFriend, 'some_account_id');

			assert.calledWith(friends.removeByAccountId, client, 'some_account_id');
		});
	});

	describe('actionParam2()', () => {
		it('on Info: update client flags', () => {
			serverActions.actionParam2(Action.Info, InfoFlags.SupportsWASM | InfoFlags.SupportsLetAndConst);

			expect(client.supportsWasm).true;
			expect(client.supportsLetAndConst).true;
		});

		it('throws on invalid action', () => {
			expect(() => serverActions.actionParam2(99 as any, undefined)).throws('Invalid Action (99)');
		});
	});

	describe('expression()', () => {
		it('sets expression for player character', () => {
			const expression = createExpression(Eye.Angry, Eye.Closed, Muzzle.Blep);

			serverActions.expression(encodeExpression(expression));

			expect(client.pony.options!.expr).equal(encodeExpression(expression));
			expect(client.pony.exprPermanent).eql(expression);
		});

		it('updates last action', () => {
			client.lastPacket = 0;

			serverActions.expression(0);

			expect(client.lastPacket).not.equal(0);
		});

		it('throws on not a number', () => {
			expect(() => serverActions.expression('foo' as any)).throw('Not a number (expression)');
		});
	});

	describe('playerAction()', () => {
		let clock: SinonFakeTimers;

		beforeEach(() => {
			clock = useFakeTimers();
		});

		afterEach(() => clock.restore());

		it('ignores player', () => {
			const target = mockClient();
			stub(world, 'getClientByEntityId').withArgs(123).returns(target);

			serverActions.playerAction(123, PlayerAction.Ignore, undefined);

			assert.calledWith(ignorePlayer, client, target, true);
		});

		it('unignores player', () => {
			const target = mockClient();
			stub(world, 'getClientByEntityId').withArgs(123).returns(target);

			serverActions.playerAction(123, PlayerAction.Unignore, undefined);

			assert.calledWith(ignorePlayer, client, target, false);
		});

		it('invites player to party', () => {
			const target = mockClient();
			stub(world, 'getClientByEntityId').withArgs(123).returns(target);

			serverActions.playerAction(123, PlayerAction.InviteToParty, undefined);

			assert.calledWith(partyService.invite, client, target);
		});

		it('removes player from party', () => {
			const target = mockClient();
			stub(world, 'getClientByEntityId').withArgs(123).returns(target);

			serverActions.playerAction(123, PlayerAction.RemoveFromParty, undefined);

			assert.calledWith(partyService.remove, client, target);
		});

		it('promotes player to party leader', () => {
			const target = mockClient();
			stub(world, 'getClientByEntityId').withArgs(123).returns(target);

			serverActions.playerAction(123, PlayerAction.PromotePartyLeader, undefined);

			assert.calledWith(partyService.promoteLeader, client, target);
		});

		it('accepts a 15 minute hide and never treats malformed durations as permanent', () => {
			const target = mockClient();
			stub(world, 'getClientByEntityId').withArgs(123).returns(target);
			serverActions.playerAction(123, PlayerAction.HidePlayer, undefined);
			serverActions.playerAction(123, PlayerAction.HidePlayer, -1);
			serverActions.playerAction(123, PlayerAction.HidePlayer, 900000);
			assert.calledOnce(hiding.requestHide);
			assert.calledWith(hiding.requestHide, client, target, 900000);
		});

		it('hides player', () => {
			const target = mockClient();
			stub(world, 'getClientByEntityId').withArgs(123).returns(target);

			serverActions.playerAction(123, PlayerAction.HidePlayer, 12345678);

			assert.calledWith(hiding.requestHide, client, target, 12345678);
		});

		it('invites player to supporters', () => {
			const target = mockClient();
			stub(world, 'getClientByEntityId').withArgs(123).returns(target);

			serverActions.playerAction(123, PlayerAction.InviteToSupporterServers, undefined);

			assert.calledWith(supporterInvites.requestInvite, client, target);
		});

		it('updates last action', () => {
			stub(world, 'getClientByEntityId').returns({} as any);
			client.lastPacket = 0;
			clock.setSystemTime(123);

			serverActions.playerAction(1, PlayerAction.InviteToParty, undefined);

			expect(client.lastPacket).equal(123);
		});

		it('logs warning if cannot find target player', () => {
			const warnLog = stub(client.reporter, 'warnLog');

			serverActions.playerAction(1, PlayerAction.Ignore, undefined);

			assert.calledOnce(warnLog);
		});

		it('AddFriend: calls friends.add()', () => {
			const target = mockClient();
			stub(world, 'getClientByEntityId').returns(target);

			serverActions.playerAction(1, PlayerAction.AddFriend, undefined);

			assert.calledWith(friends.add, client, target);
		});

		it('RemoveFriend: calls friends.remove()', () => {
			const target = mockClient();
			stub(world, 'getClientByEntityId').returns(target);

			serverActions.playerAction(1, PlayerAction.RemoveFriend, undefined);

			assert.calledWith(friends.remove, client, target);
		});

		it('throws on entityId not a number', () => {
			expect(() => serverActions.playerAction('foo' as any, PlayerAction.Ignore, undefined))
				.throw('Not a number (entityId)');
		});

		it('throws on action not a number', () => {
			expect(() => serverActions.playerAction(1, 'foo' as any, undefined))
				.throw('Not a number (action)');
		});

		it('throws on invalid action', () => {
			stub(world, 'getClientByEntityId').returns({} as any);

			expect(() => serverActions.playerAction(1, 999 as PlayerAction, undefined))
				.throw('Invalid player action (undefined) [999]');
		});
	});

	describe('leaveParty()', () => {
		it('removes client from party', () => {
			const leader = {} as any;
			client.party = { id: '', clients: [leader, client], leader, pending: [] };

			serverActions.leaveParty();

			assert.calledWith(partyService.remove, leader, client);
		});

		it('does nothing if not in a party', () => {
			serverActions.leaveParty();

			assert.notCalled(partyService.remove);
		});

		it('updates last action', () => {
			client.lastPacket = 0;

			serverActions.leaveParty();

			expect(client.lastPacket).not.equal(0);
		});
	});

	describe('otherAction()', () => {
		let target: IClient;
		let clock: SinonFakeTimers;
		let getClientByEntityId: SinonStub<any>;

		beforeEach(() => {
			clock = useFakeTimers();
			clock.setSystemTime(123456);
			target = mockClient();
			getClientByEntityId = stub(world, 'getClientByEntityId').withArgs(222).returns(target);
			client.account.roles = ['admin'];
			client.account.name = 'Acc';
			client.character.name = 'Char';
			client.isMod = true;
		});

		afterEach(() => {
			clock.restore();
		});

		it('reports target client', async () => {
			const system = stub(target.reporter, 'system');

			await serverActions.otherAction(222, ModAction.Report, 0);

			assert.calledWith(system, 'Reported by Acc');
		});

		it('mutes target client', async () => {
			const system = stub(target.reporter, 'system');

			await serverActions.otherAction(222, ModAction.Mute, -1);

			assert.calledWith(system, 'Muted by Acc');
			assert.calledWith(accountService.update, target.accountId, { mute: -1 });
		});

		it('mutes target client for given amount of time', async () => {
			const system = stub(target.reporter, 'system');

			await serverActions.otherAction(222, ModAction.Mute, 123);

			assert.calledWith(system, 'Muted for (a few seconds) by Acc');
			assert.calledWith(accountService.update, target.accountId, { mute: Date.now() + 123 });
		});

		it('unmutes target client', async () => {
			const system = stub(target.reporter, 'system');

			await serverActions.otherAction(222, ModAction.Mute, 0);

			assert.calledWith(system, 'Unmuted by Acc');
			assert.calledWith(accountService.update, target.accountId, { mute: 0 });
		});

		it('shadows target client', async () => {
			const system = stub(target.reporter, 'system');

			await serverActions.otherAction(222, ModAction.Shadow, -1);

			assert.calledWith(system, 'Shadowed by Acc');
			assert.calledWith(accountService.update, target.accountId, { shadow: -1 });
		});

		it('shadows target client for given amount of time', async () => {
			const system = stub(target.reporter, 'system');

			await serverActions.otherAction(222, ModAction.Shadow, 123);

			assert.calledWith(system, 'Shadowed for (a few seconds) by Acc');
			assert.calledWith(accountService.update, target.accountId, { shadow: Date.now() + 123 });
		});

		it('unshadows target client', async () => {
			const system = stub(target.reporter, 'system');

			await serverActions.otherAction(222, ModAction.Shadow, 0);

			assert.calledWith(system, 'Unshadowed by Acc');
			assert.calledWith(accountService.update, target.accountId, { shadow: 0 });
		});

		it('updates last action', async () => {
			client.lastPacket = 0;
			clock.tick(1000);

			await serverActions.otherAction(222, 1, 1);

			expect(client.lastPacket).not.equal(0);
		});

		it('rejects on missing client', async () => {
			await expect(serverActions.otherAction(111, ModAction.Report, 0)).rejectedWith('Client does not exist (Report)');
		});

		it('rejects on non admin user', async () => {
			client.account.roles = [];
			client.isMod = false;

			await expect(serverActions.otherAction(111, ModAction.Report, 0)).rejectedWith('Action not allowed (Report)');
		});

		it('disconnectes on non admin user', async () => {
			client.account.roles = [];
			client.isMod = false;
			const disconnect = stub(client, 'disconnect');

			try {
				await serverActions.otherAction(111, ModAction.Report, 0);
			} catch  { }

			assert.calledWith(disconnect, true, true);
		});

		it('rejects on action on self', async () => {
			getClientByEntityId.withArgs(1).returns(client);

			await expect(serverActions.otherAction(1, ModAction.Report, 0)).rejectedWith('Cannot perform action on self (Report)');
		});

		it('rejects on invalid action', async () => {
			await expect(serverActions.otherAction(222, 123 as ModAction, 0)).rejectedWith('Invalid mod action (123)');
		});

		it('rejects on entityId not a number', async () => {
			await expect(serverActions.otherAction('foo' as any, 1, 1)).rejectedWith('Not a number (entityId)');
		});

		it('rejects on action not a number', async () => {
			await expect(serverActions.otherAction(1, 'foo' as any, 1)).rejectedWith('Not a number (action)');
		});

		it('rejects on param not a number', async () => {
			await expect(serverActions.otherAction(1, 1, 'foo' as any)).rejectedWith('Not a number (param)');
		});
	});

	describe('setNote()', () => {
		it('updates last action', async () => {
			const other = mockClient();
			other.accountId = 'dlfhigdh';
			client.lastPacket = 0;
			client.account.roles = ['mod'];
			client.isMod = true;
			stub(world, 'getClientByEntityId').withArgs(1).returns(other);

			await serverActions.setNote(1, 'foo');

			expect(client.lastPacket).not.equal(0);
		});

		it('updates account note', async () => {
			const other = mockClient();
			other.accountId = 'gooboo';
			client.account.roles = ['mod'];
			client.isMod = true;
			stub(world, 'getClientByEntityId').withArgs(1).returns(other);

			await serverActions.setNote(1, 'foo');

			assert.calledWithMatch(accountService.update, 'gooboo', { note: 'foo' });
		});

		it('throws if user is not a mod', async () => {
			const other = mockClient();
			other.accountId = 'gooboo';
			stub(world, 'getClientByEntityId').withArgs(1).returns(other);

			await expect(serverActions.setNote(1, 'foo')).rejectedWith('Action not allowed (setNote)');
		});

		it('throws on not a number', async () => {
			await expect(serverActions.setNote('foo' as any, 'foo')).rejectedWith('Not a number (entityId)');
		});

		it('throws on not a string', async () => {
			await expect(serverActions.setNote(1, 5 as any)).rejectedWith('Not a string (text)');
		});
	});

	describe('saveSettings()', () => {
		it('updates last action', () => {
			accountService.updateSettings.resolves();
			client.lastPacket = 0;

			serverActions.saveSettings({});

			expect(client.lastPacket).not.equal(0);
		});

		it('updates account settings', () => {
			accountService.updateSettings.resolves();
			const settings = {};

			serverActions.saveSettings(settings);

			assert.calledWith(accountService.updateSettings, client.account, settings);
		});
	});

	describe('acceptNotification()', () => {
		it('accepts notification', () => {
			serverActions.acceptNotification(123);

			assert.calledWith(notifications.acceptNotification, client, 123);
		});

		it('updates last action', () => {
			client.lastPacket = 0;

			serverActions.acceptNotification(123);

			expect(client.lastPacket).not.equal(0);
		});

		it('throws on not a number', () => {
			expect(() => serverActions.acceptNotification('foo' as any)).throw('Not a number (id)');
		});
	});

	describe('rejectNotification()', () => {
		it('rejects notification', () => {
			serverActions.rejectNotification(123);

			assert.calledWith(notifications.rejectNotification, client, 123);
		});

		it('updates last action', () => {
			client.lastPacket = 0;

			serverActions.rejectNotification(123);

			expect(client.lastPacket).not.equal(0);
		});

		it('throws on not a number', () => {
			expect(() => serverActions.rejectNotification('foo' as any)).throw('Not a number (id)');
		});
	});

	describe('getPonies()', () => {
		it('sends ponies to client', () => {
			const updatePonies = stub(client, 'updatePonies');
			const name1 = encodeString('foo')!;
			const name2 = encodeString('bar')!;
			const name3 = encodeString('xxx')!;
			const info1 = new Uint8Array([1, 2, 3]);
			const info2 = new Uint8Array([4, 5, 6]);
			const info3 = new Uint8Array([7, 8, 9]);
			client.party = {
				clients: [
					mockClient({ pony: { id: 1, options: {}, encodedName: name1, encryptedInfoSafe: info1 } }),
					mockClient({ pony: { id: 2, options: {}, encodedName: name2, encryptedInfoSafe: info2 } }),
					mockClient({ pony: { id: 3, options: {}, encodedName: name3, encryptedInfoSafe: info3 } }),
				],
			} as any;

			serverActions.getPonies([1, 2]);

			assert.calledWithMatch(updatePonies, [
				[1, {}, name1, info1, 0, false],
				[2, {}, name2, info2, 0, false],
			]);
		});

		it('does nothing if not in party', () => {
			const updatePonies = stub(client, 'updatePonies');

			serverActions.getPonies([1, 2]);

			assert.notCalled(updatePonies);
		});

		it('does nothing if ids is null or empty', () => {
			const updatePonies = stub(client, 'updatePonies');

			serverActions.getPonies(null as any);
			serverActions.getPonies([]);

			assert.notCalled(updatePonies);
		});

		it('does nothing if requesting too many ponies', () => {
			const updatePonies = stub(client, 'updatePonies');

			serverActions.getPonies(range(20));

			assert.notCalled(updatePonies);
		});
	});

	describe('loaded()', () => {
		it('sets ignoreUpdates flag to false', () => {
			client.loading = true;

			serverActions.loaded();

			expect(client.loading).false;
		});
	});

	describe('fixedPosition()', () => {
		it('sets fixing position flag to false', () => {
			client.fixingPosition = true;

			serverActions.fixedPosition();

			expect(client.fixingPosition).false;
		});
	});

	it('denies owner teleport from an ordinary account before changing the world', async () => {
		world.featureFlags.localDebug = true;
		Object.assign(client, { isConnected: true, isMod: false });
		client.account.roles = [];
		const { map, pony: { x, y } } = client;
		const result = await serverActions.localDebug({ action: 'tp', x: 6, y: 4 });
		expect(result).include({ ok: false, code: 'denied' });
		expect(client.map).equal(map);
		expect(client.pony).include({ x, y });
		assert.notCalled(move);
	});

	describe('updateCamera()', () => {
		let clock: SinonFakeTimers;

		beforeEach(() => {
			clock = useFakeTimers();
		});

		afterEach(() => {
			clock.restore();
		});

		it('sets up camera', () => {
			serverActions.updateCamera(1, 2, 3, 4);

			expect(client.camera).eql({ ...createCamera(), x: 1, y: 2, w: 64, h: 64 });
		});

		it('updates last action', () => {
			client.lastPacket = 0;
			clock.setSystemTime(123);

			serverActions.updateCamera(0, 0, 0, 0);

			expect(client.lastPacket).equal(123);
		});

		it('throws on "a" not a number', () => {
			expect(() => serverActions.updateCamera('foo' as any, 0, 0, 0)).throw('Not a number (x)');
		});

		it('throws on "b" not a number', () => {
			expect(() => serverActions.updateCamera(0, 'foo' as any, 0, 0)).throw('Not a number (y)');
		});

		it('throws on "c" not a number', () => {
			expect(() => serverActions.updateCamera(0, 0, 'foo' as any, 0)).throw('Not a number (width)');
		});

		it('throws on "d" not a number', () => {
			expect(() => serverActions.updateCamera(0, 0, 0, 'foo' as any)).throw('Not a number (height)');
		});
	});

	describe('update()', () => {
		let clock: SinonFakeTimers;

		beforeEach(() => {
			clock = useFakeTimers();
		});

		afterEach(() => {
			clock.restore();
		});

		it('rejects non-finite motion fields before changing the client or moving the pony', () => {
			client.lastPacket = 77;
			for (const value of [NaN, Infinity, -Infinity]) {
				expect(() => serverActions.move(1, 2, 3, 4, value)).throw('Not a number (e)');
			}
			assert.notCalled(move);
			expect(client.lastPacket).equal(77);
		});

		it('calls move', () => {
			serverActions.move(1, 2, 3, 4, 5);

			assert.calledWith(move, client, 0, 1, 2, 3, 4, 5);
		});

		it('updates last action', () => {
			client.lastPacket = 0;
			clock.setSystemTime(123);

			serverActions.move(0, 0, 0, 0, 0);

			expect(client.lastPacket).equal(123);
		});

		it('throws on "a" not a number', () => {
			expect(() => serverActions.move('foo' as any, 0, 0, 0, 0)).throw('Not a number (a)');
		});

		it('throws on "b" not a number', () => {
			expect(() => serverActions.move(0, 'foo' as any, 0, 0, 0)).throw('Not a number (b)');
		});

		it('throws on "c" not a number', () => {
			expect(() => serverActions.move(0, 0, 'foo' as any, 0, 0)).throw('Not a number (c)');
		});

		it('throws on "d" not a number', () => {
			expect(() => serverActions.move(0, 0, 0, 'foo' as any, 0)).throw('Not a number (d)');
		});

		it('throws on "e" not a number', () => {
			expect(() => serverActions.move(0, 0, 0, 0, 'foo' as any)).throw('Not a number (e)');
		});
	});

	describe('changeTile()', () => {
		beforeEach(() => client.map.flags = MapFlags.EdibleGrass);

		it('discards grass changes while the next map is loading', () => {
			setTile(client.map, 1, 2, TileType.Dirt);
			const change = stub(world, 'setTile');
			client.loading = true;
			serverActions.changeTile(1, 2, TileType.Grass);
			assert.notCalled(change);
		});

		it('does not expose grass painting on a map without the gameplay action', () => {
			client.map.flags = MapFlags.None;
			setTile(client.map, 1, 2, TileType.Dirt);
			const change = stub(world, 'setTile');
			serverActions.changeTile(1, 2, TileType.Grass);
			assert.notCalled(change);
		});

		it('sets tile', () => {
			setTile(client.map, 1, 2, TileType.Dirt);
			const setTileStub = stub(world, 'setTile');

			serverActions.changeTile(1, 2, TileType.Dirt);

			assert.calledWith(setTileStub, client.map, 1, 2, TileType.Dirt);
		});

		it('does not grant arbitrary terrain changes to moderators', () => {
			const setTile = stub(world, 'setTile');
			client.isMod = true;

			serverActions.changeTile(1, 2, TileType.Wood);

			assert.notCalled(setTile);
		});

		it('does not set tile if shadowed', () => {
			setTile(client.map, 1, 2, TileType.Dirt);
			const setTileStub = stub(world, 'setTile');
			client.shadowed = true;

			serverActions.changeTile(1, 2, TileType.Dirt);

			assert.notCalled(setTileStub);
		});

		it('sends update to client if shadowed', () => {
			setTile(client.map, 1, 2, TileType.Dirt);
			client.shadowed = true;

			serverActions.changeTile(1, 2, TileType.Dirt);

			expect(getWriterBuffer(client.updateQueue)).eql(new Uint8Array([4, 0, 1, 0, 2, 1]));
		});

		it('does nothing if invalid tile type', () => {
			setTile(client.map, 1, 2, TileType.Dirt);
			const setTileStub = stub(world, 'setTile');

			serverActions.changeTile(1, 2, 999 as TileType);

			assert.notCalled(setTileStub);
			expect(getWriterBuffer(client.updateQueue)).eql(new Uint8Array([]));
		});

		it('rejects the unrestricted moderator wall shortcut', () => {
			setTile(client.map, 1, 2, TileType.Dirt);
			client.account.roles = ['mod'];
			client.isMod = true;
			const toggleWall = stub(world, 'toggleWall');

			serverActions.changeTile(1, 2, TileType.WallH);
			serverActions.changeTile(3, 4, TileType.WallV);

			assert.notCalled(toggleWall);
		});

		it('does not toggle wall for non moderators', () => {
			setTile(client.map, 1, 2, TileType.Dirt);
			const toggleWall = stub(world, 'toggleWall');

			serverActions.changeTile(1, 2, TileType.WallH);

			assert.notCalled(toggleWall);
		});

		it('updates last action', () => {
			client.lastPacket = 0;

			serverActions.changeTile(0, 0, TileType.Dirt);

			expect(client.lastPacket).not.equal(0);
		});

		it('throws on "x" not a number', () => {
			expect(() => serverActions.changeTile('foo' as any, 0, TileType.Dirt)).throw('Not a number (x)');
		});

		it('throws on "y" not a number', () => {
			expect(() => serverActions.changeTile(0, 'foo' as any, TileType.Dirt)).throw('Not a number (y)');
		});

		it('throws on "type" not a number', () => {
			expect(() => serverActions.changeTile(0, 0, 'foo' as any)).throw('Not a number (type)');
		});
	});

	describe('leave()', () => {
		it('notifies client', () => {
			const left = stub(client, 'left');

			serverActions.leave();

			assert.calledOnce(left);
		});
	});

	it('reserves the legacy editor slot without addressing live entities', () => {
		client.isMod = true;
		server.flags.editor = true;
		const add = stub(world, 'addEntity');
		const get = stub(world, 'getEntityById');
		const paint = stub(world, 'setTile');
		serverActions.editorAction({ type: 'place', x: 0, y: 0, entity: 'apple' });
		serverActions.editorAction({ type: 'move', entities: [{ id: 23, x: 0, y: 0 }] });
		serverActions.editorAction({ type: 'remove', entities: [23] });
		serverActions.editorAction({ type: 'tile', x: 0, y: 0, tile: TileType.Wood, size: 3 });
		assert.notCalled(add);
		assert.notCalled(get);
		assert.notCalled(paint);
	});
});
