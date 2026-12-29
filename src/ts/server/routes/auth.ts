import { Router, Request, Response, RequestHandler } from 'express';
import passport from 'passport';
import { Strategy as LocalStrategy } from 'passport-local';
import { MINUTE } from '../../common/constants';
import { fromNow, hasFlag, includes } from '../../common/utils';
import { BannedMuted, Settings, AccountFlags } from '../../common/adminInterfaces';
import { ServerConfig, ServerLiveSettings } from '../adminInterfaces';
import { Account, IAccount, Origin, IOrigin } from '../db';
import { limit, auth as authRequest, wrap } from '../requestUtils';
import { CreateAccountOptions, findOrCreateAccount, SuspiciousCheckers, getAccountAlertMessage } from '../accountUtils';
import { create, createFromRequest } from '../reporter';
import { logger, logServer, system } from '../logger';
import { providers, getProfile, Profile } from '../oauth';
import { accountChanged, RemovedDocument } from '../internal';
import { UserError, isUserError, reportUserError } from '../userError';
import { kickFromAllServers } from '../api/admin';
import { createIsSuspiciousName, createIsSuspiciousAuth } from '../security';
import { isBanned, isActive } from '../adminUtils';
import { mergeAccounts } from '../api/merge';
import { findOrCreateAuth } from '../authUtils';
import { getOriginFromHTTP, getOrigin, addOrigin } from '../originUtils';
import { config } from '../config';
import { checkConfirmation, lockSeconds, verifyCaptcha } from '../passwordProtection';
import { InvalidCredentials, findPasswordAccount, normalizeLoginName, registerPasswordAccount } from '../passwordAuth';

declare module 'express-session' {
	interface SessionData {
		[key: `oauth:${string}`]: {
			state?: string | { handle: string; };
			oauth_token?: string;
			merge?: { accountId: string; expires: number; };
		} | undefined;
	}
}

interface OAuthRequest extends Request {
	mergeAccount?: string;
}

const FRESH_ACCOUNT_TIME = 1 * MINUTE;

/* tslint:disable */
const ignoreErrors = [
	'Service unavailable', // replacement for twitter HTTP error
	'Internal error',
	'User denied your request',
	'Code was already redeemed.',
	'Code is invalid or expired.',
	'This authorization code has expired.',
	'This authorization code has been used.',
	'Failed to fetch user profile',
	'Failed to obtain access token',
	'Failed to find request token in session',
	'User authorization failed: user is deactivated.',
	'User authorization failed: user revoke access for this token.',
	'Backend Error',
	'TokenError',
	'Bad Request',
	'Rate limit exceeded',
	`Sorry, this feature isn't available right now: An error occurred while processing this request. Please try again later.`,
	'Przepraszamy, ta funkcja nie jest obecnie dostępna: Podczas przetwarzania żądania wystąpił błąd. Spróbuj ponownie później.',
	'К сожалению, эта функция сейчас не доступна: Во время обработки запроса возникла ошибка. Пожалуйста, попробуйте еще раз позже',
	'К сожалению, эта функция сейчас не доступна: Во время обработки запроса возникла ошибка. Пожалуйста, попробуйте еще раз позже.',
	'Desculpe, esse recurso não está disponível no momento: Ocorreu um erro ao processar essa solicitação. Tente novamente mais tarde.',
	'Esta aplicación no está disponible: La aplicación que intentas usar ya no está disponible o tiene el acceso restringido.',
	'Xin lỗi, tính năng này không khả dụng ngay bây giờ: Đã xảy ra lỗi khi xử lý yêu cầu này. Vui lòng thử lại sau.',
	'Lo sentimos, esta función no está disponible ahora: Ocurrió un error mientras se procesaba la solicitud. Vuelve a intentarlo más tarde.',
	`The access token is invalid since the user hasn't engaged the app in longer than 90 days.`,
	`Application Unavailable: The application you're trying to use is either no longer available or access is restricted.`,
	'An unexpected error has occurred. Please retry your request later.',
	'Code was invalid or expired. ',
	'Internal server error: could not check access_token now, check later.',
	'failed to fetch user profile',
	'Failed to obtain request token',
	'User canceled the Dialog flow',
	'Internal Error',
	'Bad Authentication data.',
	'Diese Function ist vorübergehend nicht verfügbar',
	'Diese Funktion ist vorübergehend nicht verfügbar',
	'User authorization failed: no access_token passed.',
	'Ungültiges Anfrage-Token.',
	'Invalid Credentials',
	'Invalid code.',
	'Internal server error: Database problems, try later',
	'An invalid Platform session was found.: An invalid Platform session was found.',
	`Cannot read property 'id' of undefined`, // patreon error
	'User Rate Limit Exceeded. Rate of requests for user exceed configured project quota. You may consider re-evaluating expected per-user traffic to the API and adjust project quota limits accordingly. You may monitor aggregate quota usage and adjust limits in the API Console: https://console.developers.google.com/apis/api/plus.googleapis.com/quotas?project=200390553857',
];

