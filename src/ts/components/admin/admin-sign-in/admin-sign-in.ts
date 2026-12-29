import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
	standalone: false,
	changeDetection: ChangeDetectionStrategy.Eager,
	selector: 'admin-sign-in',
	templateUrl: 'admin-sign-in.pug',
})
export class AdminSignIn {
}
