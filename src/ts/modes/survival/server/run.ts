import { randomPoint } from '../../../common/utils';
import { modeClientReady } from '../../../server/modeNetwork';
import { createChannel } from '../../../server/sdk';
import type { IClient, ServerMap } from '../../../server/serverInterfaces';
import { resetRegionUpdates } from '../../../server/serverRegion';
import type { World } from '../../../server/world';
import { schema, wave } from '../shared/messages';
import { makeArena } from './layout';

export function startRun(world: World, lobby: ServerMap, group: IClient[], instance: string) {
	const map = makeArena(world, instance);
	const roster = new Map(group.map(c => [c, c.characterId]));
	let phase = 'Joining';
	let until = world.now + 30000;
	map.admit = c => phase === 'Joining' && roster.get(c) === c.characterId && c.map === lobby &&
		c.isConnected && !c.offline && !c.shadowed && world.clientsByAccount.get(c.accountId) === c;
	const net = createChannel(world, map, schema);
	net.state(wave, () => ({ phase, players: roster.size, seconds: Math.max(0, Math.ceil((until - world.now) / 1000)) }));

	map.controllers.push({
		initialize() { },
		update() {
			let arrived = 0;
			for (const c of roster.keys()) {
				if (c.map === map && modeClientReady(world, c)) arrived++;
				else if (!c.isConnected || c.offline || c.map !== map && !c.isSwitchingMap) roster.delete(c);
			}
			if (phase === 'Joining' && arrived && arrived === roster.size) {
				phase = 'Prepare';
				until = world.now + 20000;
			}
			if (world.now < until) return;
			phase = 'Return';
			for (const c of roster.keys()) {
				if (c.map !== map || c.isSwitchingMap) continue;
				const { x, y } = randomPoint(lobby.spawnArea);
				world.switchToMap(c, lobby, x, y);
			}
		},
		dispose() { roster.clear(); },
	});
	map.regions.forEach(resetRegionUpdates);
	world.maps.push(map);
	group.forEach((c, i) => world.switchToMap(c, map, 15.5 + i % 4 - 1, 16 + Math.floor(i / 4) % 3));
}
