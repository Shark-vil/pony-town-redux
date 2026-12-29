import {
	ChangeDetectionStrategy, Component, ViewChild, ElementRef, NgZone, AfterViewInit, OnDestroy, HostListener, Output, EventEmitter, DoCheck,
} from '@angular/core';
import { Subscription } from 'rxjs';
import { clamp, escapeRegExp } from 'lodash';
import { PonyTownGame } from '../../../client/game';
import { MessageType, isPartyMessage, isWhisper, isWhisperTo } from '../../../common/interfaces';
import { ChatMessage, Pony, FakeEntity } from '../../../client/interfaces';
import { SettingsService } from '../../services/settingsService';
import { Friend } from '../../services/model';
import { AgDragEvent } from '../directives/agDrag';
import { Dropdown } from '../directives/dropdown';
import { element, textNode, removeAllNodes, replaceNodes } from '../../../client/htmlUtils';
import { PONY_TYPE, SECOND } from '../../../common/constants';
import { DEFAULT_CHATLOG_OPACITY } from '../../../client/constants';
import {
	faCaretUp, faArrowDown, faSearch, faComment, faUsers, faUser, faMapMarkerAlt, faChevronDown, faCog, faTrash
} from '../../../client/icons';
import { icon } from '@fortawesome/fontawesome-svg-core';
import { getTag, getTagTooltipById } from '../../../client/tags';
import { WHITE } from '../../../common/colors';
import { SUPPORTER1_COLOR, SUPPORTER2_COLOR, SUPPORTER3_COLOR, SUPPORTER4_COLOR } from '../../../client/colors';
import { sampleMessages } from './debugData';
import { findEntityById } from '../../../client/worldMap';
import { isFriend } from '../../../common/entityUtils';
import { colorToRGBA, rgb2hsl, HSL, hsl2CSS } from '../../../common/color';
import moment from 'moment';
import { isMobile } from '../../../client/data';

interface IndexEntryUser {
	id: number;
	crc: number | undefined;
}

interface IndexEntry {
	users: IndexEntryUser[];
	counter: number;
}

interface ChatLogLineDOM {
	entry: ChatLogMessage;
	root: HTMLElement;
	label: HTMLElement;
	labelIcon: HTMLElement;
	time: HTMLElement;
	timeContent: HTMLElement;
	labelText: Text;
	name: HTMLElement;
	supporterIcon: HTMLElement;
	nameContent: HTMLElement;
	index: HTMLElement;
	indexText: Text;
	prefixText: Text;
	suffixText: Text;
	message: HTMLElement;
}

export interface ChatLogMessage {
	message: string;
	timestamp?: number;
	name?: string;
	crc?: number;
	prefix?: string;
	suffix?: string;
	label?: string;
	index: number;
	classes?: string;
	entityId?: number;
	dom?: ChatLogLineDOM;
}

type Tab = 'local' | 'personal' | 'party' | 'whisper';
type ClickHandler = (entry: ChatLogMessage) => void;

interface WhisperConversation {
	id: number;
	accountId?: string;
	name: string;
	unread: number;
}

const GENERAL_CHAT_LIMIT = 100;
const PARTY_CHAT_LIMIT = 100;
const WHISPER_CHAT_LIMIT = 100;
const WHISPER_CONVERSATION_LIMIT = 12;
const FORGET_INDEX_AFTER = 1000;
const SCROLL_END_THRESHOLD = 60;

const LABELS: (string | undefined)[] = [];
LABELS[MessageType.System] = 'system';
LABELS[MessageType.Admin] = 'admin';
LABELS[MessageType.Mod] = 'mod';
LABELS[MessageType.Party] = 'party';
LABELS[MessageType.PartyThinking] = 'party';
LABELS[MessageType.PartyAnnouncement] = 'party';
LABELS[MessageType.Whisper] = 'whisper';
LABELS[MessageType.WhisperAnnouncement] = 'whisper';
LABELS[MessageType.WhisperTo] = 'whisper';
LABELS[MessageType.WhisperToAnnouncement] = 'whisper';

const PREFIXES: (string | undefined)[] = [];
PREFIXES[MessageType.WhisperTo] = 'To ';
PREFIXES[MessageType.WhisperToAnnouncement] = 'To ';

const SUFFIXES: (string | undefined)[] = [];
SUFFIXES[MessageType.Thinking] = 'thinks';
SUFFIXES[MessageType.PartyThinking] = 'thinks';
SUFFIXES[MessageType.Whisper] = 'whispers';
SUFFIXES[MessageType.WhisperAnnouncement] = 'whispers';

