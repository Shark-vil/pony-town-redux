import { uiClientMode } from '../../../client/logicUiMode';
import type { ModePanel } from '../../../client/modeNetwork';
import type { Payload } from '../../../common/modeNetwork';
import { obstruction } from '../../../common/trace';
import { distance } from '../../../common/utils';
import { fire, kit, pack, prices, ready, roster, schema, shop, wave } from '../shared/messages';

export const survivalClient = uiClientMode(schema, net => {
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
				run: () => net.send(ready, { revision: data.revision, value: !mine }),
			}],
		};
	});
	let state: Payload<typeof wave.data> | undefined;
	let mine: Payload<typeof kit.data> | undefined;
	let hint = '';
	function shoot() {
		const game = net.game, player = game?.player;
		if (!game || !player || !state || !mine) return;
		let nearest = Infinity, target;
		for (const id of state.targets) {
			const enemy = game.map.entitiesById.get(id);
			if (!enemy || obstruction(game.map, player, enemy, false)) continue;
			const d = distance(player, enemy);
			if (d < nearest) {
				target = enemy;
				nearest = d;
			}
		}
		if (target) net.send(fire, { target: target.id, weapon: mine.weapon, x: target.x, y: target.y });
		else {
			hint = 'No clear shot. Watch the stone entrances.';
			draw();
		}
	}
	function draw() {
		if (!state || !mine) return;
		const { phase, seconds, round, rounds, penalty, left } = state;
		const { hp, weapon, ammo, credits, shopping, reply } = mine;
		const actions: ModePanel['actions'] = [];
		const offer = (item: string, label: string) => actions.push({ label, run: () => net.send(shop, { item, round }) });
		let text = hp + ' HP · ' + ammo + ' rounds · ' + credits + ' credits';
		if (phase === 'Joining') text = 'Waiting for the party…';
		else if (phase === 'Prepare' && hp) {
			if (shopping) {
				offer('ammo', pack + ' rounds · ' + prices.ammo);
				offer('west', 'West barricade · ' + prices.barricade);
				offer('east', 'East barricade · ' + prices.barricade);
				offer('close', 'Close supplies');
			} else {
				text += '\nDefend both stone entrances.';
				offer('open', 'Open supplies');
			}
		} else if (phase === 'Defend') {
			text += '\nZombies left · ' + left;
			if (hp) actions.push({ label: ammo ? 'Fire ' + weapon : 'Out of ammunition', disabled: !ammo, run: shoot });
			else text += '\nSpectating · wait for the party.';
		}
		if (penalty) text += '\nDefender down · −' + penalty + ' credits each';
		net.panel = {
			title: 'Wave ' + round + '/' + rounds + ' · ' + phase + ' ' + seconds + 's',
			text, actions, progress: phase === 'Joining' ? undefined : hp, status: hint || reply,
		};
	}
	net.on(wave, data => { state = data; hint = ''; draw(); });
	net.on(kit, data => { mine = data; hint = ''; draw(); });
	return () => { net.panel = undefined; };
});
