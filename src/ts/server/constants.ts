import { MINUTE, HOUR, DAY, SECOND } from '../common/constants';
import { Season, Holiday } from '../common/interfaces';

export const SEASON: Season = Season.Spring;
export const HOLIDAY: Holiday = Holiday.None;

export const EXPRESSION_TIMEOUT = 7000; // ms

export const AFK_TIMEOUT = 15 * MINUTE;
export const REMOVE_TIMEOUT = 15 * MINUTE;
export const REMOVE_INTERVAL = 1 * MINUTE;
export const MAP_DISCARD_TIMEOUT = 15 * MINUTE;
export const MAP_SWITCH_DELAY = 1 * SECOND;
export const MAP_SWITCHES_PER_UPDATE = 1;
export const JOINS_PER_UPDATE = 1;

export const HIDE_LIMIT = 1000;
export const UNHIDE_TIMEOUT = HOUR;
export const MAX_HIDE_TIME = 10 * DAY;

export const MAX_REQUEST_LIMIT_KEYS = 65536; // per middleware instance

export const SWAP_TIMEOUT = 1000;
export const MAP_LOAD_SAVE_TIMEOUT = 5000;

export { EDITOR_COPY_LIMIT as HOUSE_ENTITY_LIMIT, EDITOR_PAINT_LIMIT } from '../common/mapEditor';
export const BUILD_WALL_LIMIT = 500;
export const MAP_REGION_LIMIT = 1024;
export const EDITOR_RECORD_BYTES = 512 * 1024;
export const EDITOR_SCENERY_LIMIT = 768;
export const EDITOR_HISTORY_LIMIT = 32;
export const EDITOR_GRANT_LIMIT = 32;

export const REGION_BORDER = 1; // in tiles
export const TILES_RESTORE_MIN_SEC = 1; // max: TILES_RESTORE_MAX_SEC - 1
export const TILES_RESTORE_MAX_SEC = 10; // max: 255

export const MIN_ADULT_AGE = 18;
