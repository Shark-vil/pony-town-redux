import '../lib';
import { expect } from 'chai';
import { stub } from 'sinon';
import { createHash } from 'crypto';
import { AddressInfo } from 'net';
import express from 'express';
import session from 'express-session';
import passport from 'passport';
import { DiscordStrategy, GithubStrategy, TwitterOAuth2Strategy, OAuthProfile, getProfile, providers } from '../../server/oauth';
import { authRoutes } from '../../server/routes/auth';
import * as authUtils from '../../server/authUtils';
import { UserError } from '../../server/userError';

describe('OAuth identities', () => {
	const options = { clientID: 'test', clientSecret: 'secret', passReqToCallback: true } as const;
	function profile(strategy: DiscordStrategy | GithubStrategy | TwitterOAuth2Strategy) {
		return new Promise<OAuthProfile>((resolve, reject) =>
			strategy.userProfile('token', (err, value) => err ? reject(err) : resolve(value!)))
			.then(value => getProfile(strategy.name, value));
	}

	it('uses HTTPS for Facebook and VK profile links', () => {
		const data = { id: '123', _raw: '', _json: {} };
		expect(getProfile('facebook', { ...data, provider: 'facebook' }).url).equal('https://www.facebook.com/123');
		const vk = { ...data, provider: 'vkontakte', profileUrl: 'http://vk.com/example' };
		expect(getProfile('vkontakte', vk).url).equal('https://vk.com/example');
	});

	it('keeps the Discord snowflake intact and ignores absent or unverified email', async () => {
		const strategy = new DiscordStrategy(options, () => {});
		const request = stub(global as any, 'fetch');
		try {
			const id = '999999999999999999';
			for (const verified of [true, false, undefined]) {
				request.resolves(Response.json({ id, username: 'tester', email: 'Test@example.org', verified }));
				const user = await profile(strategy);
				expect(user).include({ id, provider: 'discord', name: 'tester' });
				expect(user.emails).deep.equal(verified ? ['test@example.org'] : []);
				const [url, init] = request.lastCall.args;
				expect(url.href).equal('https://discord.com/api/v10/users/@me');
				expect(init.headers.Authorization).equal('Bearer token');
				expect(init.redirect).equal('error');
			}
			request.resolves(Response.json({ username: 'tester' }));
			await expect(profile(strategy)).rejectedWith('Invalid Discord identity');
		} finally {
			request.restore();
		}
	});

	it('matches only the verified primary GitHub email and handles malformed email responses', async () => {
		const strategy = new GithubStrategy(options, () => {});
		const request = stub(global as any, 'fetch');
		try {
			const identity = { id: 42, login: 'tester', email: 'public@example.org' };
			for (const verified of [true, false]) {
				request.onCall(request.callCount).resolves(Response.json(identity));
				request.onCall(request.callCount + 1).resolves(Response.json([
					{ email: 'secondary@example.org', primary: false, verified: true },
					{ email: 'main@example.org', primary: true, verified },
				]));
				const user = await profile(strategy);
				expect(user.id).equal('42');
				expect(user.emails).deep.equal(verified ? ['main@example.org'] : []);
			}
			request.onCall(request.callCount).resolves(Response.json(identity));
			request.onCall(request.callCount + 1).resolves(new Response('invalid'));
			await expect(profile(strategy)).rejectedWith('Invalid GitHub identity');
		} finally {
			request.restore();
		}
	});

	it('binds X account linking to one session and exchanges each valid state once with PKCE', async () => {
		const app = express();
		const server = app.listen(0, '127.0.0.1');
		const saved = providers.splice(0);
		const localFetch = global.fetch;
		const request = stub(global as any, 'fetch');
		const find = stub(authUtils, 'findOrCreateAuth').rejects(new UserError('Stopped at account lookup'));
		try {
			await new Promise<void>(resolve => server.once('listening', resolve));
			const host = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
			providers.push({ id: 'twitter', name: 'Twitter', color: '', strategy: TwitterOAuth2Strategy, auth: options });
			app.use(session({ secret: 'test', resave: false, saveUninitialized: false }), passport.initialize());
			app.use((req, _res, next) => {
				req.user = { id: 'same-user' };
				next();
			});
			app.use('/auth', authRoutes(host, {} as any, {} as any, {} as any, false, async () => {}));
			const get = (path: string, cookie = '') => localFetch(host + 'auth/twitter' + path, {
				headers: { cookie }, redirect: 'manual',
			});
			async function start(path: string, previous = '') {
				const response = await get(path, previous);
				const cookie = response.headers.get('set-cookie')?.split(';')[0] || previous;
				const url = new URL(response.headers.get('location')!);
				expect(url.origin + url.pathname).equal('https://x.com/i/oauth2/authorize');
				expect(url.searchParams.get('scope')).equal('tweet.read users.read');
				expect(url.searchParams.get('code_challenge_method')).equal('S256');
				const state = url.searchParams.get('state');
				expect(state).not.empty;
				return { cookie, path: '/callback?code=test&state=' + state, challenge: url.searchParams.get('code_challenge') };
			}
			const previous = await start('');
			const merge = await start('/merge', previous.cookie);
			const login = await start('');
			await get(merge.path, login.cookie);
			await get(previous.path.replace('code=test', 'error=access_denied'), merge.cookie);
			await get('/merge?error=access_denied', login.cookie);
			expect(request.called).equal(false);
			for (const flow of [login, merge]) {
				request.onCall(request.callCount).resolves(Response.json({ access_token: 'token' }));
				const data = { id: '112', username: 'tester', name: 'Tester', confirmed_email: 'unused@example.org' };
				request.onCall(request.callCount + 1).resolves(Response.json({ data }));
				const response = await get(flow.path, flow.cookie);
				expect(response.headers.get('location')).include('Stopped%20at%20account%20lookup');
				const [url, init] = request.getCall(request.callCount - 2).args;
				expect(url).equal('https://api.x.com/2/oauth2/token');
				expect(init.headers.Authorization).equal('Basic ' + Buffer.from('test:secret').toString('base64'));
				expect(init.body.has('client_secret')).equal(false);
				expect(createHash('sha256').update(init.body.get('code_verifier')).digest('base64url')).equal(flow.challenge);
				const [user, target] = find.lastCall.args;
				expect(user).include({ provider: 'twitter', id: '112' });
				expect(user.emails).deep.equal([]);
				expect(target).equal(flow === merge ? 'same-user' : undefined);
				await get(flow.path, flow.cookie);
			}
			const expired = await start('/merge');
			const later = Date.now() + 11 * 60000;
			const clock = stub(Date, 'now').returns(later);
			try {
				for (let i = 0; i < 2; i++) {
					const response = await get(expired.path, expired.cookie);
					expect(response.status).equal(302);
					expect(response.headers.get('location')).include('Authentication%20failed');
				}
			} finally {
				clock.restore();
			}
			expect(request.callCount).equal(4);
			expect(find.callCount).equal(2);
		} finally {
			find.restore();
			request.restore();
			providers.splice(0, providers.length, ...saved);
			passport.unuse('twitter');
			server.close();
		}
	});
});
