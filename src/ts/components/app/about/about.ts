import { ChangeDetectionStrategy, Component, OnInit } from '@angular/core';
import { CONTRIBUTORS } from '../../../client/credits';
import { ChangelogResponse } from '../../../common/interfaces';
import { telegramLink, contactEmail, contactDiscord, version } from '../../../client/data';
import { Model } from '../../services/model';

@Component({
	standalone: false,
	changeDetection: ChangeDetectionStrategy.Eager,
	selector: 'about',
	templateUrl: 'about.pug',
	styleUrls: ['about.scss'],
})
export class About implements OnInit {
	constructor(public model: Model) {}

	readonly contributors = CONTRIBUTORS;
	readonly telegramLink = telegramLink;
	readonly contactEmail = contactEmail;
	readonly contactDiscord = contactDiscord;
	readonly version = version;

	changelogResponse?: ChangelogResponse;

	ngOnInit() {
		// Fetch changelog from server
		this.model.fetchChangelog().then(response => {
			this.changelogResponse = response;
		}).catch(err => {
			console.error('Failed to fetch changelog:', err);
		});
	}
}
