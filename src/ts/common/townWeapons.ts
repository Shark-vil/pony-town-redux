import { uiEventMessage, uiPanelMessage } from './logicUi';
import { boolean, contract, integer, message, record, text } from './modeNetwork';
import { weaponMessages } from './weapons';

export const arms = weaponMessages('town');
export const armory = message('town:armory', 1, 'owner', record({ allowed: boolean, weapon: text(32), ammo: integer(16) }));
export const equip = message('town:equip', 1, 'command', text(32));
export const townSchema = contract('town', uiPanelMessage('town'), uiEventMessage('town'),
	armory, equip, arms.equipment, arms.shot, arms.fire, arms.aim);
