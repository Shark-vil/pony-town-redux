import { ChangeDetectionStrategy, Component, Input, Output, EventEmitter } from '@angular/core';
import { PonyInfo } from '../../../common/interfaces';

@Component({
	standalone: false,
	changeDetection: ChangeDetectionStrategy.Eager,
	selector: 'delete-modal',
	templateUrl: 'delete-modal.pug',
	styleUrls: ['delete-modal.scss'],
})
export class DeleteModal {
	@Input() name?: string;
	@Input() pony?: PonyInfo;
	@Output() close = new EventEmitter<void>();
	@Output() confirm = new EventEmitter<void>();
	closeModal() {
		this.close.emit();
	}
	confirmDelete() {
		this.confirm.emit();
	}
}
