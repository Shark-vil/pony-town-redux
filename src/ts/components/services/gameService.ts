import { Injectable, NgZone, ErrorHandler } from '@angular/core';
import { merge } from 'lodash';
import { createClientSocket, SocketService, ClientOptions, ClientErrorHandler } from 'ag-sockets/dist/browser';
import { ServerInfo, GameStatus, AccountData, LeaveReason } from '../../common/interfaces';
import { GameServer } from '../../common/serverContracts';
import { findById, includes } from '../../common/utils';
import { RequestError } from './httpUtils';
import { OFFLINE_ERROR, CONNECTION_ERROR, PROTECTION_ERROR, SERVER_VERSION_ERROR, VERSION_ERROR } from '../../common/errors';
import { BROWSER_NOT_SUPPORTED_ERROR } from '../../client/constants';
import { startGameLoop, GameLoop } from '../../client/gameLoop';
import { ClientActions } from '../../client/clientActions';
import { socketOptions, version, SOCKET_CONNECT_TIMEOUT } from '../../client/data';
import { PonyTownGame } from '../../client/game';
import { Model } from './model';
import { ErrorReporter } from './errorReporter';
import { meetsRequirement } from '../../common/accountUtils';
import { isLanguage, isFocused, sortServersForRussian } from '../../client/clientUtils';
import { StorageService } from './storageService';

export interface ClientSocketService extends SocketService<ClientActions, GameServer> { }

function createSocket(
	gameService: GameService, game: PonyTownGame, model: Model, zone: NgZone, options: ClientOptions,
	token: string, errorHandler: ClientErrorHandler
): ClientSocketService {
	const socket = createClientSocket<ClientActions, GameServer>(options, token, errorHandler);
	socket.client = new ClientActions(gameService, game, model, zone);

	if (!socket.supportsBinary) {
		throw new Error(BROWSER_NOT_SUPPORTED_ERROR);
	}

	return socket;
}

