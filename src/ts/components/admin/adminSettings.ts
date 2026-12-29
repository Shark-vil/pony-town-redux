import { GeneralSettings, GameServerSettings, AccountFlags, SupporterFlags } from '../../common/adminInterfaces';

export const ROLES = ['owner', 'admin', 'mod', 'dev'];

export const SERVER_LABELS: { [key: string]: string; } = {
	'dev': 'badge-test',
	'test': 'badge-test',
	'main': 'badge-none',
	'main-ru': 'badge-none',
	'safe': 'badge-success',
	'safe-ru': 'badge-success',
	'safe-pr': 'badge-success',
	'safe-sp': 'badge-success',
};

// NOTE: also update createLoginServerStatus()
export const LOGIN_SERVER_SETTINGS: { id: keyof GeneralSettings; label: string; }[] = [
	{ id: 'canCreateAccounts', label: 'Can create accounts' },
	{ id: 'blockWebView', label: 'Block web view' },
	{ id: 'reportPotentialDuplicates', label: 'Report potential duplicates' },
	{ id: 'autoMergeDuplicates', label: 'Auto-merge duplicates' },
	{ id: 'showTestingWarning', label: 'Show login warning' },
];

export const SERVER_SETTINGS: { id: keyof GameServerSettings; label: string; }[] = [
	{ id: 'filterSwears', label: 'Swear filter' },
	{ id: 'autoBanSwearing', label: 'Auto-Timeout for swearing' },
	{ id: 'autoBanSpamming', label: 'Auto-Timeout for spam' },
	{ id: 'doubleTimeouts', label: 'Double timeouts duration' },
	{ id: 'reportSpam', label: 'Report spam' },
	{ id: 'reportSwears', label: 'Report swearing' },
	{ id: 'reportTeleporting', label: 'Report teleporting' },
	{ id: 'logLagging', label: 'Log lagging' },
	{ id: 'logTeleporting', label: 'Log teleporting' },
	{ id: 'logFixingPosition', label: 'Log fixing position' },
	{ id: 'hideSwearing', label: 'Hide swearing' },
	{ id: 'kickSwearing', label: 'Kick for swearing' },
	{ id: 'kickSwearingToSpawn', label: 'Reset swearing to spawn' },
	{ id: 'blockJoining', label: 'Block joining' },
	{ id: 'kickTeleporting', label: 'Kick teleporting players' },
	{ id: 'fixTeleporting', label: 'Fix teleporting players' },
	{ id: 'kickLagging', label: 'Kick lagging players' },
	{ id: 'reportSitting', label: 'Report sitting' },
];

export const accountCounters = [
	{ name: 'spam', label: 'spam' },
	{ name: 'swears', label: 'swearing' },
	{ name: 'timeouts', label: 'timeouts' },
	{ name: 'inviteLimit', label: 'party limits' },
	{ name: 'friendLimit', label: 'friend limits' },
] as const;

export const accountFlags = [
	{ value: AccountFlags.BlockPartyInvites, name: 'BlockPartyInvites', label: 'block party invites' },
	{ value: AccountFlags.CreatingDuplicates, name: 'CreatingDuplicates', label: 'creating duplicates' },
	{ value: AccountFlags.DuplicatesNotification, name: 'DuplicatesNotification', label: 'duplicates notification' },
	{ value: AccountFlags.BlockMerging, name: 'BlockMerging', label: 'block merging' },
	{ value: AccountFlags.BlockFriendRequests, name: 'BlockFriendRequests', label: 'block friend requests' },
];

export const supporterFlags = [
	{ value: SupporterFlags.IgnorePatreon, label: 'ignore data from patreon' },
];