const CLASSES: (string | undefined)[] = [];
CLASSES[MessageType.System] = 'chat-line-system';
CLASSES[MessageType.Admin] = 'chat-line-admin';
CLASSES[MessageType.Mod] = 'chat-line-mod';
CLASSES[MessageType.Party] = 'chat-line-party';
CLASSES[MessageType.Thinking] = 'chat-line-thinking';
CLASSES[MessageType.PartyThinking] = 'chat-line-party-thinking';
CLASSES[MessageType.Announcement] = 'chat-line-announcement';
CLASSES[MessageType.PartyAnnouncement] = 'chat-line-party-announcement';
CLASSES[MessageType.Supporter1] = 'chat-line-supporter-1';
CLASSES[MessageType.Supporter2] = 'chat-line-supporter-2';
CLASSES[MessageType.Supporter3] = 'chat-line-supporter-3';
CLASSES[MessageType.Supporter4] = 'chat-line-supporter-4';
CLASSES[MessageType.Whisper] = 'chat-line-whisper';
CLASSES[MessageType.WhisperTo] = 'chat-line-whisper';
CLASSES[MessageType.WhisperAnnouncement] = 'chat-line-whisper-announcement';
CLASSES[MessageType.WhisperToAnnouncement] = 'chat-line-whisper-announcement';

export function createChatLogLineDOM(clickLabel: ClickHandler, clickName: ClickHandler): ChatLogLineDOM {
	const line: ChatLogLineDOM = {} as any;

	line.root = element('div', 'chat-line', [
		element('span', 'chat-line-lead'),
		line.time = element('span', 'chat-line-name', [
			line.timeContent = element(
				'span', 'chat-line-time-content', [textNode('')], undefined),
			line.index = element('span', 'chat-line-time-index', [line.indexText = textNode('')]),
		]),
		line.label = element(
			'span',
			'chat-line-label me-1',
			[
				textNode('['),
				line.labelIcon = element('span', 'chat-line-label-icon'),
				line.labelText = textNode(''),
				textNode(']'),
			],
			undefined,
			{ click: () => clickLabel(line.entry) },
		),
		line.prefixText = textNode(''),
		line.name = element('span', 'chat-line-name', [
			line.supporterIcon = element('span', 'chat-line-supporter-icon'),
			textNode('['),
			line.nameContent = element(
				'span', 'chat-line-name-content', [textNode('')], undefined, { click: () => clickName(line.entry) }),
			line.index = element('span', 'chat-line-name-index', [line.indexText = textNode('')], { title: 'duplicate name' }),
			textNode(']'),
		]),
		line.suffixText = textNode(''),
		line.message = element('span', 'chat-line-message', [textNode('')]),
	]);

	return line;
}

export function updateChatLogLine(line: ChatLogLineDOM, entry: ChatLogMessage, hourMode?: '12' | '24') {
	const { classes, label, message, prefix, suffix } = entry;
	const hasSpace = message.indexOf(' ') !== -1;

	line.entry = entry;
	line.root.className = `chat-line ${hasSpace ? '' : 'chat-line-break '}${classes}`.trim();
	line.label.style.display = label ? 'inline' : 'none';

	if (label) {
		const icons: any[] = [];
		let labelText = '';
		let labelTooltip = '';

		if (label === 'admin') {
			const tag = getTag('dev');
			if (tag && tag.icon) {
				icons.push(tag.icon);
			}
			labelText = ' Admin';
			labelTooltip = 'admin';
		} else if (label === 'mod') {
			const tag = getTag('mod');
			if (tag && tag.icon) {
				icons.push(tag.icon);
			}
			labelText = ' Mod';
			labelTooltip = 'moderator';
		} else if (label === 'party') {
			icons.push(faUsers);
			labelText = ' Party';
			labelTooltip = 'party';
		} else if (label === 'whisper') {
			icons.push(faComment);
			labelText = ' Whisper';
			labelTooltip = 'whisper';
		} else {
			const tag = getTag(label);
			if (tag && tag.icon) {
				icons.push(tag.icon);
			}
			labelTooltip = getTagTooltipById(label) || label;
		}


		removeAllNodes(line.labelIcon);
		if (icons.length > 0) {
			let created = false;
			for (const iconDefinition of icons) {
				if (!iconDefinition) continue;
				const iconElement = createChatLogLabelIcon(iconDefinition);
				if (iconElement) {
					line.labelIcon.appendChild(iconElement);
					created = true;
				}
			}

			if (created) {
				line.labelIcon.style.display = 'inline-flex';
				line.labelText.nodeValue = labelText;
			} else {
				line.labelIcon.style.display = 'none';
				line.labelText.nodeValue = label;
			}
		} else {
			line.labelIcon.style.display = 'none';
			line.labelText.nodeValue = label;
		}

		line.label.title = labelTooltip || label;
	} else {
		line.labelIcon.style.display = 'none';
		removeAllNodes(line.labelIcon);
		line.labelText.nodeValue = '';
		line.label.title = '';
	}

	const isSupporter = classes && (
		classes.includes('chat-line-supporter-1') ||
		classes.includes('chat-line-supporter-2') ||
		classes.includes('chat-line-supporter-3') ||
		classes.includes('chat-line-supporter-4')
	);

	if (isSupporter && classes) {
		let supporterLevel = '';
		if (classes.includes('chat-line-supporter-1')) supporterLevel = 'sup1';
		else if (classes.includes('chat-line-supporter-2')) supporterLevel = 'sup2';
		else if (classes.includes('chat-line-supporter-3')) supporterLevel = 'sup3';
		else if (classes.includes('chat-line-supporter-4')) supporterLevel = 'sup4';

		if (supporterLevel) {
			line.supporterIcon.title = getTagTooltipById(supporterLevel) || '';
			const tag = getTag(supporterLevel);
			if (tag && tag.icon) {
				removeAllNodes(line.supporterIcon);
				const iconElement = createChatLogLabelIcon(tag.icon);
				if (iconElement) {
					line.supporterIcon.style.display = 'inline-flex';
					let color: number;
					switch (supporterLevel) {
						case 'sup1': color = SUPPORTER1_COLOR; break;
						case 'sup2': color = SUPPORTER2_COLOR; break;
						case 'sup3': color = SUPPORTER3_COLOR; break;
						case 'sup4': color = SUPPORTER4_COLOR; break;
						default: color = WHITE; break;
					}
					iconElement.style.color = '#' + color.toString(16).padStart(8, '0').slice(0, 6).toUpperCase();
					line.supporterIcon.appendChild(iconElement);
				} else {
					line.supporterIcon.style.display = 'none';
				}
			} else {
				line.supporterIcon.style.display = 'none';
				removeAllNodes(line.supporterIcon);
			}
		} else {
			line.supporterIcon.style.display = 'none';
			removeAllNodes(line.supporterIcon);
			line.supporterIcon.title = '';
		}
	} else {
		line.supporterIcon.style.display = 'none';
		removeAllNodes(line.supporterIcon);
		line.supporterIcon.title = '';
	}

	updateChatLogName(line, entry);
	updateTime(line, hourMode);

	line.prefixText.nodeValue = prefix || '';
	line.suffixText.nodeValue = suffix ? ` ${suffix}: ` : ': ';
	replaceNodes(line.message, message);
}

