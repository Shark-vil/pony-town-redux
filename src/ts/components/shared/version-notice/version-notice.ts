import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { hardReload } from '../../../client/clientUtils';

@Component({
	standalone: false,
	changeDetection: ChangeDetectionStrategy.Eager,
	selector: 'version-notice',
	templateUrl: 'version-notice.pug',
	styles: ['.btn:focus-visible { outline: 2px solid white; outline-offset: 2px; }'],
})
export class VersionNotice {
	@Input() connectionFailed = false;
	reloading = false;

	reload() {
		this.reloading = true;
		hardReload();
	}
}
