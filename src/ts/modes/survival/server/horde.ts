import { EntityState, Point } from '../../../common/interfaces';
import { distance, setFlag } from '../../../common/utils';
import type { Combat } from '../../../server/combat';
import { updateEntityState } from '../../../server/entityUtils';
import { activeChannel } from '../../../server/modeNetwork';
import type { ServerEntity, ServerMap } from '../../../server/serverInterfaces';
import { strike } from '../shared/messages';
import type { Defenses } from './defenses';
import { obstacle, search } from './path';

interface Chase {
	ref: string;
	id: number;
	exit?: number;
	attackAt: number;
	plan?: {
		goal: Point;
		revision: number;
		search: ReturnType<typeof search>;
		path?: Point[] | null;
	};
}

const entrances = [[20.75, 23.6], [43.25, 24.4], [20.75, 24.6], [43.25, 23.4]] as const;
const activeLimit = 12;

export class Horde {
	private zombies = new Map<number, Chase>();
	private spawnAt = 0;
	private next = 0;

	constructor(private map: ServerMap, private defenses: Defenses, private combat: Combat, private remaining: number,
		private interval: number, private round: number) { }

	get left() { return this.remaining + this.zombies.size; }
	get targets() { return [...this.zombies.values()].filter(z => !z.exit).map(z => z.id); }
	target(id: number) {
		const zombie = this.zombies.get(id);
		return zombie && !zombie.exit ? zombie.ref : null;
	}

	clear() {
		for (const zombie of this.zombies.values()) this.combat.remove(zombie.ref);
		this.zombies.clear();
		this.remaining = 0;
	}

	update(now: number, players: string[]) {
		if (this.remaining && this.zombies.size < activeLimit && now >= this.spawnAt) {
			const at = entrances[this.next % entrances.length];
			const kind = this.round >= 3 && this.next % 5 === 3 ? 'brute' :
				this.round >= 2 && this.next % 3 === 1 ? 'runner' : 'zombie';
			let id = 0;
			const ref = this.combat.spawnNpc(kind, at, () => this.zombies.delete(id));
			if (ref) {
				this.next++;
				id = this.combat.get(ref)!.body.id;
				this.zombies.set(id, { ref, id, attackAt: now, exit: at[0] < 32 ? 22.35 : 41.65 });
				this.remaining--;
			}
			this.spawnAt = now + (ref ? this.interval : 200);
		}
		for (const zombie of this.zombies.values()) {
			const body = this.combat.get(zombie.ref)?.body;
			if (!body) {
				this.combat.remove(zombie.ref);
				this.zombies.delete(zombie.id);
				continue;
			}
			// Walk out from under the station before acquiring a target or accepting hits.
			if (zombie.exit) {
				if (Math.abs(body.x - zombie.exit) > .02) {
					if (!body.vx) this.combat.moveNpc(zombie.ref, [zombie.exit, body.y]);
					continue;
				}
				zombie.exit = undefined;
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
		const goal = this.combat.get(target)!.body, hit = obstacle(this.map, body, goal);
		const attack = (at: Point, wall: boolean) => {
			const facing = setFlag(body.state, EntityState.FacingRight, at.x > body.x);
			if (body.region && facing !== body.state) updateEntityState(body, facing);
			if (goal.client) activeChannel(this.map)?.send(goal.client, 'nearby', strike, {
				zombie: zombie.id, x: at.x, y: at.y, wall,
			});
		};
		const move = (at: Point) => this.combat.moveNpc(zombie.ref, [at.x, at.y]);
		const approach = (length: number) => {
			const scale = Math.min(6, length) / range;
			move({ x: body.x + (goal.x - body.x) * scale, y: body.y + (goal.y - body.y) * scale });
		};
		if (!hit) {
			zombie.plan = undefined;
			if (range > .9) approach(range);
			else {
				move(body);
				if (now >= zombie.attackAt) {
					zombie.attackAt = now + 1100;
					if (this.combat.damage(target, 20)) attack(goal, false);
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
		// At most 12 zombies, each with a resumable search. Pending is distinct from unreachable.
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
				if (this.defenses.strike(hit)) attack(hit, true);
			}
		}
	}
}
