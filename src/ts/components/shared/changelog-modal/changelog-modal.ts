import { ChangeDetectionStrategy, Component, Output, EventEmitter, OnInit } from '@angular/core';
import { SettingsService } from '../../services/settingsService';
import { Model } from '../../services/model';
import { ChangelogRawEntry } from '../../../common/interfaces';
import { parseChangelogVersion } from '../../../client/changelogUtils';

@Component({
	standalone: false,
	changeDetection: ChangeDetectionStrategy.Eager,
	selector: 'changelog-modal',
	templateUrl: 'changelog-modal.pug',
	styleUrls: ['changelog-modal.scss'],
})
export class ChangelogModal implements OnInit {
	@Output() close = new EventEmitter<void>();

	readonly debug = (typeof DEVELOPMENT !== 'undefined' && (DEVELOPMENT || typeof BETA !== 'undefined' && BETA));

	alwaysShowAfterLoad = true;
	entries: ChangelogRawEntry[] = [];
	headerTitle = 'Changelog';

	constructor(
		public settingsService: SettingsService,
		public model: Model,
	) {}

	ngOnInit() {
		// Load saved preference (default to true if not set)
		this.alwaysShowAfterLoad = !this.settingsService.browser.hideChangelogModal;

		// Fetch changelog from server
		this.model.fetchChangelog().then(response => {
			this.entries = response.public;
			if (this.entries.length) {
				this.headerTitle = `Welcome to ${parseChangelogVersion(this.entries[0].version).extraTitle}!`;
			}
		}).catch(err => {
			console.error('Failed to fetch changelog:', err);
		});
	}

	closeModal() {
		this.close.emit();
	}
}
