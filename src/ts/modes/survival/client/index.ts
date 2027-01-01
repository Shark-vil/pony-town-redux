import { uiClientMode } from '../../../client/logicUiMode';
import { ready, roster, schema, wave } from '../shared/messages';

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
	net.on(wave, data => {
		if (data) net.panel = {
			title: 'Island cabin · ' + data.phase + ' ' + data.seconds + 's',
			text: 'Defenders · ' + data.players + '\nScout both stone entrances.',
			actions: [],
		};
	});
	return () => { net.panel = undefined; };
});
