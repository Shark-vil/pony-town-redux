/// <reference path="../../typings/my.d.ts" />

import { Request } from 'express';
import { isString } from 'lodash';
import { Strategy as GoogleStrategy } from '@passport-next/passport-google-oauth2';
import { Strategy as TwitterStrategy } from 'passport-twitter';
import { Strategy as FacebookStrategy } from '@passport-next/passport-facebook';
import { Strategy as GithubStrategy } from 'passport-github2';
import { Strategy as VKontakteStrategy } from 'passport-vkontakte';
import OAuth2Strategy = require('passport-oauth2');
import { Strategy as DiscordStrategy } from 'passport-discord';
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
	email?: string; // discord
	emails?: { value: string; }[];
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

export class PatreonStrategy extends OAuth2Strategy {
	name = 'patreon';

	constructor(
		options: Pick<OAuth2Strategy.StrategyOptionsWithRequest, 'clientID' | 'clientSecret' | 'callbackURL' | 'passReqToCallback'>,
		verify: OAuth2Strategy.VerifyFunctionWithRequest<OAuthProfile>
	) {
		super({
			...options,
			authorizationURL: 'https://www.patreon.com/oauth2/authorize',
			tokenURL: 'https://www.patreon.com/api/oauth2/token',
			state: true,
		}, verify);
	}

	userProfile(accessToken: string, done: (error: unknown, profile?: OAuthProfile) => void) {
		this.loadProfile(accessToken).then(profile => done(null, profile), done);
	}

	private async loadProfile(accessToken: string): Promise<OAuthProfile> {
		const url = new URL('https://www.patreon.com/api/oauth2/v2/identity');
		url.searchParams.set('fields[user]', 'full_name,email,is_email_verified,url');
		const response = await fetch(url, {
			headers: { Authorization: `Bearer ${accessToken}`, 'User-Agent': 'Pony Town Redux' },
			redirect: 'error', signal: AbortSignal.timeout(10000),
		});
		if (!response.ok) throw new Error(`Patreon identity request failed (HTTP ${response.status})`);
		const raw = await response.text();
		let data;
		try {
			data = JSON.parse(raw).data;
		} catch {
			throw new Error('Invalid Patreon identity');
		}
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

const providerList: OAuthProviderInfo[] = [
	{
		id: 'google',
		name: 'Google',
		color: '#DC4A3D',
		strategy: GoogleStrategy,
	},
	{
		id: 'twitter',
		name: 'Twitter',
		color: '#55ACEE',
		strategy: TwitterStrategy,
	},
	{
		id: 'facebook',
		name: 'Facebook',
		color: '#3765A3',
		strategy: FacebookStrategy,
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
		return `http://www.facebook.com/${profile.id}`;
	} else if (profile.provider === 'discord') {
		return undefined;
	} else if (profile._json.attributes && profile._json.attributes.url) { // patreon
		return profile._json.attributes.url;
	} else {
		return profile.profileUrl || profile._json.url;
	}
}

export function getProfileEmails(profile: OAuthProfile): string[] {
	if (profile.provider === 'discord') {
		// TODO: diagnose why we aren't receiving the email from Discord
		// for now, we just won't attempt to record an email if we don't receive one
		return profile.email ? [profile.email] : [];
	} else if (profile.emails && profile.emails.length) {
		return profile.emails.map(e => e.value);
	} else {
		return [];
	}
}

export function getProfileUsername(profile: OAuthProfile): string | undefined {
	if (profile.provider === 'discord') return `${profile.username}`;
	return profile.username || profile.displayName || getProfileNameInternal(profile.name);
}

export function getProfileName(profile: OAuthProfile): string | undefined {
	if (profile.provider === 'discord') return `${profile.username}`;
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
	const emails = getProfileEmails(profile).map(e => e.toLowerCase());

	return {
		id: profile.id || profile.username || '',
		provider: profile.provider || provider,
		username: getProfileUsername(profile) || emails[0],
		name: getProfileName(profile) || emails[0],
		emails,
		url: getProfileUrl(profile),
		createdAt: profile._json && profile._json.created_at && new Date(profile._json.created_at),
		suspended: profile._json && profile._json.suspended,
	};
}
