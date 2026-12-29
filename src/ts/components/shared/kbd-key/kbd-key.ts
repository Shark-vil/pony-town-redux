import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

@Component({
	standalone: false,
	changeDetection: ChangeDetectionStrategy.Eager,
	selector: 'kbd-key',
	templateUrl: 'kbd-key.pug',
})
export class KbdKey {
	@Input() title?: string;
}
