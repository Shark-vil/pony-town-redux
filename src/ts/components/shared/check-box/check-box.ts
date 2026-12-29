import { booleanAttribute, Component, Input, Output, EventEmitter, ChangeDetectionStrategy } from '@angular/core';
import { faCheck } from '../../../client/icons';

@Component({
	standalone: false,
	selector: 'check-box',
	templateUrl: 'check-box.pug',
	styleUrls: ['check-box.scss'],
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CheckBox {
	@Input() icon = faCheck;
	@Input() label?: string;
	@Input({ transform: booleanAttribute }) disabled = false;
	@Input({ transform: booleanAttribute }) checked = false;
	@Output() checkedChange = new EventEmitter<boolean>();
	toggle() {
		if (!this.disabled) {
			this.checked = !this.checked;
			this.checkedChange.emit(this.checked);
		}
	}
}
