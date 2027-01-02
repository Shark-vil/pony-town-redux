import { drawWall } from '../../../client/buildPatterns';
import { uiClientMode } from '../../../client/logicUiMode';
import type { ModePanel } from '../../../client/modeNetwork';
import { tileHeight, tileWidth } from '../../../common/constants';
import type { Point } from '../../../common/interfaces';
import type { Payload } from '../../../common/modeNetwork';
import { obstruction } from '../../../common/trace';
import { distance } from '../../../common/utils';
import { attackInput, dress, standardViews, WeaponView } from '../../../client/weapons/equipment';
import { siegeAxe_2, siegePiercer_2 } from '../../../generated/sprites';
import { weapons } from '../shared/weapons';
import { arms, barricade, doorway, gates, kit, pack, prices, ready, roster, schema, shop, store, strike, wave } from '../shared/messages';
import { combatSound, offerSound } from './sound';

const views = {
	...standardViews,
	axe: { kind: 'melee', art: siegeAxe_2 },
	piercer: { kind: 'rifle', art: siegePiercer_2 },
} satisfies Record<keyof typeof weapons, WeaponView>;

export const survivalClient = uiClientMode(schema, net => {
	// Match the channel's four commands per second. Never replay a refused purchase.
	const presses: number[] = [];
	function menuInput() {
		if (!net.panel) return false;
		const now = performance.now();
		while (presses.length && now - presses[0] >= 1000) presses.shift();
		if (presses.length >= 4) {
			net.panel.status = 'Wait a moment and try again.';
			return false;
		}
		presses.push(now);
		return true;
	}

	net.on(roster, data => {
		if (!data) return;
		const mine = data.ready.includes(net.game?.playerId || 0);
		const names = data.ready.map(id => id === net.game?.playerId ? 'You' :
			net.game?.party?.members.find(m => m.id === id)?.pony?.name || 'Player ' + id);
		const status = data.pending ? 'Waiting for invitations' : data.present < data.members ?
			'Everyone must be in the lobby.' : data.members === 1 ? 'Invite friends or start solo.' : 'Ready together to start.';
		net.panel = {
			title: 'Zombie Survival · Lobby',
			text: status + (names.length ? '\nReady · ' + names.join(', ') : ''),
			actions: [{
				label: (mine ? 'Cancel ready' : 'Ready') + ' · ' + names.length + '/' + data.members, disabled: data.pending,
				run() { if (menuInput()) net.send(ready, { revision: data.revision, value: !mine }); },
			}],
		};
		if (sound) offerSound(net.game!, net.panel, sound.prepare);
	});
	let state: Payload<typeof wave.data> | undefined;
	let mine: Payload<typeof kit.data> | undefined;
	let preview: keyof typeof gates | undefined;
	const sound = net.game?.audio && combatSound(net.game);
	const gear = net.game && dress(net, arms, views, sound);
	if (gear) net.on(strike, gear.showStrike);
	const attack = gear && attackInput(net, arms, gear.showShot);
	let hint = '';
	function aim(at: Point, id = 0) {
		if (!attack || !mine?.hp || state?.phase !== 'Defend') return false;
		if (mine.ammo || mine.weapon === mine.melee) attack(mine.weapon, at, id);
		return true;
	}
	net.aim = aim;
	net.interactPony = pony => !!state?.targets.includes(pony.id) && aim(pony, pony.id);
	function shoot() {
		const game = net.game, player = game?.player;
		if (!game || !player || !mine?.hp || state?.phase !== 'Defend') return;
		const weapon = weapons[mine.weapon as keyof typeof weapons];
		if (!weapon || !mine.ammo && mine.weapon !== mine.melee) return;
		let nearest = Infinity, target;
		for (const id of state.targets) {
			const enemy = game.map.entitiesById.get(id);
			if (!enemy || obstruction(game.map, player, enemy, false)) continue;
			const d = distance(player, enemy);
			if (d <= weapon.range && d < nearest) {
				target = enemy;
				nearest = d;
			}
		}
		if (target) aim(target, target.id);
		else {
			hint = 'No clear target in range.';
			draw();
		}
	}
	function draw() {
		net.preview = undefined;
		if (!state || !mine) {
			net.panel = undefined;
			return;
		}
		const { phase, seconds, round, rounds, penalty, left } = state;
		const { hp, weapon, firearm, melee, ammo, credits, shopping, reply } = mine;
		const actions: ModePanel['actions'] = [];
		const offer = (item: string, label: string) => actions.push({
			label, run() { if (menuInput()) net.send(shop, { item, round }); },
		});
		let status = hint || reply;
		let text = hp + ' HP · ' + ammo + ' rounds · ' + credits + ' credits';
		if (!shopping || phase !== 'Prepare') preview = undefined;
		if (phase === 'Joining') text = 'Waiting for the party…';
		else if (phase === 'Prepare' && hp) {
			if (preview) {
				const side = preview, x = gates[side] * tileWidth;
				const reason = mine[side] || (credits < prices.barricade ? 'Not enough credits.' : '');
				const camera = net.game?.camera;
				text += '\n' + (side === 'west' ? '← West entrance' : 'East entrance →');
				if (camera && (x < camera.x || x > camera.x + camera.w)) text += ' · Zoom out';
				status = reason || 'Block this doorway for the whole party?';
				net.preview = (batch, season) => {
					batch.globalAlpha = .65;
					if (reason) batch.drawRect(0xff5454ff, x - 4, doorway[0] * tileHeight, 8, 2 * tileHeight);
					else {
						for (const y of doorway) drawWall(batch, barricade, 17, x, (y + .5) * tileHeight, false, season);
						for (const y of [...doorway, store.y + 1]) drawWall(batch, barricade, 4, x, y * tileHeight + 3, false, season);
					}
				};
				actions.push({ label: 'Build ' + side + ' · ' + prices.barricade, disabled: !!reason, run() {
					if (!menuInput()) return;
					preview = undefined;
					net.send(shop, { item: side, round });
					draw();
				} });
				actions.push({ label: 'Cancel', run() { preview = undefined; draw(); } });
			} else if (shopping) {
				offer('ammo', pack + ' rounds · ' + prices.ammo);
				if (melee !== 'axe') offer('axe', 'Fire axe · ' + prices.axe);
				if (round > 2 && firearm !== 'piercer') offer('piercer', 'Piercer · ' + prices.piercer);
				if (firearm === 'pistol') {
					if (round > 1) offer('rifle', 'Rifle · ' + prices.rifle);
					else text += '\nRifle unlocks in wave 2.';
				}
				actions.push({ label: 'West barricade · ' + prices.barricade, run() { preview = 'west'; draw(); } });
				actions.push({ label: 'East barricade · ' + prices.barricade, run() { preview = 'east'; draw(); } });
				offer('close', 'Close supplies');
			} else {
				text += round === 1 ? '\nWatch both subway exits.' :
					round === 2 ? '\nRunners incoming. Rifle unlocked.' : '\nBrutes incoming. Stock up on rounds.';
				offer('open', 'Open supplies');
			}
		} else if (phase === 'Defend') {
			text += '\nZombies left · ' + left;
			if (hp) {
				const close = weapon === melee;
				text += '\nAim with a click or tap. Use the button for the nearest zombie.';
				actions.push({ label: close ? 'Swing ' + melee : ammo ? 'Fire ' + weapon : 'Out of ammunition',
					disabled: !close && !ammo, silent: true, run: shoot });
			} else text += round < rounds ? '\nSpectating · return next wave.' : '\nSpectating · final wave.';
		}
		if (hp && !shopping && (phase === 'Prepare' || phase === 'Defend')) {
			offer('switch', 'Draw ' + (weapon === melee ? firearm : melee));
		}
		if (penalty) text += '\nDefender down · −' + penalty + ' credits each';
		net.panel = {
			title: 'Wave ' + round + '/' + rounds + ' · ' + phase + ' ' + seconds + 's',
			text, actions, progress: phase === 'Joining' ? undefined : hp, status,
		};
		if (sound && phase === 'Prepare' && !shopping) offerSound(net.game!, net.panel, sound.prepare);
	}
	net.on(wave, data => {
		state = data;
		hint = '';
		draw();
		if (data) sound?.wave(data.phase === 'Defend', data.targets);
	});
	net.on(kit, data => { mine = data; hint = ''; draw(); });
	return () => { gear?.close(); sound?.close(); net.panel = undefined; };
});
