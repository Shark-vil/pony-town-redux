import { Router, RequestHandler } from 'express';
import { GameStatus, ServerInfo, ServerInfoShort } from '../../common/interfaces';
import { Settings } from '../../common/adminInterfaces';
import { InternalGameServerState, ServerLiveSettings } from '../adminInterfaces';
import { createLoginServerStatus } from '../api/internal-login';
import { hash, offline } from '../requestUtils';
import { servers } from '../internal';
import { version } from '../config';
import { isServerOffline } from '../serverUtils';
import { StatsTracker } from '../stats';
import { MIN_ADULT_AGE } from '../constants';
import { getServerChangelog } from '../api/changelog';

function isServerSafe(server: InternalGameServerState) {
	return server.state.alert !== '18+';
}

function toServerState(server: InternalGameServerState): ServerInfo {
	const { name, path, desc, flag, alert, online, settings, require, host } = server.state;

	return {
		id: server.id,
		name,
		path,
		desc,
		host,
		flag,
		alert,
		dead: false,
		online,
		offline: isServerOffline(server),
		filter: !!settings.filterSwears,
		require,
	};
}

function toServerStateShort(server: InternalGameServerState): ServerInfoShort {
	return {
		id: server.id,
		online: server.state.online,
		offline: isServerOffline(server),
	};
}

function getGameStatus(
	servers: InternalGameServerState[], live: ServerLiveSettings, short: boolean, age: number
): GameStatus {
	const adult = age >= MIN_ADULT_AGE;

	return {
		version,
		update: live.updating ? true : undefined,
		servers: servers
			.filter(s => isServerSafe(s) || adult)
			.map(short ? toServerStateShort : toServerState),
	};
}

export default function (settings: Settings, live: ServerLiveSettings, statsTracker: StatsTracker) {
	const app = Router();

	// Public status readers can omit the header. A disconnected tab needs to detect a release even if its token expired.
	const checkVersion: RequestHandler = (req, res, next) => req.get('api-version') === undefined ? next() : hash(req, res, next);

	app.get('/game/status', offline(settings), checkVersion, (req, res) => {
		const status = getGameStatus(servers, live, req.query.short === 'true', Number(req.query.d) | 0);
		res.json(status);
		statsTracker.logRequest(req, status);
	});

	app.get('/game/login-status', offline(settings), (_, res) => {
		res.json({ showTestingWarning: !!createLoginServerStatus(settings, live).showTestingWarning });
	});

	app.post('/csp', offline(settings), (_, res) => {
		//logger.warn('CSP report', getIPFromRequest(req), req.body['csp-report']);
		res.sendStatus(200);
	});

	app.get('/changelog', offline(settings), (req, res) => {
		res.set('Cache-Control', 'private, no-store').json(getServerChangelog(req.user));
	});

	return app;
}
