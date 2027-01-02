import { randomBytes } from 'crypto';
import { getEntityName } from '../entityUtils';
import { isMutedOrShadowed } from '../playerUtils';
import { isHiddenBy, isIgnored } from '../playerVisibility';
import { Subject } from 'rxjs';
import { remove } from 'lodash';
import { PartyFlags, NotificationFlags, PartyDetails, PartyPermission, PartyRequest } from '../../common/interfaces';
import { AccountFlags } from '../../common/adminInterfaces';
import { removeItem, hasFlag, includes } from '../../common/utils';
import { PARTY_LIMIT, HOUR, SECOND } from '../../common/constants';
import { ServerParty, IClient } from '../serverInterfaces';
import { NotificationService } from './notification';
import { ActionLimiter, LimiterResult } from './actionLimiter';
import { saySystem } from '../chat';
import { isFriend } from './friends';

const defaultPartyName = 'Pony Town party';

function rights(client: IClient) {
	if (!client.party) return 0;
	if (client.party.leader === client) return PartyPermission.All;
	return client.partyPermissions === undefined ? PartyPermission.Save : client.partyPermissions;
}

/** Require all requested permission bits on this player's current party membership. */
export function hasPartyPermission(client: IClient, permission: PartyPermission) {
	return (rights(client) & permission) === permission;
}

export const LEADER_TIMEOUT = 5 * SECOND;
export const INVITE_LIMIT = 5;
export const INVITE_REJECTED_LIMIT = 5;
export const INVITE_REJECTED_TIMEOUT = 1 * HOUR;

function toPartyMember(client: IClient, pending: boolean, leader: boolean): [number, PartyFlags] {
	const flags = (pending ? PartyFlags.Pending : 0)
		| (leader ? PartyFlags.Leader : 0)
		| (client.offline ? PartyFlags.Offline : 0);

	return [client.pony.id, flags];
}

function findClientInParties(parties: ServerParty[], accountId: string) {
	for (const party of parties) {
		for (let index = 0; index < party.clients.length; index++) {
			if (party.clients[index].accountId === accountId) {
				return { party, index };
			}
		}
	}

	return { party: undefined, index: 0 };
}

