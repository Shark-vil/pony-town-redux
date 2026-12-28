export const SECOND = 1000;
export const MINUTE = SECOND * 60;
export const HOUR = MINUTE * 60;
export const DAY = HOUR * 24;
export const WEEK = DAY * 7;
export const MONTH = DAY * 30;
export const YEAR = DAY * 365;

export const MAX_VELOCITY = 16; // do not change

export const PONY_TYPE = 1;
export const PONY_SPEED_TROT = 4; // tiles per sec
export const PONY_SPEED_WALK = 2; // tiles per sec

export const TILE_CHANGE_RANGE = 25;
export const FLY_DELAY = 0.4; // sec

export const SERVER_FPS = 10;

export const MAX_CHATLOG_RANGE = 13;
export const MIN_CHATLOG_RANGE = 2;

export const WATER_FPS = 6;
export const WATER_HEIGHT = [0, -1, -2, -1];

export const CM_SIZE = 5;

export const SAY_MAX_LENGTH = 256;
export const PLAYER_NAME_MAX_LENGTH = 30;
export const PLAYER_DESC_MAX_LENGTH = 60;
export const ACCOUNT_NAME_MIN_LENGTH = 1;
export const ACCOUNT_NAME_MAX_LENGTH = 32;
export const PARTY_LIMIT = 50;
export const FRIENDS_LIMIT = 250;

export const MIN_HIDE_TIME = 15 * MINUTE;

export const HIDES_PER_PAGE = 20;

export const LATEST_CHARACTER_LIMIT = 10;
export const BASE_CHARACTER_LIMIT = 1000;
export const ADDITIONAL_CHARACTERS_SUPPORTER1 = 200;
export const ADDITIONAL_CHARACTERS_SUPPORTER2 = 300;
export const ADDITIONAL_CHARACTERS_SUPPORTER3 = 450;
export const ADDITIONAL_CHARACTERS_SUPPORTER4 = 700;
export const ADDITIONAL_CHARACTERS_PAST_SUPPORTER = 100;

export const ENTITY_TYPE_LIMIT = 0xffff;

export const CAMERA_WIDTH_MIN = 64;
export const CAMERA_WIDTH_MAX = 0xbff; // 3071
export const CAMERA_HEIGHT_MIN = 64;
export const CAMERA_HEIGHT_MAX = 0x7ff; // 2047

export const tileWidth = 32;
export const tileHeight = 24;
export const tileElevation = 20; // 24;

export const REGION_SIZE = 8; // in tiles
export const REGION_WIDTH = REGION_SIZE * tileWidth;
export const REGION_HEIGHT = REGION_SIZE * tileHeight;

export const PONY_INFO_KEY = 0x76;

export const OFFLINE_PONY = 'GAOVlZXapSAvLy8bIEY0hoAT8ABgAMIA4IDBAcABhmZ5nhg=';

// patreon reward tier IDs
export const rewardLevel1 = '2255086';
export const rewardLevel2 = '2411886';
export const rewardLevel3 = '2411888';

export const SUPPORTER_FRIENDS_LIMITS = [FRIENDS_LIMIT, FRIENDS_LIMIT, FRIENDS_LIMIT, FRIENDS_LIMIT, FRIENDS_LIMIT];
