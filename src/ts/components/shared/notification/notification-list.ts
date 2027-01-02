import { ChangeDetectionStrategy, Component, Input, HostListener, ElementRef } from '@angular/core';
import { Notification } from '../../../client/interfaces';
import { faBell } from '../../../client/icons';
import type { ScriptReport } from '../../../common/scriptReport';

@Component({
	standalone: false,
	changeDetection: ChangeDetectionStrategy.Eager,
	selector: 'notification-list',
	templateUrl: 'notification-list.pug',
	styleUrls: ['notification-list.scss'],
})
export class NotificationList {
	readonly bellIcon = faBell;
	private requests = 0;
	script?: ScriptReport;
	@Input() notifications!: Notification[];
	@Input() set notificationsLength(count: number) {
		if (count > this.requests) this.open = true;
		this.requests = count;
		if (!this.count) this.open = false;
	}
	@Input() set scriptReport(report: ScriptReport | undefined) {
		this.script = report;
		if (report || !this.count) this.open = !!report;
	}
	get count() {
		return this.requests + (this.script ? 1 : 0);
	}
	dismissReport() {
		this.scriptReport = undefined;
		this.element.nativeElement.querySelector('button').focus();
	}
	open = false;
	constructor(private element: ElementRef) {
	}
	@HostListener('document:click', ['$event'])
	closeOutside(event: MouseEvent) {
		if (this.open && !event.composedPath().includes(this.element.nativeElement)) this.open = false;
	}
	@HostListener('document:keydown.escape', ['$event'])
	close(event: Event) {
		if (this.open) {
			event.stopPropagation();
			this.open = false;
			if (event.composedPath().includes(this.element.nativeElement)) this.element.nativeElement.querySelector('button').focus();
		}
	}

}
