import { readSign } from '../../../server/mapActions';
import { modeClientReady } from '../../../server/modeNetwork';
import { createChannel, mapLogic } from '../../../server/sdk';
import type { IClient } from '../../../server/serverInterfaces';
import type { World } from '../../../server/world';
import { ready, roster, schema } from '../shared/messages';
import { startRun } from './run';
import { makeLobby } from './layout';
import { installPractice } from './practice';

function revision(client: IClient) {
	const party = client.party;
	return (party?.id || 'solo') + '/' + (party?.rosterRevision || 0) + '/' + (client.interactionRevision || 0);
}

export const survival = {
	id: 'survival',
	namedInteractions: true,
	operations: [readSign],
	install(world: World) {
		const lobby = makeLobby(world);
		world.maps.push(lobby);
		const net = createChannel(world, lobby, schema);
		installPractice(mapLogic(world, lobby));
		const votes = new WeakMap<IClient, string>();
		let next = 0;
		const present = (c: IClient) => c.map === lobby && modeClientReady(world, c);
		const voted = (c: IClient) => present(c) && votes.get(c) === revision(c);
		net.viewerState(roster, client => {
			const group = client.party?.clients || [client];
			return {
				revision: revision(client), members: group.length, present: group.filter(present).length,
				pending: !!client.party?.pending.length, ready: group.filter(voted).map(c => c.pony.id),
			};
		});
		net.on(ready, (client, input) => {
			if (input.revision !== revision(client) || client.party?.pending.length) return;
			if (!input.value) {
				votes.delete(client);
				return;
			}
			const group = client.party?.clients || [client];
			if (!group.includes(client)) return;
			votes.set(client, input.revision);
			if (!group.every(c => c.party === client.party && voted(c))) return;
			group.forEach(c => votes.delete(c));
			startRun(world, lobby, group, 'run-' + ++next);
		});
	},
} as const;
