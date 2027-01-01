import { CookieChoices } from '../services/cookieChoices';
import { ChangeDetectionStrategy, Component, OnInit, OnDestroy, DoCheck, HostListener, ViewChild, ElementRef, TemplateRef } from '@angular/core';
import { Router, NavigationEnd, ActivatedRoute } from '@angular/router';
import { TooltipConfig } from 'ngx-bootstrap/tooltip';
import { PopoverConfig } from 'ngx-bootstrap/popover';
import { BsModalRef, BsModalService } from 'ngx-bootstrap/modal';
import { Subscription } from 'rxjs';
import { GameService } from '../services/gameService';
import { Model, Friend } from '../services/model';
import { version, host, contactEmail, twitterLink, discordLink, copyrightName, contactDiscord, telegramLink } from '../../client/data';
import { PonyTownGame } from '../../client/game';
import type { UiEvent } from '../../common/logicUi';
import { currentUiPanel, sendUiEvent, watchUiPanel } from '../../client/logicUiMode';
import { playerStatuses } from '../../client/status';
import { faTwitter, faPatreon, faDiscord, faEnvelope, faCog, faHome, faInfoCircle, faHorseHead, faQuestionCircle } from '../../client/icons';
import { PlayerStatus, EntityPlayerState, OAuthProvider, Action } from '../../common/interfaces';
import { Entity, FakeEntity, Pony } from '../../client/interfaces';
import { registerServiceWorker, isBrowserOutdated, checkIframeKey, initLoader } from '../../client/clientUtils';
import { ErrorReporter } from '../services/errorReporter';
import { SECOND, PONY_TYPE } from '../../common/constants';
import { MIN_SCALE, MAX_SCALE } from '../../client/constants';
import { ChatBox } from '../shared/chat-box/chat-box';
import { ChatLogMessage } from '../shared/chat-log/chat-log';
import { isPony } from '../../client/pony';
import { findEntityById } from '../../client/worldMap';
import { isSelected } from '../../client/gameUtils';
import { AgDragEvent } from '../shared/directives/agDrag';

interface Tier4Profile {
	id: number;
	pony: Pony;
	x: number;
	y: number;
}

function findPonyById(map: any, id: number): any {
	return map.entities.find((e: any) => e.id === id && e.type === PONY_TYPE);
}

export function tooltipConfig() {
	return Object.assign(new TooltipConfig(), { container: 'body' });
}

export function popoverConfig() {
	return Object.assign(new PopoverConfig(), { container: 'body' });
}

