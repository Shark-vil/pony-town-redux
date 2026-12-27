import { AccountRoles } from '../../common/accountUtils';
import { ChangelogResponse, isPrivilegedAccount } from '../../common/changelogUtils';
import { CHANGELOG_PUBLIC, CHANGELOG_DEV } from '../../generated/changelog';

// Keep generated developer notes out of shared client modules.
export function getServerChangelog(account?: AccountRoles): ChangelogResponse {
	return {
		public: CHANGELOG_PUBLIC,
		dev: isPrivilegedAccount(account) ? CHANGELOG_DEV : [],
	};
}
