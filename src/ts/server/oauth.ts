/// <reference path="../../typings/my.d.ts" />

import { Request } from 'express';
import { isString } from 'lodash';
import { Strategy as GoogleStrategy } from '@passport-next/passport-google-oauth2';
import { Strategy as TwitterStrategy } from '@passport-next/passport-twitter';
import { Strategy as FacebookStrategy } from '@passport-next/passport-facebook';
import { Strategy as VKontakteStrategy } from 'passport-vkontakte';
import OAuth2Strategy = require('passport-oauth2');
import { PATREON_COLOR } from '../common/colors';
import { colorToCSS } from '../common/color';
import { config } from './config';
import { IAccount } from './db';

export interface Profile {
	id: string;
	provider: string;
	emails: string[];
	name: string | undefined;
	username: string | undefined;
	url: string | undefined;
	createdAt: Date | undefined;
	suspended: boolean | undefined;
}

export type OAuthProfileName = string | { familyName: string; givenName: string; };

export interface OAuthProfile {
	id?: string;
	name?: OAuthProfileName;
	username?: string;
	displayName?: string;
	emails?: { value: string; verified?: boolean; }[];
	provider: string;
	gender?: string;
	profileUrl?: string;
	_raw: string;
	_json: any;
}

export interface Strategy {
	new(
		options: any,
		callback: (
			req: Request,
			accessToken: string,
			refreshToken: string,
			params: unknown,
			profile: OAuthProfile,
			callback: (err: Error | null, user: IAccount | false) => void) => void): any;
}

export interface OAuthProviderInfo {
	id: string;
	name: string;
	color: string;
	strategy: Strategy;
	auth?: any;
	connectOnly?: boolean;
	additionalOptions?: any;
}

type OAuthOptions = Pick<OAuth2Strategy.StrategyOptionsWithRequest, 'clientID' | 'clientSecret' | 'callbackURL' | 'passReqToCallback'>;
type Verify = OAuth2Strategy.VerifyFunctionWithRequest<OAuthProfile>;

abstract class IdentityStrategy extends OAuth2Strategy {
	userProfile(accessToken: string, done: (error: unknown, profile?: OAuthProfile) => void) {
		this.loadProfile(accessToken).then(profile => done(null, profile), done);
	}

	protected abstract loadProfile(accessToken: string): Promise<OAuthProfile>;
}

async function fetchIdentity(provider: string, url: URL, accessToken: string) {
	const response = await fetch(url, {
		headers: { Authorization: `Bearer ${accessToken}`, 'User-Agent': 'Pony Town Redux' },
		redirect: 'error', signal: AbortSignal.timeout(10000),
	});
	if (!response.ok) throw new Error(`${provider} identity request failed (HTTP ${response.status})`);
	const raw = await response.text();
	try {
		return { raw, json: JSON.parse(raw) };
	} catch {
		throw new Error(`Invalid ${provider} identity`);
	}
}

export class PatreonStrategy extends IdentityStrategy {
	name = 'patreon';

	constructor(options: OAuthOptions, verify: Verify) {
		super({
			...options,
			authorizationURL: 'https://www.patreon.com/oauth2/authorize',
			tokenURL: 'https://www.patreon.com/api/oauth2/token',
			scope: ['identity', 'identity[email]'], state: true,
		}, verify);
	}

	protected async loadProfile(accessToken: string): Promise<OAuthProfile> {
		const url = new URL('https://www.patreon.com/api/oauth2/v2/identity');
		url.searchParams.set('fields[user]', 'full_name,email,is_email_verified,url');
		const { raw, json } = await fetchIdentity('Patreon', url, accessToken);
		const data = json?.data;
		if (!data || data.type !== 'user' || typeof data.id !== 'string' || !data.id ||
			!data.attributes || typeof data.attributes !== 'object') {
			throw new Error('Invalid Patreon identity');
		}
		const { full_name, email, is_email_verified } = data.attributes;
		return {
			provider: this.name, id: data.id, name: full_name,
			emails: is_email_verified === true && typeof email === 'string' ? [{ value: email }] : [],
			_raw: raw, _json: data,
		};
	}
}

export class DiscordStrategy extends IdentityStrategy {
	name = 'discord';

	constructor(options: OAuthOptions, verify: Verify) {
		super({
			...options,
			authorizationURL: 'https://discord.com/oauth2/authorize',
			tokenURL: 'https://discord.com/api/oauth2/token',
			scope: ['identify', 'email'], state: true,
		}, verify);
	}

