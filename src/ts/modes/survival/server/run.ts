import { autoEnvironment } from '../../../common/interfaces';
import { obstruction } from '../../../common/trace';
import { distance, randomPoint } from '../../../common/utils';
import { Combat } from '../../../server/combat';
import { canUseObject } from '../../../server/entityUtils';
import { modeClientReady } from '../../../server/modeNetwork';
import { teleportTo } from '../../../server/playerUtils';
import { createChannel } from '../../../server/sdk';
import type { IClient, ServerMap } from '../../../server/serverInterfaces';
import { updateMapState } from '../../../server/serverMap';
import { resetRegionUpdates } from '../../../server/serverRegion';
import type { World } from '../../../server/world';
import { reportAttack, visibleWeapons } from '../../../server/weapons';
import { arms, built, equipment, fire, kit, pack, prices, schema, shop, wave } from '../shared/messages';
import { cordon, gates, Side, sides } from '../shared/district';
import { Horde } from './horde';
import { makeArena } from './layout';
import { rules, seats, wavePlan, waves } from './rules';

interface Defender {
	character: string;
	ref: string | null;
	credits: number;
	melee: 'bat' | 'axe';
	shopping: boolean;
	boards: boolean;
	reply: string;
}

export function startRun(world: World, lobby: ServerMap, group: IClient[], instance: string) {
	const { map, defenses, crate } = makeArena(world, instance);
	const combat = new Combat(world, map, rules);
	const roster = new Map<IClient, Defender>(group.map(c => [c, {
		character: c.characterId, ref: null, credits: 40, melee: 'bat', boards: false, shopping: false, reply: '',
	}]));
	const net = createChannel(world, map, schema);
	let phase = 'Joining';
	let until = world.now + 30000;
	let penaltyUntil = 0;
	let penalties = 0;
	let horde: Horde | undefined;
	let round = 1;
	map.admit = c => phase === 'Joining' && roster.get(c)?.character === c.characterId && c.map === lobby &&
		c.isConnected && !c.offline && !c.shadowed && world.clientsByAccount.get(c.accountId) === c;

	net.state(wave, () => ({
		phase, round, rounds: waves.length, players: roster.size, seconds: Math.max(0, Math.ceil((until - world.now) / 1000)),
		left: horde?.left || 0, targets: horde?.targets || [], penalty: world.now < penaltyUntil ? 5 : 0,
	}));
	net.viewerState(equipment, viewer => visibleWeapons(net, viewer, roster.keys(), c => {
		const f = combat.get(roster.get(c)!.ref);
		return f?.health ? f.weapon : undefined;
	}));
	const nearbyDoor = (c: IClient) => sides.find(side => distance(c.pony, gates[side]) <= 3);
	net.viewerState(kit, client => {
		const p = roster.get(client);
		const f = p && combat.get(p.ref);
		const preview = phase === 'Prepare' && (p?.shopping || p?.boards);
		return {
			boards: !!p?.boards, near: preview ? nearbyDoor(client) || '' : '',
			firearm: f?.firearm || '', melee: p?.melee || '',
			hp: f?.health || 0, ammo: f?.ammo || 0, weapon: f?.weapon || '',
			credits: p?.credits || 0, shopping: !!p?.shopping, reply: p?.reply || '',
			west: preview ? defenses.check('west') : '', east: preview ? defenses.check('east') : '',
			north: preview ? defenses.check('north') : '', south: preview ? defenses.check('south') : '',
		};
	});

	function build(c: IClient, p: Defender, side: Side) {
		const refused = defenses.barricade(side);
		if (refused) return refused;
		const { x, y } = gates[side];
		const buyer = p.boards ? 0 : c.pony.id;
		if (p.boards) p.boards = false;
		else p.credits -= prices.barricade;
		net.send(c, 'nearby', built, { x, y, buyer });
		return 'Built the ' + side + ' barricade.';
	}

	function supplies(c: IClient, p: Defender, item: string) {
		const f = combat.get(p.ref);
		if (item === 'switch' && (phase === 'Prepare' || phase === 'Defend') && f?.health && f.firearm) {
			combat.equip(p.ref, f.weapon === f.firearm ? p.melee : f.firearm);
			return '';
		}
		if (phase !== 'Prepare') return 'Supplies open during preparation.';
		if (!f?.health) return 'Spectators cannot buy supplies.';
		if (item === 'close') {
			p.shopping = false;
			return '';
		}
		const side = sides.find(s => item === s);
		if (side && p.boards && !p.shopping) {
			if (nearbyDoor(c) !== side) return 'Move closer to that entrance.';
			return build(c, p, side);
		}
		if (!canUseObject(world, map, c, crate)) return 'Move closer to the supply crate.';
		if (item === 'open') {
			p.shopping = true;
			return '';
		}
		if (!p.shopping) return 'Open the crate first.';
		if (item === 'boards') {
			if (p.boards) return 'You already have a barricade kit.';
			if (p.credits < prices.barricade) return 'Not enough credits.';
			p.credits -= prices.barricade;
			p.boards = true;
			p.shopping = false;
			return '';
		}
		if (item === 'rifle' || item === 'piercer' || item === 'axe') {
			if (item === 'rifle' && round < 2) return 'The rifle unlocks in wave 2.';
			if (item === 'piercer' && round < 3) return 'The Piercer unlocks in wave 3.';
			if (f.firearm === item || p.melee === item) return 'Already in your loadout.';
			if (item === 'rifle' && f.firearm !== 'pistol') return 'You already have a better rifle.';
			if (p.credits < prices[item]) return 'Not enough credits.';
			const reserve = f.ammo;
			if (!combat.equip(p.ref, item)) return 'Cannot equip that weapon.';
			p.credits -= prices[item];
			if (item === 'axe') {
				p.melee = item;
				return 'Fire axe equipped · cleaves up to 3 zombies.';
			}
			if (reserve) combat.refill(p.ref, reserve);
			return (item === 'rifle' ? 'Rifle' : 'Piercer') + ' equipped with ' + f.ammo + ' rounds.';
		}
		if (item === 'ammo') {
			if (p.credits < prices.ammo) return 'Not enough credits.';
			if (!combat.refill(p.ref, pack)) return 'No room for more ammunition.';
			p.credits -= prices.ammo;
			return '+' + pack + ' rounds.';
		}
		if (!side) return 'Unknown supply.';
		if (!p.boards && p.credits < prices.barricade) return 'Not enough credits.';
		return build(c, p, side);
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
		if (target && !horde.target(target)) return;
		const result = combat.attack(p.ref, weapon, [x, y], horde.targets.map(id => horde!.target(id)!));
		if (result) {
			c.lastPacket = world.now;
			const hit = reportAttack(net, arms, c, result);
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
		p.reply = 'Wait for the next attack or switch weapons.';
		return;
	});

	function prepare() {
		phase = 'Prepare';
		penalties = penaltyUntil = 0;
		updateMapState(map, { environment: { ...autoEnvironment, time: 5, pausedAt: round === 1 ? 14 : 19.75 } });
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
				combat.heal(p.ref, 25);
				const rounds = round === waves.length ? pack * 2 : pack;
				p.reply = 'Wave cleared · +40 credits' + (combat.refill(p.ref, rounds) ? ', +' + rounds + ' rounds.' : '.');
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
		if (penalties < 3) {
			penalties++;
			penaltyUntil = world.now + 5000;
			for (const p of roster.values()) p.credits = Math.max(0, p.credits - 5);
		}
		if (!living()) finish('Defeat');
	}

	map.controllers.push({
		initialize() { },
		update() {
			combat.update();
			let arrived = 0;
			for (const [c, p] of roster) {
				if (c.map === map && modeClientReady(world, c)) {
					arrived++;
					if (p.boards && p.shopping && !canUseObject(world, map, c, crate)) p.shopping = false;
					// A correction or teleport can land beyond the perimeter without crossing a collider.
					const { x, y } = c.pony;
					if (x < cordon.left || x >= cordon.right || y < cordon.top || y >= cordon.bottom) {
						const at = combat.spawnPoint('cabin', c.pony);
						if (at) teleportTo(c, at.x, at.y);
					}
				} else if (!c.isConnected || c.offline || !world.clients.includes(c) || c.map !== map && !c.isSwitchingMap) {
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
				const plan = wavePlan(round, roster.size);
				until = world.now + plan.duration;
				horde = new Horde(map, defenses, combat, plan);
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
