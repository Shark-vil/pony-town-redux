import { Socket, Method, SocketServer, Bin, getMethods } from 'ag-sockets';
import {
	PartyRequest, PartyPermission, PlayerAction, ModAction, ChatType, PonyData, IServerActions, TileType, Action, EditorAction, Entity,
	EntityOrPonyOptions, LeaveReason, SupporterInvite, InfoFlags, AccountSettings, FriendStatusFlags,
	SelectFlags, UpdateFlags, isValidModTile, isValidTile, MapFlags, EntityState, houseTiles, MAX_FLOOR_AREA,
	typingIndicatorMessage, MessageType, DebugRequest, DebugResult, MapType, WallStyle, WallStroke, Rect, MapSlotRequest, MapSlotResult, Season, autoEnvironment, mapSeasons, mapTimes, BuildSound
} from '../common/interfaces';
import { CharacterState, ServerConfig } from '../common/adminInterfaces';
import { PARTY_LIMIT, OFFLINE_PONY, TILE_CHANGE_RANGE, MIN_HIDE_TIME, MAX_HIDE_TIME, PONY_TYPE, BUILD_WALL_LIMIT } from '../common/constants';
import { formatDuration, includes, clamp, hasFlag, distanceXY, computeFriendsCRC } from '../common/utils';
import { banMessage } from '../common/adminUtils';
import * as entities from '../common/entities';
import { IClient, IgnorePlayer, FindClientByEntityId, AccountService, GetSettings } from './serverInterfaces';
import { getModInfo } from './accountUtils';
import { NotificationService } from './services/notification';
import { PartyService, hasPartyPermission } from './services/party';
import { World, refreshMap, findClientByAccountId, findAllOnlineFriends, publishFriendPresence } from './world';
import { HidingService } from './services/hiding';
import {
	isHiddenBy, createCharacterState, interactWith, useHeldItem, setEntityExpression, getPlayerState, execAction,
	updateEntityPlayerState, holdToy, getCollectedToysList, holdItem, unholdItem
} from './playerUtils';
import { allEntities } from './api/account';
import { CounterService } from './services/counter';
import { decodeExpression, isCancellableExpression } from '../common/encoders/expressionEncoder';
import { updateEntity, updateEntityOptions, pushUpdateEntityToClient, pushUpdateTileToClient } from './entityUtils';
import { SupporterInvitesService } from './services/supporterInvites';
import { Move } from './move';
import { logger } from './logger';
import { findFriends, updateAccount } from './db';
import { Say, saySystem, sayToOthers } from './chat';
import { getTile } from '../common/worldMap';
import { updateRegion, getExpectedRegion } from './regionUtils';
import { WallController } from './controllers/wallController';
import { findEntities, isMapGuest, isTileLocked, ownsMapInstance, refreshBuilding, refreshIslandScenery, setTile, updateMapState } from './serverMap';
import { FriendsService, toFriendOnline, toFriendOffline } from './services/friends';
import { setupCamera } from '../common/camera';
import { swapCharacter } from './characterUtils';
import { isOutsideMap } from '../common/collision';
import { createAnEntity } from '../common/entities';
import { mockPaletteManager } from '../common/ponyInfo';
import { fitsBuildingArea, validFinish, floorFinishes, validWall, sameWall, plainWood } from '../common/buildMaterials';
import { getHour } from '../common/timeUtils';
import { LocalDebug } from './localDebug';
import { manageMapSlot } from './mapSlots';

interface AddedEntity {
	name: string;
	entities: Entity[];
}

const modActionNames = ['None', 'Report', 'Mute', 'Shadow', 'Kick', 'Ban'];
const playerActionNames = [
	'None',
	'Ignore',
	'Unignore',
	'InviteToParty',
	'RemoveFromParty',
	'PromotePartyLeader',
	'HidePlayer',
	'InviteToSupporterServers',
	'AddFriend',
	'RemoveFriend',
];

const editorAdded = new Map<string, AddedEntity[]>();
const debugRate = DEVELOPMENT ? '1000/s' : '';

function typingMessageTypeToChatType(type: MessageType) {
	switch (type) {
		case MessageType.Chat: return ChatType.Say;
		case MessageType.Party: return ChatType.Party;
		case MessageType.Thinking: return ChatType.Think;
		case MessageType.PartyThinking: return ChatType.PartyThink;
		case MessageType.Supporter1: return ChatType.Supporter1;
		case MessageType.Supporter2: return ChatType.Supporter2;
		case MessageType.Supporter3: return ChatType.Supporter3;
		case MessageType.Supporter4: return ChatType.Supporter4;
		case MessageType.Whisper:
		case MessageType.WhisperTo:
		case MessageType.WhisperAnnouncement:
		case MessageType.WhisperToAnnouncement:
			return ChatType.Whisper;
		default:
			return undefined;
	}
}

