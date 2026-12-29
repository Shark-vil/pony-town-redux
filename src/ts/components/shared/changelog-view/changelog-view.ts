import { ChangeDetectionStrategy, Component, Input, OnChanges } from '@angular/core';
import { ChangelogRawEntry } from '../../../common/interfaces';
import { ChangelogSeasonGroup, ChangelogParsedEntry, buildSeasonGroups } from '../../../client/changelogUtils';

@Component({
	standalone: false,
	changeDetection: ChangeDetectionStrategy.Eager,
	selector: 'changelog-view',
	templateUrl: 'changelog-view.pug',
	styleUrls: ['changelog-view.scss'],
})
export class ChangelogView implements OnChanges {
	@Input() rawEntries: ChangelogRawEntry[] = [];

	seasonGroups: ChangelogSeasonGroup[] = [];
	showAll = false;
	revealedPrevious = 0;

	ngOnChanges() {
		this.seasonGroups = buildSeasonGroups(this.rawEntries);
		this.showAll = false;
		this.revealedPrevious = 0;
	}

	get hiddenEntries() {
		const hidden: ChangelogParsedEntry[] = [];
		for (const season of this.seasonGroups) {
			season.patches.forEach(patch => {
				if (patch.hiddenIndex !== undefined && patch.hiddenIndex >= 0) {
					hidden.push(patch);
				}
			});
		}
		return hidden;
	}

	get canShowPrevious() {
		return this.revealedPrevious < this.hiddenEntries.length;
	}

	get canShowAll() {
		return !this.showAll && this.hiddenEntries.length > 0;
	}

	showPreviousPatch() {
		if (!this.canShowPrevious) {
			return;
		}

		this.revealedPrevious += 1;
	}

	showAllPatches() {
		this.showAll = true;
	}

	isPatchVisible(patch: ChangelogParsedEntry) {
		if (patch.hiddenIndex === undefined) {
			return true;
		}

		if (this.showAll) {
			return true;
		}

		return patch.hiddenIndex < this.revealedPrevious;
	}
}