@Injectable({
	providedIn: 'root',
})
export class GameService {
	playing = false;
	joining = false;
	offline = false;
	protectionError = false;
	rateLimitError = false;
	versionError = false;
	server?: ServerInfo;
	servers: ServerInfo[] = [];
	error?: string;
	leftMessage?: string;
	private safelyLeft = false;
	private finishConnection?: (error?: Error) => void;
	private gameLoop?: GameLoop;
	private disconnectedTimeout?: any;
	private initialized = false;
	private update?: boolean;
	private locked = false;
	constructor(
		private model: Model,
		private game: PonyTownGame,
		private zone: NgZone,
		private errorHandler: ErrorHandler,
		private errorReporter: ErrorReporter,
		private storage: StorageService,
	) {
		this.pollStatus();
	}
	get selected() {
		return this.game.selected;
	}
	get account() {
		return this.model.account;
	}
	get canPlay(): boolean {
		return !!this.model.pony &&
			!!this.model.pony.name &&
			!this.model.pending &&
			!this.joining &&
			!!this.server &&
			!this.server.offline &&
			!this.rateLimitError &&
			!this.versionError &&
			!this.locked;
	}
	get updateWarning(): boolean {
		return !!this.update;
	}
	get filterSwearWords(): boolean {
		return !!(this.server && this.server.filter)
			|| !!(this.account && this.account.settings && this.account.settings.filterSwearWords);
	}
	get wasPlaying() {
		return this.storage.getBoolean('playing');
	}
	async join(ponyId?: string) {
		this.errorReporter.captureEvent({ name: 'Join' });
		const server = this.server;

		if (this.playing || this.joining || this.versionError || !server || server.offline) {
			return;
		}

		if (typeof WebSocket === 'undefined' || typeof Float32Array === 'undefined') {
			throw new Error(BROWSER_NOT_SUPPORTED_ERROR);
		}

		const options = { ...socketOptions(), path: server.path, host: server.host };
		const target = { serverId: server.id, version, stamp: options.hash };
		this.joining = true;
		this.leftMessage = undefined;
		this.safelyLeft = false;

		try {
			if (ponyId === undefined) {
				const pony = await this.model.savePony(this.model.pony, false, target);
				if (this.safelyLeft) return;
				ponyId = pony.id;
			}

			const { token, alert } = await this.model.join(target, ponyId);
			if (this.safelyLeft) return;
			if (!token) {
				this.model.accountAlert = alert;
				this.joining = false;
				this.errorReporter.captureEvent({ name: 'Not joined game' });
				return;
			}

			await this.zone.runOutsideAngular(async () => {
				const errorHandler = this.errorReporter.createClientErrorHandler(options);
				const socket = createSocket(this, this.game, this.model, this.zone, options, token, errorHandler);

				if (this.gameLoop) this.gameLoop.cancel();
				this.game.startup(socket, this.model.isMod);
				this.gameLoop = startGameLoop(this.game, e => this.handleGameError(e));

				await this.gameLoop.started;
				this.errorReporter.captureEvent({ name: 'gameLoop.started' });
				await this.connect(socket);
				this.errorReporter.captureEvent({ name: 'socketConnected' });
			});

			this.errorReporter.captureEvent({ name: 'Joined game' });
		} catch (e) {
			this.errorReporter.captureEvent({ name: 'Failed to join game', error: e.message });
			if (e.message === VERSION_ERROR) this.versionError = true;
			if (e.message === SERVER_VERSION_ERROR) {
				server.offline = true;
				server.incompatible = true;
			}
			if (!this.safelyLeft) this.left('join.catch');
			throw e;
		}
	}
	leave(reason: string) {
		this.errorReporter.captureEvent({ name: 'Leave', reason });
		if (!this.finishConnection) this.game.leave();
		this.left('leave');
	}
	joined() {
		if (this.finishConnection) this.finishConnection();
		this.errorReporter.captureEvent({ name: 'Joined' });
		this.storage.setBoolean('playing', true);
		clearTimeout(this.disconnectedTimeout);
		setTimeout(() => {
			this.joining = false;
			this.playing = true;
		});
	}
	left(from: string, reason = LeaveReason.None) {
		this.errorReporter.captureEvent({ name: 'Left', from, reason });
		this.storage.setBoolean('playing', false);
		this.safelyLeft = true;
		if (this.finishConnection) this.finishConnection(new Error('Cancelled joining'));

		if (reason === LeaveReason.Swearing) {
			this.leftMessage = 'Kicked for swearing or inappropriate language';
			this.locked = true;
		} else {
			this.leftMessage = undefined;
		}

		if (this.gameLoop) {
			this.errorReporter.captureEvent({ name: 'gameLoop.cancel()' });
			this.gameLoop.cancel();
			this.gameLoop = undefined;
		}

		clearTimeout(this.disconnectedTimeout);

		setTimeout(() => {
			this.joining = false;
			this.playing = false;
		});

		if (this.locked) {
			setTimeout(() => {
				this.locked = false;
			}, 7000);
		}

		if (this.model.friends) {
			for (const friend of this.model.friends) {
				friend.online = false;
				friend.entityId = 0;
			}
		}

		this.game.release();
		this.game.onLeft.next();
	}
	disconnected() {
		this.errorReporter.captureEvent({ name: 'Disconnected' });
		clearTimeout(this.disconnectedTimeout);

		if (!this.safelyLeft) {
			this.disconnectedTimeout = setTimeout(() => this.left('disconnected.timeout'), SOCKET_CONNECT_TIMEOUT);
		}
	}
	invalidVersion() {
		this.versionError = true;
		if (this.finishConnection) {
			this.finishConnection(new Error(VERSION_ERROR));
		} else if (this.playing) {
			this.left('invalidVersion');
		}
	}
	private pollStatus() {
		if (this.versionError || this.model.loadingError === 'invalid-version') return;
		return this.getAndUpdateStatus(this.account)
			.finally(() => {
				setTimeout(() => this.pollStatus(), this.initialized ? 10000 : 500);
			});
	}
	private getAndUpdateStatus(account: AccountData | undefined) {
		if (this.joining || this.playing || !account || !isFocused()) {
			return Promise.resolve();
		} else {
			return this.model.status(this.initialized)
				.then(status => this.updateStatus(account, status))
				.catch((e: RequestError) => {
					DEVELOPMENT && e.message !== VERSION_ERROR && console.error(e);
					this.offline = e.message === OFFLINE_ERROR;
					if (e.message === VERSION_ERROR) this.versionError = true;
					this.protectionError = e.message === PROTECTION_ERROR;
				});
		}
	}
	private updateStatus(account: AccountData, status: GameStatus) {
		this.initialized = true;
		this.offline = false;
		if (status.version && status.version !== version) this.versionError = true;
		this.update = status.update;

		for (const server of status.servers) {
			const existing = findById(this.servers, server.id);

			if (existing) {
				merge(existing, server);
			} else if ('name' in server) {
				const info = server as ServerInfo;
				info.countryFlags = info.flag && /^[a-z]{2}( [a-z]{2})*$/.test(info.flag) ? info.flag.split(/ /g) : [];

				if (info.name && account && meetsRequirement(account, info.require)) {
					this.servers.push(info);
				}
			} else {
				// got new server on the list
				this.initialized = false;
			}
		}

		for (let i = this.servers.length - 1; i >= 0; i--) {
			if (!findById(status.servers, this.servers[i].id)) {
				this.servers.splice(i, 1);
			}
		}

		if (isLanguage('ru')) {
			this.servers.sort(sortServersForRussian);
		}

		if (!this.server && account.settings.defaultServer) {
			this.server = findById(this.servers, account.settings.defaultServer);

			if (DEVELOPMENT && /join/.test(this.model.pony.name)) {
				setTimeout(() => this.join(this.model.pony.id));
			}
		}

		if (!includes(this.servers, this.server)) {
			this.server = undefined;
		}
	}
	private handleGameError(error: Error) {
		this.errorReporter.captureEvent({ name: 'handleGameError', error: error.message });
		this.error = error.message;
		this.errorHandler.handleError(error);
		this.leave('handleGameError');
	}
	private connect(socket: ClientSocketService) {
		// A restarted server can reject the token before ag-sockets receives a version or a disconnect event.
		return new Promise<void>((resolve, reject) => {
			const finish = (error?: Error) => {
				clearTimeout(timeout);
				this.finishConnection = undefined;
				this.zone.run(() => error ? reject(error) : resolve());
			};
			const timeout = setTimeout(() => finish(new Error(CONNECTION_ERROR)), SOCKET_CONNECT_TIMEOUT);
			this.finishConnection = finish;

			try {
				socket.connect();
			} catch (e) {
				finish(e);
			}
		});
	}
}