@Socket({
	id: 'game',
	debug: false,
	connectionTokens: true,
	pingInterval: 3000,
	connectionTimeout: 10000,
	reconnectTimeout: 500,
	transferLimit: 4000,
	perMessageDeflate: false,
	keepOriginalRequest: true,
})
export class ServerActions implements IServerActions, SocketServer {
	private debug?: LocalDebug;
	constructor(
		private readonly client: IClient,
		private readonly world: World,
		private readonly notificationService: NotificationService,
		private readonly partyService: PartyService,
		private readonly supporterInvites: SupporterInvitesService,
		private readonly getSettings: GetSettings,
		private readonly server: ServerConfig,
		private readonly chatSay: Say,
		private readonly moveFunc: Move,
		private readonly hiding: HidingService,
		private readonly states: CounterService<CharacterState>,
		private readonly accountService: AccountService,
		private readonly ignorePlayer: IgnorePlayer,
		private readonly findClientByEntityId: FindClientByEntityId,
		private readonly friends: FriendsService,
	) {
	}
	private get account() {
		return this.client.account;
	}
	private get pony() {
		return this.client.pony;
	}
	private get map() {
		return this.client.map;
	}
	connected() {
		this.client.connectedTime = Date.now();
		this.client.lastPacket = Date.now();
		this.client.loading = true;
		this.client.reporter.systemLog(`joined [${this.server.id}] as "${this.client.characterName}" [${this.client.ip}]`);

		if (DEVELOPMENT && /slow/.test(this.client.characterName)) {
			setTimeout(() => this.world.joinClientToQueue(this.client), 5000);
		} else {
			this.world.joinClientToQueue(this.client);
		}
	}
	async disconnected() {
		if (this.debug) this.debug.cancel();
		const state = createCharacterState(this.pony, this.client.map);
		const duration = Date.now() - this.client.connectedTime;
		const leaveReason = this.client.leaveReason || 'disconnected';

		if (this.client.logDisconnect) {
			logger.warn(`disconnected (${leaveReason}) account: ${this.client.account.name} [${this.client.accountId}]`);
		}

		this.client.offline = true;
		this.client.offlineAt = new Date();
		this.client.reporter.systemLog(`left [${this.server.id}] (${leaveReason}) (${formatDuration(duration)})`);
		const visible = !this.client.accountSettings.hidden && !this.client.shadowed;
		if (visible) {
			this.account.lastOnline = this.client.offlineAt;
			this.account.lastVisibleServer = this.server.name;
		}
		this.world.leaveClient(this.client);
		this.partyService.clientDisconnected(this.client);
		this.friends.clientDisconnected(this.client);
		this.states.add(this.client.characterId, state);

		await Promise.all([
			this.accountService.updateAccount(this.client.accountId, {
				lastVisit: this.client.offlineAt, state: this.account.state,
				...(visible ? { lastOnline: this.client.offlineAt, lastVisibleServer: this.server.name } : {}),
			}),
			this.accountService.updateCharacterState(this.client.characterId, state),
			// increment playtime (stored in seconds in counters.playtime)
			updateAccount(this.client.accountId, { $inc: { ['counters.playtime']: Math.round(duration / 1000) } }).catch(() => { /* ignore update errors */ }),
		]);
	}
	@Method({ rateLimit: '2/s', binary: [Bin.U32, Bin.Str, Bin.U8] })
	say(entityId: number, text: string, chatType: ChatType) {
		validateNumber(entityId, 'entityId');
		validateString(text, 'text');
		validateNumber(chatType, 'chatType');
		this.updateLastAction();

		if (this.client.isSwitchingMap)
			return;

		const target = entityId ? this.world.getEntityById(entityId) : undefined;
		this.chatSay(this.client, text, chatType, target && target.client, this.getSettings());
	}
	@Method({ rateLimit: '6/s', binary: [Bin.U32, Bin.U8, Bin.Bool] })
	typing(entityId: number, type: MessageType, active: boolean) {
		validateNumber(entityId, 'entityId');
		validateNumber(type, 'type');
		this.updateLastAction();

		if (this.client.isSwitchingMap)
			return;

		const target = entityId ? this.world.getEntityById(entityId) : undefined;
		const chatType = typingMessageTypeToChatType(type);

		if (chatType !== undefined) {
			this.chatSay(this.client, active ? typingIndicatorMessage : '.', chatType, target && target.client, this.getSettings());
		} else {
			sayToOthers(this.client, active ? typingIndicatorMessage : '.', type, target && target.client, this.getSettings(), true);
		}
	}
	@Method({ rateLimit: '3/s', binary: [Bin.U32, Bin.U8] })
	select(entityId: number, flags: SelectFlags) {
		validateNumber(entityId, 'entityId');
		this.updateLastAction();

		if (this.client.isSwitchingMap)
			return;

		const entity = entityId === 0 ? undefined : (this.world.getEntityById(entityId) || this.getEntityFromClients(entityId));
		const mod = this.client.isMod;
		this.client.selected = entity;

		if (entity && entity.client && entity !== this.client.pony) {
			if (flags) {
				const baseOptions: Partial<EntityOrPonyOptions> = mod ? { modInfo: getModInfo(entity.client) } : {};
				const modalOption = entity.options && ('modal' in entity.options)
					? { modal: !!(entity.options as any).modal }
					: {};
				const options = { ...baseOptions, ...entity.extraOptions, ...modalOption };

				if (hasFlag(flags, SelectFlags.FetchInfo)) {
					const playerState = getPlayerState(this.client, entity);
					const flags = UpdateFlags.Options | UpdateFlags.Name | UpdateFlags.Info | UpdateFlags.PlayerState;
					pushUpdateEntityToClient(this.client, { entity, flags, options, playerState });
				} else if (hasFlag(flags, SelectFlags.FetchEx) || mod) {
					pushUpdateEntityToClient(this.client, { entity, flags: UpdateFlags.Options, options });
				}
			}
		} else if (entityId) {
			this.client.updateSelection(entityId, 0);
		}
	}
	@Method({ rateLimit: '10/s', serverRateLimit: '20/s', binary: [Bin.U32] })
	interact(entityId: number) {
		validateNumber(entityId, 'entityId');
		this.updateLastAction();

		if (this.client.isSwitchingMap)
			return;

		interactWith(this.client, this.world.getEntityById(entityId));
	}
	@Method({ rateLimit: '2/s', binary: [] })
	use() {
		this.updateLastAction();

		if (this.client.isSwitchingMap)
			return;

		useHeldItem(this.client);
	}
	@Method({ rateLimit: '3/s', serverRateLimit: '8/s', binary: [Bin.U8] })
	action(action: Action) {
		validateNumber(action, 'action');
		this.updateLastAction();

		switch (action) {
			case Action.PutAwayTool:
				if (!this.client.isSwitchingMap && hasFlag(this.map.flags, MapFlags.EditableEntities) &&
					[entities.hammer, entities.shovel, entities.saw, entities.broom].some(t => t.type === this.pony.options!.hold))
					unholdItem(this.pony);
				break;
			case Action.SwitchToBroom:
			case Action.SwitchToSaw:
				if (!this.client.isSwitchingMap && hasFlag(this.map.flags, MapFlags.EditableEntities))
					holdItem(this.pony, action === Action.SwitchToSaw ? entities.saw.type : entities.broom.type);
				break;
			case Action.UndoBuild:
			case Action.RedoBuild: {
				const history = this.map.buildHistory;
				if (!history || history.owner !== this.client.accountId || this.isHouseLocked()) return;

				if (action === Action.UndoBuild && history.cursor > 0) {
					history.edits[--history.cursor](false);
					this.client.buildSound(BuildSound.Undo);
				} else if (action === Action.RedoBuild && history.cursor < history.edits.length) {
					history.edits[history.cursor++](true);
				}
				refreshBuilding(this.map);
				break;
			}
			case Action.KeepAlive:
				break;
			case Action.UnhideAllHiddenPlayers:
				this.hiding.requestUnhideAll(this.client);
				break;
			default:
				if (this.client.isSwitchingMap)
					return;

				execAction(this.client, action, this.getSettings());
				break;
		}
	}
	@Method({ rateLimit: '2/s', serverRateLimit: '4/s', binary: [Bin.U8, Bin.Obj] })
	actionParam(action: Action, param: any) {
		validateNumber(action, 'action');

		switch (action) {
			case Action.CancelSupporterInvite:
				validateString(param, 'param');
				// TODO: ...
				break;
			case Action.SwapCharacter: {
				validateString(param, 'param');
				this.updateLastAction();
				swapCharacter(this.client, this.world, { account: this.client.account._id, _id: param })
					.catch(e => this.client.reporter.error(e));
				break;
			}
			case Action.BlockFriend:
				validateString(param, 'param');
				this.hiding.requestFriendBlock(this.client, param).catch(e => this.client.reporter.error(e));
				break;
			case Action.RemoveFriend: {
				validateString(param, 'param');
				this.updateLastAction();
				const target = findClientByAccountId(this.world, param);

				if (target) {
					this.friends.remove(this.client, target);
				} else {
					this.friends.removeByAccountId(this.client, param);
				}

				break;
			}
			case Action.FriendsCRC: {
				validateNumber(param, 'param');
				const crc = param >>> 0;

				// The roster checksum excludes last-seen times, which can change while in the menu.
				const initial = this.client.friendsCRC === undefined;
				if (initial) {
					this.client.friendsCRC = computeFriendsCRC(Array.from(this.client.friends.values()));
				}

				if (this.client.friendsCRC !== crc || (initial && this.client.friends.size)) {
					findFriends(this.client.accountId, true)
						.then(friends => {
							if (this.client.offline || this.client.friendsCRC === undefined) return;
							this.client.updateFriends(friends.map(f => {
								const client = findClientByAccountId(this.world, f.accountId);
								if (client && !client.accountSettings.hidden && !client.shadowed) return toFriendOnline(client);

								return {
									accountId: f.accountId,
									accountName: f.accountName,
									entityId: 0,
									status: FriendStatusFlags.None,
									lastSeenAt: f.lastSeenAt,
									lastServer: f.lastServer,
									name: f.name,
									nameBad: f.nameBad,
									info: f.pony,
								};
							}), true);
						})
						.catch(e => logger.error(e));
				}

				break;
			}
			case Action.ModalState: {
				if (typeof param !== 'boolean') {
					return;
				}

				updateEntityOptions(this.pony, { modal: param });

				for (const c of this.world.clients) {
					if (c !== this.client && c.selected && c.selected.id === this.pony.id) {
						pushUpdateEntityToClient(c, { entity: this.pony, flags: UpdateFlags.Options, options: { modal: param } });
					}
				}
				break;
			}
			case Action.BuildWall:
				this.buildWall(param);
				break;
			case Action.UseOwnMap: {
				const { client, map } = this;
				if (!client.party || client.loading || client.isSwitchingMap || !map.state.building ||
					!ownsMapInstance(map, client) || typeof param !== 'boolean' || param === !!client.useOwnMap) return;
				client.useOwnMap = param;
				refreshMap(this.world, client);
				break;
			}
			case Action.MapEnvironment: {
				const { map, client } = this;
				if (!param || !map.state.building || this.isHouseLocked() || client.loading ||
					isMapGuest(client)) return;
				const env = { ...(map.state.environment || autoEnvironment) };
				const { key, value } = param;
				if (key === 'season' && mapSeasons.includes(value)) env.season = value;
				else if (key === 'time' && Number.isInteger(value) && value >= 0 && value < mapTimes.length) {
					env.pausedAt = value === 5 ? (getHour(this.world.time) + 24) % 24 : 0;
					env.time = value;
				} else if (key === 'tall' && typeof value === 'boolean') env.tall = value;
				else return;
				updateMapState(map, { environment: env });
				break;
			}
			case Action.PaintFloor:
				this.paintArea(param);
				break;
			case Action.RemoveEntity: {
				validateNumber(param, 'param');
				this.updateLastAction();
				const { world, map } = this;
				const entity = this.editableEntity(param);
				if (entity && this.pony.options!.hold === entities.broom.type && !this.isHouseLocked()) {
					const key = entity.islandSceneryKey;
					const scenery = map.islandScenery;
					const remove = key && scenery ? (forward: boolean) => {
						if (forward) scenery.removed.add(key);
						else scenery.removed.delete(key);
						refreshIslandScenery(world, map);
					} : (forward: boolean) => forward ? world.removeEntity(entity, map) : world.addEntity(entity, map);
					remove(true);
					this.recordBuild(remove);
				}

				break;
			}
			case Action.PlaceEntity: {
				if (
					!param || typeof param !== 'object' || typeof param.x !== 'number' || typeof param.y !== 'number' ||
					typeof param.type !== 'number'
				) {
					return;
				}

				this.updateLastAction();

				const { x, y, type, moveId } = param;
				const { world, map } = this;
				const source = this.editableEntity(moveId);
				const item = entities.placeableEntities.find(item => item.type === type);

				if (
					this.client.isSwitchingMap || this.pony.options!.hold !== entities.hammer.type ||
					!Number.isFinite(x) || !Number.isFinite(y) || isOutsideMap(x, y, this.map) ||
					!item || (moveId !== undefined && (!source || source.islandSceneryKey)) ||
					!hasFlag(this.map.flags, MapFlags.EditableEntities)
				) {
					return saySystem(this.client, `Cannot place object`);
				}

				if (this.isHouseLocked()) {
					return saySystem(this.client, 'Editing is locked');
				}

				const previous = source && source.options && source.options.buildSeason;
				const season = param.buildSeason === undefined ? previous : param.buildSeason;
				if (season !== undefined && (!item.seasonal ||
					(season !== 0 && season !== Season.Summer && season !== Season.Winter && !(item.autumn && season === Season.Autumn)))) return;
				if (source && (season || undefined) !== previous &&
					(source.x !== x || source.y !== y || source.type !== type)) return;
				let rotated = false;
				if (source && source.type !== type) {
					const original = entities.placeableEntities.find(item => item.type === source.type);
					if (!original || x !== source.x || y !== source.y) return;
					if (original.rotatedType !== type && (!original.variant || original.variant !== item.variant)) return;
					rotated = original.rotatedType === type;
				}

				if (!source && (!map.state.building || map.state.building.objects >= map.editableEntityLimit)) {
					return saySystem(this.client, `Object limit reached`);
				}

				const old = source && source.options;
				const color = param.buildColor === undefined ? old && old.buildColor || 0 : param.buildColor;
				const direction = param.buildDirection === undefined ? old && old.buildDirection || 0 : param.buildDirection;
				if (!validFinish(item, color, direction)) return;
				if (source && (color !== (old && old.buildColor || 0) || direction !== (old && old.buildDirection || 0)) &&
					(source.x !== x || source.y !== y || source.type !== type)) return;
				const options: EntityOrPonyOptions = {};
				if (season) options.buildSeason = season;
				if (color) options.buildColor = color;
				if (direction) options.buildDirection = direction;
				const entity = createAnEntity(type, 0, x, y, options, mockPaletteManager, this.world);
				if (!fitsBuildingArea(map, entity)) return saySystem(this.client, 'Object must fit inside the building area and clear the entrance');
				entity.state |= EntityState.Editable;
				const replace = (forward: boolean) => {
					const remove = forward ? source : entity;
					const add = forward ? entity : source;
					if (remove) world.removeEntity(remove, map);
					if (add) world.addEntity(add, map);
				};
				replace(true);
				this.recordBuild(replace);
				if (!source || x !== source.x || y !== source.y) {
					this.client.buildSound(BuildSound.Place);
				} else if (rotated || direction !== (old && old.buildDirection || 0)) {
					this.client.buildSound(BuildSound.Rotate);
				}
				break;
			}
			case Action.DropToy: {
				validateNumber(param, 'param');
				this.updateLastAction();
				if (getCollectedToysList(this.client).includes(param)) holdToy(this.pony, param);
				break;
			}
			default:
				throw new Error(`Invalid Action (${action})`);
		}
	}
	@Method({ rateLimit: '10/s', serverRateLimit: '20/s', binary: [Bin.U8, Bin.Obj] })
	actionParam2(action: Action, param: any) {
		validateNumber(action, 'action');

		switch (action) {
			case Action.Info:
				validateNumber(param, 'param');
				this.client.incognito = hasFlag(param, InfoFlags.Incognito);
				this.client.supportsWasm = hasFlag(param, InfoFlags.SupportsWASM);
				this.client.supportsLetAndConst = hasFlag(param, InfoFlags.SupportsLetAndConst);
				break;
			case Action.RequestEntityInfo: {
				validateNumber(param, 'param');

				const entity = this.world.getEntityById(param | 0);

				if (entity && entity.client) {
					this.client.entityInfo(entity.id, entity.name || '', entity.crc || 0, !!entity.nameBad);
				}

				break;
			}
			default:
				throw new Error(`Invalid Action (${action})`);
		}
	}
	@Method({ promise: true, rateLimit: '1/s', binary: [] })
	async getInvites(): Promise<SupporterInvite[]> {
		return [
			{ id: 'a', info: OFFLINE_PONY, name: 'Offline Pony', active: true },
			{ id: 'b', info: OFFLINE_PONY, name: 'Fuzzy', active: true },
			{ id: 'c', info: OFFLINE_PONY, name: 'Molly', active: false },
		];
	}
	@Method({ rateLimit: '2/s', serverRateLimit: '4/s', binary: [Bin.U32] })
	expression(expression: number) {
		validateNumber(expression, 'expression');
		this.updateLastAction();

		const expr = decodeExpression(expression);
		const cancellable = !!expr && isCancellableExpression(expr);

		if (cancellable) {
			setEntityExpression(this.pony, expr, 0, true);
		} else {
			this.pony.exprPermanent = expr;
			setEntityExpression(this.pony, undefined, 0);
		}
	}
	@Method({ rateLimit: '3/s', binary: [Bin.U32, Bin.U8, Bin.Obj] })
	playerAction(entityId: number, action: PlayerAction, param: unknown) {
		validateNumber(entityId, 'entityId');
		validateNumber(action, 'action');
		this.updateLastAction();

		const target = this.getClientByEntityId(entityId);

		if (!target) {
			this.client.reporter.warnLog(`No client for: ${playerActionNames[action]} [${action}], id: ${entityId}`);
			return;
		}

		switch (action) {
			case PlayerAction.Ignore:
			case PlayerAction.Unignore:
				this.ignorePlayer(this.client, target, action === PlayerAction.Ignore);
				break;
			case PlayerAction.InviteToParty:
				this.partyService.invite(this.client, target);
				break;
			case PlayerAction.RemoveFromParty:
				this.partyService.remove(this.client, target);
				break;
			case PlayerAction.PromotePartyLeader:
				this.partyService.promoteLeader(this.client, target);
				break;
			case PlayerAction.HidePlayer:
				if (typeof param !== 'number' || !Number.isSafeInteger(param) || param < 0) return;
				const hideFor = param;
				if (hideFor === 0 && this.client.friends.has(target.accountId)) {
					this.hiding.requestFriendBlock(this.client, target.accountId).catch(e => this.client.reporter.error(e));
				} else if (hideFor === 0) {
					this.hiding.requestHide(this.client, target, 0);
				} else {
					this.hiding.requestHide(this.client, target, clamp(hideFor, MIN_HIDE_TIME, MAX_HIDE_TIME));
				}
				break;
			case PlayerAction.InviteToSupporterServers:
				this.supporterInvites.requestInvite(this.client, target);
				break;
			case PlayerAction.AddFriend:
				this.friends.add(this.client, target);
				break;
			case PlayerAction.RemoveFriend:
				this.friends.remove(this.client, target);
				break;
			default:
				throw new Error(`Invalid player action (${playerActionNames[action]}) [${action}]`);
		}
	}
	@Method({ rateLimit: '1/s', binary: [] })
	leaveParty() {
		this.updateLastAction();

		if (this.client.isSwitchingMap)
			return;

		if (this.client.party) {
			this.partyService.remove(this.client.party.leader, this.client);
		}
	}
	@Method({ promise: true, rateLimit: '10/s', binary: [Bin.U32, Bin.U8, Bin.I32] })
	async otherAction(entityId: number, action: ModAction, param: number) {
		validateNumber(entityId, 'entityId');
		validateNumber(action, 'action');
		validateNumber(param, 'param');
		this.updateLastAction();

		const target = this.getClientForModAction(entityId, modActionNames[action]);

		switch (action) {
			case ModAction.Report:
				await this.logModAction(target, 'Reported');
				break;
			case ModAction.Mute:
				await this.setBan(target, 'mute', param);
				break;
			case ModAction.Shadow:
				await this.setBan(target, 'shadow', param);
				break;
			case ModAction.Ban:
				await this.setBan(target, 'ban', -1);
				break;
			case ModAction.Kick:
				await this.world.kick(target, 'mod kick');
				break;
			default:
				throw new Error(`Invalid mod action (${action})`);
		}
	}
	private setBan(target: IClient, field: 'mute' | 'shadow' | 'ban', value: number) {
		const timeout = value > 0 ? Date.now() + value : value;
		this.logModAction(target, banMessage(field, timeout));
		return this.accountService.update(target.accountId, { [field]: timeout });
	}
	@Method({ promise: true, binary: [Bin.U32, Bin.Str] })
	async setNote(entityId: number, text: string) {
		validateNumber(entityId, 'entityId');
		validateString(text, 'text', true);
		this.updateLastAction();

		const client = this.getClientForModAction(entityId, 'setNote');
		await this.accountService.update(client.accountId, { note: text });
	}
	@Method({ rateLimit: '5/s', binary: [Bin.Obj] })
	async saveSettings(settings: AccountSettings) {
		this.updateLastAction();

		const wasHidden = !!this.client.accountSettings.hidden;
		const previous = this.client.accountSettings.status;
		await this.accountService.updateSettings(this.account, settings);
		this.client.accountSettings = { ...this.account.settings };
		this.client.reporter.systemLog(`Saved settings`);
		const isHidden = !!this.client.accountSettings.hidden;

		if (this.client.offline || this.client.shadowed) return;
		if (wasHidden !== isHidden) {
			const lastOnline = this.account.lastOnline = new Date();
			const lastVisibleServer = this.account.lastVisibleServer = this.server.name;
			const data = isHidden ? toFriendOffline(this.client) : toFriendOnline(this.client);
			for (const friend of findAllOnlineFriends(this.world, this.client)) {
				friend.updateFriends([data], false);
			}
			await this.accountService.updateAccount(this.client.accountId, { lastOnline, lastVisibleServer });
		} else if (!isHidden && previous !== this.client.accountSettings.status) {
			publishFriendPresence(this.world, this.client);
		} else {
			return;
		}

		const region = this.pony.region;
		const viewers = new Set(region && region.clients);
		for (const other of this.world.clients) {
			if (other.selected === this.pony) viewers.add(other);
		}
		viewers.forEach(other => updateEntityPlayerState(other, this.pony));
	}
	@Method({ binary: [Bin.U16] })
	acceptNotification(id: number) {
		validateNumber(id, 'id');
		this.updateLastAction();
		this.notificationService.acceptNotification(this.client, id);
	}
	@Method({ binary: [Bin.U16] })
	rejectNotification(id: number) {
		validateNumber(id, 'id');
		this.updateLastAction();
		this.notificationService.rejectNotification(this.client, id);
	}
	@Method({ binary: [[Bin.U32]] })
	getPonies(ids: number[]) {
		const party = this.client.party;

		const createPonyData = ({ pony }: IClient): PonyData => {
			return [
				pony.id,
				pony.options,
				pony.encodedName,
				pony.encryptedInfoSafe,
				getPlayerState(this.client, pony),
				!!pony.nameBad,
			];
		};

		if (party && ids && ids.length && ids.length <= PARTY_LIMIT) {
			const ponies = party.clients.concat((party.pending || []).map(p => p.client))
				.filter(c => includes(ids, c.pony.id) && !isHiddenBy(this.client, c))
				.map(createPonyData);
			this.client.updatePonies(ponies);
		}
	}
	@Method({ binary: [] })
	loaded() {
		// Edits can land between the initial snapshot and the first region subscription.
		if (this.client.loading && this.map.state.building) this.client.mapUpdate(this.map.state);
		this.client.loading = false;
		if (this.debug) this.debug.ready();
	}
	@Method({ binary: [] })
	fixedPosition() {
		this.client.fixingPosition = false;
		if (this.debug) this.debug.ready();
	}
	@Method({ binary: [Bin.U32, Bin.U32, Bin.U16, Bin.U16] })
	updateCamera(x: number, y: number, width: number, height: number) {
		validateNumber(x, 'x');
		validateNumber(y, 'y');
		validateNumber(width, 'width');
		validateNumber(height, 'height');
		this.updateLastAction();

		setupCamera(this.client.camera, x, y, width, height, this.client.map);
	}
	@Method({ binary: [Bin.U32, Bin.U32, Bin.U32, Bin.U32, Bin.U16] })
	move(a: number, b: number, c: number, d: number, e: number) {
		validateNumber(a, 'a');
		validateNumber(b, 'b');
		validateNumber(c, 'c');
		validateNumber(d, 'd');
		validateNumber(e, 'e');
		this.updateLastAction();

		this.moveFunc(this.client, Date.now(), a, b, c, d, e, this.getSettings());
	}
	private paintFloor(x: number, y: number, w: number, h: number, type: TileType) {
		const { map, world } = this;
		const island = map.type === MapType.Island;
		const area = island ? undefined : map.editableArea;
		if (!hasFlag(map.flags, MapFlags.EditableTiles) || this.pony.options!.hold !== entities.shovel.type ||
			this.isHouseLocked() || map.tilesLocked || !Number.isInteger(type) || (!floorFinishes[type] && !houseTiles.some(t => t.type === type)) ||
			![x, y, w, h].every(Number.isInteger) || w < 1 || h < 1 || (!island && w * h > MAX_FLOOR_AREA) ||
			x < 0 || y < 0 || x + w > map.width || y + h > map.height ||
			(area && (x < area.x || y < Math.floor(area.y) || x + w > area.x + area.w || y + h > area.y + area.h)))
			return saySystem(this.client, 'Cannot paint this area');

		const changes: { x: number; y: number; before: TileType; }[] = [];
		for (let j = y; j < y + h; j++) {
			for (let i = x; i < x + w; i++) {
				if (!island && isTileLocked(map, i, j)) return saySystem(this.client, 'Cannot paint this area');
				const before = getTile(map, i, j);
				if (before !== type) changes.push({ x: i, y: j, before });
			}
		}
		if (!changes.length) return;
		const paint = (forward: boolean) => {
			// Island entrance locks protect construction. Repainting keeps the objects in place.
			const writeTile = island ? setTile : world.setTile.bind(world);
			for (const tile of changes) writeTile(map, tile.x, tile.y, forward ? type : tile.before);
		};
		paint(true);
		this.recordBuild(paint);
	}
	private editableEntity(id: number) {
		if (!Number.isInteger(id) || !hasFlag(this.map.flags, MapFlags.EditableEntities)) return;
		const entity = this.world.getEntityById(id);
		if (entity && hasFlag(entity.state, EntityState.Editable) && this.map.regions.some(r => includes(r.entities, entity)))
			return entity;
		return undefined;
	}
	private recordBuild(edit: (forward: boolean) => void) {
		const owner = this.client.accountId;
		// A different builder's edit invalidates dependencies on the previous layout.
		if (!this.map.buildHistory || this.map.buildHistory.owner !== owner)
			this.map.buildHistory = { owner, edits: [], cursor: 0 };

		const history = this.map.buildHistory;
		history.edits.length = history.cursor;
		history.edits.push(edit);
		if (history.edits.length > 50) history.edits.shift();
		history.cursor = history.edits.length;
		refreshBuilding(this.map);
	}
	private isHouseLocked() {
		return this.client.isSwitchingMap || !ownsMapInstance(this.map, this.client) ||
			(this.map.editingLocked && isMapGuest(this.client) && !hasPartyPermission(this.client, PartyPermission.EditLocked));
	}
	@Method({ rateLimit: debugRate || '12/s', serverRateLimit: debugRate || '16/s', binary: [Bin.U16, Bin.U16, Bin.U8] })
	changeTile(x: number, y: number, type: TileType) {
		validateNumber(x, 'x');
		validateNumber(y, 'y');
		validateNumber(type, 'type');
		this.updateLastAction();

		if (this.client.isSwitchingMap)
			return;

		const wallTile = type === TileType.WallH || type === TileType.WallV;

		const { world, map } = this;
		const area = map.editableArea;
		// Public test maps must not fall through to ordinary grass and dirt changes.
		if ((map.type === MapType.House || map.type === MapType.Island) && this.isHouseLocked()) return;
		if (map.type === MapType.Island && !wallTile && hasFlag(map.flags, MapFlags.EditableTiles) &&
			this.pony.options!.hold === entities.shovel.type) {
			this.paintFloor(x, y, 1, 1, type);
			return;
		}
		if (map.id === 'island' && (!area || x < area.x || y < area.y || x >= area.x + area.w ||
			y >= area.y + area.h || isTileLocked(map, x, y))) return;

		if (hasFlag(map.flags, MapFlags.EditableWalls) && wallTile) {
			if (this.isHouseLocked() || this.pony.options!.hold !== entities.saw.type) return;
			const walls = map.controllers.find(c => c instanceof WallController) as WallController | undefined;
			if (!walls) return;
			const before = walls.styleAt(x, y, type);
			if (!before && walls.count >= BUILD_WALL_LIMIT) return saySystem(this.client, 'Wall limit reached');
			world.toggleWall(map, x, y, type);
			if (walls.hasWall(x, y, type) !== !!before) {
				if (before && !sameWall(before, plainWood)) this.recordBuild(forward => walls.setWall(x, y, type, forward ? undefined : before));
				else this.recordBuild(() => world.toggleWall(map, x, y, type));
			}
		} else if (BETA && this.client.isMod && wallTile) {
			this.world.toggleWall(this.map, x, y, type);
		} else if (hasFlag(this.map.flags, MapFlags.EditableTiles) && this.pony.options!.hold === entities.shovel.type) {
			this.paintFloor(x, y, 1, 1, type);
		} else if (map.id === 'island') {
			return;
		} else if (BETA && this.client.isMod && isValidModTile(type)) {
			this.world.setTile(this.map, x, y, type);
		} else if (isValidTile(type)) {
			if ((BETA || distanceXY(x, y, this.pony.x, this.pony.y) < TILE_CHANGE_RANGE)) {
				const tile = getTile(this.map, x, y);

				if (tile === TileType.Dirt || tile === TileType.Grass) {
					if (this.client.shadowed) {
						pushUpdateTileToClient(this.client, x, y, type);
					} else {
						this.world.setTile(this.map, x, y, type);
					}
				}
			}
		}
	}
	@Method({ rateLimit: '1/s', binary: [] })
	leave() {
		this.client.leaveReason = 'leave';
		this.client.left(LeaveReason.None);
	}
	@Method({ binary: [Bin.Obj] })
	editorAction(action: EditorAction) {
		if (this.server.flags.editor && this.client.isMod) {
			const added = editorAdded.get(this.client.accountId) || [];
			editorAdded.set(this.client.accountId, added);

			switch (action.type) {
				case 'place':
					if (includes(allEntities, action.entity)) {
						const name = action.entity;
						const entity = (entities as any)[name](action.x, action.y);
						const toAdd = Array.isArray(entity) ? entity : [entity];
						toAdd.forEach(e => this.world.addEntity(e, this.map));
						added.push({ name, entities: toAdd });
					} else {
						saySystem(this.client, 'Invalid entity');
					}
					break;
				case 'move':
					for (const { id, x, y } of action.entities) {
						const entity = this.world.getEntityById(id);

						if (entity && entity.type !== PONY_TYPE) {
							entity.x = x;
							entity.y = y;
							updateEntity(entity, false);
							updateRegion(entity, this.client.map);
							getExpectedRegion(entity, this.client.map).colliderDirty = true;
						}
					}
					break;
				case 'undo':
					const remove = added.pop();
					remove && remove.entities.forEach(e => this.world.removeEntityFromSomeMap(e));
					break;
				case 'clear':
					added.forEach(x => x.entities.forEach(e => this.world.removeEntityFromSomeMap(e)));
					added.length = 0;
					break;
				case 'list':
					const existingEntities = added
						.filter(({ entities }) => entities.some(e => !!this.world.getEntityById(e.id)))
						.map(({ name, entities: [{ x, y }] }) => ({ name, x, y }));
					this.client.entityList(existingEntities);
					break;
				case 'remove':
					for (const id of action.entities) {
						const entity = this.world.getEntityById(id);

						if (entity && entity.type !== PONY_TYPE) {
							this.world.removeEntityFromSomeMap(entity);
						}
					}
					break;
				case 'tile': {
					const { x, y, tile, size } = action;

					if (isValidModTile(tile)) {
						for (let iy = 0; iy < size; iy++) {
							for (let ix = 0; ix < size; ix++) {
								this.world.setTile(this.map, x + ix, y + iy, tile);
							}
						}
					}

					break;
				}
				case 'party': {
					const entities = findEntities(this.map, e => !!e.client && /^debug/.test(e.name || ''));

					for (const e of entities.slice(0, PARTY_LIMIT - 1)) {
						this.partyService.invite(this.client, e.client!);
					}

					break;
				}
				default:
					throw new Error(`Invalid editor action (${action})`);
			}
		}
	}
	@Method({ promise: true, rateLimit: '10/s', serverRateLimit: '15/s', binary: [Bin.Obj] })
	localDebug(request: DebugRequest): Promise<DebugResult> {
		if (!this.debug) this.debug = new LocalDebug(this.client, this.world);
		return this.debug.run(request);
	}
	@Method({ promise: true, rateLimit: '3/s', serverRateLimit: '5/s', binary: [Bin.Obj] })
	mapSlot(request: MapSlotRequest): Promise<MapSlotResult> {
		return manageMapSlot(this.world, this.client, request);
	}
	@Method({ rateLimit: '10/s', serverRateLimit: '12/s', binary: [Bin.Obj] })
	buildWall(stroke: WallStroke) {
		const { map } = this;
		const area = map.editableArea;
		if (!stroke || !area || !hasFlag(map.flags, MapFlags.EditableWalls) ||
			this.isHouseLocked() || this.pony.options!.hold !== entities.saw.type) return;
		const { type, style, length = 1 } = stroke;
		if (type !== TileType.WallH && type !== TileType.WallV ||
			!Number.isInteger(stroke.x) || !Number.isInteger(stroke.y) ||
			!Number.isInteger(length) || length < 1 || length > (type === TileType.WallH ? map.width : map.height) ||
			(style !== null && !validWall(style))) return;
		const walls = map.controllers.find(c => c instanceof WallController) as WallController | undefined;
		if (!walls) return;

		const after = style ? { material: style.material, height: style.height, season: style.season, color: style.color } : undefined;
		const edits: { x: number; y: number; before?: WallStyle; }[] = [];
		let added = 0;
		for (let i = 0; i < length; i++) {
			const x = stroke.x + (type === TileType.WallH ? i : 0);
			const y = stroke.y + (type === TileType.WallV ? i : 0);
			if (x < area.x || y < Math.floor(area.y) || x >= area.x + area.w || y >= area.y + area.h ||
				x >= map.width || y >= map.height || isTileLocked(map, x, y) || !walls.canEdit(x, y, type)) return;
			const before = walls.styleAt(x, y, type);
			if (sameWall(before, after)) continue;
			if (!before) added++;
			edits.push({ x, y, before });
		}
		if (!edits.length) return;
		if (walls.count + added > BUILD_WALL_LIMIT) return saySystem(this.client, 'Wall limit reached');
		const apply = (forward: boolean) => {
			for (const edit of edits) walls.setWall(edit.x, edit.y, type, forward ? after : edit.before);
		};
		apply(true);
		this.recordBuild(apply);
	}
	@Method({ rateLimit: '8/s', serverRateLimit: '10/s', binary: [Bin.Obj] })
	paintArea(area: Rect & { type: TileType; }) {
		if (area) this.paintFloor(area.x, area.y, area.w, area.h, area.type);
	}
	@Method({ rateLimit: '12/s', serverRateLimit: '16/s', binary: [Bin.U8] })
	equipBuildTool(action: Action) {
		switch (action) {
			case Action.SwitchToBroom:
			case Action.SwitchToSaw:
			case Action.SwitchToPlaceTool:
			case Action.SwitchToTileTool:
			case Action.PutAwayTool:
				this.action(action);
		}
	}
	@Method({ rateLimit: '5/s', serverRateLimit: '8/s', binary: [Bin.Obj] })
	manageParty(request: PartyRequest) {
		this.partyService.manage(this.client, request);
	}
	private logModAction(client: IClient, title: string) {
		client.reporter.system(`${title} by ${this.account.name}`);
	}
	private getClientForModAction(entityId: number, action: string) {
		if (!this.client.isMod) {
			this.client.disconnect(true, true);
			throw new Error(`Action not allowed (${action})`);
		}

		const client = this.world.getClientByEntityId(entityId);

		if (!client) {
			throw new Error(`Client does not exist (${action})`);
		}

		if (client.accountId === this.client.accountId) {
			throw new Error(`Cannot perform action on self (${action})`);
		}

		return client;
	}
	private getEntityFromClients(entityId: number) {
		const client = this.getClientByEntityId(entityId);
		return client && client.pony;
	}
	private getClientByEntityId(entityId: number) {
		return this.world.getClientByEntityId(entityId) || this.findClientByEntityId(this.client, entityId);
	}
	private updateLastAction() {
		this.client.lastPacket = Date.now();
	}
}

function validateNumber(value: number, fieldName: string) {
	if (typeof value !== 'number' || isNaN(value) || !isFinite(value)) {
		throw new Error(`Not a number (${fieldName})`);
	}
}

function validateString(value: string, fieldName: string, allowNull = false) {
	if (typeof value !== 'string' && !(allowNull && value === null)) {
		throw new Error(`Not a string (${fieldName})`);
	}
}

if (DEVELOPMENT) {
	/* istanbul ignore next */
	getMethods(ServerActions)
		.forEach(m => m.options.binary || console.error(`Missing binary encoding for ServerActions.${m.name}()`));
}
