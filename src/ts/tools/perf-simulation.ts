import '../server/boot';
import { performance } from 'perf_hooks';
import { World } from '../server/world';
import { ServerConfig } from '../server/adminInterfaces';
import { town } from '../server/maps/town';
import { MapType, TileType, EntityFlags, Entity } from '../common/interfaces';
import { SERVER_FPS, PONY_SPEED_TROT, REGION_SIZE } from '../common/constants';
import { pony } from '../common/entities';
import { createServerMap } from '../server/serverMap';
import { updateEntityVelocity } from '../server/entityUtils';
import { NotificationService } from '../server/services/notification';
import { PartyService } from '../server/services/party';
import { FriendsService } from '../server/services/friends';
import { HidingService } from '../server/services/hiding';
import { createPerfRecording } from '../server/perfRecording';
import { getWorldPerfStats } from '../server/worldPerfStats';
import { timingEnd, timingReset, timingStart } from '../server/timing';

const [layout = 'clustered', rawCount = '128', rawSeed = '52'] = process.argv.slice(2);
const count = Number(rawCount);
const seed = Number(rawSeed);
if (!['clustered', 'spread'].includes(layout) || !Number.isInteger(count) || count < 1 || count > 1000 ||
	!Number.isSafeInteger(seed) || !process.env.PONY_PERF_FILE) {
	throw new Error('Set PONY_PERF_FILE and use perf-simulation clustered|spread [1–1000 entities] [integer seed]');
}
const budgetMs = 1000 / SERVER_FPS;
const recording = createPerfRecording(true, budgetMs)!;
const notifications = new NotificationService();
const noop = () => { };
const party = new PartyService(notifications, noop);
const friends = new FriendsService(notifications, noop);
const hiding = new HidingService(0, notifications, () => undefined, noop);
const server: ServerConfig = { id: 'simulation', port: 0, local: '', name: 'Simulation', desc: '', flag: '', path: '', flags: {} };
const world = new World(server, town, party, friends, hiding, notifications, () => ({}), { updating: false, shutdown: false }, {
	stats: () => ({ sent: 0, received: 0, sentPackets: 0, receivedPackets: 0 }),
});
const map = createServerMap('', MapType.None, 8, 8, TileType.Grass);
world.maps.push(map);

let randomState = seed >>> 0;
const random = () => {
	randomState = (Math.imul(1664525, randomState) + 1013904223) >>> 0;
	return randomState / 4294967296;
};
const entities: { entity: Entity; origin: number; direction: number; }[] = [];
let last = Date.now();
world.initialize(last);
for (let i = 0; i < count; i++) {
	const extent = layout === 'clustered' ? REGION_SIZE : map.width - REGION_SIZE;
	const x = REGION_SIZE / 2 + random() * extent;
	const y = REGION_SIZE / 2 + random() * extent;
	const entity = pony(x, y);
	entity.flags |= EntityFlags.CanCollide;
	world.addEntity(entity, map);
	entities.push({ entity, origin: x, direction: random() < 0.5 ? -1 : 1 });
}
console.log(JSON.stringify({ layout, seed, count, node: process.version, budgetMs }));

let tick = 0;
let sampled = false;
const timer = setInterval(() => {
	const start = recording.begin();
	if (start === undefined && sampled) {
		stop();
		return;
	}
	timingReset();
	timingStart('simulation input');
	const now = Date.now();
	for (const move of entities) {
		const { entity, origin } = move;
		if (Math.abs(entity.x - origin) > 2 && (entity.x - origin) * move.direction > 0) move.direction *= -1;
		if (entity.vx !== move.direction * PONY_SPEED_TROT) {
			updateEntityVelocity(entity, move.direction * PONY_SPEED_TROT, 0, now / 1000);
		}
	}
	timingEnd();
	world.update(now - last, now);
	last = now;
	let sparseMs: number | undefined;
	if (++tick % SERVER_FPS === 0) {
		const before = performance.now();
		world.sparseUpdate(now);
		sparseMs = performance.now() - before;
	}
	if (start !== undefined) {
		sampled = true;
		recording.end(start, getWorldPerfStats(), sparseMs);
	}
}, budgetMs);

function stop() {
	clearInterval(timer);
	party.dispose();
	friends.dispose();
	process.removeListener('SIGINT', stop);
	process.removeListener('SIGTERM', stop);
}
process.once('SIGINT', stop);
process.once('SIGTERM', stop);
