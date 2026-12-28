import { randomBytes, scrypt, timingSafeEqual } from 'crypto';
import { Account, findAccountSafe } from './db';
import { checkAccountCreation, checkNewAccount, CreateAccountOptions, saveRegistration } from './accountUtils';
import { UserError } from './userError';
import { system } from './logger';

const saltBytes = 16;
const hashBytes = 64;
const scryptOptions = { N: 1 << 17, r: 8, p: 1, maxmem: 160 * 1024 * 1024 };
const dummyHash = Buffer.alloc(hashBytes);
const dummySalt = Buffer.alloc(saltBytes);
let activeHashes = 0;

async function hashPassword(password: string, salt: Buffer) {
	if (activeHashes >= 2) {
		throw new UserError('Too many sign-in requests. Try again shortly.');
	}
	activeHashes++;
	try {
		return await new Promise<Buffer>((resolve, reject) =>
			scrypt(password, salt, hashBytes, scryptOptions, (error, hash) => error ? reject(error) : resolve(hash)));
	} finally {
		activeHashes--;
	}
}

export function normalizeLoginName(value: unknown) {
	const name = typeof value === 'string' ? value.trim() : '';
	return /^[A-Za-zА-Яа-яЁё0-9_]{3,24}$/.test(name) ? name.toLowerCase() : undefined;
}

export async function registerPasswordAccount(nickname: string, password: string, options: CreateAccountOptions) {
	checkAccountCreation(options);
	const loginName = normalizeLoginName(nickname);
	if (!loginName || password.length < 15 || password.length > 128) {
		throw new UserError('Use a nickname of 3–24 letters, numbers or underscores and a password of 15–128 characters.');
	}

	const salt = randomBytes(saltBytes);
	const hash = await hashPassword(password, salt);
	const account = new Account({
		loginName,
		name: nickname.trim(),
		passwordHash: `${salt.toString('hex')}:${hash.toString('hex')}`,
		lastUserAgent: options.userAgent,
		lastBrowserId: options.browserId,
		lastVisit: new Date(),
	});
	try {
		await saveRegistration(account);
	} catch (error) {
		if (error.code === 11000) {
			throw new UserError('This login nickname is already in use.');
		}
		throw new Error('Could not save password account');
	}

	system(account._id, `created password account "${account.name}"`);
	if (options.isSuspiciousName(account.name)) {
		options.warn(account._id, 'Suspicious name');
	}
	checkNewAccount(account, options);
	return findAccountSafe(account._id);
}

export class InvalidCredentials extends UserError {}

export async function findPasswordAccount(nickname: string, password: string) {
	const loginName = normalizeLoginName(nickname);
	const invalidCredentials = () => new InvalidCredentials('Invalid nickname or password.');
	if (!loginName || password.length < 15 || password.length > 128) {
		throw invalidCredentials();
	}

	const account = await Account.findOne({ loginName }, '_id').select('+passwordHash').lean().exec();
	const stored = account && account.passwordHash && /^([0-9a-f]{32}):([0-9a-f]{128})$/.exec(account.passwordHash);
	// Run the same password check for unknown nicknames.
	const hash = await hashPassword(password, stored ? Buffer.from(stored[1], 'hex') : dummySalt);
	const matches = timingSafeEqual(hash, stored ? Buffer.from(stored[2], 'hex') : dummyHash);
	if (!matches || !account || !stored) {
		throw invalidCredentials();
	}
	return findAccountSafe(account._id);
}
