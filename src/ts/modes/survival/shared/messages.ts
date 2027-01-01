import { PARTY_LIMIT } from '../../../common/constants';
import { uiEventMessage, uiPanelMessage } from '../../../common/logicUi';
import { boolean, contract, integer, list, message, record, text } from '../../../common/modeNetwork';

const revision = text(64);
export const roster = message('survival:roster', 1, 'owner', record({
	revision, ready: list(integer(32), PARTY_LIMIT), members: integer(8), present: integer(8), pending: boolean,
}));
export const ready = message('survival:ready', 1, 'command', record({ revision, value: boolean }));
export const wave = message('survival:wave', 1, 'instance', record({
	phase: text(24), seconds: integer(8), players: integer(8),
}));
export const schema = contract('survival', uiPanelMessage('survival'), uiEventMessage('survival'), roster, ready, wave);