function kickCurrentUser(req: Request) {
	const user = req.user as IAccount | undefined;

	if (user) {
		kickFromAllServers(user.id)
			.catch(e => logger.error(e));
	}
}

function logIn(req: Request, account: IAccount) {
	return new Promise<void>((resolve, reject) => {
		kickCurrentUser(req);
		req.logIn(account, e => e ? reject(e) : resolve());
	});
}

function getIP(req: Request) {
	return req.ip || req.ips[0];
}

function reportError(server: ServerConfig, message: string, e: Error, req: Request) {
	createFromRequest(server, req).danger(message, e.toString());
	logger.error(message, e);
}

function fixTwitterErrorMessage(message: string) {
	return /^<!DOCTYPE html>/.test(message) ? 'Service unavailable' : message;
}

async function checkBanField(
	server: ServerConfig, account: IAccount, field: keyof BannedMuted, message: string, origin: IOrigin
) {
	if (isActive(origin[field]) && !isActive(account[field])) {
		create(server, account._id, undefined, origin).warn(message);
		account[field] = origin[field];
		await account.save();
	}
}

async function loginUser(server: ServerConfig, req: Request, res: Response, account: IAccount, passwordLogin = false) {
	const origin = await Origin.findOne({ ip: getIP(req) }).exec();

	await addOrigin(account, getOrigin(req));

	if (origin) {
		await checkBanField(server, account, 'mute', 'Muted account by origin', origin);
		await checkBanField(server, account, 'shadow', 'Shadowed account by origin', origin);
		await checkBanField(server, account, 'ban', 'Banned account by origin', origin);
	}

	if (isBanned(account)) {
		// const message = isTemporarilyBanned(account) ? `Account locked()` : 'Account locked';
		throw new UserError('Account locked', undefined, getAccountAlertMessage(account));
	}

	if (passwordLogin) {
		await Account.updateOne({ _id: account._id }, { lastVisit: new Date() }).exec();
	}
	await logIn(req, account);
	await accountChanged(account._id.toString());

	const isFresh = account.createdAt && account.createdAt.getTime() > fromNow(-FRESH_ACCOUNT_TIME).getTime();
	const redirect = isFresh ? '/account' : '/';
	if (passwordLogin && req.get('Accept') === 'application/json') {
		res.json({ redirect });
	} else {
		res.redirect(redirect);
	}
}

async function mergeUser(req: Request, res: Response, account: IAccount, removedDocument: RemovedDocument) {
	const user = req.user as IAccount;
	const userId = user._id.toString();
	const accountId = account._id.toString();

	if (userId !== accountId) {
		await mergeAccounts(userId, accountId, 'by user', removedDocument, false);
	}

	res.redirect('/account?merged=true');
}

function handleErrorAndRedirect(
	server: ServerConfig, url: string, message: string, e: Error, req: Request, res: Response
) {
	if (isUserError(e)) {
		reportUserError(e, server, req);
		url += `?error=${encodeURIComponent(e.message)}`;

		if (e.userInfo) {
			url += `&alert=${encodeURIComponent(e.userInfo)}`;
		}
	} else {
		reportError(server, `Auth error: ${message}`, e, req);
		url += `?error=${encodeURIComponent(message)}`;
	}

	res.redirect(url);
}

async function handleAuth(
	server: ServerConfig, live: ServerLiveSettings, removedDocument: RemovedDocument,
	req: OAuthRequest, res: Response, error: Error | null, account: IAccount | null,
) {
	const merge = req.mergeAccount;

	try {
		if (error) {
			if (isUserError(error)) {
				throw error;
			}

			const message = fixTwitterErrorMessage(error.message);
			const ignore = includes(ignoreErrors, message);
			throw new UserError(message, ignore ? undefined : { error, desc: `url: ${req.path}` });
		}

		if (!account) {
			throw new UserError('No account');
		}

		if (merge && !hasFlag(account.flags, AccountFlags.BlockMerging)) {
			if (live.shutdown) {
				throw new Error(`Cannot merge while server is shutdown`);
			}

			await mergeUser(req, res, account, removedDocument);
		} else {
			await loginUser(server, req, res, account);
		}
	} catch (e) {
		const message = merge ? 'Account merge error' : 'Authentication error';
		handleErrorAndRedirect(server, merge ? '/account' : '/', message, e, req, res);
	}
}

