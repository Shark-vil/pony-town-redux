import { EntityState, Point } from '../../../common/interfaces';
import { distance, setFlag } from '../../../common/utils';
import type { Combat } from '../../../server/combat';
import { updateEntityState } from '../../../server/entityUtils';
import { activeChannel } from '../../../server/modeNetwork';
import type { ServerEntity, ServerMap } from '../../../server/serverInterfaces';
import { gates, Side, sides } from '../shared/district';
import { approaches } from './routes';
import type { wavePlan } from './rules';
import { strike } from '../shared/messages';
import type { Defenses } from './defenses';
import { obstacle, search } from './path';

interface Chase {
	ref: string;
	id: number;
	side: Side;
	step: number;
	attackAt: number;
	damage: number;
	plan?: {
		goal: Point;
		revision: number;
		search: ReturnType<typeof search>;
		path?: Point[] | null;
	};
}

export class Horde {
	private zombies = new Map<number, Chase>();
	private spawnAt = 0;
	private next = 0;
	private lane = 0;

	private remaining: number;

	constructor(private map: ServerMap, private defenses: Defenses, private combat: Combat, private plan: ReturnType<typeof wavePlan>) {
		this.remaining = plan.count;
	}

	get left() { return this.remaining + this.zombies.size; }
	get targets() { return [...this.zombies.values()].filter(z => z.step > 1).map(z => z.id); }
	target(id: number) {
		const zombie = this.zombies.get(id);
		return zombie && zombie.step > 1 ? zombie.ref : null;
	}

	clear() {
		for (const zombie of this.zombies.values()) this.combat.remove(zombie.ref);
		this.zombies.clear();
		this.remaining = 0;
	}

	update(now: number, players: string[]) {
		if (this.remaining && this.zombies.size < this.plan.limit && now >= this.spawnAt) {
			const { round } = this.plan;
			const slot = this.next % 5;
			const kind = round >= 5 && slot === 3 ? 'brute' :
				round >= 3 && (slot === 1 || round >= 6 && slot === 4) ? 'runner' : 'zombie';
			const count = round === 1 ? 2 : sides.length;
			for (let i = 0; i < count; i++) {
				const side = sides[this.lane++ % count];
				let id = 0;
				const ref = this.combat.spawnNpc(kind, approaches[side][0], () => this.zombies.delete(id));
				if (!ref) continue;
				id = this.combat.get(ref)!.body.id;
				const damage = kind === 'brute' ? 28 : kind === 'runner' ? 12 : 20;
				this.zombies.set(id, { ref, id, attackAt: now, side, step: 1, damage });
				this.remaining--;
				this.next++;
				this.spawnAt = now + this.plan.interval;
				break;
			}
			if (this.spawnAt <= now) this.spawnAt = now + 200;
		}
		for (const zombie of this.zombies.values()) {
			const body = this.combat.get(zombie.ref)?.body;
			if (!body) {
				this.combat.remove(zombie.ref);
				this.zombies.delete(zombie.id);
				// Only the death callback counts as a kill. Replace an NPC removed by another controller.
				this.remaining++;
				continue;
			}
			const lane = approaches[zombie.side];
			const at = lane[zombie.step];
			if (at && Math.hypot(body.x - at[0], body.y - at[1]) < .02) zombie.step++;
			if (zombie.step === 1) {
				if (!body.vx && !body.vy) this.combat.moveNpc(zombie.ref, lane[1]);
				continue;
			}
			let nearest = Infinity, target: string | undefined;
			for (const ref of players) {
				const f = this.combat.get(ref);
				if (!f?.health) continue;
				const d = distance(body, f.body);
				if (d < nearest) {
					nearest = d;
					target = ref;
				}
			}
			if (target) this.chase(zombie, body, target, nearest, now);
		}
	}

	private chase(zombie: Chase, body: ServerEntity, target: string, range: number, now: number) {
		const goal = this.combat.get(target)!.body;
		const attack = (at: Point, wall: boolean) => {
			const revision = this.defenses.revision;
			if (wall && !this.defenses.strike(at)) return;
			const facing = setFlag(body.state, EntityState.FacingRight, at.x > body.x);
			if (body.region && facing !== body.state) updateEntityState(body, facing);
			if (goal.client) activeChannel(this.map)?.send(goal.client, 'nearby', strike, {
				zombie: zombie.id, x: at.x, y: at.y, wall, broken: revision !== this.defenses.revision,
			});
		};
		const move = (at: Point) => this.combat.moveNpc(zombie.ref, [at.x, at.y]);
		const approach = (length: number) => {
			const scale = Math.min(6, length) / range;
			move({ x: body.x + (goal.x - body.x) * scale, y: body.y + (goal.y - body.y) * scale });
		};
		// Follow the assigned street to its door. Stop to bite a defender blocking the lane.
		const lane = approaches[zombie.side];
		if (range > .9 || obstacle(this.map, body, goal)) {
			const next = lane[zombie.step];
			if (next) {
				if (!body.vx && !body.vy) this.combat.moveNpc(zombie.ref, next);
				return;
			}
			if (zombie.step === lane.length) {
				const wall = obstacle(this.map, body, gates[zombie.side]);
				if (wall) {
					if (now >= zombie.attackAt) {
						zombie.attackAt = now + 900;
						attack(wall, true);
					}
					return;
				}
				zombie.step++;
			}
		}
		const hit = obstacle(this.map, body, goal);
		if (!hit) {
			zombie.plan = undefined;
			if (range > .9) approach(range);
			else {
				move(body);
				if (now >= zombie.attackAt) {
					zombie.attackAt = now + 1100;
					if (this.combat.damage(target, zombie.damage)) attack(goal, false);
				}
			}
			return;
		}

		// Finish the search even if a defender is pacing. A clear step from an unreachable goal is still unreachable.
		const old = zombie.plan;
		if (!old || old.revision !== this.defenses.revision || old.path !== undefined &&
			(old.path && distance(old.goal, goal) > 1.5 || obstacle(this.map, old.goal, goal))) {
			move(body);
			const at = { x: goal.x, y: goal.y };
			zombie.plan = { goal: at, revision: this.defenses.revision, search: search(this.map, body, at) };
		}
		const plan = zombie.plan!;
		// Each zombie gets a bounded slice of its search per tick. Pending is distinct from unreachable.
		for (let i = 0; i < 24 && plan.path === undefined; i++) {
			const step = plan.search.next();
			if (step.done) plan.path = step.value;
		}
		if (plan.path === undefined) return;
		if (plan.path) {
			while (plan.path.length && distance(body, plan.path[0]) < .02) plan.path.shift();
			if (!plan.path.length || !move(plan.path[0])) zombie.plan = undefined;
			return;
		}

		const gap = distance(body, hit);
		if (gap > .5) approach(gap - .15);
		else {
			move(body);
			if (now >= zombie.attackAt) {
				zombie.attackAt = now + 900;
				attack(hit, true);
			}
		}
	}
}
