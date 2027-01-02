import { EntityState } from '../common/interfaces';
import { setFlag } from '../common/utils';
import type { Shot, WeaponMessages } from '../common/weapons';
import { updateEntityState } from './entityUtils';
import type { ModeChannel } from './modeNetwork';
import type { IClient } from './serverInterfaces';

/** Group visible equipment by key to fit a full party in one state frame. */
export function visibleWeapons(net: ModeChannel, viewer: IClient, roster: Iterable<IClient>, read: (c: IClient) => string | undefined) {
	const groups = new Map<string, number[]>();
	for (const c of roster) {
		const weapon = read(c);
		if (!weapon || c !== viewer && !net.nearby(c, viewer)) continue;
		if (!groups.has(weapon)) groups.set(weapon, []);
		groups.get(weapon)!.push(c.pony.id);
	}
	return [...groups].map(([weapon, players]) => ({ weapon, players }));
}

/** Requesters get their own shot in the reply, even if they exhausted the event budget. */
export function reportAttack(net: ModeChannel, messages: WeaponMessages, actor: IClient, shot: Shot, practice = false) {
	const { pony } = actor;
	const facing = setFlag(pony.state & ~EntityState.HeadTurned, EntityState.FacingRight, shot.x > pony.x);
	if (!pony.vx && facing !== pony.state) updateEntityState(pony, facing);
	const viewers = practice ? 'nearby' : (pony.region?.clients || []).filter(v => v !== actor && net.nearby(actor, v));
	net.send(actor, viewers, messages.shot, shot);
	return shot;
}
