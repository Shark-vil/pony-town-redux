import { drawWall } from '../../../client/buildPatterns';
import { uiClientMode } from '../../../client/logicUiMode';
import type { ModePanel } from '../../../client/modeNetwork';
import { tileHeight, tileWidth } from '../../../common/constants';
import type { Payload } from '../../../common/modeNetwork';
import { obstruction } from '../../../common/trace';
import { distance } from '../../../common/utils';
import { barricade, fire, gates, kit, pack, prices, ready, roster, schema, shop, wave } from '../shared/messages';
import { dress } from './equipment';
import { combatSound, offerSound } from './sound';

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
	const gear = net.game && dress(net, sound);
	let hint = '';
	let nextShot = 0;
	function shoot(picked?: number) {
		const game = net.game, player = game?.player;
		if (!game || !player || state?.phase !== 'Defend' || !mine?.hp || !mine.ammo) return;
		if (performance.now() < nextShot) return;
		let nearest = Infinity, target;
		for (const id of state.targets) {
			if (picked && id !== picked) continue;
			const enemy = game.map.entitiesById.get(id);
			if (!enemy || obstruction(game.map, player, enemy, false)) continue;
			const d = distance(player, enemy);
			if (d < nearest) {
				target = enemy;
				nearest = d;
			}
		}
		if (target) {
			// Do not replay a refused or timed-out shot. The server owns ammo and damage.
			nextShot = performance.now() + 250;
			net.call(fire, { target: target.id, weapon: mine.weapon, x: target.x, y: target.y })
				.then(hit => gear?.showShot(hit), () => { /* The next kit snapshot includes any refusal. */ });
		} else {
			hint = 'No clear shot. Watch the stone entrances.';
			draw();
		}
	}
	net.interactPony = pony => {
		if (!state?.targets.includes(pony.id)) return false;
		shoot(pony.id);
		return true;
	};
	function draw() {
		net.preview = undefined;
		if (!state || !mine) {
			net.panel = undefined;
			return;
		}
		const { phase, seconds, round, rounds, penalty, left } = state;
		const { hp, weapon, ammo, credits, shopping, reply } = mine;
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
					if (reason) batch.drawRect(0xff5454ff, x - 4, 15 * tileHeight, 8, 2 * tileHeight);
					else {
						for (const y of [15, 16]) drawWall(batch, barricade, 17, x, (y + .5) * tileHeight, false, season);
						for (const y of [15, 16, 17]) drawWall(batch, barricade, 4, x, y * tileHeight + 3, false, season);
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
				if (weapon !== 'rifle') {
					if (round > 1) offer('rifle', 'Rifle · ' + prices.rifle);
					else text += '\nRifle unlocks in wave 2.';
				}
				actions.push({ label: 'West barricade · ' + prices.barricade, run() { preview = 'west'; draw(); } });
				actions.push({ label: 'East barricade · ' + prices.barricade, run() { preview = 'east'; draw(); } });
				offer('close', 'Close supplies');
			} else {
				text += '\nDefend both stone entrances.';
				offer('open', 'Open supplies');
			}
		} else if (phase === 'Defend') {
			text += '\nZombies left · ' + left;
			if (hp) {
				text += '\nTap a zombie or fire at the nearest.';
				actions.push({ label: ammo ? 'Fire ' + weapon : 'Out of ammunition', disabled: !ammo, silent: true, run: () => shoot() });
			} else text += round < rounds ? '\nSpectating · return next wave.' : '\nSpectating · final wave.';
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
