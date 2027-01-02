import { NgZone } from '@angular/core';
import { SocketClient } from 'ag-sockets/dist/browser';
import { GameClient } from '../common/clientContracts';
import { clientModes } from '../modes/runtime';
import { ModeConnection } from './modeNetwork';
import type { ScriptReport } from '../common/scriptReport';
import {
	PartyDetails, MapInfo, WorldState, PartyFlags, Action, NotificationFlags, LeaveReason, SayData, MapState,
	defaultMapState, InfoFlags, PonyData, FriendStatusData, BuildSound
} from '../common/interfaces';
import { PartyMember, Pony, Apply, WorldMap } from './interfaces';
import { hasFlag, findById } from '../common/utils';
import { isPony } from './pony';
import { setTileAtRegion, findEntityById, createWorldMap, removeRegions, updateMapState } from './worldMap';
import { GameService } from '../components/services/gameService';
import { PonyTownGame } from './game';
import { supportsLetAndConst, isInIncognitoMode } from './clientUtils';
import { savePlayerPosition, setAclCookie } from './sec';
import { updateParty } from './partyUtils';
import { EditorAccess } from '../common/mapEditor';
import { addNotification, removeNotification, markGameAsLoaded, resetGameFields, isSelected } from './gameUtils';
import { Model } from '../components/services/model';
import { decodeUpdate } from '../common/encoders/updateDecoder';
import {
	updatePonyInfoWithPoof, subscribeRegion, handleUpdates, handleUpdateEntity, handleRemoveEntity, handleSays,
	handleEntityInfo, handleUpdatePonies, filterEntityName, handleUpdateFriends
} from './handlers';
import { nameToHTML } from './emoji';

function findPonyById(map: WorldMap, id: number) {
	const entity = findEntityById(map, id);
	return entity && isPony(entity) ? entity : undefined;
}

/** Apply server callbacks to the current browser game session. */
export class ClientActions implements SocketClient, GameClient {
	readonly modes = new ModeConnection(clientModes, this.game);

