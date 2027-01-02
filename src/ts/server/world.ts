import { refreshEditorAccess } from './mapEditor';
import { isPonyFallen, setPonyState } from '../common/entityUtils';
import { restoreEditor } from './editorStorage';
import { getWriterBuffer } from 'ag-sockets';
import { remove, compact, isEqual } from 'lodash';
import {
	TileType, WorldState, Season, Holiday, WorldStateFlags, LeaveReason, NotificationFlags, UpdateFlags, Action, EntityState, MapFlags, MessageType
} from '../common/interfaces';
import { counterNow, timingStart, timingEnd, timingUpdate } from './timing';
import { removeItem, distance, clamp, randomPoint, includes, fromNow } from '../common/utils';
import { HOUR_LENGTH, DAY_LENGTH } from '../common/timeUtils';
import { MINUTE, SERVER_FPS, HOUR } from '../common/constants';
import { MAP_DISCARD_TIMEOUT, JOINS_PER_UPDATE, REMOVE_INTERVAL, REMOVE_TIMEOUT, MAP_SWITCHES_PER_UPDATE } from './constants';
import {
	IClient, ServerEntity, Controller, GetSettings, ServerNotification, SocketStats, ServerMap, MapUsage
} from './serverInterfaces';
import { isTileLocked, getMapInfo, setTile, hasAnyClients, createMinimap, ownsMapInstance, refreshBuilding, parseSavedMap, loadMap, translateY } from './serverMap';
import { hasRole, isMod } from '../common/accountUtils';
import { getModInfo } from './accountUtils';
import { IAccount } from './db';
import { PartyService } from './services/party';
import { NotificationService } from './services/notification';
import { AroundEntry } from '../common/adminInterfaces';
import { ServerLiveSettings, ServerConfig } from './adminInterfaces';
import { fixPosition, updateEntity, pushRemoveEntityToClient, pushUpdateEntityToClient } from './entityUtils';
import { isBanned, isShadowed } from './adminUtils';
import {
	createAndUpdateCharacterState, setEntityExpression, reloadFriends, updateEntityPlayerState, resetClientUpdates,
	isMutedOrShadowed, playerSleep, cancelInteractions
} from './playerUtils';
import {
	sparseRegionUpdate, addToRegion, removeFromRegion, unsubscribeFromOutOfRangeRegions,
	subscribeToRegionsInRange, unsubscribeFromAllRegions, commitRegionUpdates, updateRegions, setupTiming,
	clearTiming, resetEncodeUpdate, isSubscribedToRegion
} from './regionUtils';
import { roundPosition, roundPositionXMidPixel, roundPositionYMidPixel } from '../common/positionUtils';
import { logger } from './logger';
import { saySystem } from './chat';
import { updateCamera, centerCameraOn } from '../common/camera';
import { getTile } from '../common/worldMap';
import { getRegionGlobal, generateRegionCollider } from '../common/region';
import { getEntityTypeName } from '../common/entities';
import { friendPresence, toFriendOnline, toFriendOffline, FriendsService } from './services/friends';
// import { Pool, createPool } from './pool';
import { isOutsideMap, isStaticCollision, fixCollision, updatePosition } from '../common/collision';
import { HidingService } from './services/hiding';
import { updateTileIndices } from '../common/terrain';
import { removeEntityFromRegion, resetRegionUpdates } from './serverRegion';
import { createIslandMap } from './maps/islandMap';
import { createHouseMap } from './maps/houseMap';
import type { ServerMode } from '../modes/server';
import { disposeChannel, syncChannel } from './modeNetwork';
import { updateWorldPerfStats } from './worldPerfStats';

interface MapSwitchOptions {
	localDebug?: boolean;
	playerTeleport?: {
		destination: IClient;
		allowed: () => boolean;
		complete: (arrived: boolean) => void;
	};
}

interface MapSwitch extends MapSwitchOptions {
	map: ServerMap;
	x: number;
	y: number;
	client: IClient;
}

interface ReservedID {
	id: number;
	time: number;
}

const MAP_SOFT_LIMIT = 10000;
const DEFAULT_AFK_STATUS_MS = 2 * MINUTE;
const DEFAULT_AFK_SLEEP_MS = 5 * MINUTE;
const DEFAULT_AFK_KICK_MS = 15 * MINUTE;

function getClientAfkThresholds(client: IClient) {
	const statusMinutes = client.accountSettings.afkStatusMinutes;
	const sleepMinutes = client.accountSettings.afkSleepMinutes;
	const kickMinutes = client.accountSettings.afkKickMinutes;

	const statusMs = Math.max(1, (statusMinutes !== undefined ? statusMinutes : 2)) * MINUTE;
	const sleepMs = Math.max(statusMs, (sleepMinutes !== undefined ? sleepMinutes : 5) * MINUTE);
	const kickMs = kickMinutes === 0 ? 0 : Math.max(sleepMs, (kickMinutes !== undefined ? kickMinutes : 15) * MINUTE);

	return {
		statusMs: isFinite(statusMs) ? statusMs : DEFAULT_AFK_STATUS_MS,
		sleepMs: isFinite(sleepMs) ? sleepMs : DEFAULT_AFK_SLEEP_MS,
		kickMs: isFinite(kickMs) ? kickMs : DEFAULT_AFK_KICK_MS,
	};
}

