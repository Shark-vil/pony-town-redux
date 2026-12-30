import { IClient, ServerMap } from '../../../server/serverInterfaces';
import { createServerMap } from '../../../server/serverMap';
import { canLand, isOutsideMap } from '../../../common/collision';
import { REGION_WIDTH, tileHeight, tileWidth } from '../../../common/constants';
import { MapType, Point, Rect, TileType } from '../../../common/interfaces';
import { rect, rectsIntersect } from '../../../common/rect';
import { getTile } from '../../../common/worldMap';

const step = .02;
const maxSteps = 5;
const cartSpeed = 4;
const cartAcceleration = 8;
const projectileSpeed = 300;
const wall = rect(7, 3, 1 / tileWidth, 1);

// Return the first contact along the segment, including contact with a box edge.
function contact(from: Point, to: Point, box: Rect) {
	let enter = 0;
	let exit = 1;
	for (const [origin, delta, min, max] of [
		[from.x, to.x - from.x, box.x, box.x + box.w],
		[from.y, to.y - from.y, box.y, box.y + box.h],
	]) {
		if (delta === 0) {
			if (origin < min || origin > max) return Infinity;
			continue;
		}
		const a = (min - origin) / delta;
		const b = (max - origin) / delta;
		enter = Math.max(enter, Math.min(a, b));
		exit = Math.min(exit, Math.max(a, b));
	}
	return enter <= exit ? enter : Infinity;
}

