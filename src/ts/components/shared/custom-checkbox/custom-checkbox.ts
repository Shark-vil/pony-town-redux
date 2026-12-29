import { booleanAttribute, Component, ChangeDetectionStrategy, Output, Input, EventEmitter } from '@angular/core';
import { uniqueId } from 'lodash';

@Component({
	standalone: false,
	selector: 'custom-checkbox',
	templateUrl: 'custom-checkbox.pug',
	styleUrls: ['custom-checkbox.scss'],
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CustomCheckbox {
	@Input({ transform: booleanAttribute }) disabled = false;
	@Input() help = '';
	@Input({ transform: booleanAttribute }) checked = false;
	@Output() checkedChange = new EventEmitter<boolean>();
	helpId = uniqueId('custom-checkbox-help-');
}