/** Authoritative maps, entity index and client sessions for one running game server. */
export class World {
	editorDirectory?: string;
	editorCheckAt?: number;
	season = Season.Summer;
	holiday = Holiday.None;
	maps: ServerMap[] = [];
	controllers: Controller[] = [];
	options = {
		restoreTerrain: !DEVELOPMENT,
	};
	clients: IClient[] = [];
	sendChatCommands: (client: IClient, map: ServerMap) => void = () => { };
	clientsByAccount = new Map<string, IClient>();
	joinQueue: IClient[] = [];
	mapSwitchQueue: MapSwitch[] = [];
	now = 0;
	start = 0;
	// mapPools = new Map<string, Pool<ServerMap>>();
	private maxId = 0 >>> 0;
	private mainMinimap?: Uint8Array;
	private offlineClients: IClient[] = [];
	private baseTime = 0;
	private timeFrozen = false;
	private timeSpeed = 1.0;
	private frozenHour?: number; // If set, freezes at specific hour
	private entityById = new Map<number, ServerEntity>();
	private reservedIds = new Map<number, string>();
	private reservedIdsByKey = new Map<string, ReservedID>();
	/** Bind one configured server and mode to the services that manage player sessions. */
	constructor(
		public readonly server: ServerConfig,
		public readonly mode: ServerMode,
		private readonly partyService: PartyService,
		private readonly friendsService: FriendsService,
		public readonly hidingService: HidingService,
		private readonly notifications: NotificationService,
		private readonly getSettings: GetSettings,
		private readonly liveSettings: ServerLiveSettings,
		private readonly socketStats: SocketStats,
	) {
		// this.mapPools.set('island', createPool(10, () => createIslandMap(this, true), resetIslandMap));
		// this.mapPools.set('house', createPool(10, () => createHouseMap(this, true), resetHouseMap));

		partyService.partyChanged.subscribe(client => {
			// A pending invite creates a party. Keep the personal layout intact even if the invite is declined.
			if (client.isConnected && !client.isSwitchingMap && client.map.usage === MapUsage.Party &&
				!ownsMapInstance(client.map, client)) refreshMap(this, client);
		});
	}
	/** Read the flags configured for this server. */
	get featureFlags() {
		return this.server.flags;
	}
	// entities
	/** Current world clock value. The frozen clock returns the stored base value. */
	get time() {
		if (this.timeFrozen) {
			// Return baseTime which is set to maintain the frozen hour
			return this.baseTime;
		}
		return this.baseTime + Date.now() * this.timeSpeed;
	}
	/** Set the game hour and resume the clock at normal speed. */
	setTime(hour: number) {
		let newBaseTime = hour * HOUR_LENGTH - (Date.now() % DAY_LENGTH);

		while (newBaseTime < 0) {
			newBaseTime += DAY_LENGTH;
		}

		this.baseTime = newBaseTime;
		this.timeFrozen = false;
		this.frozenHour = undefined;
		this.timeSpeed = 1.0;
		this.updateWorldState();
	}
	/** Set the frozen flag without choosing a specific hour. */
	freezeTime() {
		this.timeFrozen = true;
		this.frozenHour = undefined;
		this.updateWorldState();
	}
	/** Resume the world clock and clear any fixed hour. */
	unfreezeTime() {
		this.timeFrozen = false;
		this.frozenHour = undefined;
		this.updateWorldState();
	}
	/** Resume the clock with a multiplier clamped to 0.1–10. */
	setTimeSpeed(speed: number) {
		this.timeSpeed = Math.max(0.1, Math.min(10, speed));
		this.timeFrozen = false;
		this.frozenHour = undefined;
		this.updateWorldState();
	}
	/** Freeze the day cycle at a specified hour modulo 24. */
	freezeTimeAtHour(hour: number) {
		// Calculate the time value for the given hour within the current day cycle
		const hourValue = hour % 24;
		// Calculate time at this hour: convert hour (0-24) to time value within DAY_LENGTH
		const timeAtHour = (hourValue / 24) * DAY_LENGTH;
		// Set baseTime so that this.time will always equal timeAtHour when frozen
		this.baseTime = timeAtHour - (Date.now() % DAY_LENGTH);
		this.timeFrozen = true;
		this.frozenHour = hourValue;
		this.updateWorldState();
	}
	/** Read the current hour, multiplier and freeze settings. */
	getTimeStatus(): { isFrozen: boolean; isAtSpecificHour: boolean; speed: number; hour: number } {
		return {
			isFrozen: this.timeFrozen,
			isAtSpecificHour: this.frozenHour !== undefined,
			speed: this.timeSpeed,
			hour: this.frozenHour !== undefined ? this.frozenHour : -1,
		};
	}
	/** Apply a live terrain change and invalidate the main minimap when needed. */
	setTile(map: ServerMap, x: number, y: number, type: TileType) {
		if (!BETA && map.tilesLocked)
			return;

		if (x >= 0 && y >= 0 && x < map.width && y < map.height && !isTileLocked(map, x, y) && type !== getTile(map, x, y)) {
			setTile(map, x, y, type);
			if (map === this.getMainMap()) this.mainMinimap = undefined;
		}
	}
	/** Forward a wall edit to map controllers at the given tile. */
	toggleWall(map: ServerMap, x: number, y: number, type: TileType) {
		for (const controller of map.controllers) {
			if (controller.toggleWall) {
				controller.toggleWall(x, y, type);
			}
		}
	}
	/** Ask map controllers to clear walls. */
	removeWalls(map: ServerMap) {
		for (const controller of map.controllers) {
			if (controller.removeWalls) {
				controller.removeWalls();
			}
		}
	}
	/** Build the environment snapshot sent to clients. */
	getState(): WorldState {
		return {
			time: this.time,
			season: this.season,
			holiday: this.holiday,
			flags: this.getSettings().filterSwears ? WorldStateFlags.Safe : WorldStateFlags.None,
			featureFlags: this.mode.namedInteractions ? { ...this.featureFlags, namedInteractions: true } : this.featureFlags,
			timeFrozen: this.timeFrozen,
			timeSpeed: this.timeSpeed !== 1.0 ? this.timeSpeed : undefined,
			frozenHour: this.frozenHour,
		};
	}
	/** Apply the world season and holiday and refresh the main minimap. */
	setSeason(season: Season, holiday: Holiday) {
		this.season = season;
		this.holiday = holiday;
		this.updateWorldState();
		this.mode.updateSeason?.(this, this.getMainMap(), season, holiday);
		this.mainMinimap = undefined;
		for (const client of this.clients) {
			if (client.map === this.getMainMap() && !client.isSwitchingMap) this.sendMinimap(client);
		}
	}
	private updateWorldState() {
		const state = this.getState();

		for (const client of this.clients) {
			client.worldState(state, false);
		}
	}
	/** Find a registered entity by runtime ID. A removed entity returns undefined. */
	getEntityById(id: number) {
		return this.entityById.get(id);
	}
	/** Allocate an unused runtime entity ID. */
	getNewEntityId() {
		do {
			this.maxId = (this.maxId + 1) >>> 0;
		} while (this.maxId === 0 || this.entityById.has(this.maxId) || this.reservedIds.has(this.maxId));

		return this.maxId;
	}
	/** Index the entity by ID and snap its position to pixels. Region membership is separate. */
	registerEntity(entity: ServerEntity) {
		if (DEVELOPMENT) {
			if (entity.update) {
				console.error('Entity update() method is only for client-side use');
			}

			if (entity.id && this.entityById.has(entity.id)) {
				console.error(`Entity already added to the world ${getEntityTypeName(entity.type)} [${entity.id}]`);
			}
		}

		entity.id = entity.id || this.getNewEntityId();
		entity.timestamp = this.now / 1000;
		this.entityById.set(entity.id, entity);
		roundPosition(entity);
	}
	/**
	 * Register the entity and insert it into the region at its tile coordinates.
	 * @example
	 * ```ts
	 * const sign = createSignWithText(16, 15, 'Trail', 'Walk east.');
	 * world.addEntity(sign, map);
	 * ```
	 */
	addEntity(entity: ServerEntity, map: ServerMap) {
		this.registerEntity(entity);
		const region = getRegionGlobal(map, entity.x, entity.y);
		addToRegion(entity, region, map);
		return entity;
	}
	/** Remove the entity from its region and ID index. Returns whether region removal succeeded. */
	removeEntity(entity: ServerEntity, map: ServerMap) {
		let removed = false;

		if (entity.region) {
			removed = removeFromRegion(entity, entity.region, map);
		}

		this.entityById.delete(entity.id);
		return removed;
	}
	/** Search all map regions for an entity when its owning map is unknown. */
	removeEntityFromSomeMap(entity: ServerEntity) {
		const map = this.maps.find(m => m.regions.some(r => includes(r.entities, entity)));

		if (map) {
			this.removeEntity(entity, map);
			if (entity.state & EntityState.Editable) {
				map.buildHistory = undefined;
				refreshBuilding(map);
			}
		} else {
			DEVELOPMENT && logger.error(`Missing map for entity`);
		}
	}
	// map
	/** Return the first map installed in this world. */
	getMainMap() {
		return this.maps[0];
	}
	private sendMinimap(client: IClient) {
		const map = this.getMainMap();
		if (!this.mainMinimap) this.mainMinimap = createMinimap(this, map);
		client.mapTest(map.width, map.height, this.mainMinimap);
	}
	private sendMapState(client: IClient, map: ServerMap, publishing = false) {
		const info = getMapInfo(map);
		if (client.useOwnMap) info.useOwnMap = true;
		if (map.usage === MapUsage.Party && !ownsMapInstance(map, client)) {
			info.flags &= ~(MapFlags.EditableEntities | MapFlags.EditableTiles | MapFlags.EditableWalls);
		}
		cancelInteractions(client, publishing ? 'publish' : undefined);
		client.mapState(info, map.state);
		refreshEditorAccess(this, client, map);
		this.sendChatCommands(client, map);
		if (map === this.getMainMap()) this.sendMinimap(client);
	}
	/** Queue travel to another map at a tile position. Returns false on failed admission, same-map travel or a second pending switch. */
	switchToMap(client: IClient, map: ServerMap, x: number, y: number, options?: MapSwitchOptions) {
		if (map.admit && (!this.maps.includes(map) || !map.admit(client))) return false;
		if (client.map === map) {
			DEVELOPMENT && logger.error(`Switching to the same map`);
			return false;
		}

		if (this.mapSwitchQueue.some(x => x.client === client)) {
			DEVELOPMENT && logger.error(`Already in map switch queue`);
			return false;
		}

		this.mapSwitchQueue.push({ client, map, x, y, ...options });

		cancelInteractions(client);
		client.isSwitchingMap = true;
		client.pony.vx = 0;
		client.pony.vy = 0;
		updateEntity(client.pony, false);
		client.mapSwitching();
		return true;
	}
	/** Apply queued travel and replace region subscriptions. Use switchToMap to request travel. */
	actualSwitchToMap(client: IClient, map: ServerMap, x: number, y: number) {
		unsubscribeFromAllRegions(client, false);
		if (client.map.admit && !client.selected?.client) client.selected = undefined;

		if (client.pony.region) {
			removeFromRegion(client.pony, client.pony.region, client.map);
		}

		x = clamp(x, 0, map.width);
		y = clamp(y, 0, map.height);

		resetClientUpdates(client);

		this.sendMapState(client, map);
		client.map = map;
		if (isPonyFallen(client.pony)) client.pony.state = setPonyState(client.pony.state, EntityState.PonyStanding);
		client.pony.x = x;
		client.pony.y = y;
		if (map.usage === MapUsage.Party && isStaticCollision(client.pony, map) && !fixCollision(client.pony, map)) {
			const spawn = randomPoint(map.spawnArea);
			client.pony.x = spawn.x;
			client.pony.y = spawn.y;
		}
		this.resetCamera(client);
		addToRegion(client.pony, getRegionGlobal(map, client.safeX, client.safeY), map);
		fixPosition(client.pony, map, client.safeX, client.safeY, true);

		publishFriendPresence(this, client);
		client.reporter.systemLog(`Switched map to [${client.map.id || 'main'}]`);
	}
	private resetCamera(client: IClient) {
		client.safeX = client.pony.x;
		client.safeY = client.pony.y;
		client.lastTime = 0;
		client.lastMapSwitch = Date.now();
		client.loading = true;
		client.lastCameraX = 0;
		client.lastCameraY = 0;
		client.lastCameraW = 0;
		client.lastCameraH = 0;
		client.isSwitchingMap = false;
	}
	private forPublishedPlayers(map: ServerMap, send: (client: IClient) => void) {
		// A failed send can precede the socket close by several ticks. Stop sending to this player immediately.
		for (const client of this.clients.slice()) {
			if (client.map !== map) continue;
			try {
				send(client);
			} catch (cause) {
				logger.error('Failed to send published map', cause);
				client.offline = true;
				client.offlineAt = new Date();
				this.leaveClient(client);
				resetClientUpdates(client);
				try {
					client.disconnect(true, true);
				} catch (error) {
					logger.error('Failed to disconnect map recipient', error);
				}
			}
		}
	}
	/** Invalidate pending interactions on the specified map. */
	cancelMapInteractions(map: ServerMap) {
		this.forPublishedPlayers(map, client => {
			client.editorDraft = undefined;
			cancelInteractions(client, 'publish');
		});
	}
	private resolveSystemSpeakers(client: IClient) {
		// Clients process removals before speech. A graph may retire its speaker just after a committed Use.
		for (const line of client.saysQueue) {
			if (line[2] === MessageType.System && !this.getEntityById(line[0])) line[0] = client.pony.id;
		}
	}
	/** Refresh sessions after a map publication. */
	refreshPublishedMap(map: ServerMap) {
		if (map === this.getMainMap()) this.mainMinimap = undefined;
		this.forPublishedPlayers(map, client => {
			unsubscribeFromAllRegions(client, true);
			client.pony.vx = client.pony.vy = 0;
			this.resetCamera(client);
			centerCameraOn(client.camera, client.pony);
			client.mapSwitching();
			this.sendMapState(client, map, true);
			fixPosition(client.pony, map, client.safeX, client.safeY, true);
			saySystem(client, 'Published map revision ' + map.editor!.revision + '.');
		});
		// Restore local chat before the next tick. Send snapshots now, before the encoder reuses its buffer.
		map.regions.forEach(resetRegionUpdates);
		this.forPublishedPlayers(map, client => {
			updateClientCamera(client);
			client.subscribes.length = 0;
			subscribeToRegionsInRange(client);
			this.resolveSystemSpeakers(client);
			client.update([], client.subscribes, null, [], client.saysQueue);
			resetClientUpdates(client);
		});
	}
	// main
	/** Start world and map controllers and restore published layouts. Pass the current time in milliseconds. */
	initialize(now: number) {
		this.start = now;
		this.now = now;
		const nowSeconds = now / 1000;

		for (const controller of this.controllers) {
			controller.initialize(nowSeconds);
		}

		for (const map of this.maps) {
			for (const controller of map.controllers) {
				controller.initialize(nowSeconds);
			}
			this.restoreMap(map);
		}
	}
	/** Load the editor revision and clear pending region updates. */
	restoreMap(map: ServerMap) {
		restoreEditor(this, map);
		if (map.editorIssue) logger.warn(`Map ${map.id}: ${map.editorIssue}`);
		map.regions.forEach(resetRegionUpdates);
	}
	/** Advance the simulation and process queued changes for this tick. */
	update(delta: number, now: number) {
		const statsStart = counterNow();
		let movingEntities = 0;
		let regionsCount = 0;
		let mapsCount = 0;
		let controllersCount = 0;

		const started = Date.now();

		timingUpdate();

		timingStart('world.update()');

		resetEncodeUpdate();

		this.now = now;

		const nowSeconds = now / 1000;
		const deltaSeconds = delta / 1000;

		timingStart('update tiles and colliders');
		for (const map of this.maps) {
			if (!map.dontUpdateTilesAndColliders) {
				for (const region of map.regions) {
					if (region.tilesDirty) {
						updateTileIndices(region, map);
					}
					if (region.colliderDirty) {
						generateRegionCollider(region, map);
					}
				}
			}
		}
		timingEnd();

		timingStart('update positions');
		for (const map of this.maps) {
			++mapsCount;
			for (const region of map.regions) {
				++regionsCount;

				// TODO: update only moving entities, separate list of movingEntities
				for (const entity of region.movables) {
					// TODO: make sure timestamp is initialized if entity is moving
					const delta = nowSeconds - entity.timestamp;

					if (delta > 0) {
						if (entity.vx !== 0 || entity.vy !== 0) {
							++movingEntities;
							if (entity.advance) entity.advance(delta);
							else updatePosition(entity, delta, map);
						}

						entity.timestamp = nowSeconds;
					}
				}
			}
		}
		timingEnd();

timingStart('updateCamera + updateSubscriptions');
	for (const client of this.clients) {
		if (updateClientCamera(client)) {
			unsubscribeFromOutOfRangeRegions(client);
			subscribeToRegionsInRange(client);
		}
		}
		timingEnd();

		timingStart('update controllers');
		for (const controller of this.controllers) {
			controller.update(deltaSeconds, nowSeconds);
		}

		for (const map of this.maps) {
			for (const controller of map.controllers) {
				++controllersCount;
				controller.update(deltaSeconds, nowSeconds);
			}
		}
		timingEnd();

		timingStart('actualSwitchToMap');
		for (let i = 0; i < MAP_SWITCHES_PER_UPDATE && this.mapSwitchQueue.length; i++) {
			const { client, map, x, y, localDebug, playerTeleport } = this.mapSwitchQueue.shift()!;
			// A temporary destination can close or revoke admission while travel is queued.
			if (map.admit && (!this.maps.includes(map) || !map.admit(client))) {
				this.actualSwitchToMap(client, client.map, client.pony.x, client.pony.y);
				playerTeleport?.complete(false);
				continue;
			}
			if (localDebug && (!client.isConnected || !this.featureFlags.localDebug || client.playerView ||
				!hasRole(client.account, 'owner') || (map.instance && !ownsMapInstance(map, client)))) {
				this.kick(client, 'stale debug transfer', LeaveReason.None, true);
				continue;
			}
			if (playerTeleport) {
				const { destination, allowed, complete } = playerTeleport;
				const arrived = destination.map === map && allowed();
				// Resume the source map if a queued teleport is cancelled after mapSwitching.
				const anchor = arrived ? destination : client;
				this.actualSwitchToMap(client, arrived ? map : client.map, anchor.pony.x, anchor.pony.y);
				complete(arrived);
				continue;
			}
			// Membership can change while travel to a private map is queued.
			const target = map.usage === MapUsage.Party && !ownsMapInstance(map, client) ?
				findOrCreateMapForClient(this, map.id, client) : map;
			const point = target === map ? { x, y } : translateInstance(map, target, x, y);
			this.actualSwitchToMap(client, target, point.x, point.y);
		}
		timingEnd();

		timingStart('updateRegions');
		updateRegions(this.maps); // NOTE: creates transfers
		timingEnd();

		timingStart('timeoutEntityExpression + inTheAirDelay');
		for (const client of this.clients) {
			const pending = client.pendingMapAction;
			if (pending && pending.due <= this.now) {
				client.pendingMapAction = undefined;
				pending.run();
			}
			// timeout expressions
			if (client.pony.exprTimeout && client.pony.exprTimeout < now) {
				setEntityExpression(client.pony, undefined); // NOTE: creates updates
			}

			// count down in-the-air delay
			if (client.pony.inTheAirDelay !== undefined && client.pony.inTheAirDelay > 0) {
				client.pony.inTheAirDelay -= deltaSeconds;
			}
		}
		timingEnd();

		// const { totalUpdates, reusedUpdates } = this.updatesStats();

		timingStart(`commitRegionUpdates`); // [${totalUpdates} / ${reusedUpdates}]`);
		for (const map of this.maps) {
			commitRegionUpdates(map.regions);
		}
		timingEnd();

		let clientsWithAdds = 0;
		let clientsWithUpdates = 0;
		let clientsWithSays = 0;
		let totalSays = 0;

		timingStart(`send updates`);
		for (const client of this.clients) {
			// Travel clears old chat. The client needs the owner's new region to show a speech bubble.
			if (client.houseLoadWarning && !client.isSwitchingMap && client.pony.region &&
				isSubscribedToRegion(client, client.pony.region)) {
				saySystem(client, client.houseLoadWarning);
				client.houseLoadWarning = undefined;
			}
			const { updateQueue, regionUpdates, saysQueue, unsubscribes, subscribes } = client;
			const updateBuffer = updateQueue.offset ? getWriterBuffer(updateQueue) : null;
			const total = updateQueue.offset + regionUpdates.length + saysQueue.length + unsubscribes.length + subscribes.length;

			if (total !== 0) {
				if (updateQueue.offset > 0)
					clientsWithAdds++;
				if (regionUpdates.length > 0)
					clientsWithUpdates++;
				if (saysQueue.length > 0) {
					this.resolveSystemSpeakers(client);
					clientsWithSays++;
				}
				totalSays += saysQueue.length;

				setupTiming(client);
				client.update(unsubscribes, subscribes, updateBuffer, regionUpdates, saysQueue);
				clearTiming(client);

				resetClientUpdates(client);
			}
			syncChannel(this, client);
		}
		timingEnd();

		timingStart('joinQueuedClients');
		if (Date.now() < (started + (1000 / SERVER_FPS))) {
			for (let i = 0; i < JOINS_PER_UPDATE && this.joinQueue.length > 0; i++) {
				this.joinClientToWorld(this.joinQueue.shift()!); // NOTE: creates adds
			}
		}
		timingEnd();

		timingStart(`cleanupOfflineClients`);
		this.cleanupOfflineClients();
		timingEnd();

		timingEnd();

		const { sent, received, sentPackets, receivedPackets } = this.socketStats.stats();
		updateWorldPerfStats(statsStart, this.clients.length, movingEntities, regionsCount, mapsCount, this.joinQueue.length,
			controllersCount, clientsWithAdds, clientsWithUpdates, clientsWithSays, totalSays,
			sent, received, sentPackets, receivedPackets);
	}
	/** Run less frequent world maintenance outside the main update path. */
	sparseUpdate(now: number) {
		timingStart('world.sparseUpdate()');

		timingStart('sparse update controllers');
		for (const controller of this.controllers) {
			if (controller.sparseUpdate !== undefined) {
				controller.sparseUpdate();
			}
		}

		for (const map of this.maps) {
			for (const controller of map.controllers) {
				if (controller.sparseUpdate !== undefined) {
					controller.sparseUpdate();
				}
			}
		}
		timingEnd();

		timingStart('sparseRegionUpdate');
		for (const map of this.maps) {
			for (const region of map.regions) {
				sparseRegionUpdate(map, region, this.options);
			}
		}
		timingEnd();

		timingStart('kick afk clients');
		for (const client of this.clients) {
			const inactiveFor = now - client.lastPacket;
			const thresholds = getClientAfkThresholds(client);
			const afk = inactiveFor >= thresholds.statusMs;

			if (!!client.afk !== afk) {
				client.afk = afk;
				publishFriendPresence(this, client);
				for (const other of this.clients) {
					updateEntityPlayerState(other, client.pony);
				}
			}

			if (inactiveFor >= thresholds.sleepMs) {
				if (!client.autoAfkSleeping && client.pony.vx === 0 && client.pony.vy === 0) {
					playerSleep(client.pony);
					client.autoAfkSleeping = true;
				}
			} else if (client.autoAfkSleeping) {
				setEntityExpression(client.pony, undefined);
				client.autoAfkSleeping = false;
			}

			if (thresholds.kickMs > 0 && inactiveFor > thresholds.kickMs) {
				this.kick(client, 'afk');
			}
		}
		timingEnd();

		timingStart('send queue status (join)');
		for (let i = 0; i < this.joinQueue.length; i++) {
			this.joinQueue[i].queue(i + 1);
		}
		timingEnd();

		timingStart('send queue status (map)');
		for (let i = 0; i < this.mapSwitchQueue.length; i++) {
			this.mapSwitchQueue[i].client.queue(i + 1);
		}
		timingEnd();

		timingStart('cleanup unused maps');
		const discardTimeout = this.maps.length > MAP_SOFT_LIMIT ? 5 * MINUTE : MAP_DISCARD_TIMEOUT;
		const mapDiscardThreshold = now - discardTimeout;

		for (let i = this.maps.length - 1; i > 0; i--) {
			const map = this.maps[i];
			if (!map.instance) continue;
			if (hasAnyClients(map) || this.mapSwitchQueue.some(q => q.map === map) ||
				(map.admit && this.clients.some(c => c.map === map))) {
				map.lastUsed = now;
				continue;
			}

			if (map.admit || map.lastUsed < mapDiscardThreshold) {
				this.maps.splice(i, 1);
				disposeChannel(map);
				for (const controller of map.controllers) controller.dispose?.();
				// const pool = this.mapPools.get(map.id);

				// if (pool && pool.dispose(map)) {
				// 	for (const region of map.regions) {
				// 		resetRegionUpdates(region);
				// 	}
				// } else {
				for (const region of map.regions) {
					for (const entity of region.entities) {
						this.entityById.delete(entity.id);
					}
				}
				// }
			}
		}
		timingEnd();

		timingStart('cleanup reserved ids');
		const threshold = Date.now() - 5 * MINUTE;

		for (const key of Array.from(this.reservedIdsByKey.keys())) { // TODO: avoid doing this to save gc
			const { id, time } = this.reservedIdsByKey.get(key)!;

			if (time < threshold) {
				this.reservedIdsByKey.delete(key);
				this.reservedIds.delete(id);
			}
		}
		timingEnd();

		timingStart('cleanup parties');
		this.partyService.cleanupParties();
		timingEnd();

		timingEnd();
	}
	/** Refresh server activity statistics. */
	updatesStats() {
		timingStart('updatesStats()');

		let totalUpdates = 0, reusedUpdates = 0;

		for (const map of this.maps) {
			for (const region of map.regions) {
				totalUpdates += region.entityUpdates.length;
				reusedUpdates += region.reusedUpdates;
			}
		}

		timingEnd();

		return { totalUpdates, reusedUpdates };
	}
	// clients
	private lastCleanup = 0;
	private cleanupOfflineClients() {
		const now = Date.now();

		if ((now - this.lastCleanup) > REMOVE_INTERVAL) {
			this.lastCleanup = now;
			const removeFrom = now - REMOVE_TIMEOUT;

			remove(this.offlineClients, c => c.offline && !c.party && c.offlineAt && c.offlineAt.getTime() < removeFrom);
		}
	}
	/** Enter the world admission queue. */
	joinClientToQueue(client: IClient) {
		if (client.offline) return;
		if (this.liveSettings.shutdown) {
			client.leaveReason = 'shutdown';
			client.disconnect(false, true);
			return;
		}

		const { tokenId } = client;

		function findClientsToKick(clients: IClient[]) {
			return clients.filter(c => c.tokenId === tokenId);
		}

		const clientsToKick = [
			...findClientsToKick(this.clients),
			...findClientsToKick(this.joinQueue),
		];

		for (const client of clientsToKick) {
			const reason = client.tokenId === tokenId ? 'kicked [joining again]' : 'kicked [alone on ip]';
			this.kick(client, reason, LeaveReason.None, true);
		}

		// TODO: wait for all clients to be kicked before adding to the queue
		//       another queue before joinQueue

		this.joinQueue.push(client);
	}
	/** Attach an admitted client to the world. */
	joinClientToWorld(client: IClient) {
		timingStart('joinClientToWorld()');

		const key = `${client.accountId}:${client.characterId}`;
		const reserved = this.reservedIdsByKey.get(key);

		if (reserved) {
			client.pony.id = reserved.id;
			this.reservedIdsByKey.delete(key);
			this.reservedIds.delete(reserved.id);
		} else {
			client.pony.id = this.getNewEntityId();
		}

		// Ensure character has pony info (failsafe - should be set in createJoin)
		const info = client.character.info || '';

		client.myEntity(client.pony.id, client.characterName, info, client.characterId, client.pony.crc || 0);

		this.clients.push(client);
		this.clientsByAccount.set(client.accountId, client);
		this.partyService.clientConnected(client);
		this.hidingService.connected(client);

		const id = client.characterState.map || '';
		let map = resolveDestination(this, id, client);
		if (map) {
			client.pony.x += (map.editor?.layout.offsetX || 0) - (client.characterState.offsetX || 0);
			client.pony.y = translateY(client.pony.y, (map.editor?.layout.offsetY || 0) - (client.characterState.offsetY || 0));
			if ((map.editor || client.characterState.offsetX || client.characterState.offsetY) &&
				isOutsideMap(client.pony.x, client.pony.y, map)) Object.assign(client.pony, randomPoint(map.spawnArea));
		}
		const { x, y } = client.pony;

		if (!map || !Number.isFinite(x) || !Number.isFinite(y) || isOutsideMap(x, y, map)) {
			map = this.getMainMap();
			const { x, y } = randomPoint(map.spawnArea);
			client.pony.x = x;
			client.pony.y = y;
		}

		if (isStaticCollision(client.pony, map)) {
			if (!fixCollision(client.pony, map)) {
				const { x, y } = randomPoint(map.spawnArea);
				client.pony.x = x;
				client.pony.y = y;
			}
		}

		client.pony.x = roundPositionXMidPixel(client.pony.x);
		client.pony.y = roundPositionYMidPixel(client.pony.y);
		client.map = map;

		centerCameraOn(client.camera, client.pony);

		client.worldState(this.getState(), true);
		this.sendMapState(client, map);

		updateCamera(client.camera, client.pony, map);

		this.addEntity(client.pony, client.map);

		const visibleOnlineFriends: IClient[] = [];

		for (const c of this.clients) {
			if (!client.accountSettings.hidden && !client.shadowed && c.selected && c.selected.client && c.selected.client.accountId === client.accountId) {
				c.updateSelection(c.selected.id, client.pony.id);
			}

			if (client.friends.has(c.accountId)) {
				if (!c.accountSettings.hidden && !c.shadowed) {
					visibleOnlineFriends.push(c);
				}

				if (!client.accountSettings.hidden && !client.shadowed) {
					c.updateFriends([toFriendOnline(client)], false);
				}

				if (!c.friends.has(client.accountId)) {
					reloadFriends(c).catch(e => logger.error(e));
				}
			} else if (c.friends.has(client.accountId)) {
				reloadFriends(c).catch(e => logger.error(e));
			}
		}

		if (visibleOnlineFriends.length) {
			client.updateFriends(visibleOnlineFriends.map(toFriendOnline), false);
		}

		if (this.liveSettings.updating) {
			this.notifications.addNotification(client, updateNotification());
		}

		// TEMP: duplicate pony bug
		if (client.map.instance) {
			for (const region of client.map.regions) {
				for (const entity of region.entities) {
					if (entity.client !== undefined && entity !== client.pony && entity.client.accountId === client.accountId) {
						const sameClients = this.clients.filter(c => c.accountId === client.accountId).length;

						client.reporter.systemLog(`Client pony already on map ` +
							`(old: ${entity.id}, new: ${client.pony.id}, sameClients: ${sameClients})`);
					}
				}
			}
		}

		timingEnd();
	}
	/** Look up the connection controlling a pony by its entity ID. */
	getClientByEntityId(entityId: number) {
		if (entityId === 0) {
			return undefined;
		} else {
			const byPonyId = (c: IClient) => c.pony.id === entityId;
			return this.clients.find(byPonyId) || this.offlineClients.find(byPonyId);
		}
	}
	private removeEntityFromAnyMap(entity: ServerEntity) {
		for (const map of this.maps) {
			for (const region of map.regions) {
				const index = region.entities.indexOf(entity);

				if (index !== - 1) {
					removeEntityFromRegion(region, entity, map);
					return map;
				}
			}
		}

		return undefined;
	}
	/** Remove a departing client from the world. */
	leaveClient(client: IClient) {
		client.editorDraft = undefined;
		removeItem(this.joinQueue, client);
		// A kick leaves immediately. Its later socket close can arrive after the pony ID was reused.
		if (!removeItem(this.clients, client)) return;
		cancelInteractions(client, 'disconnect');

		const friends = findAllOnlineFriends(this, client);

		if (!client.accountSettings.hidden && !client.shadowed) {
			for (const friend of friends) {
				friend.updateFriends([toFriendOffline(client)], false);
			}
		}

		const key = `${client.accountId}:${client.characterId}`;
		// A character swap can replace an earlier reservation for the same character.
		const previous = this.reservedIdsByKey.get(key);
		if (previous) this.reservedIds.delete(previous.id);
		this.reservedIds.set(client.pony.id, client.accountId);
		this.reservedIdsByKey.set(key, { id: client.pony.id, time: Date.now() });

		if (!this.removeEntity(client.pony, client.map)) {
			const map = this.removeEntityFromAnyMap(client.pony);
			client.reporter.systemLog(`Removing from any map (` +
				`expected: ${client.map && client.map.id} [${client.map && client.map.instance}], ` +
				`actual: ${map && map.id} [${map && map.instance}])`);
		}

		unsubscribeFromAllRegions(client, true);
		if (client.map.admit) {
			// Offline party members outlive transient maps. A later socket close saves a valid lobby position.
			client.pony.region = undefined;
			if (isPonyFallen(client.pony)) client.pony.state = setPonyState(client.pony.state, EntityState.PonyStanding);
			client.selected = undefined;
			client.map = this.getMainMap();
			this.resetToSpawn(client);
			resetClientUpdates(client);
		}
		if (this.clientsByAccount.get(client.accountId) === client) this.clientsByAccount.delete(client.accountId);
		this.offlineClients.push(client);

		const index = this.mapSwitchQueue.findIndex(x => x.client === client);

		if (index !== -1) {
			const [removed] = this.mapSwitchQueue.splice(index, 1);
			if (removed.playerTeleport) removed.playerTeleport.complete(false);
		}
	}
	/** Refresh the relationship bits for two connected accounts after a visibility change. */
	notifyHidden(by: string, who: string) {
		const byClient = findClientByAccountId(this, by);
		const whoClient = findClientByAccountId(this, who);

		if (byClient && whoClient) {
			updateEntityPlayerState(byClient, whoClient.pony);
			updateEntityPlayerState(whoClient, byClient.pony);
		}
	}
	/** Move the pony to a random point in the current map's spawn area. */
	resetToSpawn(client: IClient) {
		Object.assign(client.pony, randomPoint(client.map.spawnArea));
	}
	/** Remove the client and schedule disconnect. Force disconnects immediately. Returns false for a missing client. */
	kick(client: IClient | undefined, leaveReason = 'kicked', reason = LeaveReason.None, force = false) {
		if (client) {
			this.notifications.rejectAll(client);
			this.leaveClient(client);
			client.leaveReason = leaveReason;
			client.left(reason);

			if (force) {
				client.disconnect(true);
			} else {
				setTimeout(() => {
					if (client.isConnected) {
						client.disconnect(true);
					}
				}, 200);
			}
		}

		return !!client;
	}
	/** Remove active players and disconnect everyone waiting to join. */
	kickAll() {
		this.clients.slice().forEach(c => this.kick(c, 'kickAll'));
		this.joinQueue.slice().forEach(c => c.disconnect());
		this.joinQueue = [];
	}
	/** Kick the connected player with this account ID. */
	kickByAccount(accountId: string) {
		return this.kick(findClientByAccountId(this, accountId), 'kickByAccount');
	}
	/** Kick the connected player with this character ID. */
	kickByCharacter(characterId: string) {
		return this.kick(findClientByCharacterId(this, characterId), 'kickByCharacter');
	}
	/** Refresh the connected client's account data after a database change. */
	accountUpdated(account: IAccount) {
		const accountId = account._id.toString();
		const client = findClientByAccountId(this, accountId);

		if (client) {
			this.updateClientAccount(client, account);

			for (const c of this.clients) {
				if (c.isMod && c.selected === client.pony) {
					pushUpdateEntityToClient(c, { entity: client.pony, flags: UpdateFlags.Options, options: { modInfo: getModInfo(client) } });
				}
			}
		}
	}
	private updateClientAccount(client: IClient, newAccount: IAccount) {
		const oldAccount = client.account;
		client.account = newAccount;
		client.isMod = !client.playerView && isMod(newAccount);
		if (hasRole(oldAccount, 'owner') && !hasRole(newAccount, 'owner')) {
			this.kick(client, 'owner role removed', LeaveReason.None, true);
			return;
		}

		if (!isEqual(oldAccount.roles, newAccount.roles)) {
			this.sendChatCommands(client, client.map);
			refreshEditorAccess(this, client);
		}

		if (oldAccount.ban !== newAccount.ban && isBanned(newAccount)) {
			sendAcl(client);
			this.kick(client, 'kick (ban)');
			return;
		}

		if (oldAccount.shadow !== newAccount.shadow) {
			if (isShadowed(newAccount)) {
				this.shadow(client);
			} else if (isShadowed(oldAccount)) {
				sendAcl(client);
				this.kick(client, 'kick (unshadow)');
				return;
			}
		}

		const shouldSendAcl = oldAccount.mute !== newAccount.mute
			|| oldAccount.ban !== newAccount.ban
			|| oldAccount.shadow !== newAccount.shadow;

		if (shouldSendAcl) {
			sendAcl(client);
		}
	}
	private shadow(client: IClient) {
		client.shadowed = true;
		for (const friend of findAllOnlineFriends(this, client)) {
			friend.updateFriends([toFriendOffline(client)], false);
		}
		this.partyService.clientDisconnected(client);
		this.friendsService.clientDisconnected(client);
		this.notifications.dismissAll(client);

		if (client.pony.region) {
			for (const c of client.pony.region.clients) {
				if (c !== client) {
					pushRemoveEntityToClient(c, client.pony);
				}
			}
		}
	}
	// update notification
	/** Send a restart warning to all active clients. */
	notifyUpdate() {
		for (const client of this.clients) {
			this.notifications.addNotification(client, updateNotification());
		}
	}
	/** Update each connected character's state for this server. */
	saveClientStates() {
		for (const client of this.clients) {
			createAndUpdateCharacterState(client, this.server);
		}
	}
}