function createChatLogLabelIcon(iconDefinition: any) {
	try {
		const rendered = icon(iconDefinition);

		if (rendered && rendered.node && rendered.node[0]) {
			return rendered.node[0] as HTMLElement;
		}
	} catch (err) {
		// ignore icon render failures and fall back to text label
	}

	return undefined;
}

function updateTime(line: ChatLogLineDOM, hourMode?: '12' | '24') {
	line.time.style.display = hourMode ? 'inline' : 'none';
	if (!hourMode) return;
	const momentFn = (moment as any).default || (moment as any);
	const time = momentFn(line.entry.timestamp);
	line.time.title = time.format('L LTS');
	line.timeContent.textContent = time.format(hourMode === '24' ? 'HH:mm' : 'hh:mm A') + ' ';
}

function setNameColors(line: ChatLogLineDOM | undefined, colors?: string[]) {
	if (!colors || !line) return;
	if (colors[1]) line.name.style.color = colors[1];
	if (colors[0]) line.nameContent.style.color = colors[0];
}

function updateChatLogName(line: ChatLogLineDOM, { name, index }: ChatLogMessage) {
	if (name) {
		line.name.style.display = 'inline';
		replaceNodes(line.nameContent, name);
		line.nameContent.title = name;
		line.index.style.display = (index > 0) ? 'inline' : 'none';
		line.indexText.nodeValue = (index > 0) ? ` #${index + 1}` : '';
	} else {
		line.name.style.display = 'none';
	}
}

function isMatch(e: ChatLogMessage, id: number, name: string, crc: number | undefined) {
	return e.name === name && (e.entityId === id || (e.crc === crc && crc !== undefined));
}

function addOrUpdatePony(pony: Pony, list: ChatLogMessage[]) {
	for (const e of list) {
		if (isMatch(e, pony.id, pony.name!, pony.crc)) {
			e.entityId = pony.id;
		}
	}
}

function updateEntityId(list: ChatLogMessage[], oldId: number, newId: number) {
	for (const e of list) {
		if (e.entityId === oldId) {
			e.entityId = newId;
		}
	}
}

function findUserIndex(users: IndexEntryUser[], id: number, crc: number | undefined) {
	for (let i = 0; i < users.length; i++) {
		const user = users[i];

		if (user.id === id || (crc !== undefined && user.crc === crc)) {
			user.id = id;
			return i;
		}
	}

	return -1;
}