function createHandler(
	server: ServerConfig, live: ServerLiveSettings, id: string, failureRedirect: string,
	removedDocument: RemovedDocument, action: 'login' | 'merge' | 'callback'
): RequestHandler {
	const key = `oauth:${id}` as const;
	return (req: OAuthRequest, res, next) => {
		const session = req.session!;
		if (action !== 'callback') {
			// Passport handles errors before checking state. Never process a callback on a start route.
			if (Object.keys(req.query).length || req.body?.code) return res.redirect(failureRedirect);
			session[key] = action === 'merge' ? {
				merge: { accountId: (req.user as IAccount).id, expires: Date.now() + 10 * MINUTE },
			} : {};
		} else {
			const pending = session[key];
			if (!pending) return res.redirect(failureRedirect);

			// Check the current Passport state (PKCE uses a handle) or OAuth 1 token before consuming the intent.
			const state = typeof pending.state === 'string' ? pending.state : pending.state?.handle;
			const matches = state ? req.query.state === state :
				pending.oauth_token && (req.query.oauth_token || req.query.denied) === pending.oauth_token;
			if (!matches) return res.redirect(failureRedirect);

			const { merge } = pending;
			const code = state ? req.query.code : req.query.oauth_verifier;
			if (req.query.error || req.query.error_code || req.query.denied ||
				typeof code !== 'string' || !code ||
				(merge && (merge.expires <= Date.now() || merge.accountId !== (req.user as IAccount | undefined)?.id))) {
				delete session[key];
				return res.redirect(failureRedirect);
			}
			req.mergeAccount = merge?.accountId;
		}

		const handler = passport.authenticate(id, { failureRedirect }, (error: Error | null, account: IAccount | null) => {
			delete session[key];
			return handleAuth(server, live, removedDocument, req, res, error, account);
		});

		return handler(req, res, next);
	};
}