// account creation lock
function sendAcl(client: IClient) {
	const acl = isMutedOrShadowed(client) ? fromNow(12 * HOUR) : new Date(0);
	client.actionParam(client.pony.id, Action.ACL, acl.toISOString());
}

function updateNotification(): ServerNotification {
	return {
		id: 0,
		name: '',
		message: 'Server will restart shortly for updates and maintenance',
		flags: NotificationFlags.Ok,
	};
}

function translateInstance(from: ServerMap, to: ServerMap, x: number, y: number) {
	x += (to.editor?.layout.offsetX || 0) - (from.editor?.layout.offsetX || 0);
	y = translateY(y, (to.editor?.layout.offsetY || 0) - (from.editor?.layout.offsetY || 0));
	return isOutsideMap(x, y, to) ? randomPoint(to.spawnArea) : { x, y };
}

/** Resolve the player's current instance again and translate the position across layout offsets. */
export function refreshMap(world: World, client: IClient) {
	const map = findOrCreateMapForClient(world, client.map.id, client);

	if (map) {
		const point = translateInstance(client.map, map, client.pony.x, client.pony.y);
		world.switchToMap(client, map, point.x, point.y);
	} else {
		logger.warn(`Missing map: ${client.map.id}`);
	}
}

/** Request travel by map ID with an optional named spawn. */
export function goToMap(world: World, client: IClient, id: string, spawn?: string) {
	const map = resolveDestination(world, id, client);

	if (map) {
		const area = spawn && map.spawns.get(spawn) || map.spawnArea;
		const { x, y } = randomPoint(area);
		world.switchToMap(client, map, x, y);
	} else {
		logger.warn(`Missing map: ${id}`);
	}
}

