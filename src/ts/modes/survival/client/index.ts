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
import { barricade, doorway, gates, Side, sides } from '../shared/district';
import { arms, kit, pack, prices, ready, roster, schema, shop, strike, wave } from '../shared/messages';
import { combatSound, offerSound } from './sound';

const views = {
	...standardViews,
	axe: { kind: 'melee', art: siegeAxe_2 },
	piercer: { kind: 'rifle', art: siegePiercer_2 },
} satisfies Record<keyof typeof weapons, WeaponView>;

const waveTips = [
	'Watch the west and east doors. The bat needs no ammo.',
	'All four doors are in play. Rifle unlocked.',
	'Fast runners incoming. The Piercer hits up to three in a line.',
	'Keep a clear firing lane. Boards also stop bullets.',
	'Brutes hit hard. Stop them before they reach you.',
	'More runners. Use the axe against groups up close.',
	'Last stand. Restock and cover all four doors.',
];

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
	let preview: Side | 'doors' | undefined;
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
			if (preview === 'doors') {
				text += '\nChoose a doorway to preview.';
				for (const side of sides) actions.push({
					label: gates[side].label, run() { preview = side; draw(); },
				});
				actions.push({ label: 'Back to supplies', run() { preview = undefined; draw(); } });
			} else if (preview) {
				const side = preview, gate = gates[side];
				const x = gate.x * tileWidth, y = gate.y * tileHeight;
				const reason = mine[side] || (credits < prices.barricade ? 'Not enough credits.' : '');
				const camera = net.game?.camera;
				text += '\n' + gate.label + ' entrance';
				if (camera && (x < camera.x || x > camera.x + camera.w || y < camera.y || y > camera.y + camera.h)) text += ' · Zoom out';
				status = reason || 'Block this doorway for the whole party?';
				const edges = doorway(side);
				net.preview = (batch, season) => {
					batch.globalAlpha = .65;
					if (reason) {
						if (gate.horizontal) batch.drawRect(0xff5454ff, x - tileWidth, y - 4, tileWidth * 2, 8);
						else batch.drawRect(0xff5454ff, x - 4, y - tileHeight, 8, tileHeight * 2);
						return;
					}
					for (const edge of edges) {
						if (gate.horizontal) drawWall(batch, barricade, 16, (edge.x + .5) * tileWidth, y + 3, false, season);
						else drawWall(batch, barricade, 17, x, (edge.y + .5) * tileHeight, false, season);
					}
					for (const i of [-1, 0, 1]) drawWall(batch, barricade, 4,
						x + (gate.horizontal ? i * tileWidth : 0), y + (gate.horizontal ? 0 : i * tileHeight) + 3, false, season);
				};
				actions.push({ label: 'Build ' + side + ' · ' + prices.barricade, disabled: !!reason, run() {
					if (!menuInput()) return;
					preview = undefined;
					net.send(shop, { item: side, round });
					draw();
				} });
				actions.push({ label: 'Cancel', run() { preview = 'doors'; draw(); } });
			} else if (shopping) {
				offer('ammo', pack + ' rounds · ' + prices.ammo);
				if (melee !== 'axe') offer('axe', 'Fire axe · ' + prices.axe);
				if (round > 2 && firearm !== 'piercer') offer('piercer', 'Piercer · ' + prices.piercer);
				if (firearm === 'pistol') {
					if (round > 1) offer('rifle', 'Rifle · ' + prices.rifle);
					else text += '\nRifle unlocks in wave 2.';
				}
				actions.push({ label: 'Barricades · ' + prices.barricade, run() { preview = 'doors'; draw(); } });
				offer('close', 'Close supplies');
			} else {
				text += '\n' + waveTips[round - 1];
				offer('open', 'Open supplies');
			}
		} else if (phase === 'Defend') {
			text += '\nZombies left · ' + left;
			if (hp) {
				const close = weapon === melee;
				text += !ammo && !close ? '\nDraw your ' + melee + ' to keep fighting.' :
					'\nAim with a click or tap. Use the button for the nearest zombie.';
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
		net.npcSteps = data?.phase === 'Defend' ? new Set(data.targets) : undefined;
		hint = '';
		draw();
		if (data) sound?.wave(data.phase === 'Defend', data.targets);
	});
	net.on(kit, data => { mine = data; hint = ''; draw(); });
	return () => { gear?.close(); sound?.close(); net.panel = undefined; };
});