export function createRange(blocked = true, map = createServerMap('fw07-range', MapType.None, 2, 2, TileType.Grass)) {
	const target = rect(10, 3, .5, 1);
	const crate = rect(8, 2, .75, .75);
	let crateGoal = crate.y;
	let blocks = 0;
	const obstacles = blocked ? [wall, rect(6, 7.25, 1 / tileWidth, 1 / tileHeight)] : [];
	for (const box of obstacles) {
		for (let y = box.y * tileHeight; y < (box.y + box.h) * tileHeight; y++) {
			map.regions[0].collider[box.x * tileWidth + y * REGION_WIDTH] = 1;
		}
	}
	const players = new Map<IClient, {
		equipment: 'melee' | 'ranged'; ammo: number; ready: number;
		account: string; character: string; pony: IClient['pony'];
	}>();
	const seats: [IClient?, IClient?] = [];
	const cart = { x: 3, y: 7, velocity: 0, throttle: 0, sequence: -1 };
	const storage: string[] = [];
	const projectiles: { source: IClient; from: Point; direction: Point; remaining: number }[] = [];
	let health = 100;
	let simulationStep = 0;
	let remainder = 0;

	function eligible(client: IClient) {
		return client.isConnected && !client.offline && !client.shadowed && !client.loading && !client.isSwitchingMap &&
			client.map === map && client.pony.client === client && Number.isFinite(client.pony.x) && Number.isFinite(client.pony.y) &&
			!isOutsideMap(client.pony.x, client.pony.y, map);
	}
	function present(client: IClient) {
		const entry = players.get(client);
		return !!entry && eligible(client) && entry.pony === client.pony &&
			entry.account === client.accountId && entry.character === client.characterId;
	}

	// Move the crate along its short rail from the side opposite the player.
	function push(client: IClient) {
		if (!present(client) || seats.includes(client) || crate.y !== crateGoal) return false;
		const { x, y } = client.pony;
		if (x < crate.x || x > crate.x + crate.w) return false;
		if (crate.y === 2 && y <= crate.y && y >= crate.y - 1) crateGoal = 3.125;
		else if (crate.y === 3.125 && y >= crate.y + crate.h && y <= crate.y + crate.h + 1) crateGoal = 2;
		else return false;
		return true;
	}

	function strike(from: Point, to: Point, crateDelta = 0) {
		const hit = contact(from, to, target);
		// Sweep relative to the moving surface during this substep.
		let obstacle = contact(from, { x: to.x, y: to.y - crateDelta }, crate);
		for (const box of obstacles) obstacle = Math.min(obstacle, contact(from, to, box));
		if (obstacle !== Infinity && obstacle <= hit) {
			blocks++;
			return true;
		}
		if (hit === Infinity || health === 0) return false;
		health = Math.max(0, health - 20);
		// Five hits can move the target at most 1.25 tiles on its clear rail.
		target.x += Math.sign(to.x - from.x) * .25;
		return true;
	}

	function attack(client: IClient, kind: 'melee' | 'sight' | 'projectile', aim: Point) {
		if ((kind !== 'melee' && kind !== 'sight' && kind !== 'projectile') || !aim ||
			!Number.isFinite(aim.x) || !Number.isFinite(aim.y) || seats.includes(client)) return false;
		const player = players.get(client);
		const length = Math.hypot(aim.x, aim.y);
		if (!present(client) || !player || player.ready > simulationStep || health === 0 ||
			!Number.isFinite(length) || length === 0 ||
			player.equipment !== (kind === 'melee' ? 'melee' : 'ranged') ||
			(kind !== 'melee' && player.ammo === 0)) return false;

		const from = { x: client.pony.x, y: client.pony.y };
		const range = kind === 'melee' ? 1 : 12;
		const direction = { x: aim.x / length, y: aim.y / length };
		if (kind !== 'melee') player.ammo--;
		player.ready = simulationStep + .5 / step;

		if (kind === 'projectile') {
			projectiles.push({ source: client, from, direction, remaining: range });
		} else {
			strike(from, { x: from.x + direction.x * range, y: from.y + direction.y * range });
		}
		return true;
	}

	function occupant(seat: 0 | 1) {
		const rider = seats[seat];
		return rider && present(rider) ? rider : undefined;
	}

	function nearby(client: IClient) {
		return present(client) && Math.hypot(client.pony.x - cart.x, client.pony.y - cart.y) <= 1.5;
	}

	function positionRider(client: IClient, seat: number) {
		// Side by side inside the 1.5-tile footprint so both players can see their ponies.
		client.pony.x = cart.x + (seat === 0 ? .375 : -.375);
		client.pony.y = cart.y;
	}

	function board(client: IClient, seat: 0 | 1) {
		if ((seat !== 0 && seat !== 1) || !nearby(client) || seats[seat] || seats.includes(client)) return false;
		seats[seat] = client;
		positionRider(client, seat);
		return true;
	}

	function steer(client: IClient, sequence: number, throttle: -1 | 0 | 1) {
		if (!present(client) || seats[0] !== client || !Number.isSafeInteger(sequence) ||
			sequence <= cart.sequence || (throttle !== -1 && throttle !== 0 && throttle !== 1)) return false;
		cart.sequence = sequence;
		cart.throttle = throttle;
		return true;
	}

	function release(client: IClient) {
		if (seats[0] === client) {
			seats[0] = undefined;
			Object.assign(cart, { velocity: 0, throttle: 0, sequence: -1 });
		}
		if (seats[1] === client) seats[1] = undefined;
	}

	function dismount(client: IClient) {
		if (!present(client) || !seats.includes(client)) return false;
		for (const y of [cart.y + 1, cart.y - 1]) {
			const pony = { ...client.pony, x: cart.x, y };
			if (getTile(map, pony.x, y) === TileType.Grass && canLand(pony, map)) {
				release(client);
				Object.assign(client.pony, { x: pony.x, y });
				return true;
			}
		}
		return false;
	}

	function stow(client: IClient, cargo: string) {
		if (!present(client) || seats[0] !== client || storage.length >= 2 || (cargo !== 'crate' && cargo !== 'bag'))
			return false;
		storage.push(cargo);
		return true;
	}

	function leave(client: IClient) {
		release(client);
		players.delete(client);
		for (let i = projectiles.length - 1; i >= 0; i--) {
			if (projectiles[i].source === client) projectiles.splice(i, 1);
		}
	}

	function travel(client: IClient, destination: ServerMap) {
		if (!present(client) || destination === map) return false;
		leave(client);
		client.map = destination;
		return true;
	}

	function freeFootprint(fromX: number, toX: number) {
		// shortcut: the cart follows a straight lane, revisit the sweep when it turns.
		const footprint = rect(Math.min(fromX, toX) - .75, cart.y - .33, Math.abs(toX - fromX) + 1.5, .66);
		if (obstacles.some(box => rectsIntersect(footprint, box))) return false;
		for (let y = Math.floor(footprint.y); y <= Math.floor(footprint.y + footprint.h); y++) {
			for (let x = Math.floor(footprint.x); x <= Math.floor(footprint.x + footprint.w); x++) {
				if (x < 0 || y < 0 || x >= map.width || y >= map.height || getTile(map, x, y) !== TileType.Grass)
					return false;
			}
		}
		return true;
	}

	function tick(elapsed: number) {
		if (!Number.isFinite(elapsed) || elapsed < 0) return 0;
		remainder = Math.min(remainder + elapsed, step * maxSteps);
		const steps = Math.min(maxSteps, Math.floor((remainder + 1e-9) / step));
		remainder = Math.max(0, remainder - steps * step);
		for (let i = 0; i < steps; i++) {
			simulationStep++;
			const dy = Math.max(-4 * step, Math.min(4 * step, crateGoal - crate.y));
			for (let index = projectiles.length - 1; index >= 0; index--) {
				const projectile = projectiles[index];
				if (!present(projectile.source)) {
					projectiles.splice(index, 1);
					continue;
				}
				const distance = Math.min(projectile.remaining, projectileSpeed * step);
				const to = {
					x: projectile.from.x + projectile.direction.x * distance,
					y: projectile.from.y + projectile.direction.y * distance,
				};
				projectile.remaining -= distance;
				if (strike(projectile.from, to, dy) || projectile.remaining <= 0) projectiles.splice(index, 1);
				else projectile.from = to;
			}
			crate.y += dy;
			for (const client of players.keys()) if (!present(client)) leave(client);
			const targetSpeed = cart.throttle * cartSpeed;
			cart.velocity += Math.max(-cartAcceleration * step, Math.min(cartAcceleration * step, targetSpeed - cart.velocity));
			const nextX = cart.x + cart.velocity * step;
			if (freeFootprint(cart.x, nextX)) cart.x = nextX;
			else cart.velocity = 0;
			seats.forEach((client, index) => {
				if (client) positionRider(client, index);
			});
		}
		return steps;
	}

	return {
		map, attack, board, steer, dismount, stow, travel, leave, tick, push, nearby, present,
		openWall() {
			const index = obstacles.indexOf(wall);
			if (index < 0) return;
			obstacles.splice(index, 1);
			for (let y = 3 * tileHeight; y < 4 * tileHeight; y++) map.regions[0].collider[7 * tileWidth + y * REGION_WIDTH] = 0;
		},
		occupant,
		seat: (client: IClient) => present(client) ? seats.indexOf(client) : -1,
		equip(client: IClient, equipment: 'melee' | 'ranged') {
			if (!present(client) || seats.includes(client) || (equipment !== 'melee' && equipment !== 'ranged')) return false;
			players.get(client)!.equipment = equipment;
			return true;
		},
		snapshot: () => ({
			health, blocks, targetX: target.x + target.w / 2, crateY: crate.y, wallClosed: obstacles.includes(wall),
			x: cart.x, y: cart.y, velocity: cart.velocity,
		}),
		join(client: IClient, equipment: 'melee' | 'ranged', ammo = 0) {
			if (!eligible(client) || players.has(client) || players.size >= 8 || (equipment !== 'melee' && equipment !== 'ranged') ||
				!Number.isSafeInteger(ammo) || ammo < 0 || ammo > 6) return false;
			players.set(client, {
				equipment, ammo, ready: 0, pony: client.pony, account: client.accountId, character: client.characterId,
			});
			return true;
		},
		ammo(client: IClient) {
			return present(client) ? players.get(client)!.ammo : undefined;
		},
		view(client: IClient) {
			return present(client) ? {
				health, targetX: target.x + target.w / 2, crateY: crate.y, x: cart.x, y: cart.y,
				seats: [occupant(0)?.pony.id, occupant(1)?.pony.id],
				cargo: seats[0] === client ? [...storage] : undefined,
			} : undefined;
		},
	};
}