@Component({
	standalone: false,
	changeDetection: ChangeDetectionStrategy.Eager,
	selector: 'chat-log',
	templateUrl: 'chat-log.pug',
	styleUrls: ['chat-log.scss'],
})
export class ChatLog implements AfterViewInit, OnDestroy, DoCheck {
	readonly toBottomIcon = faArrowDown;
	readonly resizeIcon = faCaretUp;
	readonly searchIcon = faSearch;
	readonly whisperIcon = faComment;
	readonly chatMenuIcon = faChevronDown;
	readonly chatSettingsIcon = faCog;
	readonly closeWhispersIcon = faTrash;
	readonly channels = [
		{ id: 'local' as const, label: 'Local', icon: faMapMarkerAlt },
		{ id: 'personal' as const, label: 'Personal', icon: faUser },
		{ id: 'party' as const, label: 'Party', icon: faUsers },
	];
	@ViewChild('chatLog', { static: true }) chatLog!: ElementRef;
	@ViewChild('scroll', { static: true }) scroll!: ElementRef;
	@ViewChild('lines', { static: true }) lines!: ElementRef;
	@ViewChild('localTab', { static: true }) localTab!: ElementRef;
	@ViewChild('partyTab', { static: true }) partyTab!: ElementRef;
	@ViewChild('personalTab', { static: true }) personalTab!: ElementRef;
	@ViewChild('whisperTab', { static: false }) whisperTab?: ElementRef<HTMLButtonElement>;
	@ViewChild('filterMenu', { static: true }) filterMenu!: Dropdown;
	@ViewChild('toggleButton', { static: true }) toggleButton!: ElementRef;
	@ViewChild('count', { static: true }) countElement!: ElementRef;
	@ViewChild('content', { static: true }) contentElement!: ElementRef;
	@Output() toggleType = new EventEmitter<'say' | 'party' | 'whisper'>();
	@Output() whisperTargetChange = new EventEmitter<FakeEntity | undefined>();
	@Output() nameClick = new EventEmitter<ChatLogMessage>();
	@Output() chatSettings = new EventEmitter<void>();
	innerWidth = 0;
	// TODO: move to game ?
	local: ChatLogMessage[] = [];
	party: ChatLogMessage[] = [];
	personal: ChatLogMessage[] = [];
	whisper: ChatLogMessage[] = [];
	conversations: WhisperConversation[] = [];
	activeConversation?: WhisperConversation;
	filterText = '';
	filterInvalid = false;
	unread = 0;
	private subscriptions: Subscription[] = [];
	private startX = 0;
	private startY = 0;
	private shouldScrollToEnd = false;
	private scrolledToEnd = true;
	private scrollingToEnd = false;
	private scrollToEndAtFrame = false;
	private indexes = new Map<string, IndexEntry>();
	private messageCounter = 0;
	private lastOpacity = 0;
	private lastTimestamp?: '12' | '24';
	private baseTitle?: string;
	private autoClear?: number;
	constructor(
		private game: PonyTownGame,
		private settingsService: SettingsService,
		private element: ElementRef,
		private zone: NgZone,
	) {
		// TODO: just put reference to chatlog on game ???
		this.subscriptions.push(
			game.onFrame.subscribe(() => {
				if (this.scrollToEndAtFrame) {
					this.scrollToEndAtFrame = false;
					this.scrollHandler();
				}
			}),
			game.onMessage.subscribe(message => {
				this.addMessage(message);
			}),
			// TODO: move to game ?
			game.onPonyAddOrUpdate.subscribe(pony => {
				addOrUpdatePony(pony, this.local);
				addOrUpdatePony(pony, this.party);
				const conversation = this.conversations.find(c => c.id === pony.id);
				if (conversation && pony.name && conversation.name !== pony.name) {
					this.zone.run(() => conversation.name = pony.name!);
				}
			}),
			game.onJoined.subscribe(() => {
				this.zone.run(() => {
					this.whisper = [];
					this.conversations = [];
					this.activeConversation = undefined;
					this.updateWhisperUnread();
					if (this.settings.chatlogTab === 'whisper') this.switchTab('local');
				});
				if (!DEVELOPMENT) {
					// TODO: move to game ?
					this.local = [];
					this.party = [];
					this.messageCounter = 0;
					this.indexes = new Map();
					this.clearList();
				}
			}),
			game.onEntityIdUpdate.subscribe(update => {
				updateEntityId(this.local, update.old, update.new);
				updateEntityId(this.party, update.old, update.new);
			}),
			game.model.friends$.subscribe(friends => {
				if (this.conversations.length) this.zone.run(() => this.updateWhisperFriends(friends));
			}),
			this.game.onSearch.subscribe(() => {
				this.zone.run(() => {
					if (!this.open) this.toggle();
					if (this.filterMenu.isOpen) this.filterMenu.menu.focusFirstElement();
					else this.filterMenu.open();
				});
			}),
		);
	}
	get linesElement() {
		return this.lines.nativeElement as HTMLElement;
	}
	private updateOpen() {
		this.updateChatlog();

		if (this.open) {
			this.markConversationRead();
			this.regenerateList();
			this.scrollToEnd();
		} else {
			this.filterMenu.close();
			this.clearList();
		}

		this.updateInnerWidth();
	}
	private updateChatlog() {
		const element = this.chatLog.nativeElement as HTMLElement;
		element.style.display = this.open ? 'flex' : 'none';

		if (this.open) {
			element.style.width = `${this.width}px`;
			element.style.height = `${this.height}px`;
		}
	}
	ngAfterViewInit() {
		this.game.findEntityFromChatLog = this.findEntityFromMessages;
		this.game.findEntityFromChatLogByName = this.findEntityFromMessagesByName;

		this.updateTabs();
		this.updateOpen();
		if (this.settings.chatlogTab === 'whisper' && !this.activeConversation) this.switchTab('local');

		this.zone.runOutsideAngular(() => {
			const scroll = this.scroll.nativeElement as HTMLElement;

			scroll.addEventListener('scroll', () => {
				if (this.scrollingToEnd) {
					this.scrolledToEnd = true;
					this.scrollingToEnd = false;
				} else {
					const clientHeight = scroll.getBoundingClientRect().height;
					this.scrolledToEnd = scroll.scrollTop >= (scroll.scrollHeight - clientHeight - SCROLL_END_THRESHOLD);
				}
			});
		});

		setTimeout(() => {
			this.scrollToEnd();
			this.updateInnerWidth();
		});

		if (DEVELOPMENT) {
			sampleMessages.forEach(({ name, id, message, type }) =>
				this.addMessage({ id: id || 999999, crc: undefined, name, message, type: type || MessageType.Chat }));
		}
	}
	ngOnDestroy() {
		clearTimeout(this.autoClear);
		this.updatePageTitle(0);
		if (this.game.findEntityFromChatLog === this.findEntityFromMessages) {
			this.game.findEntityFromChatLog = () => undefined;
		}

		if (this.game.findEntityFromChatLogByName === this.findEntityFromMessagesByName) {
			this.game.findEntityFromChatLogByName = () => undefined;
		}

		this.subscriptions.forEach(s => s.unsubscribe());
		this.subscriptions = [];
	}
	ngDoCheck() {
		if (this.lastOpacity !== this.opacity) {
			this.lastOpacity = this.opacity;
			this.contentElement.nativeElement.style.backgroundColor = this.bg;
			this.updateTabs();
		}
		if (this.lastTimestamp !== this.settings.timestamp) {
			this.lastTimestamp = this.settings.timestamp;
			if (this.open) this.regenerateList();
		}
	}
	@HostListener('document:visibilitychange')
	onVisibilityChange() {
		if (!document.hidden) this.markConversationRead();
	}
	@HostListener('window:resize')
	updateInnerWidth() {
		const maxWidth = (this.element.nativeElement as HTMLElement).getBoundingClientRect().width;
		const innerWidth = Math.min(maxWidth || this.width, this.width) - 40;

		if (this.innerWidth !== innerWidth) {
			this.innerWidth = innerWidth;
			this.linesElement.style.width = `${innerWidth}px`;
		}

		if (!maxWidth) {
			setTimeout(() => this.updateInnerWidth(), 10);
		}
	}
	get messages() {
		const tab = this.activeTab;
		const active = this.activeConversation;
		return tab === 'whisper' ? (active ? this.whisper.filter(e => e.entityId === active.id) : []) : this[tab];
	}
	get settings() {
		return this.settingsService.browser;
	}
	get settings2() {
		return this.settingsService.account;
	}
	get activeTab(): Tab {
		const tab = this.settings.chatlogTab;
		return (tab === 'party' || tab === 'personal' || (tab === 'whisper' && this.activeConversation)) ? tab : 'local';
	}
	get open() {
		if (this.settings.chatlogClosed === undefined) {
			return !isMobile; // closed by default on mobile
		}
		return this.settings.chatlogClosed === false;
	}
	get width() {
		return this.settings.chatlogWidth || 500;
	}
	get height() {
		return this.settings.chatlogHeight || 120;
	}
	get opacity() {
		return this.settings2.chatlogOpacity === undefined ? DEFAULT_CHATLOG_OPACITY : this.settings2.chatlogOpacity;
	}
	get bg() {
		return `rgba(0, 0, 0, ${this.opacity / 100})`;
	}
	get inactiveBg() {
		return `rgba(0, 0, 0, ${(this.opacity / 200) * 0.5})`;
	}
	get whisperUnreadBg() {
		return `rgba(225, 161, 223, ${this.opacity / 100})`;
	}
	private createEntry({ id, crc, name, message, type }: ChatMessage): ChatLogMessage {
		const system = type === MessageType.System;
		const entry: ChatLogMessage = {
			entityId: system ? 0 : id,
			name: system ? '' : name,
			index: 0,
			crc,
			message,
			timestamp: Date.now(),
			label: LABELS[type] || '',
			prefix: PREFIXES[type] || '',
			suffix: SUFFIXES[type] || '',
			classes: CLASSES[type] || '',
		};

		if (!system) {
			entry.index = this.findOrCreateIndex(name, id, crc);
		}

		return entry;
	}
	private findOrCreateIndex(name: string, id: number, crc: number | undefined) {
		let found = this.indexes.get(name);

		if (!found || (this.messageCounter - found.counter) > FORGET_INDEX_AFTER) {
			found = {
				users: [{ id, crc }],
				counter: 0,
			};

			this.indexes.set(name, found);
		}

		found.counter = this.messageCounter;

		let index = findUserIndex(found.users, id, crc);

		if (index === -1) {
			index = found.users.length;
			found.users.push({ id, crc });
		}

		return index;
	}
	setFilter(value: string) {
		this.filterText = value;
		clearTimeout(this.autoClear);
		if (value) this.autoClear = window.setTimeout(() => this.setFilter(''), SECOND * 30);
		this.filterChat();
	}
	private filterChat() {
		const value = this.filterText;
		this.filterInvalid = false;
		let query: string | RegExp = value;
		const foldCase = !value.startsWith('#') && !value.startsWith('/');
		if (foldCase) {
			query = value.toLowerCase();
		} else if (value.startsWith('/')) {
			try {
				query = new RegExp(value.slice(1));
			} catch {
				this.filterInvalid = true;
				query = '';
			}
		} else {
			query = value.slice(1);
		}
		for (const node of Array.from(this.linesElement.children)) {
			const line = node as HTMLElement;
			if (!query) {
				line.hidden = false;
			} else {
				const timestamp = line.querySelector('.chat-line-time-content');
				const text = (line.textContent || '').slice(timestamp && timestamp.textContent ? timestamp.textContent.length : 0);
				line.hidden = typeof query === 'string' ? !(foldCase ? text.toLowerCase() : text).includes(query) : !query.test(text);
			}
		}
	}
	unhideAllLines() {
		const lines = this.linesElement.getElementsByTagName('div');
		for (let i = 0; i < lines.length; i++) {
			lines[i].hidden = false;
		}
	}
	brightenDarkColors(hsl: HSL) {
		if (hsl.l < 40) {
			if (hsl.l > 20 && hsl.l < 40) {
				hsl.l += 20;
				if (hsl.s > 11) hsl.s -= 11;
			} else {
				hsl.l = 40;
				if (hsl.s > 11) hsl.s = 0;
			}
		}
		return hsl;
	}
	private getCharacterColors(id: number | undefined) {
		if (!id) return;
		const entity = findEntityById(this.game.map, id) as Pony;
		if (!entity || !entity.palettePonyInfo) return;
		let colors = [];
		let { body, mane } = entity.palettePonyInfo;
		if (body && body.palette && body.palette.colors[1]) {
			const rgb = colorToRGBA(body.palette.colors[1]);
			const hsl = rgb2hsl(rgb);
			this.brightenDarkColors(hsl);
			colors.push(hsl2CSS(hsl));
		}
		if (mane && mane.palette && mane.palette.colors[1]) {
			const rgb = colorToRGBA(mane.palette.colors[1]);
			const hsl = rgb2hsl(rgb);
			this.brightenDarkColors(hsl);
			colors.push(hsl2CSS(hsl));
		} else if (colors && colors[0]) {
			colors.push((colors[0]));
		}
		return colors;
	}

