import { hasRole, AccountRoles } from './accountUtils';
import { PonyInfoBase, SpriteSetBase } from './interfaces';

export const EXTRA_ACCESSORY_LIMIT = DEVELOPMENT ? 100 : 2;
export const SLEEVED_ACCESSORIES = [2, 3, 4];

export function canFly(info: PonyInfoBase<any, SpriteSetBase>) {
	const type = info.wings && info.wings.type || 0;
	return type > 0;
}

export function canMagic(info: PonyInfoBase<any, SpriteSetBase>) {
	const type = info.horn && info.horn.type || 0;
	return type === 1 || type === 2 || type === 3 || type === 14;
}

export function canUseTag(account: AccountRoles, tag: string) {
	if (tag === 'mod') {
		return hasRole(account, 'mod');
	} else if (tag === 'owner') {
		return hasRole(account, 'owner');
	} else if (tag === 'dev' || /^dev:/.test(tag)) {
		return hasRole(account, 'dev');
	} else {
		return false;
	}
}
