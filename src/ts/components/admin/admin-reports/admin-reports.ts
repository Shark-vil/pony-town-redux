import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
	standalone: false,
	changeDetection: ChangeDetectionStrategy.Eager,
	selector: 'admin-reports',
	templateUrl: 'admin-reports.pug',
})
export class AdminReports {
}