/** Manage parties, invitations and member updates for one world. */
export class PartyService {
	parties: ServerParty[] = [];
	partyChanged = new Subject<IClient>();
	private id = 0;
	private limiter = new ActionLimiter(INVITE_REJECTED_TIMEOUT, INVITE_REJECTED_LIMIT);
	/** Connect party events and invitations to the notification service. */
	constructor(
		private notificationService: NotificationService,
		private reportInviteLimit: (client: IClient) => void,
	) {
	}
	/** Release the party request limiter. */
	dispose() {
		this.limiter.dispose();
	}
	/** Dispatch a party request after checking the sender and current membership. */
	manage(client: IClient, request: PartyRequest) {
		if (!request || client.offline || client.shadowed) return;
		if (request.action === 'join') return this.join(client, request.code);
		const party = client.party;
		if (!party || party.id !== request.id || !party.clients.includes(client)) return;
		switch (request.action) {
			case 'permissions': {
				const target = party.clients.find(c => c.pony.id === request.target);
				const value = request.value;
				if (!target || target === client || target === party.leader || !hasPartyPermission(client, PartyPermission.Permissions) ||
					!Number.isInteger(value) || value < 0 || value > PartyPermission.All) return;
				const current = rights(target);
				if (current !== request.previous || ((value ^ current) & ~rights(client))) {
					this.sendPartyUpdate(client, party);
					return saySystem(client, 'Party permissions changed. Try again.');
				}
				target.partyPermissions = value;
				if ((current & PartyPermission.Invite) && !(value & PartyPermission.Invite))
					this.cancelInvites(party, target);
				break;
			}
			case 'rename': {
				if (!hasPartyPermission(client, PartyPermission.Rename) || typeof request.name !== 'string' ||
					isMutedOrShadowed(client)) return;
				const name = request.name.trim();
				if (!name || name.length > 32 || /[\x00-\x1f<>\x7f]/.test(name))
					return saySystem(client, 'Use 1 to 32 characters without angle brackets.');
				party.name = name;
				break;
			}
			case 'notify':
				if (!hasPartyPermission(client, PartyPermission.Notify) || isMutedOrShadowed(client)) return;
				if (party.lastNotification && Date.now() - party.lastNotification < 30 * SECOND)
					return saySystem(client, 'Wait 30 seconds between party notifications.');
				party.lastNotification = Date.now();
				for (const member of party.clients) {
					if (member !== client && !member.offline && !isIgnored(member, client) && !isHiddenBy(member, client)) {
						this.notificationService.addNotification(member, {
							id: 0, entityId: client.pony.id, sender: client, name: getEntityName(client.pony, member) || '',
							message: '<b>#NAME#</b> is calling the party together.', flags: NotificationFlags.Ok,
							note: party.name || defaultPartyName,
						});
					}
				}
				return;
			case 'invite':
			case 'revoke':
				if (!hasPartyPermission(client, PartyPermission.ManageInvite) ||
					hasFlag(client.account.flags, AccountFlags.BlockPartyInvites) || client.shadowed) return;
				party.invite = request.action === 'invite' ?
					{ code: randomBytes(9).toString('hex'), expires: Date.now() + HOUR } : undefined;
				break;
			default: return;
		}
		this.sendPartyUpdateToAll(party);
	}
	/** Attempt to join using the supplied invitation code. */
	join(client: IClient, code: string) {
		if (typeof code !== 'string' || client.offline || client.party || client.shadowed) return;
		const party = this.parties.find(p => p.invite && p.invite.code === code.trim() && p.invite.expires > Date.now());
		const pending = party && party.pending.find(p => p.client === client);
		if (!party || party.clients.some(c => isHiddenBy(c, client) || c.accountId === client.accountId) ||
			(!pending && party.clients.length + party.pending.length >= PARTY_LIMIT))
			return saySystem(client, 'Invite unavailable or party full.');
		if (pending) {
			removeItem(party.pending, pending);
			this.notificationService.removeNotification(client, pending.notificationId);
		}
		this.addMember(party, client);
	}
	/** Reconcile existing party membership when a client connects. */
	clientConnected(client: IClient) {
		const { party, index } = findClientInParties(this.parties, client.accountId);

		if (party) {
			const existing = party.clients[index];
			party.clients[index] = client;
			party.rosterRevision = (party.rosterRevision || 0) + 1;
			client.party = party;
			client.partyPermissions = existing.partyPermissions;

			if (party.leader === existing) {
				party.leader = client;
				clearTimeout(party.leaderTimeout);
			}

			existing.party = undefined;
			existing.offlineAt = new Date();

			this.sendPartyUpdateToAll(party);
		}
	}
	/** Update the member's connection status and pending invitations. */
	clientDisconnected(client: IClient) {
		// An unanswered invitation can belong to more than one party. Disconnect is not a rejection.
		for (let i = this.parties.length - 1; i >= 0; i--) {
			const waiting = this.parties[i];
			const invite = waiting.pending.find(p => p.client === client);
			if (!invite) continue;
			removeItem(waiting.pending, invite);
			this.notificationService.removeNotification(client, invite.notificationId);
			this.sendPartyUpdateToAll(waiting);
			this.cleanupParty(waiting);
		}
		const party = client.party;

		if (party) {
			this.sendPartyUpdateToAll(party);

			if (party.leader !== client) return;
			party.leaderTimeout = setTimeout(() => {
				if (party.leader !== client || client.party !== party) return;
				const newLeader = party.clients.find(c => c !== client && !c.offline);

				if (newLeader) {
					this.promoteLeader(client, newLeader);
				} else {
					this.destroyParty(party);
				}
			}, LEADER_TIMEOUT);
		}
	}
	/** Request removal of another member from the party. */
	remove(leader: IClient, client: IClient) {
		const party = leader.party;

		if (!party) return;
		if (party.leader !== leader && (party.leader === client || leader === client ||
			!hasPartyPermission(leader, party.clients.includes(client) ? PartyPermission.Remove : PartyPermission.ManageInvite)))
			return;

		if (includes(party.clients, client)) {
			this.cancelInvites(party, client);
			removeItem(party.clients, client);
			party.rosterRevision = (party.rosterRevision || 0) + 1;
			client.party = undefined;
			client.partyPermissions = undefined;

			if (party.leader === client && party.clients[0]) {
				party.leader = party.clients[0];
			}

			client.updateParty(undefined);
			this.sendPartyUpdateToAll(party);
			this.partyChanged.next(client);
		} else {
			const pending = party.pending.find(p => p.client === client);

			if (pending) {
				leader.reporter.systemLog(`Invite cancelled for [${client.accountId}]`);
				removeItem(party.pending, pending);
				this.notificationService.removeNotification(pending.client, pending.notificationId);
				this.sendPartyUpdateToAll(party);
				this.countReject((pending.sender && party.clients.find(c => c.accountId === pending.sender)) || leader);
			}
		}

		this.cleanupParty(party);
	}
	/** Send a party invitation subject to membership and invitation limits. */
	invite(leader: IClient, client: IClient) {
		let party = leader.party;

		const can = this.limiter.canExecute(leader, client);

		if (can === LimiterResult.LimitReached) {
			return saySystem(leader, 'Reached invite rejection limit');
		} else if (can !== LimiterResult.Yes) {
			return saySystem(leader, 'Cannot invite');
		}

		if (leader.shadowed || client.shadowed || client.offline || isHiddenBy(leader, client) ||
			(party && party.clients.some(c => isHiddenBy(c, client))))
			return saySystem(leader, 'Cannot invite');

		if (hasFlag(leader.account.flags, AccountFlags.BlockPartyInvites))
			return saySystem(leader, 'Cannot invite');

		if (party && !hasPartyPermission(leader, PartyPermission.Invite))
			return saySystem(leader, 'You need to be party leader');

		if (party && (party.clients.length + party.pending.length) >= PARTY_LIMIT)
			return saySystem(leader, 'Party is full');

		if (client.party)
			return saySystem(leader, 'Already in a party');

		if (party && party.pending.some(p => p.client === client))
			return saySystem(leader, 'Already invited');

		if (client.accountSettings.ignorePartyInvites && !isFriend(client, leader))
			return saySystem(leader, 'Cannot invite');

		if (this.parties.reduce((sum, p) => sum + p.pending.filter(x => x.client === client).length, 0) >= INVITE_LIMIT)
			return saySystem(leader, 'Too many pending invites');

		const partyExisted = !!leader.party;

		if (!partyExisted) {
			party = this.createParty(leader);
		}

		/* istanbul ignore next */
		if (!party)
			throw new Error(`Party not created`);

		const notificationId = this.addInviteNotification(client, leader, party);

		if (!notificationId) {
			if (!partyExisted) {
				leader.party = undefined;
				removeItem(this.parties, party);
			}

			return saySystem(leader, 'Cannot invite');
		}

		party.pending.push({ client, notificationId, sender: leader.accountId });
		saySystem(leader, `Invited ${getEntityName(client.pony, leader)} to party "${party.name || defaultPartyName}"`);
		this.sendPartyUpdateToAll(party);
		leader.reporter.systemLog(`Invite to party [${client.accountId}]`);

		if (!partyExisted) {
			this.partyChanged.next(leader);
		}
	}
	/** Withdraw the current member from the party. */
	leave(client: IClient) {
		if (client.party) {
			this.remove(client.party.leader, client);
		}
	}
	/** Transfer leadership to another eligible member. */
	promoteLeader(leader: IClient, client: IClient) {
		const party = leader.party;

		if (!party)
			return;

		if (leader === client)
			return;

		if (client.offline || client.shadowed)
			return saySystem(leader, 'Player is offline');

		if (party.leader !== leader)
			return saySystem(leader, 'You need to be party leader');

		if (!includes(party.clients, client))
			return saySystem(leader, 'Not in the party');

		party.leader = client;
		this.sendPartyUpdateToAll(party);
	}
	/** Process offline members and expired party state. */
	cleanupParties() {
		const now = Date.now();

		for (let i = this.parties.length - 1; i >= 0; i--) {
			const party = this.parties[i];

			if (party.clients.every(c => c.offline)) {
				party.cleanup = party.cleanup || now;

				if ((now - party.cleanup) > (10 * SECOND)) {
					this.destroyParty(party);
				}
			} else if (party.cleanup !== undefined) {
				party.cleanup = undefined;
			}
		}
	}
	private createParty(leader: IClient) {
		const party: ServerParty = {
			id: `party-${this.id++}`,
			leader,
			clients: [leader],
			pending: [],
		};

		leader.party = party;
		this.parties.push(party);
		return party;
	}
	private destroyParty(party: ServerParty) {
		const clients = party.clients;
		clients.forEach(c => {
			c.party = undefined;
			c.partyPermissions = undefined;
		});
		clearTimeout(party.leaderTimeout);
		clients.forEach(c => c.updateParty(undefined));
		party.pending.forEach(p => this.notificationService.removeNotification(p.client, p.notificationId));
		party.clients = [];
		party.pending = [];
		removeItem(this.parties, party);
		clients.forEach(c => this.partyChanged.next(c));
	}
	private sendPartyUpdate(client: IClient, party: ServerParty) {
		const clients = party.clients.map(c => toPartyMember(c, false, c === party.leader));
		const pending = party.pending.map(c => toPartyMember(c.client, true, false));
		client.updateParty([...clients, ...pending]);
		const details: PartyDetails = { id: party.id, name: party.name || defaultPartyName, permissions: {} };
		for (const member of party.clients) details.permissions[member.pony.id] = rights(member);
		if (hasPartyPermission(client, PartyPermission.ManageInvite) && party.invite && party.invite.expires > Date.now())
			details.invite = party.invite.code;
		client.partyDetails(details);
	}
	private sendPartyUpdateToAll(party: ServerParty) {
		party.clients
			.filter(c => !c.offline)
			.forEach(c => this.sendPartyUpdate(c, party));
	}
	private cancelInvites(party: ServerParty, sender: IClient) {
		for (const pending of remove(party.pending, p => p.sender === sender.accountId))
			this.notificationService.removeNotification(pending.client, pending.notificationId);
	}
	private cleanupParty(party: ServerParty) {
		if (party.clients.length === 0 || (party.clients.length + party.pending.length) <= 1) {
			this.destroyParty(party);
		}
	}
	private acceptInvitation(party: ServerParty, client: IClient, invitedBy: IClient, ownerInvite: boolean) {
		const removed = remove(party.pending, p => p.client === client)[0];

		if (!removed) return;
		const sender = party.clients.find(c => c.accountId === invitedBy.accountId);
		if (client.party || client.offline || !sender || (!ownerInvite && !hasPartyPermission(sender, PartyPermission.Invite)) ||
			party.clients.some(c => isHiddenBy(client, c))) {
			if (!client.offline) saySystem(client, 'This party invitation is no longer valid.');
			this.sendPartyUpdateToAll(party);
			this.cleanupParty(party);
			return;
		}
		this.notificationService.removeNotification(client, removed.notificationId);
		this.addMember(party, client);
	}
	private addMember(party: ServerParty, client: IClient) {
		party.leader.reporter.systemLog(`Invite accepted by [${client.accountId}]`);
		party.clients.push(client);
		party.rosterRevision = (party.rosterRevision || 0) + 1;
		client.party = party;
		this.sendPartyUpdateToAll(party);
		this.parties.filter(p => p.pending.some(x => x.client === client))
			.forEach(p => this.rejectInvitation(p, client, p.leader));
		this.partyChanged.next(client);
	}
	private rejectInvitation(party: ServerParty, client: IClient, invitedBy: IClient) {
		const removed = remove(party.pending, p => p.client === client)[0];

		if (removed) {
			party.leader.reporter.systemLog(`Invite rejected by [${client.accountId}]`);
			this.notificationService.removeNotification(client, removed.notificationId);
			this.sendPartyUpdateToAll(party);
			this.cleanupParty(party);
			this.countReject((removed.sender && party.clients.find(c => c.accountId === removed.sender)) || invitedBy);
		}
	}
	private countReject(invitedBy: IClient) {
		const count = this.limiter.count(invitedBy);

		if (count >= INVITE_REJECTED_LIMIT) {
			this.reportInviteLimit(invitedBy);
		}
	}
	private addInviteNotification(client: IClient, leader: IClient, party: ServerParty) {
		const ownerInvite = leader === party.leader;
		return this.notificationService.addNotification(client, {
			id: 0,
			sender: leader,
			name: leader.pony.name || '',
			entityId: leader.pony.id,
			message: `<div class="text-party"><b>Party invite</b></div><b>#NAME#</b> invited you to a party`,
			note: party.name || defaultPartyName,
			flags: NotificationFlags.Accept | NotificationFlags.Reject | NotificationFlags.Ignore |
				(leader.pony.nameBad ? NotificationFlags.NameBad : 0),
			accept: () => this.acceptInvitation(party, client, leader, ownerInvite),
			reject: () => this.rejectInvitation(party, client, leader),
		});
	}
}