	protected async loadProfile(accessToken: string): Promise<OAuthProfile> {
		const url = new URL('https://discord.com/api/v10/users/@me');
		const { raw, json } = await fetchIdentity('Discord', url, accessToken);
		if (typeof json?.id !== 'string' || !/^\d+$/.test(json.id) || typeof json.username !== 'string' || !json.username) {
			throw new Error('Invalid Discord identity');
		}
		return {
			provider: this.name, id: json.id, username: json.username,
			emails: json.verified === true && typeof json.email === 'string' ? [{ value: json.email }] : [],
			_raw: raw, _json: json,
		};
	}
}

export class GithubStrategy extends IdentityStrategy {
	name = 'github';

	constructor(options: OAuthOptions, verify: Verify) {
		super({
			...options,
			authorizationURL: 'https://github.com/login/oauth/authorize',
			tokenURL: 'https://github.com/login/oauth/access_token',
			scope: ['user:email'], state: true, pkce: true,
		}, verify);
	}

	protected async loadProfile(accessToken: string): Promise<OAuthProfile> {
		const { raw, json } = await fetchIdentity('GitHub', new URL('https://api.github.com/user'), accessToken);
		if (!Number.isSafeInteger(json?.id) || json.id <= 0 || typeof json.login !== 'string' || !json.login) {
			throw new Error('Invalid GitHub identity');
		}
		const { json: emails } = await fetchIdentity('GitHub', new URL('https://api.github.com/user/emails'), accessToken);
		if (!Array.isArray(emails)) throw new Error('Invalid GitHub email list');
		const primary = emails.find(e => e?.primary === true && e.verified === true);
		return {
			provider: this.name, id: String(json.id), username: json.login, displayName: json.name, profileUrl: json.html_url,
			emails: typeof primary?.email === 'string' ? [{ value: primary.email }] : [],
			_raw: raw, _json: json,
		};
	}
}

export class TwitterOAuth2Strategy extends IdentityStrategy {
	name = 'twitter';
	private readonly includeEmail: boolean;

	constructor(options: OAuthOptions & { includeEmail?: boolean }, verify: Verify) {
		const tokenURL = 'https://api.x.com/2/oauth2/token';
		super({
			...options, authorizationURL: 'https://x.com/i/oauth2/authorize', tokenURL, state: true, pkce: true,
			scope: options.includeEmail ? ['tweet.read', 'users.read', 'users.email'] : ['tweet.read', 'users.read'],
		}, verify);
		this.includeEmail = !!options.includeEmail;

		// X confidential clients use HTTP Basic. node-oauth always puts the secret in the form body.
		const basic = Buffer.from(`${options.clientID}:${options.clientSecret}`).toString('base64');
		const exchange = async (code: string, params: Record<string, string>) => {
			const response = await fetch(tokenURL, {
				method: 'POST', headers: { Authorization: `Basic ${basic}` },
				body: new URLSearchParams({ ...params, code }),
				redirect: 'error', signal: AbortSignal.timeout(10000),
			});
			if (!response.ok) throw new Error('Failed to obtain access token');
			const result = await response.json();
			if (typeof result?.access_token !== 'string' || !result.access_token) throw new Error('Failed to obtain access token');
			return result.access_token;
		};
		this._oauth2.getOAuthAccessToken = (code, params, done?) => {
			if (typeof done !== 'function') throw new Error('Missing token callback');
			exchange(code, params).then(token => done(null, token), error => done(error));
		};
	}

	protected async loadProfile(accessToken: string): Promise<OAuthProfile> {
		const url = new URL('https://api.x.com/2/users/me');
		url.searchParams.set('user.fields', this.includeEmail ? 'created_at,confirmed_email' : 'created_at');
		const { raw, json } = await fetchIdentity('X', url, accessToken);
		const data = json?.data;
		if (typeof data?.id !== 'string' || !/^\d+$/.test(data.id) || typeof data.username !== 'string' || !data.username) {
			throw new Error('Invalid X identity');
		}
		return {
			provider: this.name, id: data.id, username: data.username, displayName: data.name,
			emails: this.includeEmail && typeof data.confirmed_email === 'string' ? [{ value: data.confirmed_email }] : [],
			_raw: raw, _json: data,
		};
	}
}

