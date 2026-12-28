import { Component, Input, HostListener, ElementRef } from '@angular/core';
import { Notification } from '../../../common/interfaces';
import { faBell } from '../../../client/icons';

@Component({
	selector: 'notification-list',
	templateUrl: 'notification-list.pug',
	styleUrls: ['notification-list.scss'],
})
export class NotificationList {
	readonly bellIcon = faBell;
	@Input() notifications!: Notification[];
	@Input() set notificationsLength(count: number) {
		if (!count || count > this.count) this.open = count > 0;
		this.count = count;
	}
	count = 0;
	open = false;
	constructor(private element: ElementRef) {
	}
	@HostListener('document:click', ['$event'])
	closeOutside(event: MouseEvent) {
		if (this.open && !event.composedPath().includes(this.element.nativeElement)) this.open = false;
	}
	@HostListener('document:keydown.escape', ['$event'])
	close(event: KeyboardEvent) {
		if (this.open) {
			event.stopPropagation();
			this.open = false;
			this.element.nativeElement.querySelector('button').focus();
		}
	}

}
