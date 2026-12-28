import '../lib';
import { expect } from 'chai';
import { ChatLog, ChatLogMessage } from '../../components/shared/chat-log/chat-log';
import { ChatType } from '../../common/interfaces';

describe('whisper conversations', () => {
	// The live component supplies these view references after the template has rendered.
	function logWithoutView() {
		const log = Object.create(ChatLog.prototype);
		log.conversations = [];
		log.whisper = [];
		log.game = { model: { friends: [] } };
		log.settingsService = { browser: { chatlogTab: 'whisper', chatlogClosed: true } };
		log.updateWhisperUnread = () => { };
		return log;
	}

	it('separates two identical names and bounds the open conversations', () => {
		const log = logWithoutView();
		const first = log.findOrOpenConversation(1, 'Birch');
		const second = log.findOrOpenConversation(2, 'Birch');
		expect(log.conversationLabel(first)).equal('Birch #1');
		expect(log.conversationLabel(second)).equal('Birch #2');
		for (let id = 3; id <= 13; id++) log.findOrOpenConversation(id, `Peer ${id}`);
		expect(log.conversations).length(12);
		expect(log.conversations).include(first);
		expect(log.conversations).not.include(second);
	});

	it('keeps distinct histories and retargets only an explicitly remapped peer ID', () => {
		const log = logWithoutView();
		log.game.model.friends = [{ accountId: 'friend', entityId: 1 }];
		const first = log.findOrOpenConversation(1, 'Birch');
		const second = log.findOrOpenConversation(2, 'Birch');
		log.whisper = [{ entityId: 1, message: 'one' }, { entityId: 2, message: 'two' }];
		log.game.whisperTo = { id: 1 };

		log.updateWhisperFriends([{ accountId: 'friend', entityId: 0 }]);
		expect(log.messages).eql([{ entityId: 1, message: 'one' }]);
		log.updateWhisperFriends([{ accountId: 'friend', entityId: 3, actualName: 'New Birch' }]);
		expect(log.messages).eql([{ entityId: 3, message: 'one' }]);
		expect(log.game.whisperTo.id).equal(3);
		expect(log.game.whisperTo.name).equal('New Birch');
		expect(log.activeConversation).equal(first);
		log.activeConversation = second;
		expect(log.messages).eql([{ entityId: 2, message: 'two' }]);
	});

	it('keeps only the newest lines at the history limit', () => {
		const log = logWithoutView();
		const list: ChatLogMessage[] = [];
		for (let index = 0; index < 101; index++) {
			log.addEntryToList(list, 100, false, { index, message: String(index) });
		}
		expect(list).length(100);
		expect(list[0].message).equal('1');
		expect(list[99].message).equal('100');
	});

	it('keeps an unsent whisper on its original route through a switch or close', () => {
		const globals = global as any;
		const missing = ['MouseEvent', 'TouchEvent'].filter(name => !globals[name]);
		for (const name of missing) globals[name] = Event;
		let ChatBox: typeof import('../../components/shared/chat-box/chat-box').ChatBox;
		try {
			ChatBox = require('../../components/shared/chat-box/chat-box').ChatBox;
		} finally {
			for (const name of missing) delete globals[name];
		}
		const composer = Object.create(ChatBox.prototype);
		const original = { id: 1 };
		const other = { id: 2 };
		composer.game = { whisperTo: original };
		composer.chatType = ChatType.Whisper;
		composer.message = 'draft';
		composer.updateChatType = () => { };
		composer.updateTypingIndicator = () => { };
		composer.chooseWhisperTarget(other);
		composer.chooseWhisperTarget(undefined);
		expect(composer.game.whisperTo).equal(original);
		expect(composer.chatType).equal(ChatType.Whisper);
		expect(composer.message).equal('draft');

		composer.message = '';
		composer.chooseWhisperTarget(other);
		expect(composer.game.whisperTo).equal(other);
	});
});