function findOrCreateMapInstance(world: World, id: string, instance: string, owner: IClient) {
	let map = world.maps.find(m => m.id === id && m.instance === instance);

	if (!map) {
		// const pool = world.mapPools.get(id);

		// if (!pool) {
		// 	throw new Error(`Invalid map id: ${id}`);
		// }

		switch (id) {
			case 'house':
				map = createHouseMap(world, true);
				break;
			case 'island':
				map = createIslandMap(world, true);
				break;
			default:
				throw new Error(`Invalid map id: ${id}`);
		}

		// map = pool.create();
		map.instance = instance;
		if (owner.party?.id === instance) map.partyLayouts = owner.party.editorLayouts ||= new Map();
		map.lastUsed = Date.now();
		map.controllers.forEach(c => c.initialize(world.now / 1000));
		world.restoreMap(map);
		// Apply the owner's legacy house like a named slot. Its contents can change independently of the editor revision.
		if (id === 'house' && owner.account.savedMap) {
			const data = parseSavedMap(map, owner.account.savedMap, reason => {
				if (!owner.offline) owner.houseLoadWarning = reason;
			});
			if (data) {
				loadMap(world, map, data, { loadEntities: true, loadWalls: true, loadEntitiesAsEditable: true });
				map.regions.forEach(resetRegionUpdates);
			}
		}
		world.maps.push(map);
	}

	return map;
}