	addMessage(message: ChatMessage) {
		if (message.name && message.message) {
			const entry = this.createEntry(message);
			const party = isPartyMessage(message.type);
			const whisper = isWhisper(message.type) || isWhisperTo(message.type);
			const open = this.open;
			const scrolledToEnd = open ? this.scrolledToEnd : false;
			const tab = this.activeTab;
			const colors = this.getCharacterColors(message.id);

			this.addEntryToList(this.local, GENERAL_CHAT_LIMIT, open && tab === 'local', entry);
			setNameColors(entry.dom, colors);

			if (party || whisper) {
				const partyEntry = { ...entry };
				partyEntry.dom = undefined;
				partyEntry.label = whisper ? partyEntry.label : undefined;
				this.addEntryToList(this.party, PARTY_CHAT_LIMIT, open && tab === 'party', partyEntry);
				setNameColors(partyEntry.dom, colors);
			}

			if (whisper && message.id && message.id !== this.game.playerId) {
				const incoming = isWhisper(message.type);
				this.zone.run(() => {
					const conversation = this.findOrOpenConversation(message.id, message.name);
					const visible = open && tab === 'whisper' && this.activeConversation === conversation;
					const whisperEntry: ChatLogMessage = { ...entry, dom: undefined, label: undefined };
					this.addEntryToList(this.whisper, WHISPER_CHAT_LIMIT, visible, whisperEntry);
					setNameColors(whisperEntry.dom, colors);
					if (incoming && (!visible || document.hidden)) {
						conversation.unread++;
						this.updateWhisperUnread();
					}
				});
			}

			if (message.id) {
				const entity = findEntityById(this.game.map, message.id);
				if (entity && isFriend(entity)) {
					const personalEntry = { ...entry };
					personalEntry.dom = undefined;
					personalEntry.label = undefined;
					this.addEntryToList(this.personal, GENERAL_CHAT_LIMIT, open && tab === 'personal', personalEntry);
					setNameColors(personalEntry.dom, colors);
				}
			}

			if (scrolledToEnd) {
				this.scrollToEnd();
			}

			if (tab !== 'party' && party) {
				this.partyTab.nativeElement.classList.add('unread');
				this.partyTab.nativeElement.style.backgroundColor = `rgba(184, 227, 255, ${this.opacity / 100})`;
			}
			this.filterChat();
			this.messageCounter++;
		}
	}
	private addEntryToList(list: ChatLogMessage[], limit: number, isOpen: boolean, entry: ChatLogMessage) {
		let removedDom: ChatLogLineDOM | undefined;

		while (list.length >= limit) {
			const removed = list.shift();

			if (removed && removed.dom && removed.dom.root.parentElement === this.linesElement) {
				this.linesElement.removeChild(removed.dom.root);

				removedDom = removed.dom;
				removed.dom = undefined;
			}
		}

		list.push(entry);

		if (isOpen) {
			entry.dom = removedDom || createChatLogLineDOM(this.clickLabel, this.clickNameHandler);
			updateChatLogLine(entry.dom, entry, this.settings.timestamp);
			this.linesElement.appendChild(entry.dom.root);
		}
	}
	toggle() {
		this.settings.chatlogClosed = this.open;
		this.settingsService.saveBrowserSettings();
		this.updateOpen();
	}
	switchTab(tab: Tab) {
		if (this.settings.chatlogTab !== tab) {
			if (tab === 'whisper') {
				if (this.activeConversation) this.selectConversation(this.activeConversation);
				return;
			}
			this.settings.chatlogTab = tab;
			this.settingsService.saveBrowserSettings();
			this.regenerateList();
			this.scrollToEnd();
			this.updateTabs();
		}
	}
	private updateTabs() {
		this.setActiveTab(this.localTab.nativeElement, this.activeTab === 'local');
		this.setActiveTab(this.partyTab.nativeElement, this.activeTab === 'party');
		this.setActiveTab(this.personalTab.nativeElement, this.activeTab === 'personal');
		this.updateWhisperUnread();
	}

