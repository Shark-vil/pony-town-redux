import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { PlayerAction, NotificationFlags, EntityPlayerState } from '../../../common/interfaces';
import { Notification } from '../../../client/interfaces';
import { PonyTownGame } from '../../../client/game';
import { hasFlag, setFlag } from '../../../common/utils';
import { faBan } from '../../../client/icons';
import { getPaletteInfo } from '../../../client/pony';

@Component({
	standalone: false,
	changeDetection: ChangeDetectionStrategy.Eager,
	selector: 'notification-item',
	templateUrl: 'notification-item.pug',
	styleUrls: ['notification-item.scss'],
})
export class NotificationItem {
	readonly banIcon = faBan;
	@Input() notification!: Notification;
	constructor(private game: PonyTownGame) {
	}
	get okButton() {
		return hasFlag(this.notification.flags, NotificationFlags.Ok);
	}
	get yesButton() {
		return hasFlag(this.notification.flags, NotificationFlags.Yes);
	}
	get acceptButton() {
		return hasFlag(this.notification.flags, NotificationFlags.Accept);
	}
	get noButton() {
		return hasFlag(this.notification.flags, NotificationFlags.No);
	}
	get rejectButton() {
		return hasFlag(this.notification.flags, NotificationFlags.Reject);
	}
	get ignoreButton() {
		return hasFlag(this.notification.flags, NotificationFlags.Ignore);
	}
	get paletteInfo() {
		return getPaletteInfo(this.notification.pony);
	}
	accept() {
		this.game.send(server => server.acceptNotification(this.notification.id));
	}
	reject() {
		this.game.send(server => server.rejectNotification(this.notification.id));
	}
	ignore() {
		this.reject();

		const pony = this.notification.pony;

		if (this.notification.entityId && pony !== this.game.player) {
			this.game.send(server => server.playerAction(this.notification.entityId, PlayerAction.Ignore, undefined));
			if (pony.id === this.notification.entityId) pony.playerState = setFlag(pony.playerState, EntityPlayerState.Ignored, true);
		}
	}
}
