import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { PartyMember } from '../../../client/interfaces';
import { PonyTownGame } from '../../../client/game';
import { partyLeaderIcon, offlineIcon } from '../../../client/icons';
import { getPaletteInfo } from '../../../client/pony';

@Component({
	standalone: false,
	changeDetection: ChangeDetectionStrategy.Eager,
	selector: 'party-box',
	templateUrl: 'party-box.pug',
	styleUrls: ['party-box.scss'],
})
export class PartyBox {
	readonly leaderIcon = partyLeaderIcon;
	readonly offlineIcon = offlineIcon;
	@Input() member!: PartyMember;
	constructor(private game: PonyTownGame) {
	}
	get paletteInfo() {
		return this.member.pony && getPaletteInfo(this.member.pony);
	}
	click() {
		this.game.select(this.member.pony);
	}
}
