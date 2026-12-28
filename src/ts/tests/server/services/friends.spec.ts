import '../../lib';
import { expect } from 'chai';
import { stub } from 'sinon';
import { mockClient } from '../../mocks';
import { FriendsService } from '../../../server/services/friends';
import { NotificationService } from '../../../server/services/notification';
import * as accounts from '../../../server/accountUtils';

describe('FriendsService', () => {
	const notices = new NotificationService();
	const service = new FriendsService(notices, () => {});
	after(() => service.dispose());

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
