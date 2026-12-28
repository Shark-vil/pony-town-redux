import * as moment from 'moment';
import { hasFlag } from './utils';
import { SupporterFlags, AccountBase } from './adminInterfaces';

export const compareByName = <T extends { name: string; }>(a: T, b: T) => (a.name || '').localeCompare(b.name || '');

export function getAge(birthdate: Date) {
	return moment().diff(birthdate, 'years');
}

export function patreonSupporterLevel(account: AccountBase<any>) {
	return account.patreon! & 0xf;
}

export function supporterLevel(account: AccountBase<any>) {
	const flags = account.supporter!;
	const ignore = hasFlag(flags, SupporterFlags.IgnorePatreon);
	const patreonSupporter = patreonSupporterLevel(account);
	const flagsSupporter = flags & 0xf;
	return Math.max(ignore ? 0 : patreonSupporter, flagsSupporter);
}

export function isPastSupporter(account: AccountBase<any>) {
	const flags = account.supporter!;
	return (hasFlag(flags, SupporterFlags.PastSupporter) || hasFlag(flags, SupporterFlags.ForcePastSupporter)) &&
		!hasFlag(flags, SupporterFlags.IgnorePastSupporter);
}

const fieldToAction: { [key: string]: string | undefined; } = {
	mute: 'Muted',
	shadow: 'Shadowed',
	ban: 'Banned',
};

export function banMessage(field: string, value: number) {
	const action = fieldToAction[field] || 'Did';

	if (value === 0) {
		return `Un${action.toLowerCase()}`;
	} else if (value === -1) {
		return action;
	} else {
		return `${action} for (${moment.duration(value - Date.now()).humanize()})`;
	}
}
