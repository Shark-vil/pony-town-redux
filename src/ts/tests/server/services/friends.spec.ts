import '../../lib';
import { expect } from 'chai';
import { stub } from 'sinon';
import { mockClient } from '../../mocks';
import { playerStatus, PlayerStatus, FriendStatusFlags } from '../../../common/interfaces';
import { getPlayerState } from '../../../server/playerVisibility';
import { FriendsService, toFriend } from '../../../server/services/friends';
import { NotificationService } from '../../../server/services/notification';
import * as accounts from '../../../server/accountUtils';

describe('FriendsService', () => {
	const notices = new NotificationService();
	const service = new FriendsService(notices, () => {});
	after(() => service.dispose());

	it('shares generic map labels and lets automatic AFK override the manual status', () => {
		const viewer = mockClient();
		const target = mockClient({ isConnected: true });
		target.map.id = 'main';
		expect(toFriend(target).location).equal('Main map');
		expect(playerStatus(getPlayerState(viewer, target.pony))).equal(PlayerStatus.Online);
		target.map.id = 'island';
		target.accountSettings.status = PlayerStatus.Roleplay;
		expect(toFriend(target).location).equal('Island');
		expect(playerStatus(getPlayerState(viewer, target.pony))).equal(PlayerStatus.Roleplay);
		target.afk = true;
		expect(toFriend(target).presence).equal(PlayerStatus.Away);
		expect(playerStatus(getPlayerState(viewer, target.pony))).equal(PlayerStatus.Away);
		target.afk = false;
		expect(toFriend(target).presence).equal(PlayerStatus.Roleplay);
		target.map.id = 'private-instance';
		expect(toFriend(target).location).equal('Other map');
	});

	it('suppresses hidden location, entity ID and manual status, retaining only visible history', () => {
		const viewer = mockClient();
		const target = mockClient({ isConnected: true });
		target.accountSettings = { hidden: true, status: PlayerStatus.Chat };
		target.account.lastOnline = new Date(1234);
		target.account.lastVisibleServer = 'Test';
		expect(toFriend(target)).include({ status: FriendStatusFlags.None, entityId: 0, lastSeenAt: 1234, lastServer: 'Test' });
		expect(toFriend(target)).not.have.property('location');
		expect(toFriend(target)).not.have.property('presence');
		expect(playerStatus(getPlayerState(viewer, target.pony))).equal(PlayerStatus.Online);
		target.accountSettings.hidden = false;
		viewer.hides.add(target.accountId);
		expect(playerStatus(getPlayerState(viewer, target.pony))).equal(PlayerStatus.Online);
	});

	it('withdraws outgoing requests when the sender disconnects', () => {
		const first = mockClient();
		const second = mockClient();
		service.add(first, second);
		expect(second.notifications).length(1);
		service.clientDisconnected(first);
		expect(second.notifications).empty;
	});

	it('writes one friendship for simultaneous reciprocal accepts', async () => {
		const first = mockClient();
		const second = mockClient();
		const save = stub(accounts, 'addFriend').resolves();
		try {
			service.add(first, second);
			service.add(second, first);
			notices.acceptNotification(first, first.notifications[0].id);
			notices.acceptNotification(second, second.notifications[0].id);
			await Promise.resolve();
			expect(save.callCount).equal(1);
			expect(first.friends.has(second.accountId)).true;
			expect(second.friends.has(first.accountId)).true;
		} finally {
			save.restore();
		}
	});
});