/** Resolve the destination for this player. Throws if the ID cannot be resolved. */
export function findOrCreateMapForClient(world: World, id: string, client: IClient) {
	const map = resolveDestination(world, id, client);
	if (!map) throw new Error('Invalid map id: ' + id);
	return map;
}

/** Resolve a public or permitted private map instance for the client. */
export function resolveDestination(world: World, id: string, client: IClient) {
	const map = world.maps.find(m => !m.instance && m.id === id);

	if (map || !world.mode.privateMaps || (id !== 'house' && id !== 'island')) {
		return map;
	}
	if (client.party && !client.useOwnMap) {
		return findOrCreateMapInstance(world, id, client.party.id, client.party.leader);
	}
	return findOrCreateMapInstance(world, id, client.accountId, client);
}

function updateClientCamera(client: IClient) {
	const camera = client.camera;

	updateCamera(camera, client.pony, client.map);

	if (
		client.lastCameraX !== camera.x || client.lastCameraY !== camera.y ||
		client.lastCameraW !== camera.w || client.lastCameraH !== camera.h
	) {
		client.lastCameraX = camera.x;
		client.lastCameraY = camera.y;
		client.lastCameraW = camera.w;
		client.lastCameraH = camera.h;
		return true;
	} else {
		return false;
	}
}

