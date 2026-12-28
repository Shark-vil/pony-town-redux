import '../lib';
import { expect } from 'chai';
import { ChatLog, ChatLogMessage } from '../../components/shared/chat-log/chat-log';
import { ChatType } from '../../common/interfaces';
import { Key } from '../../client/input/input';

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

	it('prefixes the page title without stacking counts and restores it on clear', () => {
		const globals = global as any;
		const originalDocument = globals.document;
		const log = logWithoutView();
		try {
			globals.document = { title: 'Your Town' };
			log.updatePageTitle(1);
			expect(document.title).equal('(1) Your Town');
			log.updatePageTitle(2);
			expect(document.title).equal('(2) Your Town');
			log.updatePageTitle(0);
			expect(document.title).equal('Your Town');
		} finally {
			globals.document = originalDocument;
		}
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

	it('returns to Local after closing the last named tab or reloading without conversations', () => {
		const log = logWithoutView();
		expect(log.activeTab).equal('local');
		const conversation = log.findOrOpenConversation(1, 'Birch');
		expect(log.activeTab).equal('whisper');
		log.settingsService.saveBrowserSettings = () => { };
		log.localTab = { nativeElement: { focus() { } } };
		log.regenerateList = log.scrollToEnd = log.updateTabs = () => { };

		log.closeConversation(conversation);

		expect(log.activeConversation).undefined;
		expect(log.activeTab).equal('local');
		expect(log.settingsService.browser.chatlogTab).equal('local');
	});

	it('filters the whole message with timestamps hidden or shown and recovers from invalid patterns', () => {
		const log = logWithoutView();
		const first = { textContent: 'Hello from Birch', hidden: false, querySelector: () => null };
		const second = { textContent: '10:00 Maple says hi', hidden: false, querySelector: () => ({ textContent: '10:00 ' }) };
		log.lines = { nativeElement: { children: [first, second] } };
		log.filterText = 'hello';
		log.filterChat();
		expect([first.hidden, second.hidden]).eql([false, true]);
		log.filterText = '/^Maple';
		log.filterChat();
		expect([first.hidden, second.hidden]).eql([true, false]);
		log.filterText = '/[';
		log.filterChat();
		expect(log.filterInvalid).true;
		expect([first.hidden, second.hidden]).eql([false, false]);
	});

	function composerWithoutView() {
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
		composer.updateChatType = () => { };
		composer.updateTypingIndicator = () => { };
		composer.updateChatTypeTooltip = () => { };
		return composer;
	}

	const press = (composer: any, keyCode: Key) => composer.keydown({ keyCode, preventDefault() { }, stopPropagation() { } });

	it('navigates and completes without sending, then dismisses only the suggestions', () => {
		const composer = composerWithoutView();
		composer.game = { model: {}, map: {}, chatCommands: { value: ['toys', 'turn'] } };
		composer.inputElement = { nativeElement: { focus() { } } };
		composer.isOpen = true;
		composer.state = {};
		composer.message = '/t';
		composer.onMessageChange();
		press(composer, Key.UP);
		expect(composer.commandIndex).equal(1);
		press(composer, Key.DOWN);
		press(composer, Key.TAB);
		expect(composer.message).equal('/toys ');
		expect(composer.commandMenu.options[0].label).equal('list');
		press(composer, Key.ESCAPE);
		expect(composer.commandMenu).undefined;
		expect(composer.message).equal('/toys ');
		expect(composer.isOpen).true;
	});

	it('recalls sent commands and returns to the draft without reopening suggestions', () => {
		const composer = historyComposer();
		for (const text of ['hello', '/roll 6']) {
			composer.isOpen = true;
			composer.message = text;
			composer.send();
		}

		composer.isOpen = true;
		composer.message = '/r';
		composer.onMessageChange();
		press(composer, Key.ESCAPE);
		press(composer, Key.UP);
		expect(composer.message).equal('/roll 6');
		expect(composer.commandMenu).undefined;
		press(composer, Key.UP);
		press(composer, Key.UP);
		expect(composer.message).equal('hello');
		press(composer, Key.DOWN);
		press(composer, Key.DOWN);
		expect(composer.message).equal('/r');
	});

	function historyComposer() {
		const composer = composerWithoutView();
		composer.game = { player: {}, model: {}, map: {}, chatCommands: { value: ['roll'] } };
		composer.inputElement = { nativeElement: { blur() { } } };
		composer.chatBox = { nativeElement: {} };
		composer.chatType = ChatType.Say;
		composer.stopTypingIndicator = () => { };
		composer.say = () => true;
		composer.history = [];
		composer.lastMessages = [];
		composer.state = {};
		return composer;
	}

	it('returns to an empty draft after pressing up twice on one distinct message', () => {
		const composer = historyComposer();
		for (let sends = 0; sends < 2; sends++) {
			composer.isOpen = true;
			composer.message = 'hello';
			composer.send();
			composer.isOpen = true;
			press(composer, Key.UP);
			press(composer, Key.UP);
			expect(composer.message).equal('hello');
			press(composer, Key.DOWN);
			expect(composer.message).equal('');
		}
	});

	it('keeps whisper history with the original recipient', () => {
		const composer = composerWithoutView();
		composer.game = { whisperTo: { id: 3 } };
		composer.isOpen = true;
		composer.state = {};
		composer.historyOffset = 0;
		composer.history = [{ text: 'private', mode: ChatType.Whisper, whisperId: 2 }];
		composer.chatType = ChatType.Say;
		composer.message = '';
		press(composer, Key.UP);
		expect(composer.message).equal('');
		composer.chatType = ChatType.Whisper;
		press(composer, Key.UP);
		expect(composer.message).equal('');
		composer.game.whisperTo = { id: 2 };
		press(composer, Key.UP);
		expect(composer.message).equal('private');
	});

	it('keeps an unsent whisper on its original route through a switch or close', () => {
		const composer = composerWithoutView();
		const original = { id: 1 };
		const other = { id: 2 };
		composer.game = { whisperTo: original };
		composer.chatType = ChatType.Whisper;
		composer.message = 'draft';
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
