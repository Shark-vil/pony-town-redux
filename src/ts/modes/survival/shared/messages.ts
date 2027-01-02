import { PARTY_LIMIT } from '../../../common/constants';
import { uiEventMessage, uiPanelMessage } from '../../../common/logicUi';
import { boolean, contract, finite, integer, list, message, record, request, text } from '../../../common/modeNetwork';

const revision = text(64);
export const roster = message('survival:roster', 1, 'owner', record({
	revision, ready: list(integer(32), PARTY_LIMIT), members: integer(8), present: integer(8), pending: boolean,
}));
export const ready = message('survival:ready', 1, 'command', record({ revision, value: boolean }));
export const wave = message('survival:wave', 2, 'instance', record({
	phase: text(24), seconds: integer(8), players: integer(8), left: integer(8), targets: list(integer(32), 12),
	round: integer(8), rounds: integer(8), penalty: integer(8),
}));
export const kit = message('survival:kit', 2, 'owner', record({
	hp: integer(8), ammo: integer(16), credits: integer(16), weapon: text(16), shopping: boolean, reply: text(80),
	west: text(48), east: text(48),
}));
export const shop = message('survival:shop', 1, 'command', record({ item: text(16), round: integer(8) }));
export const equipment = message('survival:equipment', 1, 'owner', record({
	pistol: list(integer(32), PARTY_LIMIT), rifle: list(integer(32), PARTY_LIMIT),
}));
export const shot = message('survival:shot', 2, 'event', record({
	player: integer(32), target: integer(32), x: finite, y: finite, rifle: boolean, lethal: boolean,
}));
export const fire = request('survival:fire', 2, record({ target: integer(32), x: finite, y: finite, weapon: text(16) }), shot.data);
export const strike = message('survival:strike', 1, 'event', record({
	zombie: integer(32), x: finite, y: finite, wall: boolean,
}));
export const schema = contract('survival', uiPanelMessage('survival'), uiEventMessage('survival'), roster, ready, wave, kit, shop, fire, equipment, shot, strike);

export const prices = { ammo: 10, barricade: 20, rifle: 40 };
export const pack = 8;
export const gates = { west: 10, east: 22 };
export const barricade = { material: 0, color: 1, height: 0, season: 0 };