/** Notify friends of a presence or character change. */
export function publishFriendPresence(world: World, client: IClient, characterChanged = false) {
	if (client.accountSettings.hidden || client.shadowed || !client.friends.size) return;
	const data = characterChanged ? toFriendOnline(client) : friendPresence(client);
	for (const friend of findAllOnlineFriends(world, client)) {
		friend.updateFriends([data], false);
	}
}

/** Find the player's friends currently connected to this world. */
export function findAllOnlineFriends(world: World, client: IClient) {
	return compact(Array.from(client.friends.keys())
		.map(account => findClientByAccountId(world, account)));
}

/** Look up a connected session by account ID. */
export function findClientByAccountId(world: World, accountId: string) {
	return world.clientsByAccount.get(accountId);
}

/** Look up a connected session by character ID. */
export function findClientByCharacterId(world: World, characterId: string) {
	return world.clients.find(c => c.characterId === characterId);
}

/** Return up to twelve entries ordered by distance from the specified account. */
export function findClientsAroundAccountId(world: World, accountId: string): AroundEntry[] {
	const client = findClientByAccountId(world, accountId);

	return client ? world.clients
		.filter(c => c !== client && c.map === client.map)
		.map(c => ({
			account: c.accountId,
			distance: distance(client.pony, c.pony),
			party: !!(c.party && c.party === client.party),
		}))
		.filter(x => x.distance < 5 || x.party)
		.sort((a, b) => a.distance - b.distance)
		.slice(0, 12) : [];
}
