import { autoEnvironment } from '../../../common/interfaces';
import { obstruction } from '../../../common/trace';
import { randomPoint } from '../../../common/utils';
import { Combat } from '../../../server/combat';
import { canUseObject } from '../../../server/entityUtils';
import { modeClientReady } from '../../../server/modeNetwork';
import { createChannel } from '../../../server/sdk';
import type { IClient, ServerMap } from '../../../server/serverInterfaces';
import { updateMapState } from '../../../server/serverMap';
import { resetRegionUpdates } from '../../../server/serverRegion';
import type { World } from '../../../server/world';
import { equipment, fire, kit, pack, prices, schema, shop, wave } from '../shared/messages';
import { Horde } from './horde';
import { makeArena } from './layout';
import { reportShot, rules, seats, waves } from './rules';

interface Defender {
	character: string;
	ref: string | null;
	credits: number;
	shopping: boolean;
	reply: string;
}

export function startRun(world: World, lobby: ServerMap, group: IClient[], instance: string) {
	const { map, defenses, crate } = makeArena(world, instance);
	const combat = new Combat(world, map, rules);
	const roster = new Map<IClient, Defender>(group.map(c => [c, {
		character: c.characterId, ref: null, credits: 40, shopping: false, reply: '',
	}]));
	const net = createChannel(world, map, schema);
	let phase = 'Joining';
	let until = world.now + 30000;
	let penaltyUntil = 0;
	let horde: Horde | undefined;
	let round = 1;
	map.admit = c => phase === 'Joining' && roster.get(c)?.character === c.characterId && c.map === lobby &&
		c.isConnected && !c.offline && !c.shadowed && world.clientsByAccount.get(c.accountId) === c;

	net.state(wave, () => ({
		phase, round, rounds: waves.length, players: roster.size, seconds: Math.max(0, Math.ceil((until - world.now) / 1000)),
		left: horde?.left || 0, targets: horde?.targets || [], penalty: world.now < penaltyUntil ? 5 : 0,
	}));
	net.viewerState(equipment, viewer => {
		const pistol: number[] = [], rifle: number[] = [];
		for (const [c, p] of roster) {
			const f = combat.get(p.ref);
			if (f?.health && (c === viewer || net.nearby(c, viewer))) {
				if (f.weapon === 'pistol') pistol.push(c.pony.id);
				if (f.weapon === 'rifle') rifle.push(c.pony.id);
			}
		}
		return { pistol, rifle };
	});
	net.viewerState(kit, client => {
		const p = roster.get(client);
		const f = p && combat.get(p.ref);
		return {
			hp: f?.health || 0, ammo: f?.ammo || 0, weapon: f?.weapon || '',
			credits: p?.credits || 0, shopping: !!p?.shopping, reply: p?.reply || '',
			west: p?.shopping ? defenses.check('west') : '', east: p?.shopping ? defenses.check('east') : '',
		};
	});

	function supplies(c: IClient, p: Defender, item: string) {
		const f = combat.get(p.ref);
		if (phase !== 'Prepare') return 'Supplies open during preparation.';
		if (!f?.health) return 'Spectators cannot buy supplies.';
		if (item === 'close') {
			p.shopping = false;
			return '';
		}
		if (!canUseObject(world, map, c, crate)) return 'Move closer to the supply crate.';
		if (item === 'open') {
			p.shopping = true;
			return '';
		}
		if (!p.shopping) return 'Open the crate first.';
		if (item === 'rifle') {
			if (round < 2) return 'The rifle unlocks in wave 2.';
			if (f.weapon === 'rifle') return 'Rifle already equipped.';
			if (p.credits < prices.rifle) return 'Not enough credits.';
			if (!combat.equip(p.ref, 'rifle')) return 'Cannot equip a rifle.';
			p.credits -= prices.rifle;
			return 'Rifle equipped with 12 rounds.';
		}
		if (item === 'ammo') {
			if (p.credits < prices.ammo) return 'Not enough credits.';
			if (!combat.refill(p.ref, pack)) return 'No room for more ammunition.';
			p.credits -= prices.ammo;
			return '+' + pack + ' rounds.';
		}
		if (item !== 'east' && item !== 'west') return 'Unknown supply.';
		if (p.credits < prices.barricade) return 'Not enough credits.';
		const refused = defenses.barricade(item);
		if (refused) return refused;
		p.credits -= prices.barricade;
		return 'Built the ' + item + ' barricade.';
	}
	crate.interact = (target, c) => {
		const p = roster.get(c);
		if (p && target === crate && canUseObject(world, map, c, crate)) p.reply = supplies(c, p, 'open');
	};
	net.on(shop, (c, data) => {
		const p = roster.get(c);
		if (p) p.reply = data.round === round ? supplies(c, p, data.item) : 'That offer has expired.';
	});
	net.on(fire, (c, { target, weapon, x, y }) => {
		const p = roster.get(c);
		if (!p || phase !== 'Defend' || !horde || !combat.get(p.ref)?.health) return;
		const enemy = combat.get(horde.target(target));
		if (enemy && combat.shoot(p.ref, weapon, enemy.ref, [x, y])) {
			// Requests also serve read-only queries, so only a confirmed shot counts as activity.
			c.lastPacket = world.now;
			// The shooter receives the request result even when nearby effects have exhausted the event budget.
			const viewers = [...roster.keys()].filter(v => v !== c && net.nearby(c, v));
			const hit = reportShot(c, weapon, enemy.body, !enemy.health, viewers);
			p.reply = '';
			if (!horde.left) {
				if (round === waves.length) finish('Victory');
				else {
					round++;
					prepare();
				}
			}
			return hit;
		}
		p.reply = 'Wait for a clear shot in range.';
		return;
	});

	function prepare() {
		phase = 'Prepare';
		updateMapState(map, { environment: { ...autoEnvironment, time: 5, pausedAt: 19.75 } });
		until = world.now + waves[round - 1].prepare;
		horde = undefined;
		for (const [c, p] of roster) {
			if (round === 1) {
				p.ref = combat.join(c, death);
				combat.equip(p.ref, 'pistol');
			} else {
				p.credits += 40;
				if (!combat.get(p.ref)?.health && !combat.respawn(p.ref, 'cabin')) {
					p.reply = 'No safe respawn spot · +40 credits.';
					continue;
				}
				p.reply = combat.refill(p.ref, 4) ? 'Wave cleared · +40 credits, +4 rounds.' : 'Wave cleared · +40 credits.';
			}
		}
	}

	function finish(result: 'Victory' | 'Defeat') {
		phase = result;
		if (result === 'Victory') updateMapState(map, { environment: { ...autoEnvironment, time: 5, pausedAt: 5.25 } });
		until = world.now + 5000;
		horde?.clear();
		for (const p of roster.values()) {
			p.shopping = false;
			p.reply = '';
		}
	}
	const living = () => [...roster.values()].some(p => combat.get(p.ref)?.health);
	function death() {
		penaltyUntil = world.now + 5000;
		for (const p of roster.values()) p.credits = Math.max(0, p.credits - 5);
		if (!living()) finish('Defeat');
	}

	map.controllers.push({
		initialize() { },
		update() {
			let arrived = 0;
			for (const [c, p] of roster) {
				if (c.map === map && modeClientReady(world, c)) arrived++;
				else if (!c.isConnected || c.offline || !world.clients.includes(c) || c.map !== map && !c.isSwitchingMap) {
					if (p.ref) combat.remove(p.ref);
					roster.delete(c);
				}
			}
			if (phase === 'Joining' && arrived && arrived === roster.size) {
				prepare();
			}
			if (phase === 'Defend') {
				if (!living() || world.now >= until) return finish('Defeat');
				horde!.update(world.now, [...roster.values()].map(p => p.ref!));
				return;
			}
			if (world.now < until) return;
			if (phase === 'Prepare') {
				for (const p of roster.values()) {
					p.shopping = false;
					p.reply = '';
				}
				phase = 'Defend';
				updateMapState(map, { environment: { ...autoEnvironment, time: 5, pausedAt: 20.85 } });
				until = world.now + 90000;
				const plan = waves[round - 1];
				horde = new Horde(map, defenses, combat, Math.min(12, plan.count + roster.size - 1), plan.interval);
				return;
			}
			phase = 'Return';
			for (const c of roster.keys()) {
				if (c.map !== map || c.isSwitchingMap) continue;
				const { x, y } = randomPoint(lobby.spawnArea);
				world.switchToMap(c, lobby, x, y);
			}
		},
		dispose() {
			horde?.clear();
			combat.dispose();
			roster.clear();
		},
	});
	const clear = seats.filter(([x, y]) => !obstruction(map, { x, y }, { x, y }));
	map.regions.forEach(resetRegionUpdates);
	world.maps.push(map);
	group.forEach((c, i) => world.switchToMap(c, map, clear[i][0], clear[i][1]));
}