	conversationLabel(conversation: WhisperConversation) {
		const sameName = this.conversations.filter(c => c.name === conversation.name);
		return sameName.length > 1 ? `${conversation.name} #${sameName.indexOf(conversation) + 1}` : conversation.name;
	}

	selectConversation(conversation: WhisperConversation) {
		this.activeConversation = conversation;
		if (this.activeTab !== 'whisper') {
			this.settings.chatlogTab = 'whisper';
			this.settingsService.saveBrowserSettings();
			this.updateTabs();
		}
		this.whisperTargetChange.emit(this.whisperTarget(conversation));
		this.markConversationRead();
		this.regenerateList();
		this.scrollToEnd();
	}

	closeConversation(conversation: WhisperConversation) {
		const viewing = this.activeTab === 'whisper';
		this.removeConversation(conversation);
		if (this.activeConversation === conversation) {
			const next = this.conversations[0];
			if (next && viewing) {
				this.selectConversation(next);
			} else {
				this.activeConversation = next;
				if (viewing) this.switchTab('local');
			}
		}
		if (this.game.whisperTo && this.game.whisperTo.id === conversation.id) {
			this.whisperTargetChange.emit(undefined);
		}
		(this.activeConversation && this.whisperTab ? this.whisperTab : this.localTab).nativeElement.focus();
	}

