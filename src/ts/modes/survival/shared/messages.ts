import { PARTY_LIMIT } from '../../../common/constants';
import { uiEventMessage, uiPanelMessage } from '../../../common/logicUi';
import { boolean, contract, finite, integer, list, message, record, text } from '../../../common/modeNetwork';
import { weaponMessages } from '../../../common/weapons';

const revision = text(64);
export const roster = message('survival:roster', 1, 'owner', record({
	revision, ready: list(integer(32), PARTY_LIMIT), members: integer(8), present: integer(8), pending: boolean,
}));
export const ready = message('survival:ready', 1, 'command', record({ revision, value: boolean }));
export const wave = message('survival:wave', 2, 'instance', record({
	phase: text(24), seconds: integer(8), players: integer(8), left: integer(8), targets: list(integer(32), 12),
	round: integer(8), rounds: integer(8), penalty: integer(8),
}));
export const kit = message('survival:kit', 3, 'owner', record({
	hp: integer(8), ammo: integer(16), credits: integer(16), weapon: text(16), shopping: boolean, reply: text(80),
	firearm: text(16), melee: text(16), west: text(48), east: text(48),
}));
export const shop = message('survival:shop', 1, 'command', record({ item: text(16), round: integer(8) }));
export const arms = weaponMessages('survival');
export const { equipment, shot, fire } = arms;
export const strike = message('survival:strike', 1, 'event', record({
	zombie: integer(32), x: finite, y: finite, wall: boolean,
}));
export const schema = contract('survival', uiPanelMessage('survival'), uiEventMessage('survival'), roster, ready, wave, kit, shop, fire, equipment, shot, strike);

export const prices = { ammo: 10, barricade: 20, rifle: 40, axe: 30, piercer: 60 };
export const pack = 8;
export const store = { x: 32, y: 24, top: 19, bottom: 29 };
export const gates = { west: store.x - 6, east: store.x + 6 };
export const doorway = [store.y - 1, store.y];
export const barricade = { material: 0, color: 1, height: 0, season: 0 };
