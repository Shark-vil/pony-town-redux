import { armory, arms, equip, townSchema } from '../../common/townWeapons';
import { uiClientMode } from '../logicUiMode';
import { attackInput, dress, standardViews } from './equipment';
import { weaponSound } from './sound';

export const townClient = uiClientMode(townSchema, net => {
	const sound = net.game?.audio && weaponSound(net.game);
	const gear = net.game && dress(net, arms, standardViews, sound);
	const attack = gear && attackInput(net, arms, gear.showShot);
	let open = false;
	net.on(armory, data => {
		if (!data?.allowed) {
			net.armory = net.aim = net.panel = undefined;
			open = false;
			return;
		}
		const { weapon, ammo } = data;
		net.aim = at => {
			if (!weapon || !attack) return false;
			attack(weapon, at);
			return true;
		};
		function draw() {
			if (!open) return;
			const actions = Object.keys(standardViews).map(key => ({
				label: key[0].toUpperCase() + key.slice(1), disabled: weapon === key, run() { net.send(equip, key); },
			}));
			if (weapon) actions.push({ label: 'Holster', disabled: false, run() { net.send(equip, ''); } });
			actions.push({ label: 'Close', disabled: false, run() { open = false; net.panel = undefined; } });
			net.panel = {
				title: 'Admin · Armory',
				text: (weapon ? weapon + (weapon === 'bat' ? '' : ' · ' + ammo + ' rounds') + '\n' : '') +
					'Click or tap open ground to aim. Practice only. No player damage.',
				actions,
			};
		}
		net.armory = () => { open = true; sound?.prepare(); draw(); };
		draw();
	});
	return () => { gear?.close(); sound?.close(); };
});
