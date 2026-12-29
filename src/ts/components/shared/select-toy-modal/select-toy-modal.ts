import { ChangeDetectionStrategy, Component, Output, EventEmitter } from '@angular/core';
import { Model } from '../../services/model';
import { Action } from '../../../common/interfaces';
import { ColorExtra, Palette } from '../../../graphics/interfaces';
import { toyAccessories } from '../../../client/ponyUtils';
import { toPalette } from '../../../client/ponyPalette';
import { getToySprite } from '../../../client/ponyDraw';
import { PonyTownGame } from '../../../client/game';

const labels = ['', '', 'Hat', 'Snowpony', 'Snowpony', 'Bell', 'Gift', 'Mistletoe', 'Teddy', 'Teddy',
	'Spider', 'Christmas tree', 'Deer', 'Candy horns', 'Star', 'Halo', 'Deer', 'Cookie'];

@Component({
	standalone: false,
	changeDetection: ChangeDetectionStrategy.Eager,
	selector: 'select-toy-modal',
	templateUrl: 'select-toy-modal.pug',
	styleUrls: ['select-toy-modal.scss'],
})
export class SelectToyModal {
	@Output() close = new EventEmitter<void>();
	readonly toys: { id: number; label: string; icon?: ColorExtra; palette: Palette }[] = [];
	results = this.toys;
	readonly previewPony = this.model.pony.ponyInfo && toPalette(this.model.pony.ponyInfo, this.game.paletteManager);
	selectedToy = this.game.player && this.game.player.toy || 0;

	constructor(private model: Model, private game: PonyTownGame) {
		for (let id = 1; id <= 32; id++) {
			const sprite = getToySprite(id);
			if (!sprite) continue;
			const set = toyAccessories[sprite.type];
			this.toys.push({ id, label: labels[sprite.type] || 'Toy', icon: set && set[sprite.pattern], palette: sprite.palette });
		}
	}
	filter(value: string) {
		const query = value.trim().toLowerCase();
		this.results = this.toys.filter(t => ('toy ' + t.id + ' ' + t.label.toLowerCase()).includes(query) || '#' + t.id === query);
	}
	isCollected(id: number) {
		const account = this.model.account;
		return id >= 1 && id <= 32 && !!(account && account.state && (account.state.toys & (1 << (id - 1))));
	}
	getCollectedCount() {
		return this.toys.filter(t => this.isCollected(t.id)).length;
	}
	confirmSelection() {
		const id = this.selectedToy;
		if (!this.isCollected(id)) return;
		this.game.send(server => server.actionParam(Action.DropToy, id));
		this.close.emit();
	}
}
