import { EntityState } from '../common/interfaces';
import { isFacingRight } from '../common/entityUtils';
import { setFlag } from '../common/utils';
import type { Shot, WeaponMessages } from '../common/weapons';
import { updateEntityState } from './entityUtils';
import type { ModeChannel } from './modeNetwork';
import type { IClient, ServerEntity } from './serverInterfaces';
import type { World } from './world';

/** Group visible equipment by key to fit a full party in one state frame. */
export function shareWeapons(world: World, net: ModeChannel, messages: WeaponMessages,
	roster: ReadonlyMap<IClient, unknown>, read: (c: IClient) => string | undefined) {
	const aim = new WeakMap<ServerEntity, number>();
	const pending = new Map<ServerEntity, number>();
	let publishAt = 0;
	net.on(messages.aim, (c, angle) => {
		if (c.pony.canMagic && roster.has(c) && read(c)) pending.set(c.pony, angle);
	});
	net.viewerState(messages.equipment, viewer => {
		// Coalesce simultaneous turns so a busy party leaves room for wave and kit updates.
		if (pending.size && world.now >= publishAt) {
			for (const [pony, angle] of pending) aim.set(pony, angle);
			pending.clear();
			publishAt = world.now + 300;
		}
		const groups = new Map<string, { weapon: string; players: number[]; angles: number[] }>();
		for (const c of roster.keys()) {
			const weapon = read(c);
			if (!weapon || c !== viewer && !net.nearby(c, viewer)) continue;
			if (!groups.has(weapon)) groups.set(weapon, { weapon, players: [], angles: [] });
			const group = groups.get(weapon)!;
			group.players.push(c.pony.id);
			group.angles.push(c.pony.canMagic ? aim.get(c.pony) ?? (isFacingRight(c.pony) ? 0 : 128) : 0);
		}
		return [...groups.values()];
	});
}

/** Requesters get their own shot in the reply, even if they exhausted the event budget. */
export function reportAttack(net: ModeChannel, messages: WeaponMessages, actor: IClient, shot: Shot, practice = false) {
	const { pony } = actor;
	const facing = setFlag(pony.state & ~EntityState.HeadTurned, EntityState.FacingRight, shot.x > pony.x);
	if (!pony.canMagic && !pony.vx && facing !== pony.state) updateEntityState(pony, facing);
	const viewers = practice ? 'nearby' : (pony.region?.clients || []).filter(v => v !== actor && net.nearby(actor, v));
	net.send(actor, viewers, messages.shot, shot);
	return shot;
}