export function authRoutes(
	host: string, server: ServerConfig, settings: Settings, live: ServerLiveSettings, mockLogin: boolean,
	removedDocument: RemovedDocument
) {
	const failureRedirect = `/?error=${encodeURIComponent('Authentication failed')}`;
	const app = Router();
	const checkers: SuspiciousCheckers = {
		isSuspiciousName: createIsSuspiciousName(settings),
		isSuspiciousAuth: createIsSuspiciousAuth(settings),
	};

	providers.filter(p => !!p.auth).forEach(({ id, strategy, auth, connectOnly, additionalOptions = {} }) => {
		const callbackURL = `${host}auth/${id}/callback`;
		const options = {
			...additionalOptions,
			...auth,
			callbackURL,
			scope: additionalOptions.scope || ['email'],
			sessionKey: `oauth:${id}`,
			state: true,
			passReqToCallback: true,
		};

		async function signInOrSignUp(req: OAuthRequest, profile: Profile) {
			const createAccountOptions = createOptions(req, !!connectOnly, server, settings, checkers);
			const auth = await findOrCreateAuth(profile, req.mergeAccount, createAccountOptions);
			const account = await findOrCreateAccount(auth, profile, createAccountOptions);
			const { ip, userAgent } = createAccountOptions;
			system(account._id, `signed-in with "${auth.name}" [${auth._id}] [${ip}] [${userAgent}]`);
			return account;
		}

		// passport-vkontakte forwards req only to the six-argument verification callback.
		const instance = new strategy(options, (req, _accessToken, _refreshToken, _params, oauthProfile, callback) => {
			const profile = getProfile(id, oauthProfile);

			signInOrSignUp(req, profile)
				.then(account => {
					callback(null, account);
				})
				.catch((error: Error) => {
					logServer(`failed to sign in with ${id}`);
					callback(error, false);
				});
		});
		// The two passport-next strategies otherwise send the access token in the profile URL.
		if (id === 'google' || id === 'facebook') instance._oauth2.useAuthorizationHeaderforGET(true);
		passport.use(id, instance);

		const handler = (action: 'login' | 'merge' | 'callback') =>
			createHandler(server, live, id, failureRedirect, removedDocument, action);
		app.get(`/${id}`, limit(120, 3600), handler('login'));
		app.get(`/${id}/callback`, limit(120, 3600), handler('callback'));
		app.get(`/${id}/merge`, limit(120, 3600), authRequest, handler('merge'));
	});

	app.post('/sign-out', wrap(server, async req => {
		kickCurrentUser(req);
		await new Promise<void>((resolve, reject) => req.logout(e => e ? reject(e) : resolve()));
		return { success: true };
	}));

	if (config.passwordAuth) {
		const { origin, host: authority, hostname, protocol } = new URL(host);
		const loopback = ['localhost', '127.0.0.1', '[::1]'];
		const paths = ['/password/login', '/password/register'];
		app.post(paths, (req, res, next) => {
			const directLoopback = ['127.0.0.1', '::ffff:127.0.0.1', '::1'].includes(req.ip || '');
			// Docker's loopback port reaches Express through the bridge network.
			const dockerLoopback = process.env.PONY_DOCKER_LOOPBACK === '1' && req.get('Host') === authority;
			const localHTTP = loopback.includes(hostname) && (directLoopback || dockerLoopback);
			if (req.get('Origin') !== origin || (protocol === 'https:' ? !req.secure : !localHTTP)) {
				return res.sendStatus(403);
			}
			if (req.user) {
				return req.get('Accept') === 'application/json' ? res.json({ redirect: '/' }) : res.redirect(303, '/');
			}
			return next();
		}, limit(8, 900));

		const passwordHandler = (register: boolean): RequestHandler => async (req, res) => {
			try {
				const { nickname, password } = req.body || { nickname: undefined, password: undefined };
				if (typeof nickname !== 'string' || typeof password !== 'string') {
					throw new UserError('Enter your nickname and password.');
				}
				if (register) checkConfirmation(password, req.body.confirmation);
				const ip = getIP(req);
				const retry = (seconds: number) => {
					res.set('Retry-After', String(seconds)).status(429).json({
						error: 'Too many failed sign-ins. Try again in ' + seconds + ' seconds.',
					});
				};
				if (!register) {
					const seconds = await lockSeconds(ip);
					if (seconds) return retry(seconds);
				}
				await verifyCaptcha(req.body.captcha, hostname);
				const options = createOptions(req, false, server, settings, checkers);
				const account = register
					? await registerPasswordAccount(nickname, password, options)
					: await findPasswordAccount(nickname, password).catch(async error => {
						if (error instanceof InvalidCredentials) {
							const seconds = await lockSeconds(ip, true);
							if (seconds) return retry(seconds);
						}
						throw error;
					});
				if (!account) return;
				await loginUser(server, req, res, account, true);
			} catch (e) {
				if (req.get('Accept') === 'application/json') {
					if (isUserError(e)) {
						reportUserError(e, server, req);
						res.status(422).json({ error: e.userInfo || e.message });
					} else {
						reportError(server, 'Password authentication failed', e, req);
						res.status(500).json({ error: 'Password authentication failed. Please try again.' });
					}
					return;
				}
				handleErrorAndRedirect(server, '/', 'Password authentication failed', e, req, res);
			}
		};
		app.post('/password/login', limit(12, 900, req => normalizeLoginName(req.body && req.body.nickname) || ''), passwordHandler(false));
		app.post('/password/register', passwordHandler(true));
	}

	if (mockLogin && !config.passwordAuth) {
		passport.use(new LocalStrategy((login, _pass, done) =>
			Account.findOne({ _id: login, loginName: { $exists: false } }).exec().then(a => done(null, a || false), done)));
		app.get('/local', passport.authenticate('local', { successRedirect: '/', failureRedirect: '/failed-login' }));
	}

	return app;
}

function createOptions(
	req: Request, connectOnly: boolean, server: ServerConfig, settings: Settings, checkers: SuspiciousCheckers
): CreateAccountOptions {
	const acl = req.cookies && req.cookies.acl;
	const origin = getOriginFromHTTP(req);

	return {
		ip: getIP(req),
		userAgent: req.get('User-Agent'),
		browserId: req.get('Api-Bid'),
		connectOnly: !!connectOnly,
		creationLocked: acl && acl > (new Date()).toISOString(),
		canCreateAccounts: !!settings.canCreateAccounts,
		reportPotentialDuplicates: !!settings.reportPotentialDuplicates,
		warn: (accountId, message, desc) => create(server, accountId, undefined, origin).warn(message, desc),
		...checkers,
	};
}
