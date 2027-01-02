import { isAdmin } from '../../common/accountUtils';
import { armory, arms, equip, townSchema } from '../../common/townWeapons';
import { standardWeapons } from '../../common/weapons';
import { Combat } from '../combat';
import { createChannel, modeClientReady } from '../modeNetwork';
import type { IClient } from '../serverInterfaces';
import { reportAttack, visibleWeapons } from '../weapons';
import type { World } from '../world';

/** Main-map admin previews never register damage targets or modify an inventory. */
export function installTownWeapons(world: World) {
	const map = world.getMainMap();
	const net = createChannel(world, map, townSchema);
	const combat = new Combat(world, map, { health: 100, spawns: {}, npcs: {}, weapons: standardWeapons });
	const armed = new Map<IClient, string>();
	const allowed = (c: IClient) => !c.playerView && isAdmin(c.account) && c.map === map && modeClientReady(world, c);
	function clear(c: IClient) {
		const ref = armed.get(c);
		if (ref) combat.remove(ref);
		armed.delete(c);
	}
	function current(c: IClient) {
		const ref = armed.get(c);
		if (!ref) return;
		const f = combat.get(ref);
		if (f && allowed(c)) return f;
		clear(c);
		return;
	}
	net.viewerState(armory, c => {
		const f = current(c);
		return { allowed: allowed(c), weapon: f?.weapon || '', ammo: f?.ammo || 0 };
	});
	net.viewerState(arms.equipment, viewer => visibleWeapons(net, viewer, armed.keys(), c => current(c)?.weapon));
	net.on(equip, (c, key) => {
		if (!allowed(c)) return;
		if (!key) {
			clear(c);
			return;
		}
		if (!Object.hasOwn(standardWeapons, key)) return;
		let ref = current(c)?.ref;
		if (!ref) {
			if (armed.size >= 16) return;
			ref = combat.join(c, () => clear(c)) || undefined;
			if (!ref) return;
			armed.set(c, ref);
		}
		combat.equip(ref, key);
	});
	net.on(arms.fire, (c, { target, weapon, x, y }) => {
		const f = current(c);
		if (target || !f) return;
		const hit = combat.attack(f.ref, weapon, [x, y], []);
		if (!hit) return;
		c.lastPacket = world.now;
		return reportAttack(net, arms, c, hit);
	});
	map.controllers.push({
		initialize() {},
		update() { for (const c of armed.keys()) current(c); },
		dispose() { combat.dispose(); armed.clear(); },
	});
}
