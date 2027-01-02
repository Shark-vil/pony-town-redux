import { PARTY_LIMIT } from '../../../common/constants';
import { uiEventMessage, uiPanelMessage } from '../../../common/logicUi';
import { boolean, contract, finite, integer, list, message, record, text } from '../../../common/modeNetwork';
import { weaponMessages } from '../../../common/weapons';

const revision = text(64);
export const roster = message('survival:roster', 1, 'owner', record({
	revision, ready: list(integer(32), PARTY_LIMIT), members: integer(8), present: integer(8), pending: boolean,
}));
export const ready = message('survival:ready', 1, 'command', record({ revision, value: boolean }));
export const maxAttackers = 32;
export const wave = message('survival:wave', 3, 'instance', record({
	phase: text(24), seconds: integer(8), players: integer(8), left: integer(8), targets: list(integer(32), maxAttackers),
	round: integer(8), rounds: integer(8), penalty: integer(8),
}));
export const kit = message('survival:kit', 5, 'owner', record({
	boards: boolean, near: text(5), hp: integer(8), ammo: integer(16), credits: integer(16), weapon: text(16), shopping: boolean, reply: text(80),
	firearm: text(16), melee: text(16), west: text(48), east: text(48), north: text(48), south: text(48),
}));
export const shop = message('survival:shop', 1, 'command', record({ item: text(16), round: integer(8) }));
export const arms = weaponMessages('survival');
export const { equipment, shot, fire } = arms;
export const strike = message('survival:strike', 2, 'event', record({
	zombie: integer(32), x: finite, y: finite, wall: boolean, broken: boolean,
}));
export const built = message('survival:built', 1, 'event', record({ x: finite, y: finite, buyer: integer(32) }));
export const schema = contract('survival', uiPanelMessage('survival'), uiEventMessage('survival'),
	roster, ready, wave, kit, shop, fire, equipment, shot, strike, built, arms.aim);

export const prices = { ammo: 10, barricade: 20, rifle: 40, axe: 30, piercer: 60 };
export const pack = 8;