	modeMessage(ticket: string, sequence: number, id: string, data: string) {
		const socket = this.game.socket;
		if (socket?.client === this && socket.isConnected) {
			try {
				this.apply(() => {
					if (!this.modes.receive(socket.server, ticket, sequence, id, data)) this.invalidVersion();
				});
			} catch {
				this.modes.close();
				console.error('Could not open or update mode view');
			}
		}
	}
	/** Bind callbacks to the game and its Angular session. */
	constructor(private gameService: GameService, private game: PonyTownGame, private model: Model, private zone: NgZone) {
	}
	private apply: Apply = func => this.zone.run(func);
	/** Reset local state, announce the join and report browser capabilities. */
	connected() {
		resetGameFields(this.game);
		this.game.map = createWorldMap();
		this.game.player = undefined;
		this.game.joined();
		this.apply(() => this.gameService.joined());

		const supportsWasm = typeof WebAssembly !== 'undefined';
		const info = 0 |
			(isInIncognitoMode ? InfoFlags.Incognito : 0) |
			(supportsWasm ? InfoFlags.SupportsWASM : 0) |
			(supportsLetAndConst() ? InfoFlags.SupportsLetAndConst : 0);

		this.game.send(server => server.actionParam2(Action.Info, info));
	}
	/** Close mode views and reset the game only if this is still the active socket. */
	disconnected() {
		this.modes.close();
		// A previous WebSocket can finish closing after the next Play session has started.
		if (this.game.socket?.client !== this) return;
		if (this.game.ownerTools) this.game.ownerTools.close();
		resetGameFields(this.game);
		this.apply(() => this.gameService.disconnected());
	}
	/** Notify the game service that this client build is incompatible. */
	invalidVersion() {
		this.apply(() => this.gameService.invalidVersion());
	}
	queue(place: number) {
		this.game.placeInQueue = place;
	}
	chatCommands(names: string[]) {
		this.apply(() => this.game.chatCommands.next(names));
	}
	editorAccess(access: EditorAccess | null) {
		if (this.game.socket?.client !== this) return;
		this.apply(() => this.game.mapEditorAccess.next(access));
	}
	scriptReport(report: ScriptReport) {
		if (!DEVELOPMENT || this.game.socket?.client !== this) return;
		const { mode, status, revision, active, diagnostics } = report;
		for (const { file, line, column, message, stack } of diagnostics) {
			const source = `src/ts/modes/${mode}/server/rules/${file}:${line}:${column}`;
			const text = `[scripts] ${mode} #${revision} ${status} (active #${active}) ${source} ${message}` +
				(report.watcherStopped ? ' Restart development to watch for edits.' : '') + (stack ? '\n' + stack : '');
			if (status === 'Error') console.error(text);
			else if (status === 'Warning') console.warn(text);
			// eslint-disable-next-line no-restricted-syntax -- developers can filter informational build messages
			else console.info(text);
		}
		this.apply(() => this.game.scriptReport = report);
	}
	worldState(state: WorldState, initial: boolean) {
		this.game.placeInQueue = 0;
		this.game.setWorldState(state, initial);
	}
	mapState(info: MapInfo, state: MapState) {
		this.modes.close();
		this.editorAccess(null);
		this.game.scriptReport = undefined;
		this.game.minimap = undefined;
		this.game.map = createWorldMap(info, state);
		this.game.player = undefined;
		this.game.setupMap();
		updateMapState(this.game.map, defaultMapState, this.game.map.state);
	}
	mapUpdate(state: MapState) {
		const prevState = this.game.map.state;
		this.game.map.state = state;
		const before = prevState.environment;
		const env = state.environment;
		if ((before && before.time) !== (env && env.time) || (before && before.pausedAt) !== (env && env.pausedAt))
			this.game.environmentClock.sync(performance.now(), env);
		if ((before && before.season) !== (env && env.season))
			this.game.applyMapSeason();
		updateMapState(this.game.map, prevState, this.game.map.state);
	}
	mapSwitching() {
		this.modes.close();
		this.apply(() => this.game.minimap = undefined);
		this.game.loaded = false;
		this.game.placeInQueue = 0;

		if (this.game.player) {
			this.game.player.vx = 0;
			this.game.player.vy = 0;
		}
	}
	mapTest(width: number, height: number, buffer: Uint8Array) {
		const { map, minimap } = this.game;
		if (width !== map.width || height !== map.height || buffer.length !== width * height * 4) return;

		const data = new Uint32Array(width * height);
		(new Uint8Array(data.buffer)).set(buffer);
		this.apply(() => this.game.minimap = { width, height, data, visible: !!minimap && minimap.visible });
	}
	myEntity(id: number, name: string, info: string, characterId: string, crc: number) {
		this.game.playerId = id;
		this.game.playerName = name;
		this.game.playerInfo = info;
		this.game.playerCRC = crc;

		const pony = findById(this.model.ponies, characterId);

		if (pony) {
			this.model.selectPony(pony);
		}

		if (this.game.party) {
			this.game.party.members.forEach(m => m.self = m.id === id);
			this.game.onPartyUpdate.next();
		}

		const entity = findEntityById(this.game.map, id) as Pony | undefined;

		if (entity) {
			entity.name = name;
			updatePonyInfoWithPoof(this.game, entity, info, crc);
		}

		this.game.onActionsUpdate.next();
	}
	update(unsubscribes: number[], subscribes: Uint8Array[], updates: Uint8Array | null, regions: Uint8Array[], says: SayData[]) {
		removeRegions(this.game.map, unsubscribes);

		for (const subscribe of subscribes) {
			subscribeRegion(this.game, subscribe);
		}

		if (subscribes.length) {
			markGameAsLoaded(this.game);
		}

		if (updates) {
			handleUpdates(this.game, updates);
		}

		for (const region of regions) {
			const { x, y, updates, removes, tiles } = decodeUpdate(region);

			for (const update of updates) {
				handleUpdateEntity(this.game, update);
			}

			for (const id of removes) {
				handleRemoveEntity(this.game, id);
			}

			for (const tile of tiles) {
				setTileAtRegion(this.game.map, x, y, tile.x, tile.y, tile.type);
			}
		}

		for (const [id, message, type] of says) {
			handleSays(this.game, id, message, type);
		}
	}
	fixPosition(x: number, y: number, safe: boolean) {
		if (DEVELOPMENT && !TESTS && !safe) {
			console.error(`fix position (${x.toFixed(2)}, ${y.toFixed(2)})`);
		}

		const player = this.game.player;

		if (player) {
			player.x = x;
			player.y = y;
			savePlayerPosition();
		}

		this.game.send(server => server.fixedPosition());
	}
	actionParam(id: number, action: Action, param: any) {
		switch (action) {
			case Action.ACL:
				if (id === this.game.playerId && param) {
					setAclCookie(param);
				}
				break;
			case Action.FriendsCRC:
				this.game.nextFriendsCRC = 0;
				break;
			default:
				DEVELOPMENT && !TESTS && console.error(`actionParam: Invalid action: ${action}`);
		}
	}
	left(reason: LeaveReason) {
		this.game.player = undefined;
		this.game.map = createWorldMap();
		this.apply(() => this.gameService.left('clientActions.left', reason));
	}
	addNotification(id: number, entityId: number, name: string, message: string, note: string, flags: NotificationFlags) {
		const defaultCharacter = hasFlag(flags, NotificationFlags.Supporter) ? this.game.supporterPony : this.game.offlinePony;
		const pony = (entityId && findPonyById(this.game.map, entityId)) || defaultCharacter;

		const filteredName = filterEntityName(this.game, name, hasFlag(flags, NotificationFlags.NameBad));
		message = message.replace(/#NAME#/g, nameToHTML(filteredName || ''));

		this.apply(() => addNotification(this.game, { id, message, note, pony, flags, entityId }));
	}
	removeNotification(id: number) {
		this.apply(() => removeNotification(this.game, id));
	}
	updateSelection(currentId: number, newId: number) {
		if (isSelected(this.game, currentId)) {
			this.game.select(newId ? findPonyById(this.game.map, newId) : undefined);
		}
	}
	updateParty(party: [number, PartyFlags][] | undefined) {
		const members = party && party.map<PartyMember>(([id, flags]) => ({
			id,
			pony: findPonyById(this.game.map, id) || this.game.fallbackPonies.get(id),
			self: id === this.game.playerId,
			leader: hasFlag(flags, PartyFlags.Leader),
			pending: hasFlag(flags, PartyFlags.Pending),
			offline: hasFlag(flags, PartyFlags.Offline),
		}));

		if (members) {
			const missing = members.filter(p => !p.pony).map(p => p.id);

			if (missing.length) {
				this.game.send(server => server.getPonies(missing));
			}
		}

		this.apply(() => {
			this.game.party = updateParty(this.game.party, members);
			this.game.onPartyUpdate.next();
		});
	}
	updatePonies(ponies: PonyData[]) {
		handleUpdatePonies(this.game, ponies);
	}
	updateFriends(friends: FriendStatusData[], removeMissing: boolean) {
		handleUpdateFriends(this.game, friends, removeMissing);
	}
	entityInfo(id: number, name: string, crc: number, nameBad: boolean) {
		handleEntityInfo(this.game, id, name, crc, nameBad);
	}
	entityList(value: { name: string; x: number; y: number; }[]) {
		if (DEVELOPMENT || BETA) {
			const list = value.map(({ name, x, y }) => `${name}(${x.toFixed(2)}, ${y.toFixed(2)})`).join('\n');
			console.log(`ENTITIES:\n${list}`);
		}
	}
	testPositions(data: { frame: number; x: number | undefined; y: number | undefined; moved: boolean; }[]) {
		if (DEVELOPMENT) {
			const round = (x: number) => Math.round(x * 100);
			const same = (ax = 0, ay = 0, bx = 0, by = 0) => round(ax) === round(bx) && round(ay) === round(by);
			const fmt = (x: number | undefined) => (x === undefined ? '-' : x.toFixed(2)).padStart(5);

			for (let i = 1; i < data.length; i++) {
				if (data[i - 1].frame !== (data[i].frame - 1)) {
					data.splice(i, 0, { frame: data[i - 1].frame + 1, x: undefined, y: undefined, moved: false });
				}
			}

			const clientIndex = this.game.positions.findIndex(p => p.moved);
			const serverIndex = data.findIndex(p => p.moved);
			const offset = serverIndex - clientIndex;

			const dat = data.map((p, i) => {
				const pt = this.game.positions[i - offset] || { x: undefined, y: undefined };
				return { frame: p.frame, ax: p.x, ay: p.y, bx: pt.x, by: pt.y, serverMoved: p.moved, clientMoved: pt.moved };
			});

			const log = dat.map(({ frame, ax, ay, bx, by, serverMoved, clientMoved }, i) =>
				`${frame.toString().padStart(7)} | ` +
				`${fmt(ax)}, ${fmt(ay)} ${serverMoved ? 'M' : ' '} | ` +
				`${fmt(bx)}, ${fmt(by)} ${clientMoved ? 'M' : ' '} | ` +
				`${same(ax, ay, bx, by) ? '= ' : '  '} ` +
				`${i > 0 && dat[i - 1].frame !== (frame - 1) ? 'I ' : '  '}`)
				.join('\n');

			console.log(
				`  frame |     server     |     client     |    \n` +
				`-----------------------------------------------\n` +
				`${log}`);
		}
	}
	buildSound(sound: BuildSound) {
		switch (sound) {
			case BuildSound.Place: return this.game.playEffect('place');
			case BuildSound.Undo: return this.game.playEffect('undo');
			case BuildSound.Rotate: return this.game.playEffect('rotate');
		}
	}
	partyDetails(details: PartyDetails) {
		this.apply(() => {
			if (this.game.party) {
				this.game.party.details = details;
				this.game.onPartyUpdate.next();
			}
		});
	}
}
