import { ChangeDetectionStrategy, Component, OnInit } from '@angular/core';
import { getUrl } from '../../../client/rev';
import { BASE_REPOSITORY_CREDITS, CONTRIBUTORS, Credit } from '../../../client/credits';
import { ChangelogResponse } from '../../../common/interfaces';
import { telegramLink, contactEmail, contactDiscord, version } from '../../../client/data';
import { Model } from '../../services/model';

function toCredit(credit: Credit) {
	return {
		...credit,
		background: `url(${getUrl('images/avatars.jpg')})`,
		position: `${(credit.avatarIndex % 4) * -82}px ${Math.floor(credit.avatarIndex / 4) * -82}px`,
	};
}

@Component({
	standalone: false,
	changeDetection: ChangeDetectionStrategy.Eager,
	selector: 'about',
	templateUrl: 'about.pug',
	styleUrls: ['about.scss'],
})
export class About implements OnInit {
	constructor(public model: Model) {}

	readonly baseRepositoryCredits = BASE_REPOSITORY_CREDITS.map(toCredit);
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