	closeWhispers() {
		if (!this.conversations.length || !window.confirm('Close all whisper conversations and clear their histories?')) return;
		if (this.game.whisperTo && this.conversations.some(c => c.id === this.game.whisperTo!.id)) {
			this.whisperTargetChange.emit(undefined);
		}
		this.conversations = [];
		this.whisper = [];
		this.activeConversation = undefined;
		this.updateWhisperUnread();
		this.switchTab('local');
		this.localTab.nativeElement.focus();
	}

	private findOrOpenConversation(id: number, name: string) {
		let conversation = this.conversations.find(c => c.id === id);
		if (!conversation) {
			if (this.conversations.length === WHISPER_CONVERSATION_LIMIT) {
				this.removeConversation(this.conversations.find(c => c !== this.activeConversation)!);
			}
			const friend = this.game.model.friends && this.game.model.friends.find(f => f.entityId === id);
			conversation = { id, name, unread: 0, accountId: friend && friend.accountId };
			this.conversations.push(conversation);
			if (!this.activeConversation) this.activeConversation = conversation;
		}
		conversation.name = name;
		return conversation;
	}

	private removeConversation(conversation: WhisperConversation) {
		this.conversations = this.conversations.filter(c => c !== conversation);
		this.whisper = this.whisper.filter(e => e.entityId !== conversation.id);
		this.updateWhisperUnread();
	}

	private updateWhisperFriends(friends: Friend[]) {
		for (const conversation of this.conversations) {
			const friend = friends.find(f => conversation.accountId ? f.accountId === conversation.accountId : f.entityId === conversation.id);
			if (!friend) continue;
			conversation.accountId = friend.accountId;
			if (friend.actualName) conversation.name = friend.actualName;
			if (friend.entityId && friend.entityId !== conversation.id) {
				this.updateWhisperEntityId(conversation.id, friend.entityId);
			}
		}
	}

	private updateWhisperEntityId(oldId: number, newId: number) {
		const conversation = this.conversations.find(c => c.id === oldId);
		if (!conversation || oldId === newId || !newId) return;
		const duplicate = this.conversations.find(c => c.id === newId);
		if (duplicate) {
			conversation.unread += duplicate.unread;
			this.conversations = this.conversations.filter(c => c !== duplicate);
			if (this.activeConversation === duplicate) this.activeConversation = conversation;
		}
		updateEntityId(this.whisper, oldId, newId);
		conversation.id = newId;
		if (this.game.whisperTo && this.game.whisperTo.id === oldId) this.game.whisperTo = this.whisperTarget(conversation);
		if (this.open && this.activeTab === 'whisper' && this.activeConversation === conversation) {
			this.markConversationRead();
			this.regenerateList();
		}
		this.updateWhisperUnread();
	}

	private whisperTarget(conversation: WhisperConversation): FakeEntity {
		return { fake: true, id: conversation.id, type: PONY_TYPE, name: conversation.name };
	}

