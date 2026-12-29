import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import type { IconProp } from '@fortawesome/fontawesome-svg-core';

@Component({
	standalone: false,
	changeDetection: ChangeDetectionStrategy.Eager,
	selector: 'menu-item',
	templateUrl: 'menu-item.pug',
	styleUrls: ['menu-item.scss'],
})
export class MenuItem {
	@Input() route: any;
	@Input() name?: string;
	@Input({ required: true }) icon!: IconProp;
}