@Component({
	standalone: false,
	changeDetection: ChangeDetectionStrategy.Eager,
	selector: 'pony-town-app',
	templateUrl: 'app.pug',
	styleUrls: ['app.scss'],
	providers: [
		{ provide: TooltipConfig, useFactory: tooltipConfig },
		{ provide: PopoverConfig, useFactory: popoverConfig },
	]
})
export class App implements OnInit, OnDestroy, DoCheck {
	@ViewChild('announcer', { static: true }) announcer!: ElementRef;
	@ViewChild('announcerText', { static: true }) announcerText!: ElementRef;
	@ViewChild('reloadModal', { static: true }) reloadModal!: TemplateRef<any>;
	@ViewChild('signInModal', { static: true }) signInModal!: TemplateRef<any>;
	@ViewChild('changelogModal', { static: true }) changelogModal!: TemplateRef<any>;
	@ViewChild('gameCharacterModal', { static: true }) gameCharacterModal!: TemplateRef<any>;
	changelogModalRef?: BsModalRef;
	gameCharacterModalRef?: BsModalRef;
	readonly version = version;
	readonly minScale = MIN_SCALE;
	readonly maxScale = MAX_SCALE;
	readonly date = new Date();
	readonly statuses = playerStatuses;
	get currentStatus() {
		const player = this.game.player;
		const afk = player && (player.playerState & EntityPlayerState.Afk);
		return playerStatuses[afk ? PlayerStatus.Away : this.game.settings.account.status || PlayerStatus.Online];
	}
	setStatus(status: PlayerStatus) {
		const settings = this.game.settings;
		settings.saveAccountSettings({ ...settings.account, status }, true);
	}
	readonly emailIcon = faEnvelope;
	readonly twitterIcon = faTwitter;
	readonly patreonIcon = faPatreon;
	readonly discordIcon = faDiscord;
	readonly cogIcon = faCog;
	readonly homeIcon = faHome;
	readonly helpIcon = faQuestionCircle;
	readonly aboutIcon = faInfoCircle;
	readonly charactersIcon = faHorseHead;
	// readonly telegramIcon = faTelegram;
	readonly contactEmail = contactEmail;
	readonly contactDiscord = contactDiscord;
	readonly discordLink = discordLink;
	readonly twitterLink = twitterLink;
	readonly telegramLink = telegramLink;
	readonly copyright = copyrightName;
	private url = location.pathname;
	private reloadModalRef?: BsModalRef;
	private reloadInterval?: any;
	private subscriptions: Subscription[] = [];
	private unwatchUi?: () => void;
	private announcerTimeout?: any;
	private lastSelectedId = 0;
	private appliedBackgroundPowerSave?: boolean;
	private dragStartByProfileId = new Map<number, { x: number; y: number; }>();
	private documentMouseDownCapture = (event: MouseEvent) => this.onOutsideProfileMouseDown(event);
	private playButtonClick = (event: MouseEvent) => {
		if (!event.isTrusted || !this.game.uiSoundsEnabled || !(event.target instanceof Element)) return;
		const button = event.target.closest('button, [role="button"], a.btn[href]');
		if (button && !button.matches(':disabled, [aria-disabled="true"], [data-no-click-sound]')) {
			this.game.playEffect('click');
		}
	}
	tier4Profiles: Tier4Profile[] = [];
	constructor(
		public cookies: CookieChoices,
		private modalService: BsModalService,
		private gameService: GameService,
		private model: Model,
		readonly game: PonyTownGame,
		private router: Router,
		private activatedRoute: ActivatedRoute,
		private errorReporter: ErrorReporter,
	) {
	}
	get canInstall() {
		return false;
	}
	get loading() {
		return this.model.loading;
	}
	get account() {
		return this.model.account;
	}
	get isMod() {
		return this.model.isMod;
	}
	get notifications() {
		return this.game.notifications;
	}
	get selected() {
		return this.gameService.selected;
	}
	get playing() {
		return this.gameService.playing;
	}
	get canBuild() {
		return this.game.canBuild;
	}
	get minimap() {
		return this.game.minimap;
	}
	get showActionBar() {
		return this.playing;
	}
	get canUseTier4Profiles() {
		return this.model.supporter >= 4;
	}
	gameUi = currentUiPanel();
	get modePanel() {
		return this.game.socket?.client?.modes.channel?.panel;
	}
	sendUiAction(event: UiEvent) {
		const channel = this.game.socket?.client?.modes.channel;
		if (!channel || !this.gameUi) return;
		try {
			sendUiEvent(channel, event.element, event.value, event.generation);
		} catch {
			// Busy or closed channel: the next server snapshot restores the panel.
		}
	}
	get editingActions() {
		return this.game.editingActions;
	}
	ngOnInit() {
		this.unwatchUi = watchUiPanel(panel => this.gameUi = panel);
		if (this.cookies.analyticsAvailable) {
			this.subscriptions.push(this.router.events.subscribe(event => {
				if (typeof ga !== 'undefined' && event instanceof NavigationEnd && this.url !== event.url) {
					ga('set', 'page', this.url = event.url);
					ga('send', 'pageview');
				}
			}));
		}

		if (isBrowserOutdated) {
			this.errorReporter.disable();
		}

		if (!DEVELOPMENT) {
			registerServiceWorker(`${host}sw.js`, () => {
				this.model.updating = true;
				setTimeout(() => {
					this.model.updatingTakesLongTime = true;
				}, 20 * SECOND);
			});
		}

		initLoader();

		this.subscriptions.push(this.game.announcements.subscribe(message => {
			const announcer = this.announcer.nativeElement as HTMLElement;
			const announcerText = this.announcerText.nativeElement as HTMLElement;
			announcerText.textContent = message;
			announcer.classList.add('show');

			if (this.announcerTimeout !== undefined) {
				clearTimeout(this.announcerTimeout);
			}

			this.announcerTimeout = setTimeout(() => {
				announcer.classList.remove('show');
				announcerText.textContent = '';
			}, 3000);
		}));

		this.activatedRoute.queryParams.subscribe(({ error, merged, alert }) => {
			this.model.authError = error;
			this.model.accountAlert = alert;
			this.model.mergedAccount = !!merged;
		});

		this.subscriptions.push(this.model.protectionErrors.subscribe(() => {
			this.openReloadModal();
		}));

		this.subscriptions.push(this.game.onOpenGameCharacter.subscribe(() => {
			if (!document.body.classList.contains('modal-open')) {
				this.openGameCharacterModal();
			}
		}));

		document.addEventListener('mousedown', this.documentMouseDownCapture, true);
		document.addEventListener('click', this.playButtonClick, true);
	}
	ngDoCheck() {
		this.syncBackgroundModeClass();
		this.syncTier4Profiles();
	}
	ngOnDestroy() {
		document.removeEventListener('mousedown', this.documentMouseDownCapture, true);
		document.removeEventListener('click', this.playButtonClick, true);
		this.subscriptions.forEach(s => s.unsubscribe());
		this.unwatchUi?.();
	}
	trackByTier4Profile(_index: number, profile: Tier4Profile) {
		return profile.id;
	}
	isTier4ProfileDragging(profileId: number) {
		return this.dragStartByProfileId.has(profileId);
	}
	onTier4ProfileDrag(profileId: number, { type, dx, dy }: AgDragEvent) {
		const index = this.tier4Profiles.findIndex(p => p.id === profileId);

		if (index === -1) return;

		const profile = this.tier4Profiles[index];

		if (type === 'start') {
			this.dragStartByProfileId.set(profileId, { x: profile.x, y: profile.y });
			return;
		}

		const start = this.dragStartByProfileId.get(profileId);
		if (!start) return;

		const width = 430;
		const height = 110;
		const maxX = Math.max(10, window.innerWidth - width - 10);
		const maxY = Math.max(10, window.innerHeight - height - 10);
		profile.x = Math.min(maxX, Math.max(10, start.x + dx));
		profile.y = Math.min(maxY, Math.max(10, start.y + dy));

		if (type === 'end') {
			this.dragStartByProfileId.delete(profileId);
		}
	}
	private syncTier4Profiles() {
		if (!this.playing || !this.canUseTier4Profiles) {
			if (this.tier4Profiles.length) this.tier4Profiles = [];
			this.dragStartByProfileId.clear();
			this.lastSelectedId = 0;
			return;
		}

		const selected = this.selected;
		const selectedId = selected ? selected.id : 0;

		if (!selectedId && this.lastSelectedId && this.tier4Profiles.length) {
			this.closeOneTier4Profile();
		}

		if (selected && selectedId && selectedId !== this.lastSelectedId) {
			this.addOrMoveTier4Profile(selected as Pony);
		}

		this.lastSelectedId = selectedId;

		this.tier4Profiles = this.tier4Profiles.map(profile => {
			const current = findEntityById(this.game.map, profile.id);

			if (current) {
				const pony = current as Pony as any;
				if (pony.offline) {
					delete pony.offline;
				}
				if (pony.options && pony.options.offline) {
					delete pony.options.offline;
				}
				return { ...profile, pony: pony as Pony };
			}

			const offlinePony = { ...(profile.pony as any), offline: true } as Pony;
			return { ...profile, pony: offlinePony };
		});
	}
	private addOrMoveTier4Profile(pony: Pony) {
		const existingIndex = this.tier4Profiles.findIndex(p => p.id === pony.id);

		if (existingIndex !== -1) {
			const [existing] = this.tier4Profiles.splice(existingIndex, 1);
			existing.pony = pony;
			this.tier4Profiles.unshift(existing);
			return;
		}

		const offset = this.tier4Profiles.length;
		this.tier4Profiles.unshift({
			id: pony.id,
			pony,
			x: 10 + (offset * 24),
			y: 10 + (offset * 24),
		});

		if (this.tier4Profiles.length > 3) {
			const removed = this.tier4Profiles.pop();
			if (removed) {
				this.dragStartByProfileId.delete(removed.id);
			}
		}
	}

