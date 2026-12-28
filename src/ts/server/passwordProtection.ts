import { connection } from 'mongoose';
import { createHmac } from 'crypto';
import { config } from './config';
import { MINUTE } from '../common/constants';
import { UserError } from './userError';

const providers = {
	turnstile: {
		verify: 'https://challenges.cloudflare.com/turnstile/v0/siteverify',
		scripts: 'https://challenges.cloudflare.com',
		frames: 'https://challenges.cloudflare.com',
	},
	hcaptcha: {
		verify: 'https://api.hcaptcha.com/siteverify',
		scripts: 'https://hcaptcha.com https://*.hcaptcha.com',
		frames: 'https://hcaptcha.com https://*.hcaptcha.com',
	},
	recaptcha: {
		verify: 'https://www.google.com/recaptcha/api/siteverify',
		scripts: 'https://www.google.com/recaptcha/ https://www.gstatic.com/recaptcha/',
		frames: 'https://www.google.com/recaptcha/ https://recaptcha.google.com/recaptcha/',
	},
};

export const captcha = config.passwordAuth && config.passwordCaptcha || undefined;
if (captcha && (!Object.prototype.hasOwnProperty.call(providers, captcha.provider) ||
	typeof captcha.siteKey !== 'string' || !captcha.siteKey.trim() ||
	typeof captcha.secret !== 'string' || !captcha.secret.trim())) {
	throw new Error('Set passwordCaptcha provider, siteKey and secret or disable passwordCaptcha.');
}
export const captchaSources = captcha ? providers[captcha.provider] : { scripts: '', frames: '' };

export async function verifyCaptcha(token: unknown, hostname: string, settings = captcha) {
	if (!settings) return;
	if (typeof token !== 'string' || !token || token.length > 16384) {
		throw new UserError('Complete the security check.');
	}
	const body = new URLSearchParams({ secret: settings.secret, response: token });
	if (settings.provider === 'hcaptcha') body.set('sitekey', settings.siteKey);
	const controller = new AbortController();
	const timeout = setTimeout(() => controller.abort(), 8000);
	let result;
	try {
		const response = await fetch(providers[settings.provider].verify, {
			method: 'POST', body, signal: controller.signal, redirect: 'error',
		});
		if (!response.ok) throw new Error();
		result = await response.json();
	} catch {
		throw new UserError('Security check unavailable. Please try again.');
	} finally {
		clearTimeout(timeout);
	}
	if (!result || result.success !== true || result.hostname !== hostname ||
		(settings.provider === 'turnstile' && result.action !== 'password')) {
		throw new UserError('Security check failed or expired. Please try again.');
	}
}

export function checkConfirmation(password: string, confirmation: unknown) {
	if (password !== confirmation) throw new UserError('Passwords do not match.');
}

function failures() {
	if (!connection.db) throw new Error('Database unavailable');
	return connection.db.collection<{ _id: string; until: number; expires: Date; times: number[] }>('passwordFailures');
}
export function createFailureIndex() {
	return failures().createIndex({ expires: 1 }, { expireAfterSeconds: 0 });
}

export async function lockSeconds(ip: string, failed = false, now = Date.now()) {
	const _id = createHmac('sha256', config.secret).update(ip.replace(/^::ffff:(?=\d+\.)/, '')).digest('hex');
	if (!failed) {
		const record = await failures().findOne({ _id, until: { $gt: now } });
		return record ? Math.ceil((record.until - now) / 1000) : 0;
	}

	// Update the rolling window atomically across login processes. TTL cleanup may lag.
	const until = now + 5 * MINUTE;
	const locked = { $gt: ['$until', now] };
	const recent = { $filter: {
		input: { $ifNull: ['$times', []] }, as: 'time', cond: { $gt: ['$$time', now - 15 * MINUTE] },
	} };
	const result = await failures().findOneAndUpdate({ _id }, [
		{ $set: { times: { $cond: [locked, [], { $concatArrays: [recent, [now]] }] } } },
		{ $set: { until: { $cond: [locked, '$until', { $cond: [{ $gte: [{ $size: '$times' }, 3] }, until, 0] }] } } },
		{ $set: {
			times: { $cond: [locked, [], '$times'] },
			expires: { $cond: [locked, { $toDate: '$until' }, new Date(now + 15 * MINUTE)] },
		} },
	], { upsert: true, returnDocument: 'after' });
	if (!result) throw new Error('Failed to record sign-in attempt');
	return Math.max(0, Math.ceil((result.until - now) / 1000));
}