	private markConversationRead() {
		if (this.open && !document.hidden && this.activeTab === 'whisper' && this.activeConversation) {
			this.activeConversation.unread = 0;
			this.updateWhisperUnread();
		}
	}

	private updateWhisperUnread() {
		const count = this.conversations.reduce((sum, c) => sum + c.unread, 0);
		this.setUnread(count);
	}
	private setActiveTab(tab: HTMLElement, active: boolean) {
		if (active) {
			tab.classList.add('active');
			tab.classList.remove('unread');
			tab.style.backgroundColor = this.bg;
		} else {
			tab.classList.remove('active');
			if (!tab.classList.contains('unread'))
				tab.style.backgroundColor = this.inactiveBg;
		}
	}
	scrollToEnd() {
		// requestAnimationFrame(this.scrollHandler);
		this.scrollToEndAtFrame = true;
	}
	scrollHandler = () => {
		this.scrollingToEnd = true;
		this.scroll.nativeElement.scrollTop = 99999;
	}
	clickNameHandler = (message: ChatLogMessage) => {
		this.zone.run(() => this.nameClick.emit(message));
	}
	clickLabel = (message: ChatLogMessage) => {
		this.zone.run(() => {
			if (message.label === 'party' || message.label === 'whisper' || message.label === 'say') {
				this.toggleType.emit(message.label);
			}
		});
	}
	private clearList() {
		removeAllNodes(this.linesElement);
	}
	private regenerateList() {
		this.clearList();

		const lines = this.linesElement;

		this.messages.forEach(entry => {
			if (!entry.dom) {
				entry.dom = createChatLogLineDOM(this.clickLabel, this.clickNameHandler);
				setNameColors(entry.dom, this.getCharacterColors(entry.entityId));
				updateChatLogLine(entry.dom, entry, this.settings.timestamp);
			} else {
				updateTime(entry.dom, this.settings.timestamp);
			}

			lines.appendChild(entry.dom.root);
		});
		this.filterChat();
	}
	drag({ x, y, type, event }: AgDragEvent, resizeY: boolean, resizeX: boolean) {
		event.preventDefault();

		if (type === 'start') {
			const { left, top } = (this.element.nativeElement as HTMLElement).getBoundingClientRect();
			this.startX = left;
			this.startY = top;
			this.shouldScrollToEnd = this.scrolledToEnd;
		}

		if (resizeX) {
			this.settings.chatlogWidth = clamp(x - this.startX, 200, 2000);
		}

		if (resizeY) {
			this.settings.chatlogHeight = clamp(this.startY - y, 120, 2000);
		}

		this.updateChatlog();
		this.updateInnerWidth();

		if (type === 'end') {
			this.settingsService.saveBrowserSettings();
		}

		if (this.shouldScrollToEnd) {
			this.scrollToEnd();
		}
	}
	private setUnread(value: number) {
		if (this.unread !== value) {
			this.unread = value;
			this.updatePageTitle(value);
			const count = this.countElement.nativeElement as HTMLElement;
			const toggle = this.toggleButton.nativeElement as HTMLElement;

			if (value) {
				count.textContent = value > 99 ? '99+' : `${value}`;
				toggle.classList.add('has-unread');
			} else {
				count.textContent = '';
				toggle.classList.remove('has-unread');
			}
		}
	}
	private updatePageTitle(unread: number) {
		if (unread) {
			if (this.baseTitle === undefined) this.baseTitle = document.title;
			document.title = `(${unread}) ${this.baseTitle}`;
		} else if (this.baseTitle !== undefined) {
			document.title = this.baseTitle;
			this.baseTitle = undefined;
		}
	}
	private findEntityFromMessages = (id: number): FakeEntity | undefined => {
		return findEntityFromMessages(id, this.whisper) ||
			findEntityFromMessages(id, this.party) ||
			findEntityFromMessages(id, this.local);
	}
	private findEntityFromMessagesByName = (name: string): FakeEntity | undefined => {
		return findEntityFromMessagesByName(name, this.game.playerId, this.whisper) ||
			findEntityFromMessagesByName(name, this.game.playerId, this.party) ||
			findEntityFromMessagesByName(name, this.game.playerId, this.local);
	}
}

function findEntityFromMessages(id: number, messages: ChatLogMessage[]): FakeEntity | undefined {
	for (let i = messages.length - 1; i >= 0; i--) {
		if (messages[i].entityId === id) {
			return { fake: true, id, type: PONY_TYPE, name: messages[i].name, crc: messages[i].crc };
		}
	}

	return undefined;
}

function findEntityFromMessagesByName(
	name: string, playerId: number | undefined, messages: ChatLogMessage[]
): FakeEntity | undefined {
	const regex = new RegExp(`^${escapeRegExp(name)}$`, 'i');

	for (let i = messages.length - 1; i >= 0; i--) {
		const message = messages[i];

		if (message.name && message.entityId && message.entityId !== playerId && regex.test(message.name)) {
			return { fake: true, id: message.entityId, type: PONY_TYPE, name: message.name, crc: message.crc };
		}
	}

	return undefined;
}
