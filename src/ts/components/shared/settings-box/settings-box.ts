import { ChangeDetectionStrategy, Component, HostListener, OnInit, OnDestroy, NgZone, ViewChild, TemplateRef, ElementRef } from '@angular/core';
import { isGameShortcut } from '../../../client/htmlUtils';
import { BsModalService, BsModalRef } from 'ngx-bootstrap/modal';
import { distinctUntilChanged } from 'rxjs/operators';
import { Subscription, interval } from 'rxjs';
import { Action } from '../../../common/interfaces';
import { MIN_SCALE, MAX_SCALE } from '../../../client/constants';
import { GameService } from '../../services/gameService';
import { Model } from '../../services/model';
import { PonyTownGame } from '../../../client/game';
import { isMobile } from '../../../client/data';
import { Dropdown } from '../directives/dropdown';
import {
	faCog, faSignOutAlt, faVolumeOff, faVolumeUp, faVolumeDown, faPlus, faMinus,
	faStepForward, faPause, faPlay, faChevronUp, faChevronDown
} from '../../../client/icons';
import { SettingsService } from '../../services/settingsService';
import { Audio } from '../../services/audio';

@Component({
	standalone: false,
	changeDetection: ChangeDetectionStrategy.Eager,
	selector: 'settings-box',
	templateUrl: 'settings-box.pug',
	styleUrls: ['settings-box.scss'],
})
export class SettingsBox implements OnInit, OnDestroy {
	readonly cogIcon = faCog;
	readonly signOutIcon = faSignOutAlt;
	readonly volumeOffIcon = faVolumeOff;
	readonly volumeDownIcon = faVolumeDown;
	readonly volumeUpIcon = faVolumeUp;
	readonly plusIcon = faPlus;
	readonly minusIcon = faMinus;
	readonly backwardIcon = faStepForward;
	readonly pauseIcon = faPause;
	readonly playIcon = faPlay;
	readonly forwardIcon = faStepForward;
	readonly chevronUpIcon = faChevronUp;
	readonly chevronDownIcon = faChevronDown;

	modalRef?: BsModalRef;
	time?: string;
	readonly scaleOptions = { min: MIN_SCALE, max: MAX_SCALE };
	musicExpanded = false;
	visualizerBars = [0, 0, 0, 0, 0];
	private updateSubscription?: Subscription;
	private modalLifecycleSubscription?: Subscription;
	private lastModalState?: boolean;