	private syncBackgroundModeClass() {
		const account = this.model.account;
		const settings = account && account.settings;
		const powerSaveMode = !settings || settings.powerSaveModeInBackground !== false;

		if (this.appliedBackgroundPowerSave === powerSaveMode) return;

		document.body.classList.toggle('background-style-new', !powerSaveMode);
		this.appliedBackgroundPowerSave = powerSaveMode;
	}
	private closeOneTier4Profile() {
		const removed = this.tier4Profiles.pop();
		if (removed) {
			this.dragStartByProfileId.delete(removed.id);
		}
	}
	private onOutsideProfileMouseDown(event: MouseEvent) {
		if (!this.playing || !this.canUseTier4Profiles || this.selected || !this.tier4Profiles.length) {
			return;
		}

		let target = event.target as Node | null;

		if (target && target.nodeType !== Node.ELEMENT_NODE) {
			target = target.parentNode;
		}

		const element = target as Element | null;
		if (!target) {
			return;
		}

		if (element && element.closest('.pony-box-floating')) {
			return;
		}

		this.closeOneTier4Profile();
	}
	@HostListener('window:focus')
	focus() {
		this.model.verifyAccount();
	}
	signIn(provider: OAuthProvider) {
		this.model.signIn(provider);
	}
	signOut() {
		this.model.signOut();
	}
	openReloadModal() {
		if (!this.reloadModalRef) {
			this.reloadModalRef = this.modalService.show(
				this.reloadModal, { class: 'modal-lg', ignoreBackdropClick: true, keyboard: false });

			this.reloadInterval = setInterval(() => {
				if (checkIframeKey('reload-frame', 'gep84r9jshge4g')) {
					this.cancelReloadModal();
				}
			}, 500);
		}
	}
	cancelReloadModal() {
		if (this.reloadModalRef) {
			this.reloadModalRef.hide();
			this.reloadModalRef = undefined;
		}

		clearInterval(this.reloadInterval);
	}

