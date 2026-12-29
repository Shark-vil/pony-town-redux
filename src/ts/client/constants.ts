import {
	MINUTE, HOUR, DAY, MIN_CHATLOG_RANGE, MAX_CHATLOG_RANGE, FRIENDS_LIMIT, SUPPORTER_FRIENDS_LIMITS,
	ADDITIONAL_CHARACTERS_SUPPORTER1, ADDITIONAL_CHARACTERS_SUPPORTER2, ADDITIONAL_CHARACTERS_SUPPORTER3,
	ADDITIONAL_CHARACTERS_SUPPORTER4, ADDITIONAL_CHARACTERS_PAST_SUPPORTER
} from '../common/constants';

export const BATCH_VERTEX_CAPACITY_MAX = 16384;

export const NEW_ACCOUNT_PONY_NAME = 'Pony';

export const SAYS_TIME_MIN = 5; // sec
export const SAYS_TIME_MAX = 8; // sec

export const LIGHT_VOLUME_SCALE = 0.81;

export const DEFAULT_CHATLOG_OPACITY = 35;
export const DEFAULT_PLAYER_SOUND_VOLUME = 60;
export const CHAT_BUBBLES_LIMIT = 3;

export function isChatlogRangeUnlimited(range: number | undefined) {
	return !range || range < MIN_CHATLOG_RANGE || range >= MAX_CHATLOG_RANGE;
}

export const MIN_SCALE = 1;
export const MAX_SCALE = 8;
export const MAX_FILTER_WORDS_LENGTH = 1000;

export const ACTIONS_LIMIT = 50;
export const COMMAND_ACTION_TIME_DELAY = 1000;

export const blinkFps = 24;
export const REQUEST_DATE_OF_BIRTH = true;

export const TIMEOUTS = [
	{ value: MINUTE * 5, label: '5 minutes' },
	{ value: MINUTE * 10, label: '10 minutes' },
	{ value: MINUTE * 30, label: '30 minutes' },
	{ value: HOUR * 1, label: '1 hour' },
	{ value: HOUR * 5, label: '5 hours' },
	{ value: HOUR * 10, label: '10 hours' },
	{ value: HOUR * 24, label: '24 hours' },
	{ value: DAY * 2, label: '2 days' },
	{ value: DAY * 5, label: '5 days' },
];

export const MONTH_NAMES_EN = [
	'January',
	'February ',
	'March',
	'April',
	'May',
	'June',
	'July',
	'August',
	'September',
	'October',
	'November',
	'December',
];
export const SUPPORTER_PONY = 'CAfz9PUFLUnapSD/1wD5aFT////+hHM2QIJkJ8AQLkkADAA6jXrsBT1Iw+wBMJOqoW1C2oW1AAI=';
export const DISCORD_PONY = 'EAlyidplAf/U7f/r9//09vf///9//9QsLzOXp+E2QQJiBLQBPwAMADqNANFZmyFFGhKgorM8ICAEIBAgJGZyzAzMzMzAwMzMzAAAwA==';

const SUPPORTER_REWARDS_COMMON = [
	`In-game supporter tag`,
	`Supporter chat color`,
];

const SUPPORTER_REWARDS_MORE = [
	`Access to patreon posts`,
	`Early access to new and experimental features`,
	`Character effects: Blush, Zzz, Tears, Cry, Hearts and Magic`,
];

export const SUPPORTER_INVITE_LIMITS = [0, 1, 5, 10, 15];
export const SUPPORTER_AFK_LIMITS = [0, 15, 30, 45, 0];

function supporterAfkLimitText(limit: number) {
	return limit ? `AFK kick limit: up to ${limit} minutes` : `AFK kick limit: unlimited`;
}

const SUPPORTER_PROFILE_OPTIONS = [
	`Profile options: base profile panel`,
	`Profile options: base profile panel`,
	`Profile options: base profile panel`,
	`Profile options: resizable profile panel`,
	`Profile options: resizable profile panel + up to 3 draggable profile panels`,
];

export const SUPPORTER_REWARDS = [
	[],
	[
		...SUPPORTER_REWARDS_COMMON,
		`Friends list limit: up to ${SUPPORTER_FRIENDS_LIMITS[1]} friends`,
		supporterAfkLimitText(SUPPORTER_AFK_LIMITS[1]),
		`Supporter invites: up to ${SUPPORTER_INVITE_LIMITS[1]} active invite`,
		SUPPORTER_PROFILE_OPTIONS[1],
		`${ADDITIONAL_CHARACTERS_SUPPORTER1} additional slots for saving ponies`,
	],
	[
		...SUPPORTER_REWARDS_COMMON,
		...SUPPORTER_REWARDS_MORE,
		`Friends list limit: up to ${SUPPORTER_FRIENDS_LIMITS[2]} friends`,
		supporterAfkLimitText(SUPPORTER_AFK_LIMITS[2]),
		`Supporter invites: up to ${SUPPORTER_INVITE_LIMITS[2]} active invites`,
		SUPPORTER_PROFILE_OPTIONS[2],
		`${ADDITIONAL_CHARACTERS_SUPPORTER2} additional slots for saving ponies`,
	],
	[
		...SUPPORTER_REWARDS_COMMON,
		...SUPPORTER_REWARDS_MORE,
		`Friends list limit: up to ${SUPPORTER_FRIENDS_LIMITS[3]} friends`,
		supporterAfkLimitText(SUPPORTER_AFK_LIMITS[3]),
		`Supporter invites: up to ${SUPPORTER_INVITE_LIMITS[3]} active invites`,
		SUPPORTER_PROFILE_OPTIONS[3],
		`${ADDITIONAL_CHARACTERS_SUPPORTER3} additional slots for saving ponies`,
	],
	[
		...SUPPORTER_REWARDS_COMMON,
		...SUPPORTER_REWARDS_MORE,
		`Friends list limit: up to ${SUPPORTER_FRIENDS_LIMITS[4]} friends`,
		supporterAfkLimitText(SUPPORTER_AFK_LIMITS[4]),
		`Supporter invites: up to ${SUPPORTER_INVITE_LIMITS[4]} active invites`,
		SUPPORTER_PROFILE_OPTIONS[4],
		`${ADDITIONAL_CHARACTERS_SUPPORTER4} additional slots for saving ponies`,
	],
];

export const SUPPORTER_REWARDS_LIST = [
	...SUPPORTER_REWARDS_COMMON,
	...SUPPORTER_REWARDS_MORE,
	`Additional slots for saving ponies`,
];

export const PAST_SUPPORTER_REWARDS = [
	`Friends list limit: up to ${FRIENDS_LIMIT} friends`,
	`${ADDITIONAL_CHARACTERS_PAST_SUPPORTER} additional slots for saving ponies`,
];

export const GENERAL_RULES = [
	`Be kind to others`,
	`Don't spam`,
	`Don't create multiple accounts`,
	`Don't modify the game with hacks or scripts`,
	`Don't encourage behaviour violating the rules`,
	`Violation of the rules may result in temporary or permanent ban`,
];

export const WEBGL_CREATION_ERROR = 'Failed to create WebGL context';
export const BROWSER_NOT_SUPPORTED_ERROR = 'Your browser is not supported';