	@ViewChild('dropdown', { static: true }) dropdown!: Dropdown;
	@ViewChild('settingsButton', { static: true }) settingsButton!: ElementRef<HTMLButtonElement>;
	@ViewChild('mapEditorModal', { static: true }) mapEditorModal!: TemplateRef<any>;
	@ViewChild('actionsModal', { static: true }) actionsModal!: TemplateRef<any>;
	@ViewChild('settingsModal', { static: true }) settingsModal!: TemplateRef<any>;
	@ViewChild('invitesModal', { static: true }) invitesModal!: TemplateRef<any>;
	@ViewChild('toyModal', { static: true }) toyModal!: TemplateRef<any>;
	@ViewChild('testModal', { static: true }) testModal!: TemplateRef<any>;
	private subscription?: Subscription;
	constructor(
		private model: Model,
		private modalService: BsModalService,
		private settingsService: SettingsService,
		private gameService: GameService,
		private game: PonyTownGame,
		private audio: Audio,
		private zone: NgZone,
	) {
	}
	get scale() {
		return this.game.scale;
	}
	get volume() {
		return this.game.volume;
	}
	set volume(value: number) {
		this.settingsService.browser.volume = value;
		this.settingsService.saveBrowserSettings();
		this.audio.setVolume(value);
	}
	get server() {
		return this.gameService.server && this.gameService.server.name || '';
	}
	get settings() {
		return this.model.account && this.model.account.settings || {};
	}
	get isMobile() {
		return isMobile;
	}
	get seeThroughButtonText() {
		const label = this.settings.seeThroughObjects ? 'Hide obstacles' : 'Show obstacles';
		return !this.isMobile ? `${label} (F4)` : label;
	}
	get disableUIButtonText() {
		const label = this.settings.disableUI ? 'Enable UI' : 'Disable UI';
		return !this.isMobile ? `${label} (F6)` : label;
	}
	get testModalButtonText() {
		return !this.isMobile ? 'Test modal (F5)' : 'Test modal';
	}
	get track() {
		return this.game.audio.trackName;
	}
	get trackProgress() {
		return this.audio.progress;
	}
	get trackCurrentTime() {
		return this.formatTime(this.audio.currentTime);
	}
	get trackDuration() {
		return this.formatTime(this.audio.duration);
	}
	get isPlaying() {
		return this.audio.isPlaying;
	}
	get canSkipTrack() {
		return this.audio.canSkip;
	}
	get volumeIcon() {
		return this.volume === 0 ? this.volumeOffIcon : (this.volume < 50 ? this.volumeDownIcon : this.volumeUpIcon);
	}
	get volumeLabel() {
		return this.volume === 0 ? 'Unmute music' : 'Mute music';
	}
	get isMod() {
		return this.model.isMod;
	}
	get tools() {
		return this.game.ownerTools;
	}
	restoreAdmin() {
		if (this.tools && this.tools.player) this.tools.run({ action: 'mode', mode: 'admin' });
	}
	get hasInvites() {
		return this.isMod; // TEMP
	}
	ngOnInit() {
		this.subscription = this.game.onOpenTestModal.subscribe(() => {
			if (!document.body.classList.contains('modal-open')) {
				this.zone.run(() => this.openTestModal());
			}
		});

		this.subscription.add(this.game.onClock
			.pipe(
				distinctUntilChanged(),
			)
			.subscribe(text => {
				const worldState = this.game.worldState;
				let displayTime = text;

				const env = this.game.map.state.environment;
				if (worldState && !(env && env.time)) {
					if (worldState.timeFrozen) {
						if (worldState.frozenHour !== undefined) {
							const dayStart = 4.75;
							const dayEnd = 20.25;
							const hour = worldState.frozenHour;
							if (hour > dayStart && hour <= dayEnd) {
								displayTime = 'Eternal day';
							} else {
								displayTime = 'Eternal night';
							}
						} else {
							displayTime = `${text} (freezed)`;
						}
					} else if (worldState.timeSpeed && worldState.timeSpeed !== 1.0) {
						displayTime = `${text} (speed x${worldState.timeSpeed.toFixed(1)})`;
					}
				}

				if (this.dropdown.isOpen) {
					this.zone.run(() => this.time = displayTime);
				} else {
					this.time = displayTime;
				}
			}));

		this.updateSubscription = interval(100).subscribe(() => {
			this.updateVisualizerBars();
			this.syncModalStateFromDom();
		});
	}
	ngOnDestroy() {
		this.subscription && this.subscription.unsubscribe();
		this.updateSubscription && this.updateSubscription.unsubscribe();
		this.modalLifecycleSubscription && this.modalLifecycleSubscription.unsubscribe();
		this.setPlayerModalState(false);
	}
	toggleVolume() {
		this.volume = this.volume === 0 ? 50 : 0;
	}
	volumeStarted() {
		this.game.audio.forcePlay();
	}
	nextTrack() {
		this.audio.playNextTrack();
	}
	previousTrack() {
		this.audio.playPreviousTrack();
	}
	togglePausePlay() {
		if (this.isPlaying) {
			this.audio.pause();
		} else {
			this.audio.play();
		}
	}
	toggleMusicExpanded() {
		this.musicExpanded = !this.musicExpanded;
	}
	updateVisualizerBars() {
		const progress = this.audio.progress;
		this.visualizerBars = this.visualizerBars.map(() => Math.random() * (progress / 100 + 0.5));
	}
	formatTime(seconds: number): string {
		if (isNaN(seconds) || !isFinite(seconds)) {
			return '0:00';
		}
		const mins = Math.floor(seconds / 60);
		const secs = Math.floor(seconds % 60);
		return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
	}
	leave() {
		this.gameService.leave('From settings dropdown');
		this.dropdown.close();
	}
	zoomOut() {
		this.game.zoomOut();
	}
	zoomIn() {
		this.game.zoomIn();
	}
	unhideAllHiddenPlayers() {
		this.game.send(server => server.action(Action.UnhideAllHiddenPlayers));
		this.dropdown.close();
	}
	toggleSeeThrough() {
		this.settings.seeThroughObjects = !this.settings.seeThroughObjects;
		this.settingsService.saveAccountSettings(this.settings);
		const message = this.settings.seeThroughObjects
			? 'Включён показ сквозь объекты'
			: 'Отключён показ сквозь объекты';
		this.game.announcements.next(message);
		this.dropdown.close();
	}
	toggleDisableUI() {
		this.settings.disableUI = !this.settings.disableUI;
		this.settingsService.saveAccountSettings(this.settings);
		const message = this.settings.disableUI
			? 'Отключён интерфейс'
			: 'Включён интерфейс';
		this.game.announcements.next(message);
		this.dropdown.close();
	}
	get canEditMap() {
		return this.game.mapEditorAccess.value?.edit;
	}
	get armory() {
		return this.game.socket?.client?.modes?.channel?.armory;
	}
	openArmory() {
		this.armory?.();
		this.dropdown.close();
	}
	openMapEditor() {
		if (!this.canEditMap) return;
		this.openModal(this.mapEditorModal);
		this.dropdown.close();
	}
	openModal(template: TemplateRef<any>) {
		this.modalRef = this.modalService.show(template, {
			ignoreBackdropClick: true, ...(template === this.mapEditorModal ? { class: 'map-editor-dialog', keyboard: false } : {}),
		});
		this.setPlayerModalState(true);

		this.modalLifecycleSubscription && this.modalLifecycleSubscription.unsubscribe();
		const onHidden: any = this.modalRef && (this.modalRef as any).onHidden;
		if (onHidden && onHidden.subscribe) {
			this.modalLifecycleSubscription = onHidden.subscribe(() => {
				this.setPlayerModalState(false);
				if (template === this.mapEditorModal) this.settingsButton.nativeElement.focus();
			});
		}
	}
	private setPlayerModalState(value: boolean) {
		if (this.lastModalState === value) {
			return;
		}

		this.lastModalState = value;
		this.game.send(server => server.actionParam(Action.ModalState, value));
		const player = this.game.player as any;

		if (!player) {
			return;
		}

		if (!player.options) {
			player.options = {};
		}

		player.inModal = value;
		player.options.modal = value;

		const selected = this.game.selected as any;
		if (selected && selected.id === player.id) {
			if (!selected.options) {
				selected.options = {};
			}
			selected.inModal = value;
			selected.options.modal = value;
		}
	}
	private syncModalStateFromDom() {
		this.setPlayerModalState(document.body.classList.contains('modal-open'));
	}
	settingsTab = 0;
	openSettings(page?: 'chat') {
		this.settingsTab = page === 'chat' ? 2 : 0;
		this.openModal(this.settingsModal);
		this.dropdown.close();
	}
	openActions() {
		this.openModal(this.actionsModal);
		this.dropdown.close();
	}
	openInvites() {
		if (BETA) {
			this.openModal(this.invitesModal);
			this.dropdown.close();
		}
	}
	openToys() {
		this.openModal(this.toyModal);
		this.dropdown.close();
	}
	openTestModal() {
		this.openModal(this.testModal);
		this.dropdown.close();
	}
	@HostListener('document:keydown', ['$event'])
	editorShortcut(event: KeyboardEvent, gear = false) {
		if (event.code === 'Backquote' && this.tools && this.tools.player && !event.repeat && (gear || isGameShortcut(event))) {
			event.preventDefault();
			this.restoreAdmin();
		}
		if (event.code === 'KeyJ' && !event.repeat && this.gameService.playing && !this.game.editingActions && isGameShortcut(event)) {
			event.preventDefault();
			this.openGameCharacter();
		}
	}
	openGameCharacter() {
		this.game.onOpenGameCharacter.next();
		this.dropdown.close();
	}
}