	showCookies() {
		this.cookies.restore();
		this.cookies.visible = this.cookies.settings = true;
		setTimeout(() => {
			const button = document.querySelector<HTMLElement>('[aria-labelledby="cookie-title"] button');
			if (button) button.focus();
		});
	}
	openChangelog() {
		if (this.changelogModalRef) {
			this.changelogModalRef.hide();
			this.changelogModalRef = undefined;
		}
		this.changelogModalRef = this.modalService.show(this.changelogModal, { class: 'modal-lg' });
		const refAny: any = this.changelogModalRef as any;
		if (refAny && refAny.onHidden && refAny.onHidden.subscribe) {
			refAny.onHidden.subscribe(() => {
				this.changelogModalRef = undefined;
			});
		}
	}
	chatLogNameClick(chatBox: ChatBox, message: ChatLogMessage) {
		if (!message.entityId) {
			return;
		}

		let entity = findEntityById(this.game.map, message.entityId);

		if (entity && (!isPony(entity) || entity === this.game.player)) {
			return;
		}

		if (!entity) {
			entity = { fake: true, type: PONY_TYPE, id: message.entityId, name: message.name } as FakeEntity as any;
		}

		if (isSelected(this.game, message.entityId)) {
			this.game.whisperTo = entity;
			chatBox.setChatType('whisper');
		} else {
			this.game.select(entity as Pony);
		}
	}
	messageToFriend(chatBox: ChatBox, friend: Friend) {
		if (friend.entityId) {
			const entity: any = { id: friend.entityId, name: friend.actualName || 'unknown' };
			this.messageToPony(chatBox, entity);
		}
	}
	messageToPony(chatBox: ChatBox, pony: Entity) {
		setTimeout(() => {
			this.game.whisperTo = pony;
			chatBox.setChatType('whisper');
		});
	}
	openGameCharacterModal() {
		if (this.gameCharacterModalRef) {
			this.gameCharacterModalRef.hide();
			this.gameCharacterModalRef = undefined;
		}
		this.gameCharacterModalRef = this.modalService.show(
			this.gameCharacterModal, { class: 'modal-xl', ignoreBackdropClick: false });
		const refAny: any = this.gameCharacterModalRef as any;
		const clearRef = () => { this.gameCharacterModalRef = undefined; };
		if (refAny) {
			if (refAny.onHide && refAny.onHide.subscribe) {
				refAny.onHide.subscribe(clearRef);
			} else if (refAny.onHidden && refAny.onHidden.subscribe) {
				refAny.onHidden.subscribe(clearRef);
			}
		}
	}
	playAndSwapCharacter() {
		const pony = this.model.pony;
		if (!pony) return;
		this.model.savePony(pony)
			.then(newPony => {
				const id = (newPony && newPony.id) || pony.id;
				if (id) {
					this.game.send(server => server.actionParam(Action.SwapCharacter, id));
					if (newPony) {
						newPony.lastUsed = (new Date()).toISOString();
					}
					this.model.sortPonies();
				}
				if (this.gameCharacterModalRef) {
					this.gameCharacterModalRef.hide();
				}
			})
			.catch((e: Error) => {
				console.error('Failed to save pony:', e);
			});
	}
	openProfile(friend: Friend) {
		if (friend.entityId) {
			const pony = findPonyById(this.game.map, friend.entityId);
			if (pony) {
				this.game.select(pony);
				return;
			}
		}
		const fakePony = {
			fake: true, type: PONY_TYPE, id: friend.entityId || 0, name: friend.actualName,
			offline: !friend.online, playerState: (friend.presence || 0) << 4,
		} as any;
		this.game.select(fakePony);
	}
}
