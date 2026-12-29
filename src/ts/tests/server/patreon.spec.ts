import '../lib';
import { expect } from 'chai';
import { stub } from 'sinon';
import * as express from 'express';
import * as session from 'express-session';
import * as passport from 'passport';
import { AddressInfo } from 'net';
import { getProfile, OAuthProfile, PatreonStrategy, providers } from '../../server/oauth';
import { authRoutes } from '../../server/routes/auth';

describe('Patreon OAuth', () => {
	const strategy = new PatreonStrategy({
		clientID: 'test', clientSecret: 'test', passReqToCallback: true,
	}, () => {});
	function profile() {
		return new Promise<OAuthProfile>((resolve, reject) =>
			strategy.userProfile('token', (err, value) => err ? reject(err) : resolve(value!)));
	}

	it('starts the configured sign-in route with session state and the identity scopes', async () => {
		const app = express();
		const server = app.listen(0, '127.0.0.1');
		const saved = providers.splice(0);
		try {
			await new Promise<void>(resolve => server.once('listening', resolve));
			const host = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
			providers.push({
				id: 'patreon', name: 'Patreon', color: '', strategy: PatreonStrategy,
				auth: { clientID: 'test', clientSecret: 'test' },
			});
			app.use(session({ secret: 'test', resave: false, saveUninitialized: false }), passport.initialize());
			app.use('/auth', authRoutes(host, {} as any, {} as any, {} as any, false, async () => {}));
			const response = await fetch(host + 'auth/patreon', { redirect: 'manual' });
			expect(response.status).equal(302);
			const url = new URL(response.headers.get('location')!);
			expect(url.origin + url.pathname).equal('https://www.patreon.com/oauth2/authorize');
			expect(url.searchParams.get('redirect_uri')).equal(host + 'auth/patreon/callback');
			expect(url.searchParams.get('scope')).equal('identity identity[email]');
			expect(url.searchParams.get('state')).not.empty;
			expect(response.headers.get('set-cookie')).include('connect.sid=');
			await response.text();
		} finally {
			providers.splice(0, providers.length, ...saved);
			passport.unuse('patreon');
			server.close();
		}
	});

	it('uses the v2 identity and only associates verified email addresses', async () => {
		const request = stub(global as any, 'fetch');
		try {
			for (const verified of [true, false]) {
				const attributes = {
					full_name: 'Test Name', email: 'Test@example.org', is_email_verified: verified, url: 'https://example.org/test',
				};
				request.resolves(Response.json({ data: { type: 'user', id: '123', attributes } }));
				const user = getProfile('patreon', await profile());
				const [url, options] = request.lastCall.args;
				expect(url.origin + url.pathname).equal('https://www.patreon.com/api/oauth2/v2/identity');
				expect(url.searchParams.get('fields[user]')).equal('full_name,email,is_email_verified,url');
				expect(options.headers.Authorization).equal('Bearer token');
				expect(options.redirect).equal('error');
				expect(user).include({ provider: 'patreon', id: '123', name: 'Test Name', url: attributes.url });
				expect(user.emails).deep.equal(verified ? ['test@example.org'] : []);
			}
		} finally {
			request.restore();
		}
	});

	it('rejects failed and incomplete identity responses', async () => {
		const request = stub(global as any, 'fetch');
		try {
			request.resolves(new Response('invalid', { status: 401 }));
			await expect(profile()).rejectedWith('HTTP 401');
			request.resolves(new Response('invalid'));
			await expect(profile()).rejectedWith('Invalid Patreon identity');
			request.resolves(Response.json({ data: { type: 'user', attributes: {} } }));
			await expect(profile()).rejectedWith('Invalid Patreon identity');
		} finally {
			request.restore();
		}
	});
});