const twitter = config.oauth.twitter;
const providerList: OAuthProviderInfo[] = [
	{
		id: 'google',
		name: 'Google',
		color: '#DC4A3D',
		strategy: GoogleStrategy,
		additionalOptions: {
			scope: ['openid', 'email'],
			tokenURL: 'https://oauth2.googleapis.com/token',
			userProfileURL: 'https://openidconnect.googleapis.com/v1/userinfo',
		},
	},
	{
		id: 'twitter',
		name: 'Twitter',
		color: '#55ACEE',
		strategy: twitter?.clientID ? TwitterOAuth2Strategy : TwitterStrategy,
		additionalOptions: twitter?.clientID ? undefined : {
			includeEmail: true,
			requestTokenURL: 'https://api.x.com/oauth/request_token',
			accessTokenURL: 'https://api.x.com/oauth/access_token',
			userAuthorizationURL: 'https://api.x.com/oauth/authenticate',
			userProfileURL: 'https://api.x.com/1.1/account/verify_credentials.json',
		},
	},
	{
		id: 'facebook',
		name: 'Facebook',
		color: '#3765A3',
		strategy: FacebookStrategy,
		additionalOptions: { profileFields: ['id', 'displayName', 'name', 'emails'] },
	},
	{
		id: 'github',
		name: 'GitHub',
		color: '#800080',
		strategy: GithubStrategy,
	},
	{
		id: 'vkontakte',
		name: 'VKontakte',
		color: '#4C75A3',
		strategy: VKontakteStrategy,
	},
	{
		id: 'patreon',
		name: 'Patreon',
		color: colorToCSS(PATREON_COLOR),
		strategy: PatreonStrategy,
	},
	{
		id: 'discord',
		name: 'Discord',
		color: '#7289DA',
		strategy: DiscordStrategy,
	},
];

providerList.forEach(p => p.auth = config.oauth[p.id]);
providerList.filter(p => p.auth && p.auth.connectOnly).forEach(p => p.connectOnly = true);

export const providers = providerList.filter(p => !!p.auth);

export function getProfileUrl(profile: OAuthProfile): string | undefined {
	if (profile.provider === 'twitter') {
		return `https://twitter.com/${profile.username}`;
	} else if (profile.provider === 'tumblr') {
		return `http://${profile.username}.tumblr.com/`;
	} else if (profile.provider === 'facebook') {
		return `https://www.facebook.com/${profile.id}`;
	} else if (profile.provider === 'vkontakte') {
		return profile.profileUrl?.replace(/^http:\/\/vk\.com\//, 'https://vk.com/');
	} else if (profile.provider === 'discord') {
		return undefined;
	} else if (profile._json.attributes && profile._json.attributes.url) { // patreon
		return profile._json.attributes.url;
	} else {
		return profile.profileUrl || profile._json.url;
	}
}

export function getProfileEmails(profile: OAuthProfile): string[] {
	return (profile.emails || []).filter(email => {
		if (!email || typeof email.value !== 'string' || !email.value) return false;
		if (profile.provider === 'google') return email.verified === true;
		return true;
	}).map(e => e.value);
}

export function getProfileUsername(profile: OAuthProfile): string | undefined {
	return profile.username || profile.displayName || getProfileNameInternal(profile.name);
}

export function getProfileName(profile: OAuthProfile): string | undefined {
	return profile.displayName || profile.username || getProfileNameInternal(profile.name);
}

function getProfileNameInternal(name: OAuthProfileName | undefined): string | undefined {
	if (!name || isString(name)) {
		return name;
	} else {
		return `${name.givenName} ${name.familyName}`.trim();
	}
}

export function getProfile(provider: string, profile: OAuthProfile): Profile {
	if (!profile.id || profile.id === 'undefined' || profile.id === 'null' ||
		(typeof profile.id !== 'string' && !Number.isSafeInteger(profile.id))) {
		throw new Error('Missing profile ID');
	}
	const emails = getProfileEmails(profile).map(e => e.toLowerCase());

	return {
		id: String(profile.id),
		provider: profile.provider || provider,
		username: getProfileUsername(profile) || emails[0],
		name: getProfileName(profile) || emails[0],
		emails,
		url: getProfileUrl(profile),
		createdAt: profile._json && profile._json.created_at && new Date(profile._json.created_at),
		suspended: profile._json && profile._json.suspended,
	};
}
