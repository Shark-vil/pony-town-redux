import { AccountRoles, isAdmin, isDev, isMod } from '../../common/accountUtils';
import { ChangelogResponse } from '../../common/interfaces';
import { CHANGELOG_PUBLIC, CHANGELOG_DEV } from '../../generated/changelog';

export function isPrivilegedAccount(account?: AccountRoles): boolean {
	return !!account && (isAdmin(account) || isMod(account) || isDev(account));
}

// Keep generated developer notes out of shared client modules.
export function getServerChangelog(account?: AccountRoles): ChangelogResponse {
	return {
		public: CHANGELOG_PUBLIC,
		dev: isPrivilegedAccount(account) ? CHANGELOG_DEV : [],
	};
}
