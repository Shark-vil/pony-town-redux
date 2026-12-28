import { remove } from 'lodash';
import { PartyPermission } from '../common/interfaces';
import { PartyMember, PartyInfo, Pony } from './interfaces';
import { PonyTownGame } from './game';

export function updateParty(current: PartyInfo | undefined, info: PartyMember[] | undefined): PartyInfo | undefined {
	if (!info || !info.length) {
		return undefined;
	} else {
		const party = current || {
			leaderId: 0,
			members: [],
		};

		remove(party.members, p => !info.some(m => p.id === m.id));

		info.forEach(m => {
			const existing = party.members.find(x => m.id === x.id);

			if (existing) {
				Object.assign(existing, m);
			} else {
				party.members.push(m);
			}

			if (m.leader) {
				party.leaderId = m.id;
			}
		});

		return party;
	}
}

export function isPonyInParty(party: PartyInfo | undefined, pony: Pony, pending: boolean) {
	const ponyAny = pony as any;
	const ponyId = ponyAny && ponyAny.id;

	return !!party && party.members.some(m => {
		const samePony = ponyId ? m.id === ponyId : m.pony === pony;
		return samePony && (pending || !m.pending);
	});
}

export function isPartyLeader(game: PonyTownGame): boolean {
	return game.party !== undefined && game.player !== undefined && game.player.id === game.party.leaderId;
}

export function partyRights(game: PonyTownGame, id = game.playerId) {
	const party = game.party;
	if (!party || !id) return 0;
	if (party.leaderId === id) return PartyPermission.All;
	return party.details ? party.details.permissions[id] || 0 : PartyPermission.Save;
}

export function canParty(game: PonyTownGame, permission: PartyPermission) {
	return (partyRights(game) & permission) === permission;
}

export function isInParty(game: PonyTownGame): boolean {
	return game.party !== undefined && game.party.members.length > 0;
}
