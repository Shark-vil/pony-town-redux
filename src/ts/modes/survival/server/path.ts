import type { Point } from '../../../common/interfaces';
import { distance } from '../../../common/utils';
import type { ServerMap } from '../../../server/serverInterfaces';
import { obstruction } from '../../../common/trace';
import { cordon } from '../shared/district';
import { rules } from './rules';

interface Step extends Point { cost: number; score: number; previous?: Step; }

export function obstacle(map: ServerMap, from: Point, to: Point) {
	return obstruction(map, from, to, !rules.npcs.zombie.swims);
}

/** After the approach, chase on the defendable street and in the shop. Yield after each expansion, including dead ends. */
export function* search(map: ServerMap, start: Point, goal: Point): Generator<void, Point[] | null> {
	const first = { x: start.x, y: start.y, cost: 0, score: distance(start, goal) };
	const open = new Set<Step>([first]);
	const best = new Map<number, Step>();
	while (open.size) {
		let next: Step | undefined;
		for (const step of open) if (!next || step.score < next.score) next = step;
		const node = next!;
		open.delete(node);
		if (distance(node, goal) <= 1.5 && !obstacle(map, node, goal)) {
			const path: Point[] = [goal];
			for (let s = node; s.previous; s = s.previous) path.push({ x: s.x, y: s.y });
			return path.reverse();
		}
		for (let y = Math.floor(node.y) - 1; y <= Math.floor(node.y) + 1; y++) {
			for (let x = Math.floor(node.x) - 1; x <= Math.floor(node.x) + 1; x++) {
				if (x < cordon.left || y < cordon.top || x >= cordon.right || y >= cordon.bottom) continue;
				const key = x + y * map.width, old = best.get(key);
				const at = { x: x + .5, y: y + .5 };
				const cost = node.cost + distance(node, at);
				if (old && old.cost <= cost + 1e-8 || obstacle(map, node, at)) continue;
				const step = { ...at, previous: node, cost, score: cost + distance(at, goal) };
				if (old) open.delete(old);
				best.set(key, step);
				open.add(step);
			}
		}
		yield;
	}
	return null;
}
